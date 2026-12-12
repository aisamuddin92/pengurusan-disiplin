import type {
  CaseCategory,
  CaseSeverity,
  CaseStatus,
  FormLevel,
  Gender,
  StudentStatus,
} from '../types/discipline';

export interface SeedStudentInput {
  docSuffix: string;
  studentCode: string;
  fullName: string;
  className: string;
  formLevel: FormLevel;
  gender: Gender;
  guardianName: string;
  status: StudentStatus;
  demeritPoints: number;
}

export interface SeedCaseInput {
  docSuffix: string;
  caseNumber: string;
  studentDocSuffix: string;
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
}

export const DEFAULT_SCHOOL_SETTINGS = {
  schoolName: 'SK Sri Pulai Perdana',
  schoolCode: 'JBA1092',
  academicYear: '2027',
  principalName: 'Guru Besar SK Sri Pulai Perdana',
  disciplineHeadName: 'Ketua Guru Disiplin',
  autoNotifyThreshold: 3,
};

// Rekod contoh rekaan semata-mata (bukan data murid sebenar)
export const SAMPLE_STUDENTS: SeedStudentInput[] = [
  {
    docSuffix: 'murid_01',
    studentCode: 'M-2026-001',
    fullName: 'Muhammad Danish Hakim (Contoh)',
    className: '5 Tekun',
    formLevel: 'Tingkatan 5',
    gender: 'Lelaki',
    guardianName: 'En. Hakim bin Roslan',
    status: 'Amaran',
    demeritPoints: 35,
  },
  {
    docSuffix: 'murid_02',
    studentCode: 'M-2026-002',
    fullName: 'Nurul Izzah binti Mazlan (Contoh)',
    className: '4 Bestari',
    formLevel: 'Tingkatan 4',
    gender: 'Perempuan',
    guardianName: 'Pn. Salmah binti Idris',
    status: 'Dipantau',
    demeritPoints: 15,
  },
  {
    docSuffix: 'murid_03',
    studentCode: 'M-2026-003',
    fullName: 'Tan Jun Jie (Contoh)',
    className: '3 Amanah',
    formLevel: 'Tingkatan 3',
    gender: 'Lelaki',
    guardianName: 'En. Tan Boon Hock',
    status: 'Aktif',
    demeritPoints: 5,
  },
  {
    docSuffix: 'murid_04',
    studentCode: 'M-2026-004',
    fullName: 'Kavitha a/p Subramaniam (Contoh)',
    className: '2 Cemerlang',
    formLevel: 'Tingkatan 2',
    gender: 'Perempuan',
    guardianName: 'En. Subramaniam a/l Nathan',
    status: 'Aktif',
    demeritPoints: 10,
  },
  {
    docSuffix: 'murid_05',
    studentCode: 'M-2026-005',
    fullName: 'Aiman Faris bin Zulkarnain (Contoh)',
    className: '5 Harmoni',
    formLevel: 'Tingkatan 5',
    gender: 'Lelaki',
    guardianName: 'Pn. Rohana binti Karim',
    status: 'Dipantau',
    demeritPoints: 20,
  },
];

export const SAMPLE_CASES: SeedCaseInput[] = [
  {
    docSuffix: 'kes_01',
    caseNumber: 'KES-2026-001',
    studentDocSuffix: 'murid_03',
    studentName: 'Tan Jun Jie (Contoh)',
    studentCode: 'M-2026-003',
    className: '3 Amanah',
    category: 'Kelewatan',
    severity: 'Ringan',
    incidentDate: '2026-08-14',
    incidentMonth: '2026-08',
    location: 'Pintu Pagar Utama',
    description: 'Hadir lewat 20 minit selepas loceng perhimpunan pagi dibunyikan tanpa surat makluman penjaga.',
    actionTaken: 'Amaran lisan dan rekod kehadiran lewat',
    demeritAdded: 5,
    reportedBy: 'Cikgu Faridah binti Aziz',
    status: 'Selesai',
  },
  {
    docSuffix: 'kes_02',
    caseNumber: 'KES-2026-002',
    studentDocSuffix: 'murid_04',
    studentName: 'Kavitha a/p Subramaniam (Contoh)',
    studentCode: 'M-2026-004',
    className: '2 Cemerlang',
    category: 'Kekemasan Diri',
    severity: 'Ringan',
    incidentDate: '2026-09-09',
    incidentMonth: '2026-09',
    location: 'Tapak Perhimpunan',
    description: 'Tidak memakai tanda nama rasmi sekolah serta kasut tidak mengikut peraturan pemakaian murid.',
    actionTaken: 'Teguran berhemah dan notis peringatan',
    demeritAdded: 10,
    reportedBy: 'Cikgu Norhafizah binti Yusof',
    status: 'Selesai',
  },
  {
    docSuffix: 'kes_03',
    caseNumber: 'KES-2026-003',
    studentDocSuffix: 'murid_02',
    studentName: 'Nurul Izzah binti Mazlan (Contoh)',
    studentCode: 'M-2026-002',
    className: '4 Bestari',
    category: 'Ponteng Sekolah',
    severity: 'Sederhana',
    incidentDate: '2026-10-18',
    incidentMonth: '2026-10',
    location: 'Blok Akademik B',
    description: 'Tidak hadir kelas mata pelajaran Bahasa Inggeris dan Matematik tanpa kebenaran guru bertugas.',
    actionTaken: 'Sesi kaunseling dan makluman kepada penjaga',
    demeritAdded: 15,
    reportedBy: 'Cikgu Azman bin Hashim',
    status: 'Tindakan Diambil',
  },
  {
    docSuffix: 'kes_04',
    caseNumber: 'KES-2026-004',
    studentDocSuffix: 'murid_05',
    studentName: 'Aiman Faris bin Zulkarnain (Contoh)',
    studentCode: 'M-2026-005',
    className: '5 Harmoni',
    category: 'Vandalisme',
    severity: 'Berat',
    incidentDate: '2026-11-11',
    incidentMonth: '2026-11',
    location: 'Makmal Komputer 2',
    description: 'Menconteng meja makmal dan merosakkan suis papan kekunci semasa waktu rehat.',
    actionTaken: 'Surat amaran bertulis dan kerja khidmat sekolah',
    demeritAdded: 20,
    reportedBy: 'En. Razali bin Osman',
    status: 'Dalam Siasatan',
  },
  {
    docSuffix: 'kes_05',
    caseNumber: 'KES-2026-005',
    studentDocSuffix: 'murid_01',
    studentName: 'Muhammad Danish Hakim (Contoh)',
    studentCode: 'M-2026-001',
    className: '5 Tekun',
    category: 'Kelakuan Kurang Sopan',
    severity: 'Berat',
    incidentDate: '2026-12-03',
    incidentMonth: '2026-12',
    location: 'Kantin Sekolah',
    description: 'Menggunakan bahasa kesat terhadap pengawas bertugas ketika pemeriksaan barisan waktu rehat.',
    actionTaken: 'Perjumpaan bersama penjaga dan pemantauan khas',
    demeritAdded: 35,
    reportedBy: 'Cikgu Syafiq bin Abdullah',
    status: 'Baharu',
  },
];
