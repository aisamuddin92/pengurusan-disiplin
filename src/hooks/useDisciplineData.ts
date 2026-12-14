import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_SCHOOL_SETTINGS,
  SAMPLE_CASES,
  SAMPLE_STUDENTS,
} from '../data/sampleSeed';
import {
  fetchSchoolCsvStudents,
  parseStudentsFromCsvText,
  type ParsedCsvStudent,
} from '../utils/csvStudents';
import type { ExcelImportRow } from '../utils/excelStudents';
import { hashPasscodeClient, verifyPasscodeClient } from '../utils/roleCrypto';
import {
  BLUEPRINT_LIMITS,
  generateCaseNumber,
  SHARED_SCHOOL_ID,
  type AppRole,
  type CaseCategory,
  type CaseSeverity,
  type CaseStatus,
  type DisciplineCaseRecord,
  type FormLevel,
  type Gender,
  type SchoolSettings,
  type StudentRecord,
  type StudentStatus,
  type UserProfile,
} from '../types/discipline';

export interface RoleAuthStatus {
  setupRequired: boolean;
  envConfigured: boolean;
  mode: 'server' | 'static';
}

export interface CreateStudentInput {
  studentCode: string;
  fullName: string;
  className: string;
  formLevel: FormLevel;
  gender: Gender;
  guardianName: string;
  status: StudentStatus;
}

export interface NewStudentForCaseInput {
  studentCode?: string;
  fullName: string;
  className: string;
  formLevel: FormLevel;
  gender: Gender;
  guardianName?: string;
}

export interface CreateCaseInput {
  caseNumber?: string;
  studentDocId?: string;
  newStudent?: NewStudentForCaseInput;
  category: CaseCategory;
  severity: CaseSeverity;
  incidentDate: string;
  location: string;
  description: string;
  actionTaken: string;
  demeritAdded: number;
  reportedBy: string;
  status: CaseStatus;
}

export interface RegisterCaseResult {
  caseNumber: string;
  studentName: string;
  className: string;
  autoCreatedStudent: boolean;
}

const SESSION_STORAGE_KEY = 'edisiplin_session_v1';

interface SavedSessionMeta {
  uid: string;
  role: AppRole;
  roleToken: string;
  savedAt: number;
}

function readSavedSessionMeta(): SavedSessionMeta | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSessionMeta>;
    if (
      typeof parsed.uid === 'string' &&
      (parsed.role === 'pentadbir' ||
        parsed.role === 'guru_disiplin' ||
        parsed.role === 'guru_biasa') &&
      typeof parsed.roleToken === 'string' &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < 24 * 60 * 60 * 1000
    ) {
      return parsed as SavedSessionMeta;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSavedSessionMeta(meta: SavedSessionMeta | null): void {
  try {
    if (!meta) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // ignore storage errors
  }
}

export interface UpdateSettingsInput {
  schoolName: string;
  schoolCode: string;
  academicYear: string;
  principalName: string;
  disciplineHeadName: string;
  autoNotifyThreshold: number;
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function sanitizeCode(raw: string, maxLen: number): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '-')
    .slice(0, maxLen);
}

export function useDisciplineData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [authStatus, setAuthStatus] = useState<RoleAuthStatus | null>(null);
  const [sessionRole, setSessionRole] = useState<AppRole | null>(null);
  const [roleToken, setRoleToken] = useState<string | null>(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [needsAnonymousEnableHint, setNeedsAnonymousEnableHint] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [cases, setCases] = useState<DisciplineCaseRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [staticAttempts, setStaticAttempts] = useState<{
    count: number;
    resetAt: number;
  }>({ count: 0, resetAt: 0 });

  const refreshAuthStatus = useCallback(async (currentUser?: User | null) => {
    const activeUser = currentUser === undefined ? auth.currentUser : currentUser;
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/auth/status`.replace(/\/{2,}/g, '/'));
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as {
          setupRequired: boolean;
          envConfigured: boolean;
        };
        setAuthStatus({
          setupRequired: Boolean(data.setupRequired),
          envConfigured: Boolean(data.envConfigured),
          mode: 'server',
        });
        return;
      }
    } catch {
      // Static hosting without Express backend (e.g. GitHub Pages)
    }

    if (!activeUser) {
      setAuthStatus({
        setupRequired: false,
        envConfigured: false,
        mode: 'static',
      });
      return;
    }

    try {
      const sharedCfgRef = doc(db, 'roleConfigs', SHARED_SCHOOL_ID);
      const sharedCfgSnap = await getDoc(sharedCfgRef);
      if (sharedCfgSnap.exists()) {
        setAuthStatus({
          setupRequired: false,
          envConfigured: false,
          mode: 'static',
        });
        return;
      }

      // Migrate legacy per-UID role config to shared school config once if present
      const legacyCfgSnap = await getDoc(doc(db, 'roleConfigs', activeUser.uid));
      if (legacyCfgSnap.exists()) {
        const legacyData = legacyCfgSnap.data() as {
          adminDisciplineHash?: string;
          teacherHash?: string;
        };
        if (legacyData.adminDisciplineHash && legacyData.teacherHash) {
          await setDoc(sharedCfgRef, {
            ownerId: activeUser.uid,
            adminDisciplineHash: legacyData.adminDisciplineHash,
            teacherHash: legacyData.teacherHash,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setAuthStatus({
            setupRequired: false,
            envConfigured: false,
            mode: 'static',
          });
          return;
        }
      }

      setAuthStatus({
        setupRequired: true,
        envConfigured: false,
        mode: 'static',
      });
    } catch {
      setAuthStatus({
        setupRequired: false,
        envConfigured: false,
        mode: 'static',
      });
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Track Firebase Auth state and restore valid device session across page reloads
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void refreshAuthStatus(firebaseUser);
      if (!firebaseUser) {
        writeSavedSessionMeta(null);
        setSessionRole(null);
        setRoleToken(null);
        setProfileReady(false);
        setUserProfile(null);
        setSettings(null);
        setStudents([]);
        setCases([]);
        setDataLoading(false);
        return;
      }

      const saved = readSavedSessionMeta();
      if (saved && saved.uid === firebaseUser.uid) {
        setSessionRole((prev) => prev || saved.role);
        setRoleToken((prev) => prev || saved.roleToken);
      }
    });
    return unsubscribe;
  }, [refreshAuthStatus]);

  // Bootstrap user profile, migrate legacy per-user docs to shared school workspace, and ensure shared school settings
  useEffect(() => {
    if (!authReady || !user || !sessionRole) {
      setProfileReady(false);
      return;
    }
    const uid = user.uid;
    const activeRole = sessionRole;
    let cancelled = false;
    setProfileReady(false);

    async function ensureUserAndSettings() {
      setDataLoading(true);
      try {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);
        const isBootstrapAdmin =
          Boolean(user?.emailVerified) && user?.email === 'dragonais9212@gmail.com';
        const fallbackRoleLabel =
          activeRole === 'guru_biasa' ? 'Guru Biasa' : 'Guru Disiplin';
        const fallbackEmail =
          activeRole === 'guru_biasa'
            ? 'gurubiasa@skspp.edu.my'
            : 'gurudisiplin@skspp.edu.my';
        let needsLegacyMigration = false;

        if (!userSnap.exists()) {
          const firestoreRole: AppRole =
            !isBootstrapAdmin && activeRole === 'pentadbir'
              ? 'guru_disiplin'
              : activeRole;
          const profilePayload = {
            uid,
            displayName: (user?.displayName || fallbackRoleLabel).slice(
              0,
              BLUEPRINT_LIMITS.personNameMax
            ),
            email: (user?.email || fallbackEmail).slice(0, 120),
            role: firestoreRole,
            schoolId: SHARED_SCHOOL_ID,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, profilePayload);
          if (!cancelled) {
            setUserProfile({
              uid,
              displayName: profilePayload.displayName,
              email: profilePayload.email,
              role: activeRole,
              schoolId: SHARED_SCHOOL_ID,
            });
          }
        } else {
          const existingProfile = userSnap.data() as UserProfile;
          needsLegacyMigration = !existingProfile.schoolId;
          const profileUpdates: Record<string, unknown> = {};
          if (!existingProfile.schoolId) {
            profileUpdates.schoolId = SHARED_SCHOOL_ID;
          }
          if (isBootstrapAdmin && existingProfile.role !== activeRole) {
            profileUpdates.role = activeRole;
          }
          if (Object.keys(profileUpdates).length > 0) {
            await updateDoc(userRef, {
              ...profileUpdates,
              updatedAt: serverTimestamp(),
            });
          }
          if (!cancelled) {
            setUserProfile({
              ...existingProfile,
              role: activeRole,
              schoolId: SHARED_SCHOOL_ID,
            });
          }
        }

        // One-time migration of legacy owner-scoped students & discipline cases into shared schoolId
        if (needsLegacyMigration && !cancelled) {
          const legacyStudentsSnap = await getDocs(
            query(collection(db, 'students'), where('ownerId', '==', uid), limit(1000))
          );
          const unmigratedStudents = legacyStudentsSnap.docs.filter(
            (d) => d.data().schoolId !== SHARED_SCHOOL_ID
          );
          for (let i = 0; i < unmigratedStudents.length; i += 80) {
            const chunk = unmigratedStudents.slice(i, i + 80);
            const batch = writeBatch(db);
            for (const d of chunk) {
              batch.update(d.ref, {
                schoolId: SHARED_SCHOOL_ID,
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }

          const legacyCasesSnap = await getDocs(
            query(collection(db, 'disciplineCases'), where('ownerId', '==', uid), limit(500))
          );
          const unmigratedCases = legacyCasesSnap.docs.filter(
            (d) => d.data().schoolId !== SHARED_SCHOOL_ID
          );
          for (let i = 0; i < unmigratedCases.length; i += 80) {
            const chunk = unmigratedCases.slice(i, i + 80);
            const batch = writeBatch(db);
            for (const d of chunk) {
              batch.update(d.ref, {
                schoolId: SHARED_SCHOOL_ID,
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
        }

        // Ensure shared school settings document exists at schoolSettings/JBA1092
        const sharedSettingsRef = doc(db, 'schoolSettings', SHARED_SCHOOL_ID);
        const sharedSettingsSnap = await getDoc(sharedSettingsRef);
        if (!sharedSettingsSnap.exists()) {
          const legacySettingsSnap = await getDoc(doc(db, 'schoolSettings', uid));
          if (legacySettingsSnap.exists()) {
            const prev = legacySettingsSnap.data() as SchoolSettings;
            const upgradedSchoolName =
              prev.schoolName === 'SMK Seri Wawasan'
                ? DEFAULT_SCHOOL_SETTINGS.schoolName
                : prev.schoolName;
            await setDoc(sharedSettingsRef, {
              ownerId: uid,
              schoolId: SHARED_SCHOOL_ID,
              schoolName: upgradedSchoolName,
              schoolCode:
                prev.schoolName === 'SMK Seri Wawasan'
                  ? DEFAULT_SCHOOL_SETTINGS.schoolCode
                  : prev.schoolCode,
              academicYear: prev.academicYear === '2026' ? '2027' : prev.academicYear,
              principalName:
                prev.schoolName === 'SMK Seri Wawasan'
                  ? DEFAULT_SCHOOL_SETTINGS.principalName
                  : prev.principalName,
              disciplineHeadName:
                prev.schoolName === 'SMK Seri Wawasan'
                  ? DEFAULT_SCHOOL_SETTINGS.disciplineHeadName
                  : prev.disciplineHeadName,
              autoNotifyThreshold: prev.autoNotifyThreshold ?? 3,
              seededDemo: Boolean(prev.seededDemo),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(sharedSettingsRef, {
              ownerId: uid,
              schoolId: SHARED_SCHOOL_ID,
              ...DEFAULT_SCHOOL_SETTINGS,
              seededDemo: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else if (activeRole !== 'guru_biasa') {
          const existingSettings = sharedSettingsSnap.data() as SchoolSettings;
          const updates: Record<string, unknown> = {};
          if (existingSettings.schoolName === 'SMK Seri Wawasan') {
            updates.schoolName = DEFAULT_SCHOOL_SETTINGS.schoolName;
            updates.schoolCode = DEFAULT_SCHOOL_SETTINGS.schoolCode;
            updates.principalName = DEFAULT_SCHOOL_SETTINGS.principalName;
            updates.disciplineHeadName = DEFAULT_SCHOOL_SETTINGS.disciplineHeadName;
          }
          if (existingSettings.academicYear === '2026') {
            updates.academicYear = '2027';
          }
          if (Object.keys(updates).length > 0) {
            await updateDoc(sharedSettingsRef, {
              ...updates,
              updatedAt: serverTimestamp(),
            });
          }
        }

        // Import school CSV roster once if shared school database currently has zero students
        try {
          const existingStudentsCheck = await getDocs(
            query(
              collection(db, 'students'),
              where('schoolId', '==', SHARED_SCHOOL_ID),
              limit(1)
            )
          );
          if (existingStudentsCheck.empty && !cancelled) {
            const csvStudents = await fetchSchoolCsvStudents();
            for (let i = 0; i < csvStudents.length; i += 80) {
              const chunk = csvStudents.slice(i, i + 80);
              const batch = writeBatch(db);
              for (const s of chunk) {
                const stuId = `${SHARED_SCHOOL_ID}_${s.studentCode}`.slice(0, 128);
                batch.set(doc(db, 'students', stuId), {
                  ownerId: uid,
                  schoolId: SHARED_SCHOOL_ID,
                  studentCode: s.studentCode,
                  fullName: s.fullName,
                  className: s.className,
                  formLevel: s.formLevel,
                  gender: s.gender,
                  guardianName: s.guardianName,
                  status: 'Aktif',
                  demeritPoints: 0,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              await batch.commit();
            }
          }
        } catch {
          // Ignore race condition if another teacher seeded concurrently
        }

        if (!cancelled) {
          setProfileReady(true);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }
    }

    void ensureUserAndSettings();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, sessionRole]);

  // Attach shared-school live Firestore listeners once user profile & schoolId are ready
  useEffect(() => {
    if (!authReady || !user || !sessionRole || !profileReady) return;

    const settingsUnsub = onSnapshot(
      doc(db, 'schoolSettings', SHARED_SCHOOL_ID),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as SchoolSettings);
        }
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.GET,
          `schoolSettings/${SHARED_SCHOOL_ID}`
        );
      }
    );

    const studentsQuery = query(
      collection(db, 'students'),
      where('schoolId', '==', SHARED_SCHOOL_ID),
      limit(2000)
    );
    const studentsUnsub = onSnapshot(
      studentsQuery,
      (snapshot) => {
        const list: StudentRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentRecord, 'id'>),
        }));
        list.sort((a, b) => a.fullName.localeCompare(b.fullName));
        setStudents(list);
        setDataLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'students');
      }
    );

    const casesQuery = query(
      collection(db, 'disciplineCases'),
      where('schoolId', '==', SHARED_SCHOOL_ID),
      limit(1000)
    );
    const casesUnsub = onSnapshot(
      casesQuery,
      (snapshot) => {
        const list: DisciplineCaseRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DisciplineCaseRecord, 'id'>),
        }));
        list.sort((a, b) => b.incidentDate.localeCompare(a.incidentDate));
        setCases(list);
        setDataLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'disciplineCases');
      }
    );

    return () => {
      settingsUnsub();
      studentsUnsub();
      casesUnsub();
    };
  }, [authReady, user, sessionRole, profileReady]);

  const formatAuthError = useCallback((error: unknown): string | null => {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('popup-closed-by-user')) return null;
    if (
      msg.includes('operation-not-allowed') ||
      msg.includes('admin-restricted-operation')
    ) {
      setNeedsAnonymousEnableHint(true);
      return 'Log masuk kata laluan sahaja memerlukan penyedia "Anonymous" diaktifkan sekali sahaja di Firebase Console (Authentication → Sign-in method → Anonymous → Enable).';
    }
    if (msg.includes('unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `Domain "${host}" belum dibenarkan di Firebase Authentication. Sila tambah domain ini di Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    if (msg.includes('popup-blocked')) {
      return 'Tetingkap pengesahan disekat oleh pelayar telefon/komputer anda. Sila benarkan popup untuk laman web ini.';
    }
    return msg || 'Pengesahan log masuk gagal. Sila cuba semula.';
  }, []);

  const ensurePasswordSessionUser = useCallback(
    async (selectedRole?: AppRole): Promise<User> => {
      let currentUser = auth.currentUser;

      // If an anonymous session lingers with a different role, rotate UID so Firestore RBAC role matches cleanly
      if (currentUser && currentUser.isAnonymous && selectedRole) {
        const targetFirestoreRole: AppRole =
          selectedRole === 'guru_biasa' ? 'guru_biasa' : 'guru_disiplin';
        try {
          const existingUserSnap = await getDoc(doc(db, 'users', currentUser.uid));
          if (
            existingUserSnap.exists() &&
            (existingUserSnap.data() as UserProfile).role !== targetFirestoreRole
          ) {
            await signOut(auth);
            currentUser = null;
          }
        } catch {
          await signOut(auth);
          currentUser = null;
        }
      }

      if (!currentUser) {
        const cred = await signInAnonymously(auth);
        currentUser = cred.user;
      }

      setNeedsAnonymousEnableHint(false);
      return currentUser;
    },
    []
  );

  const loginWithGoogleFallback = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setRoleError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setNeedsAnonymousEnableHint(false);
      await refreshAuthStatus(cred.user);
    } catch (error) {
      const friendly = formatAuthError(error);
      if (friendly) setAuthError(friendly);
    } finally {
      setAuthLoading(false);
    }
  }, [formatAuthError, refreshAuthStatus]);

  const setupInitialPasscodes = useCallback(
    async (adminDisciplinePasscode: string, teacherPasscode: string) => {
      setRoleLoading(true);
      setRoleError(null);
      try {
        if (authStatus?.mode === 'static') {
          const currentUser = await ensurePasswordSessionUser();
          const [adminHash, teacherHash] = await Promise.all([
            hashPasscodeClient(adminDisciplinePasscode),
            hashPasscodeClient(teacherPasscode),
          ]);
          await setDoc(doc(db, 'roleConfigs', SHARED_SCHOOL_ID), {
            ownerId: currentUser.uid,
            adminDisciplineHash: adminHash,
            teacherHash,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await refreshAuthStatus(currentUser);
          return;
        }

        const res = await fetch('/api/auth/setup-passcodes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminDisciplinePasscode, teacherPasscode }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menyimpan tetapan kata laluan awal.');
        }

        // Also mirror PBKDF2 hashes to shared Firestore config so GitHub Pages uses the same passcodes
        try {
          const currentUser = await ensurePasswordSessionUser();
          const sharedCfgRef = doc(db, 'roleConfigs', SHARED_SCHOOL_ID);
          const sharedCfgSnap = await getDoc(sharedCfgRef);
          if (!sharedCfgSnap.exists()) {
            const [adminHash, teacherHash] = await Promise.all([
              hashPasscodeClient(adminDisciplinePasscode),
              hashPasscodeClient(teacherPasscode),
            ]);
            await setDoc(sharedCfgRef, {
              ownerId: currentUser.uid,
              adminDisciplineHash: adminHash,
              teacherHash,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal if Anonymous provider is not yet toggled in Firebase Console
        }

        await refreshAuthStatus();
      } catch (error) {
        const msg = formatAuthError(error) || 'Gagal menyimpan tetapan kata laluan awal.';
        setRoleError(msg);
        throw new Error(msg);
      } finally {
        setRoleLoading(false);
      }
    },
    [authStatus?.mode, ensurePasswordSessionUser, formatAuthError, refreshAuthStatus]
  );

  const loginWithRole = useCallback(
    async (selectedRole: AppRole, passcode: string) => {
      setRoleLoading(true);
      setRoleError(null);
      setAuthError(null);
      try {
        const currentUser = await ensurePasswordSessionUser(selectedRole);

        if (authStatus?.mode === 'static') {
          const now = Date.now();
          if (staticAttempts.count >= 12 && now < staticAttempts.resetAt) {
            throw new Error(
              'Terlalu banyak percubaan kata laluan gagal. Sila tunggu beberapa minit.'
            );
          }

          let cfgSnap = await getDoc(doc(db, 'roleConfigs', SHARED_SCHOOL_ID));
          if (!cfgSnap.exists()) {
            cfgSnap = await getDoc(doc(db, 'roleConfigs', currentUser.uid));
          }
          if (!cfgSnap.exists()) {
            setAuthStatus({
              setupRequired: true,
              envConfigured: false,
              mode: 'static',
            });
            throw new Error(
              'Kata laluan sekolah belum diaktifkan. Sila lengkapkan tetapan kata laluan kali pertama di bawah.'
            );
          }
          const cfg = cfgSnap.data() as {
            adminDisciplineHash?: string;
            teacherHash?: string;
          };
          const targetHash =
            selectedRole === 'guru_biasa' ? cfg.teacherHash : cfg.adminDisciplineHash;
          const isMatch = targetHash
            ? await verifyPasscodeClient(passcode.trim(), targetHash)
            : false;

          if (!isMatch) {
            setStaticAttempts((prev) =>
              now > prev.resetAt
                ? { count: 1, resetAt: now + 5 * 60 * 1000 }
                : { count: prev.count + 1, resetAt: prev.resetAt }
            );
            throw new Error('Kata laluan tidak tepat bagi peranan yang dipilih.');
          }

          setStaticAttempts({ count: 0, resetAt: 0 });
          const nextToken = `static:${currentUser.uid}:${selectedRole}`;
          writeSavedSessionMeta({
            uid: currentUser.uid,
            role: selectedRole,
            roleToken: nextToken,
            savedAt: Date.now(),
          });
          setRoleToken(nextToken);
          setSessionRole(selectedRole);
          return;
        }

        const idToken = await currentUser.getIdToken();
        const res = await fetch('/api/auth/login-role', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ role: selectedRole, passcode }),
        });
        const data = (await res.json()) as {
          roleToken?: string;
          user?: { role: AppRole };
          error?: string;
        };
        if (!res.ok || !data.roleToken || !data.user?.role) {
          throw new Error(data.error || 'Kata laluan tidak tepat bagi peranan yang dipilih.');
        }
        writeSavedSessionMeta({
          uid: currentUser.uid,
          role: data.user.role,
          roleToken: data.roleToken,
          savedAt: Date.now(),
        });
        setRoleToken(data.roleToken);
        setSessionRole(data.user.role);
      } catch (error) {
        const friendly = formatAuthError(error);
        if (friendly) setRoleError(friendly);
      } finally {
        setRoleLoading(false);
      }
    },
    [authStatus?.mode, ensurePasswordSessionUser, formatAuthError, staticAttempts]
  );

  const changeRole = useCallback(async () => {
    writeSavedSessionMeta(null);
    setProfileReady(false);
    setSessionRole(null);
    setRoleToken(null);
    setRoleError(null);
    if (auth.currentUser?.isAnonymous) {
      await signOut(auth);
    }
  }, []);

  const logout = useCallback(async () => {
    writeSavedSessionMeta(null);
    setProfileReady(false);
    setSessionRole(null);
    setRoleToken(null);
    setRoleError(null);
    await signOut(auth);
  }, []);

  const loadSampleData = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    setSeeding(true);
    try {
      const studentBatch = writeBatch(db);
      for (const s of SAMPLE_STUDENTS) {
        const studentDocId = `${SHARED_SCHOOL_ID}_${s.docSuffix}`;
        studentBatch.set(doc(db, 'students', studentDocId), {
          ownerId: uid,
          schoolId: SHARED_SCHOOL_ID,
          studentCode: s.studentCode,
          fullName: s.fullName,
          className: s.className,
          formLevel: s.formLevel,
          gender: s.gender,
          guardianName: s.guardianName,
          status: s.status,
          demeritPoints: s.demeritPoints,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await studentBatch.commit();

      const caseBatch = writeBatch(db);
      for (const c of SAMPLE_CASES) {
        const caseDocId = `${SHARED_SCHOOL_ID}_${c.docSuffix}`;
        const studentDocId = `${SHARED_SCHOOL_ID}_${c.studentDocSuffix}`;
        caseBatch.set(doc(db, 'disciplineCases', caseDocId), {
          ownerId: uid,
          schoolId: SHARED_SCHOOL_ID,
          caseNumber: c.caseNumber,
          studentDocId,
          studentName: c.studentName,
          studentCode: c.studentCode,
          className: c.className,
          category: c.category,
          severity: c.severity,
          incidentDate: c.incidentDate,
          incidentMonth: c.incidentMonth,
          location: c.location,
          description: c.description,
          actionTaken: c.actionTaken,
          demeritAdded: c.demeritAdded,
          reportedBy: c.reportedBy,
          status: c.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await caseBatch.commit();

      await updateDoc(doc(db, 'schoolSettings', SHARED_SCHOOL_ID), {
        seededDemo: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'sampleSeed');
    } finally {
      setSeeding(false);
    }
  }, [user]);

  const addStudent = useCallback(
    async (input: CreateStudentInput) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const uid = user.uid;
      const code = sanitizeCode(input.studentCode, BLUEPRINT_LIMITS.studentCodeMax);
      const fullName = input.fullName.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);
      const className = input.className.trim().slice(0, BLUEPRINT_LIMITS.classNameMax);
      const guardianName = input.guardianName.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);

      if (code.length < 2 || !BLUEPRINT_LIMITS.codePattern.test(code)) {
        throw new Error('Kod murid tidak sah (gunakan huruf, nombor, atau sengkang sahaja).');
      }
      if (fullName.length < 2 || className.length < 2 || guardianName.length < 2) {
        throw new Error('Sila lengkapkan nama murid, kelas, dan nama penjaga.');
      }

      const normIdentity = `${fullName.toUpperCase()}::${className.toUpperCase()}`;
      const isDuplicate = students.some(
        (s) =>
          s.studentCode.toUpperCase() === code ||
          `${s.fullName.trim().toUpperCase()}::${s.className.trim().toUpperCase()}` === normIdentity
      );
      if (isDuplicate) {
        throw new Error(
          'Rekod murid berganda dikesan (ID murid atau Nama + Kelas sudah wujud dalam sistem).'
        );
      }

      const id = makeDocId('stu');
      try {
        await setDoc(doc(db, 'students', id), {
          ownerId: uid,
          schoolId: SHARED_SCHOOL_ID,
          studentCode: code,
          fullName,
          className,
          formLevel: input.formLevel,
          gender: input.gender,
          guardianName,
          status: input.status,
          demeritPoints: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `students/${id}`);
      }
    },
    [user, students]
  );

  const updateStudent = useCallback(
    async (studentId: string, input: CreateStudentInput) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const code = sanitizeCode(input.studentCode, BLUEPRINT_LIMITS.studentCodeMax);
      const fullName = input.fullName.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);
      const className = input.className.trim().slice(0, BLUEPRINT_LIMITS.classNameMax);
      const guardianName = input.guardianName.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);

      if (code.length < 2 || !BLUEPRINT_LIMITS.codePattern.test(code)) {
        throw new Error('Kod murid tidak sah.');
      }
      if (fullName.length < 2 || className.length < 2 || guardianName.length < 2) {
        throw new Error('Maklumat murid tidak lengkap.');
      }

      const normIdentity = `${fullName.toUpperCase()}::${className.toUpperCase()}`;
      const isDuplicate = students.some(
        (s) =>
          s.id !== studentId &&
          (s.studentCode.toUpperCase() === code ||
            `${s.fullName.trim().toUpperCase()}::${s.className.trim().toUpperCase()}` === normIdentity)
      );
      if (isDuplicate) {
        throw new Error(
          'Rekod murid berganda dikesan (ID murid atau Nama + Kelas telah digunakan oleh murid lain).'
        );
      }

      try {
        await updateDoc(doc(db, 'students', studentId), {
          studentCode: code,
          fullName,
          className,
          formLevel: input.formLevel,
          gender: input.gender,
          guardianName,
          status: input.status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
      }
    },
    [user, students]
  );

  const deleteStudent = useCallback(
    async (studentId: string) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      try {
        const linkedCases = cases.filter((c) => c.studentDocId === studentId);
        for (const linked of linkedCases) {
          await deleteDoc(doc(db, 'disciplineCases', linked.id));
        }
        await deleteDoc(doc(db, 'students', studentId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
      }
    },
    [user, cases]
  );

  const registerCase = useCallback(
    async (input: CreateCaseInput): Promise<RegisterCaseResult | undefined> => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const uid = user.uid;

      const incidentDate = input.incidentDate.trim();
      if (!BLUEPRINT_LIMITS.datePattern.test(incidentDate)) {
        throw new Error('Format tarikh kejadian tidak sah.');
      }
      const incidentMonth = incidentDate.slice(0, 7);
      const location = input.location.trim().slice(0, BLUEPRINT_LIMITS.locationMax);
      const description = input.description.trim().slice(0, BLUEPRINT_LIMITS.descriptionMax);
      const actionTaken = input.actionTaken.trim().slice(0, BLUEPRINT_LIMITS.actionTakenMax);
      const reportedBy = input.reportedBy.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);
      const demeritAdded = Math.max(0, Math.min(100, Math.round(input.demeritAdded)));

      if (
        location.length < 2 ||
        description.length < 5 ||
        actionTaken.length < 2 ||
        reportedBy.length < 2
      ) {
        throw new Error(
          'Sila lengkapkan lokasi, keterangan (min 5 aksara), tindakan, dan nama pelapor.'
        );
      }

      let targetStudent: StudentRecord | undefined = input.studentDocId
        ? students.find((s) => s.id === input.studentDocId)
        : undefined;
      let autoCreatedStudent = false;
      let studentDocId = targetStudent?.id || '';
      let studentName = targetStudent?.fullName || '';
      let studentCode = targetStudent?.studentCode || '';
      let className = targetStudent?.className || '';
      let newStudentPayload: {
        formLevel: FormLevel;
        gender: Gender;
        guardianName: string;
        status: StudentStatus;
        demeritPoints: number;
      } | null = null;

      if (!targetStudent && input.newStudent) {
        const cleanName = input.newStudent.fullName
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, BLUEPRINT_LIMITS.personNameMax);
        const cleanClass = input.newStudent.className
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, BLUEPRINT_LIMITS.classNameMax);
        const cleanGuardian = (
          input.newStudent.guardianName?.trim() || 'Penjaga Berdaftar'
        ).slice(0, BLUEPRINT_LIMITS.personNameMax);

        if (cleanName.length < 2 || cleanClass.length < 2) {
          throw new Error('Sila lengkapkan nama penuh dan kelas murid baharu.');
        }

        const rawCode = input.newStudent.studentCode?.trim() || '';
        const candidateCode = rawCode
          ? sanitizeCode(rawCode, BLUEPRINT_LIMITS.studentCodeMax)
          : `M-${incidentDate.slice(0, 4)}-${Math.random()
              .toString(36)
              .slice(2, 6)
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, 'X')}`;

        if (candidateCode.length < 2 || !BLUEPRINT_LIMITS.codePattern.test(candidateCode)) {
          throw new Error(
            'Kod murid tidak sah (gunakan huruf, nombor, atau sengkang sahaja).'
          );
        }

        // Match existing student automatically if same Name+Class or ID already stored by another teacher
        const normIdentity = `${cleanName.toUpperCase()}::${cleanClass.toUpperCase()}`;
        const existingMatch = students.find(
          (s) =>
            s.studentCode.toUpperCase() === candidateCode ||
            `${s.fullName.trim().toUpperCase().replace(/\s+/g, ' ')}::${s.className
              .trim()
              .toUpperCase()
              .replace(/\s+/g, ' ')}` === normIdentity
        );

        if (existingMatch) {
          targetStudent = existingMatch;
          studentDocId = existingMatch.id;
          studentName = existingMatch.fullName;
          studentCode = existingMatch.studentCode;
          className = existingMatch.className;
        } else {
          autoCreatedStudent = true;
          studentDocId = makeDocId('stu');
          studentName = cleanName;
          studentCode = candidateCode;
          className = cleanClass;
          const initialStatus: StudentStatus =
            demeritAdded >= 25 ? 'Amaran' : demeritAdded >= 12 ? 'Dipantau' : 'Aktif';
          newStudentPayload = {
            formLevel: input.newStudent.formLevel,
            gender: input.newStudent.gender,
            guardianName: cleanGuardian,
            status: initialStatus,
            demeritPoints: Math.min(1000, demeritAdded),
          };
        }
      }

      if (!studentDocId || (!targetStudent && !newStudentPayload)) {
        throw new Error('Sila pilih murid berdaftar atau lengkapkan maklumat murid baharu.');
      }

      const existingNumbers = new Set(cases.map((c) => c.caseNumber));
      const requestedNum = input.caseNumber?.trim().toUpperCase() || '';
      const caseNumber =
        requestedNum &&
        requestedNum.length <= BLUEPRINT_LIMITS.caseNumberMax &&
        BLUEPRINT_LIMITS.codePattern.test(requestedNum) &&
        !existingNumbers.has(requestedNum)
          ? requestedNum
          : generateCaseNumber(incidentDate, existingNumbers);
      const caseId = makeDocId('kes');

      try {
        const batch = writeBatch(db);

        if (autoCreatedStudent && newStudentPayload) {
          batch.set(doc(db, 'students', studentDocId), {
            ownerId: uid,
            schoolId: SHARED_SCHOOL_ID,
            studentCode,
            fullName: studentName,
            className,
            formLevel: newStudentPayload.formLevel,
            gender: newStudentPayload.gender,
            guardianName: newStudentPayload.guardianName,
            status: newStudentPayload.status,
            demeritPoints: newStudentPayload.demeritPoints,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (targetStudent) {
          const updatedDemerit = Math.min(1000, targetStudent.demeritPoints + demeritAdded);
          const autoStatus: StudentStatus =
            updatedDemerit >= 25
              ? 'Amaran'
              : updatedDemerit >= 12
              ? 'Dipantau'
              : targetStudent.status;

          batch.update(doc(db, 'students', targetStudent.id), {
            demeritPoints: updatedDemerit,
            status: autoStatus,
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'disciplineCases', caseId), {
          ownerId: uid,
          schoolId: SHARED_SCHOOL_ID,
          caseNumber,
          studentDocId,
          studentName: studentName.slice(0, BLUEPRINT_LIMITS.personNameMax),
          studentCode,
          className,
          category: input.category,
          severity: input.severity,
          incidentDate,
          incidentMonth,
          location,
          description,
          actionTaken,
          demeritAdded,
          reportedBy,
          status: input.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();

        return {
          caseNumber,
          studentName,
          className,
          autoCreatedStudent,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `disciplineCases/${caseId}`);
      }
    },
    [user, students, cases]
  );

  const updateCaseStatus = useCallback(
    async (caseRecord: DisciplineCaseRecord, newStatus: CaseStatus, actionTaken: string) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const cleanAction = actionTaken.trim().slice(0, BLUEPRINT_LIMITS.actionTakenMax);
      if (cleanAction.length < 2) {
        throw new Error('Sila nyatakan tindakan yang diambil.');
      }

      try {
        await updateDoc(doc(db, 'disciplineCases', caseRecord.id), {
          status: newStatus,
          actionTaken: cleanAction,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `disciplineCases/${caseRecord.id}`);
      }
    },
    [user]
  );

  const deleteCase = useCallback(
    async (caseRecord: DisciplineCaseRecord) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      try {
        await deleteDoc(doc(db, 'disciplineCases', caseRecord.id));
        const student = students.find((s) => s.id === caseRecord.studentDocId);
        if (student) {
          const reduced = Math.max(0, student.demeritPoints - caseRecord.demeritAdded);
          await updateDoc(doc(db, 'students', student.id), {
            demeritPoints: reduced,
            status: reduced >= 25 ? 'Amaran' : reduced >= 12 ? 'Dipantau' : 'Aktif',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `disciplineCases/${caseRecord.id}`);
      }
    },
    [user, students]
  );

  const saveSchoolSettings = useCallback(
    async (updates: UpdateSettingsInput) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const schoolName = updates.schoolName.trim().slice(0, BLUEPRINT_LIMITS.schoolNameMax);
      const schoolCode = sanitizeCode(updates.schoolCode, BLUEPRINT_LIMITS.schoolCodeMax);
      const academicYear = updates.academicYear.trim();
      const principalName = updates.principalName.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);
      const disciplineHeadName = updates.disciplineHeadName.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);
      const autoNotifyThreshold = Math.max(1, Math.min(20, Math.round(updates.autoNotifyThreshold)));

      if (schoolName.length < 2 || principalName.length < 2 || disciplineHeadName.length < 2) {
        throw new Error('Sila pastikan nama sekolah, pengetua, dan ketua guru disiplin lengkap.');
      }
      if (!BLUEPRINT_LIMITS.codePattern.test(schoolCode) || schoolCode.length < 2) {
        throw new Error('Kod sekolah tidak sah.');
      }
      if (!BLUEPRINT_LIMITS.yearPattern.test(academicYear)) {
        throw new Error('Tahun akademik mesti 4 digit (contoh: 2027).');
      }

      try {
        await updateDoc(doc(db, 'schoolSettings', SHARED_SCHOOL_ID), {
          schoolName,
          schoolCode,
          academicYear,
          principalName,
          disciplineHeadName,
          autoNotifyThreshold,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `schoolSettings/${SHARED_SCHOOL_ID}`
        );
      }
    },
    [user]
  );

  const importCsvStudents = useCallback(
    async (rawCsvText?: string) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const uid = user.uid;
      setSeeding(true);
      try {
        const parsed: ParsedCsvStudent[] = rawCsvText
          ? parseStudentsFromCsvText(rawCsvText)
          : await fetchSchoolCsvStudents();

        if (parsed.length === 0) {
          throw new Error('Tiada rekod murid yang sah ditemui dalam fail CSV.');
        }

        for (let i = 0; i < parsed.length; i += 80) {
          const chunk = parsed.slice(i, i + 80);
          const batch = writeBatch(db);
          for (const s of chunk) {
            const stuId = `${SHARED_SCHOOL_ID}_${s.studentCode}`.slice(0, 128);
            batch.set(doc(db, 'students', stuId), {
              ownerId: uid,
              schoolId: SHARED_SCHOOL_ID,
              studentCode: s.studentCode,
              fullName: s.fullName,
              className: s.className,
              formLevel: s.formLevel,
              gender: s.gender,
              guardianName: s.guardianName,
              status: 'Aktif',
              demeritPoints: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        return parsed.length;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'students/csvImport');
      } finally {
        setSeeding(false);
      }
    },
    [user]
  );

  const importExcelStudents = useCallback(
    async (rows: ExcelImportRow[]) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const uid = user.uid;

      const existingIds = new Set(students.map((s) => s.studentCode.trim().toUpperCase()));
      const existingIdentities = new Set(
        students.map(
          (s) =>
            `${s.fullName.trim().toUpperCase().replace(/\s+/g, ' ')}::${s.className
              .trim()
              .toUpperCase()
              .replace(/\s+/g, ' ')}`
        )
      );

      const toInsert: ExcelImportRow[] = [];
      let skippedDuplicates = 0;

      for (const row of rows) {
        if (!row.willImport) {
          skippedDuplicates += 1;
          continue;
        }
        const identity = `${row.fullName.trim().toUpperCase().replace(/\s+/g, ' ')}::${row.className
          .trim()
          .toUpperCase()
          .replace(/\s+/g, ' ')}`;
        const codeUpper = row.studentCode.trim().toUpperCase();
        if (existingIdentities.has(identity) || existingIds.has(codeUpper)) {
          skippedDuplicates += 1;
          continue;
        }
        existingIdentities.add(identity);
        existingIds.add(codeUpper);
        toInsert.push(row);
      }

      if (toInsert.length === 0) {
        return { importedCount: 0, skippedDuplicates };
      }

      setSeeding(true);
      try {
        for (let i = 0; i < toInsert.length; i += 80) {
          const chunk = toInsert.slice(i, i + 80);
          const batch = writeBatch(db);
          for (const s of chunk) {
            const stuId = `${SHARED_SCHOOL_ID}_${s.studentCode}`.slice(0, 128);
            batch.set(doc(db, 'students', stuId), {
              ownerId: uid,
              schoolId: SHARED_SCHOOL_ID,
              studentCode: s.studentCode,
              fullName: s.fullName,
              className: s.className,
              formLevel: s.formLevel,
              gender: s.gender,
              guardianName: s.guardianName,
              status: 'Aktif',
              demeritPoints: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
        return { importedCount: toInsert.length, skippedDuplicates };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'students/excelImport');
      } finally {
        setSeeding(false);
      }
    },
    [user, students]
  );

  return {
    user,
    authReady,
    authLoading,
    authError,
    authStatus,
    needsAnonymousEnableHint,
    sessionRole,
    roleToken,
    roleLoading,
    roleError,
    userProfile,
    settings,
    students,
    cases,
    dataLoading,
    seeding,
    isAdmin: sessionRole === 'pentadbir',
    canManageRecords: sessionRole === 'pentadbir' || sessionRole === 'guru_disiplin',
    loginWithGoogleFallback,
    setupInitialPasscodes,
    loginWithRole,
    changeRole,
    logout,
    loadSampleData,
    importCsvStudents,
    importExcelStudents,
    addStudent,
    updateStudent,
    deleteStudent,
    registerCase,
    updateCaseStatus,
    deleteCase,
    saveSchoolSettings,
  };
}
