import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

type AppRole = 'pentadbir' | 'guru_disiplin' | 'guru_biasa';

interface StoredPasscodeRecord {
  adminDisciplineHash: string;
  teacherHash: string;
  updatedAt: string;
}

interface RoleTokenPayload {
  uid: string;
  email: string;
  role: AppRole;
  exp: number;
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), '.data');
const PASSCODE_FILE = path.join(DATA_DIR, 'role-passcodes.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

function loadFirebaseProjectId(): string {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) {
    throw new Error('firebase-applet-config.json tidak ditemui.');
  }
  const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
  const projectId = parsed.projectId?.trim() || '';
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Konfigurasi Firebase projectId tidak sah.');
  }
  return projectId;
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseProjectId });
const firebaseAdminAuth = getAuth(adminApp);

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(passcode, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function verifyPlaintextConstantTime(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function readStoredPasscodes(): StoredPasscodeRecord | null {
  if (!fs.existsSync(PASSCODE_FILE)) return null;
  try {
    const raw = fs.readFileSync(PASSCODE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredPasscodeRecord>;
    if (
      typeof parsed.adminDisciplineHash === 'string' &&
      typeof parsed.teacherHash === 'string' &&
      parsed.adminDisciplineHash.includes(':') &&
      parsed.teacherHash.includes(':')
    ) {
      return {
        adminDisciplineHash: parsed.adminDisciplineHash,
        teacherHash: parsed.teacherHash,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredPasscodesAtomically(record: StoredPasscodeRecord): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const json = JSON.stringify(record, null, 2);
  fs.writeFileSync(PASSCODE_FILE, json, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
}

function getEnvPasscodes() {
  const adminEnv = process.env.ADMIN_DISCIPLINE_PASSCODE?.trim() || '';
  const teacherEnv = process.env.TEACHER_PASSCODE?.trim() || '';
  return { adminEnv, teacherEnv };
}

function isPasscodeSystemConfigured(): boolean {
  const { adminEnv, teacherEnv } = getEnvPasscodes();
  const stored = readStoredPasscodes();
  const hasAdmin = Boolean(adminEnv || stored?.adminDisciplineHash);
  const hasTeacher = Boolean(teacherEnv || stored?.teacherHash);
  return hasAdmin && hasTeacher;
}

function signRoleToken(payload: RoleTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyRoleToken(token: string): RoleTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as RoleTokenPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.email !== 'string' ||
      (parsed.role !== 'pentadbir' &&
        parsed.role !== 'guru_disiplin' &&
        parsed.role !== 'guru_biasa') ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const failedAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 12;
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;

function isRateLimited(key: string): boolean {
  const entry = failedAttempts.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(key, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  failedAttempts.delete(key);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/auth/status', (_req, res) => {
    const { adminEnv, teacherEnv } = getEnvPasscodes();
    const configured = isPasscodeSystemConfigured();
    res.json({
      setupRequired: !configured,
      envConfigured: Boolean(adminEnv && teacherEnv),
    });
  });

  app.post('/api/auth/setup-passcodes', (req, res) => {
    if (isPasscodeSystemConfigured()) {
      res.status(403).json({
        error: 'Kata laluan peranan telah pun dikonfigurasi dan dikunci.',
      });
      return;
    }

    const body = req.body as {
      adminDisciplinePasscode?: unknown;
      teacherPasscode?: unknown;
    };

    const adminPass =
      typeof body?.adminDisciplinePasscode === 'string'
        ? body.adminDisciplinePasscode.trim()
        : '';
    const teacherPass =
      typeof body?.teacherPasscode === 'string'
        ? body.teacherPasscode.trim()
        : '';

    if (
      adminPass.length < 4 ||
      adminPass.length > 64 ||
      teacherPass.length < 4 ||
      teacherPass.length > 64
    ) {
      res.status(400).json({
        error: 'Kata laluan hendaklah antara 4 hingga 64 aksara.',
      });
      return;
    }

    try {
      writeStoredPasscodesAtomically({
        adminDisciplineHash: hashPasscode(adminPass),
        teacherHash: hashPasscode(teacherPass),
        updatedAt: new Date().toISOString(),
      });
      res.status(201).json({ ok: true });
    } catch {
      res.status(409).json({
        error: 'Tetapan awal kata laluan telah pun disimpan.',
      });
    }
  });

  app.post('/api/auth/login-role', async (req, res) => {
    if (!isPasscodeSystemConfigured()) {
      res.status(412).json({
        error: 'Sila lengkapkan tetapan awal kata laluan peranan terlebih dahulu.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      res.status(401).json({ error: 'Pengesahan akaun Google diperlukan.' });
      return;
    }

    let decoded;
    try {
      decoded = await firebaseAdminAuth.verifyIdToken(idToken);
    } catch {
      res.status(401).json({ error: 'Sesi pengesahan tidak sah atau telah tamat tempoh.' });
      return;
    }

    const rateKey = `${req.ip || 'ip'}:${decoded.uid}`;
    if (isRateLimited(rateKey)) {
      res.status(429).json({
        error: 'Terlalu banyak percubaan kata laluan gagal. Sila tunggu beberapa minit.',
      });
      return;
    }

    const body = req.body as { role?: unknown; passcode?: unknown };
    const role = body?.role;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';

    if (
      role !== 'pentadbir' &&
      role !== 'guru_disiplin' &&
      role !== 'guru_biasa'
    ) {
      res.status(400).json({ error: 'Peranan log masuk tidak sah.' });
      return;
    }

    if (!passcode || passcode.length > 64) {
      res.status(400).json({ error: 'Sila masukkan kata laluan peranan.' });
      return;
    }

    const { adminEnv, teacherEnv } = getEnvPasscodes();
    const stored = readStoredPasscodes();

    let isMatch = false;
    if (role === 'pentadbir' || role === 'guru_disiplin') {
      if (adminEnv) {
        isMatch = verifyPlaintextConstantTime(passcode, adminEnv);
      } else if (stored?.adminDisciplineHash) {
        isMatch = verifyScryptHash(passcode, stored.adminDisciplineHash);
      }
    } else {
      if (teacherEnv) {
        isMatch = verifyPlaintextConstantTime(passcode, teacherEnv);
      } else if (stored?.teacherHash) {
        isMatch = verifyScryptHash(passcode, stored.teacherHash);
      }
    }

    if (!isMatch) {
      recordFailedAttempt(rateKey);
      res.status(401).json({
        error: 'Kata laluan tidak tepat bagi peranan yang dipilih.',
      });
      return;
    }

    clearFailedAttempts(rateKey);

    const safeEmail = typeof decoded.email === 'string' ? decoded.email : '';
    const defaultName =
      role === 'guru_biasa' ? 'Guru Biasa' : 'Guru Disiplin / Admin';

    const roleToken = signRoleToken({
      uid: decoded.uid,
      email: safeEmail,
      role,
      exp: Date.now() + SESSION_TTL_MS,
    });

    res.json({
      roleToken,
      user: {
        uid: decoded.uid,
        email: safeEmail,
        displayName:
          typeof decoded.name === 'string' && decoded.name.trim()
            ? decoded.name.trim()
            : safeEmail || defaultName,
        role,
      },
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = token ? verifyRoleToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Sesi peranan tidak sah atau telah tamat.' });
      return;
    }
    res.json({
      user: {
        uid: verified.uid,
        email: verified.email,
        role: verified.role,
      },
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
