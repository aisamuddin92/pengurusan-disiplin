import type { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'dashboard'
  | 'murid'
  | 'daftar-kes'
  | 'senarai-rekod'
  | 'analisis'
  | 'laporan'
  | 'tetapan';

export type FormLevel =
  | 'Tahun 1'
  | 'Tahun 2'
  | 'Tahun 3'
  | 'Tahun 4'
  | 'Tahun 5'
  | 'Tahun 6'
  | 'Tingkatan 1'
  | 'Tingkatan 2'
  | 'Tingkatan 3'
  | 'Tingkatan 4'
  | 'Tingkatan 5';

export type Gender = 'Lelaki' | 'Perempuan';

export type StudentStatus = 'Aktif' | 'Dipantau' | 'Amaran';

export type CaseCategory =
  | 'Salah laku ringan'
  | 'Salah laku sederhana'
  | 'Salah laku berat'
  | 'Kehadiran'
  | 'Kekemasan diri'
  | 'Tingkah laku'
  | 'Ponteng Sekolah'
  | 'Kelewatan'
  | 'Kekemasan Diri'
  | 'Kelakuan Kurang Sopan'
  | 'Vandalisme'
  | 'Buli & Gangguan'
  | 'Kesalahan Berat Lain';

export type CaseSeverity = 'Ringan' | 'Sederhana' | 'Berat';

export type CaseStatus =
  | 'Baharu'
  | 'Dalam Siasatan'
  | 'Tindakan Diambil'
  | 'Selesai';

export type AppRole = 'pentadbir' | 'guru_disiplin' | 'guru_biasa';

export const SHARED_SCHOOL_ID = 'JBA1092';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: AppRole;
  schoolId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SchoolSettings {
  ownerId: string;
  schoolId?: string;
  schoolName: string;
  schoolCode: string;
  academicYear: string;
  principalName: string;
  disciplineHeadName: string;
  autoNotifyThreshold: number;
  seededDemo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentRecord {
  id: string;
  ownerId: string;
  schoolId?: string;
  studentCode: string;
  fullName: string;
  className: string;
  formLevel: FormLevel;
  gender: Gender;
  guardianName: string;
  status: StudentStatus;
  demeritPoints: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DisciplineCaseRecord {
  id: string;
  ownerId: string;
  schoolId?: string;
  caseNumber: string;
  studentDocId: string;
  studentName: string;
  studentCode: string;
  className: string;
  category: CaseCategory;
  severity: CaseSeverity;
  incidentDate: string;
  incidentMonth: string;
  location: string;
  description: string;
  actionTaken: string;
  demeritAdded: number;
  reportedBy: string;
  status: CaseStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const FORM_LEVELS: FormLevel[] = [
  'Tahun 1',
  'Tahun 2',
  'Tahun 3',
  'Tahun 4',
  'Tahun 5',
  'Tahun 6',
];

export const CASE_CATEGORIES: CaseCategory[] = [
  'Salah laku ringan',
  'Salah laku sederhana',
  'Salah laku berat',
  'Kehadiran',
  'Kekemasan diri',
  'Tingkah laku',
];

export const CASE_SEVERITIES: CaseSeverity[] = ['Ringan', 'Sederhana', 'Berat'];

export const CASE_STATUSES: CaseStatus[] = [
  'Baharu',
  'Dalam Siasatan',
  'Tindakan Diambil',
  'Selesai',
];

export const STUDENT_STATUSES: StudentStatus[] = ['Aktif', 'Dipantau', 'Amaran'];

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  codePattern: /^[a-zA-Z0-9-]+$/,
  yearPattern: /^[0-9]{4}$/,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  monthPattern: /^[0-9]{4}-[0-9]{2}$/,
  schoolNameMax: 120,
  schoolCodeMax: 20,
  personNameMax: 100,
  studentCodeMax: 24,
  classNameMax: 40,
  caseNumberMax: 30,
  locationMax: 80,
  descriptionMax: 600,
  actionTakenMax: 120,
};

export const MONTH_LABELS_MS: Record<string, string> = {
  '01': 'Jan',
  '02': 'Feb',
  '03': 'Mac',
  '04': 'Apr',
  '05': 'Mei',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Ogos',
  '09': 'Sep',
  '10': 'Okt',
  '11': 'Nov',
  '12': 'Dis',
};

export function formatMonthMalay(yyyyMm: string): string {
  const parts = yyyyMm.split('-');
  if (parts.length !== 2) return yyyyMm;
  const label = MONTH_LABELS_MS[parts[1]] || parts[1];
  return `${label} ${parts[0]}`;
}

export function formatDateMalay(yyyyMmDd: string): string {
  const parts = yyyyMmDd.split('-');
  if (parts.length !== 3) return yyyyMmDd;
  const label = MONTH_LABELS_MS[parts[1]] || parts[1];
  return `${Number(parts[2])} ${label} ${parts[0]}`;
}

export function generateCaseNumber(
  incidentDate: string,
  existingCaseNumbers: ReadonlySet<string> | string[]
): string {
  const taken =
    existingCaseNumbers instanceof Set
      ? existingCaseNumbers
      : new Set(existingCaseNumbers);
  const yearPrefix = BLUEPRINT_LIMITS.datePattern.test(incidentDate)
    ? incidentDate.slice(0, 4)
    : String(new Date().getFullYear());
  let seq = taken.size + 1;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const seqStr = String(seq + attempt).padStart(4, '0');
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
    const candidate = `KES-${yearPrefix}-${seqStr}-${rand}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `KES-${yearPrefix}-${Date.now().toString().slice(-6)}`;
}

