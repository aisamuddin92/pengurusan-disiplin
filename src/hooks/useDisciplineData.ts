import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
  needsGoogleFirst?: boolean;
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

export interface CreateCaseInput {
  caseNumber?: string;
  studentDocId: string;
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
        needsGoogleFirst: true,
      });
      return;
    }

    try {
      const cfgSnap = await getDoc(doc(db, 'roleConfigs', activeUser.uid));
      setAuthStatus({
        setupRequired: !cfgSnap.exists(),
        envConfigured: false,
        mode: 'static',
        needsGoogleFirst: false,
      });
    } catch {
      setAuthStatus({
        setupRequired: true,
        envConfigured: false,
        mode: 'static',
        needsGoogleFirst: false,
      });
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  // Track Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void refreshAuthStatus(firebaseUser);
      if (!firebaseUser) {
        setSessionRole(null);
        setRoleToken(null);
        setUserProfile(null);
        setSettings(null);
        setStudents([]);
        setCases([]);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, [refreshAuthStatus]);

  // Bootstrap user profile and school settings once authenticated & role verified
  useEffect(() => {
    if (!authReady || !user || !sessionRole) return;
    const uid = user.uid;
    const activeRole = sessionRole;
    let cancelled = false;

    async function ensureUserAndSettings() {
      setDataLoading(true);
      try {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);
        const isBootstrapAdmin = user?.email === 'dragonais9212@gmail.com';
        if (!userSnap.exists()) {
          const firestoreRole: AppRole =
            !isBootstrapAdmin && activeRole === 'pentadbir'
              ? 'guru_disiplin'
              : activeRole;
          const profilePayload = {
            uid,
            displayName: (user?.displayName || 'Guru Disiplin').slice(0, BLUEPRINT_LIMITS.personNameMax),
            email: (user?.email || 'guru@sekolah.edu.my').slice(0, 120),
            role: firestoreRole,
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
            });
          }
        } else {
          const existingProfile = userSnap.data() as UserProfile;
          if (isBootstrapAdmin && existingProfile.role !== activeRole) {
            await updateDoc(userRef, {
              role: activeRole,
              updatedAt: serverTimestamp(),
            });
          }
          if (!cancelled) {
            setUserProfile({
              ...existingProfile,
              role: activeRole,
            });
          }
        }

        const settingsRef = doc(db, 'schoolSettings', uid);
        const settingsSnap = await getDoc(settingsRef);
        if (!settingsSnap.exists()) {
          const initialSettings = {
            ownerId: uid,
            ...DEFAULT_SCHOOL_SETTINGS,
            seededDemo: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(settingsRef, initialSettings);
        } else if (activeRole !== 'guru_biasa') {
          const existingSettings = settingsSnap.data() as SchoolSettings;
          const updates: Record<string, unknown> = {};
          if (existingSettings.schoolName === 'SMK Seri Wawasan') {
            updates.schoolName = 'SK Sri Pulai Perdana';
            updates.schoolCode = 'JBA1092';
            updates.principalName = 'Guru Besar SK Sri Pulai Perdana';
            updates.disciplineHeadName = 'Ketua Guru Disiplin';
          }
          if (existingSettings.academicYear === '2026') {
            updates.academicYear = '2027';
          }
          if (Object.keys(updates).length > 0) {
            await updateDoc(settingsRef, {
              ...updates,
              updatedAt: serverTimestamp(),
            });
          }
        }

        // Import 152 students from attached school CSV once if sentinel student not yet present
        if (activeRole === 'pentadbir' || activeRole === 'guru_disiplin' || isBootstrapAdmin) {
          const sentinelRef = doc(db, 'students', `${uid}_230101031254`);
          const sentinelSnap = await getDoc(sentinelRef);
          if (!sentinelSnap.exists() && !cancelled) {
            const csvStudents = await fetchSchoolCsvStudents();
            for (let i = 0; i < csvStudents.length; i += 80) {
              const chunk = csvStudents.slice(i, i + 80);
              const batch = writeBatch(db);
              for (const s of chunk) {
                const stuId = `${uid}_${s.studentCode}`;
                batch.set(doc(db, 'students', stuId), {
                  ownerId: uid,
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

  // Attach scoped live Firestore listeners for settings, students, and cases
  useEffect(() => {
    if (!authReady || !user || !sessionRole) return;
    const uid = user.uid;

    const settingsUnsub = onSnapshot(
      doc(db, 'schoolSettings', uid),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as SchoolSettings);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `schoolSettings/${uid}`);
      }
    );

    const studentsQuery = query(
      collection(db, 'students'),
      where('ownerId', '==', uid),
      limit(1000)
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
      where('ownerId', '==', uid),
      limit(500)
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
  }, [authReady, user, sessionRole]);

  const formatAuthError = useCallback((error: unknown): string | null => {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('popup-closed-by-user')) return null;
    if (msg.includes('unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `Domain "${host}" belum dibenarkan di Firebase Authentication. Sila tambah domain ini di Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    if (msg.includes('popup-blocked')) {
      return 'Tetingkap log masuk Google disekat oleh pelayar telefon/komputer anda. Sila benarkan popup untuk laman web ini.';
    }
    return msg || 'Pengesahan akaun Google gagal. Sila cuba semula.';
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setRoleError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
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
          let currentUser = auth.currentUser;
          if (!currentUser) {
            const cred = await signInWithPopup(auth, googleProvider);
            currentUser = cred.user;
          }
          const [adminHash, teacherHash] = await Promise.all([
            hashPasscodeClient(adminDisciplinePasscode),
            hashPasscodeClient(teacherPasscode),
          ]);
          await setDoc(doc(db, 'roleConfigs', currentUser.uid), {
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
        await refreshAuthStatus();
      } catch (error) {
        const msg = formatAuthError(error) || 'Gagal menyimpan tetapan kata laluan awal.';
        setRoleError(msg);
        throw new Error(msg);
      } finally {
        setRoleLoading(false);
      }
    },
    [authStatus?.mode, formatAuthError, refreshAuthStatus]
  );

  const loginWithRole = useCallback(
    async (selectedRole: AppRole, passcode: string) => {
      setRoleLoading(true);
      setRoleError(null);
      setAuthError(null);
      try {
        let currentUser = auth.currentUser;
        if (!currentUser) {
          const cred = await signInWithPopup(auth, googleProvider);
          currentUser = cred.user;
        }

        if (authStatus?.mode === 'static') {
          const now = Date.now();
          if (staticAttempts.count >= 12 && now < staticAttempts.resetAt) {
            throw new Error(
              'Terlalu banyak percubaan kata laluan gagal. Sila tunggu beberapa minit.'
            );
          }

          const cfgSnap = await getDoc(doc(db, 'roleConfigs', currentUser.uid));
          if (!cfgSnap.exists()) {
            await refreshAuthStatus(currentUser);
            throw new Error(
              'Sila lengkapkan pengaktifan awal kata laluan peranan terlebih dahulu.'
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
          setRoleToken(`static:${currentUser.uid}:${selectedRole}`);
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
        setRoleToken(data.roleToken);
        setSessionRole(data.user.role);
      } catch (error) {
        const friendly = formatAuthError(error);
        if (friendly) setRoleError(friendly);
      } finally {
        setRoleLoading(false);
      }
    },
    [authStatus?.mode, formatAuthError, refreshAuthStatus, staticAttempts]
  );

  const changeRole = useCallback(() => {
    setSessionRole(null);
    setRoleToken(null);
    setRoleError(null);
  }, []);

  const switchGoogleAccount = useCallback(async () => {
    setSessionRole(null);
    setRoleToken(null);
    setRoleError(null);
    setAuthError(null);
    await signOut(auth);
  }, []);

  const logout = useCallback(async () => {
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
        const studentDocId = `${uid}_${s.docSuffix}`;
        studentBatch.set(doc(db, 'students', studentDocId), {
          ownerId: uid,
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
        const caseDocId = `${uid}_${c.docSuffix}`;
        const studentDocId = `${uid}_${c.studentDocSuffix}`;
        caseBatch.set(doc(db, 'disciplineCases', caseDocId), {
          ownerId: uid,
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

      await updateDoc(doc(db, 'schoolSettings', uid), {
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
    async (input: CreateCaseInput) => {
      if (!user) throw new Error('Sila log masuk terlebih dahulu.');
      const uid = user.uid;
      const student = students.find((s) => s.id === input.studentDocId);
      if (!student) {
        throw new Error('Murid yang dipilih tidak ditemui.');
      }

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

      if (location.length < 2 || description.length < 5 || actionTaken.length < 2 || reportedBy.length < 2) {
        throw new Error('Sila lengkapkan lokasi, keterangan (min 5 aksara), tindakan, dan nama pelapor.');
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
        await setDoc(doc(db, 'disciplineCases', caseId), {
          ownerId: uid,
          caseNumber,
          studentDocId: student.id,
          studentName: student.fullName.slice(0, BLUEPRINT_LIMITS.personNameMax),
          studentCode: student.studentCode,
          className: student.className,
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

        const updatedDemerit = Math.min(1000, student.demeritPoints + demeritAdded);
        const autoStatus: StudentStatus =
          updatedDemerit >= 25 ? 'Amaran' : updatedDemerit >= 12 ? 'Dipantau' : student.status;

        await updateDoc(doc(db, 'students', student.id), {
          demeritPoints: updatedDemerit,
          status: autoStatus,
          updatedAt: serverTimestamp(),
        });

        return caseNumber;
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
      const uid = user.uid;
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
        await updateDoc(doc(db, 'schoolSettings', uid), {
          schoolName,
          schoolCode,
          academicYear,
          principalName,
          disciplineHeadName,
          autoNotifyThreshold,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `schoolSettings/${uid}`);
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
            const stuId = `${uid}_${s.studentCode}`;
            batch.set(doc(db, 'students', stuId), {
              ownerId: uid,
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
            const stuId = `${uid}_${s.studentCode}`.slice(0, 128);
            batch.set(doc(db, 'students', stuId), {
              ownerId: uid,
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
    loginWithGoogle,
    setupInitialPasscodes,
    loginWithRole,
    changeRole,
    switchGoogleAccount,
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
