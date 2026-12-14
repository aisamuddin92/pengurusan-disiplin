import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CASE_CATEGORIES,
  CASE_SEVERITIES,
  CASE_STATUSES,
  FORM_LEVELS,
  formatDateMalay,
  generateCaseNumber,
  type CaseCategory,
  type CaseSeverity,
  type CaseStatus,
  type DisciplineCaseRecord,
  type FormLevel,
  type Gender,
  type NavSection,
  type StudentRecord,
} from '../../types/discipline';
import type { CreateCaseInput, RegisterCaseResult } from '../../hooks/useDisciplineData';

interface RegisterCaseViewProps {
  students: StudentRecord[];
  cases: DisciplineCaseRecord[];
  dataLoading?: boolean;
  defaultReporter: string;
  reporterEmail?: string;
  onRegisterCase: (input: CreateCaseInput) => Promise<RegisterCaseResult | undefined>;
  onNavigate: (section: NavSection) => void;
}

const DEFAULT_DEMERIT_BY_SEVERITY: Record<CaseSeverity, number> = {
  Ringan: 5,
  Sederhana: 15,
  Berat: 30,
};

interface SavedBannerInfo {
  caseNumber: string;
  studentName: string;
  className: string;
  incidentDate: string;
  status: CaseStatus;
  autoCreatedStudent: boolean;
}

function formatSaveErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) {
    return 'Gagal menyimpan rekod ke pangkalan data awan. Sila cuba semula.';
  }
  const msg = err.message.trim();
  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        return 'Rekod TIDAK disimpan: Akses pangkalan data awan ditolak. Sila log masuk semula menggunakan kata laluan peranan sekolah anda.';
      }
      if (parsed.error?.toLowerCase().includes('offline')) {
        return 'Rekod TIDAK disimpan: Tiada sambungan ke pangkalan data awan. Sila semak sambungan internet anda.';
      }
    } catch {
      // fall through
    }
    return 'Rekod TIDAK disimpan ke pangkalan data awan. Sila semak sambungan internet atau sesi log masuk anda.';
  }
  return msg;
}

export function RegisterCaseView({
  students,
  cases,
  dataLoading = false,
  defaultReporter,
  reporterEmail,
  onRegisterCase,
  onNavigate,
}: RegisterCaseViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const initialReporter = (() => {
    try {
      const saved = localStorage.getItem('edisiplin_reporter_name')?.trim();
      if (saved && saved.length >= 2) {
        return saved.slice(0, BLUEPRINT_LIMITS.personNameMax);
      }
    } catch {
      // ignore storage unavailability
    }
    const cleanDefault = defaultReporter.trim();
    if (
      cleanDefault &&
      cleanDefault !== 'Guru Pelapor' &&
      cleanDefault !== 'Guru Biasa' &&
      cleanDefault !== 'Guru Disiplin' &&
      cleanDefault !== 'Guru Disiplin / Admin'
    ) {
      return cleanDefault.slice(0, BLUEPRINT_LIMITS.personNameMax);
    }
    return '';
  })();

  const [studentEntryMode, setStudentEntryMode] = useState<'existing' | 'new'>('existing');
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('Semua');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('Semua');
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [studentDocId, setStudentDocId] = useState<string>(students[0]?.id || '');

  // New student fields (auto-saved into students collection on submit)
  const [newStudentName, setNewStudentName] = useState<string>('');
  const [newStudentYear, setNewStudentYear] = useState<FormLevel>('Tahun 4');
  const [newStudentClass, setNewStudentClass] = useState<string>('');
  const [newStudentGender, setNewStudentGender] = useState<Gender>('Lelaki');
  const [newStudentCode, setNewStudentCode] = useState<string>('');

  const [incidentDate, setIncidentDate] = useState<string>(todayStr);
  const [category, setCategory] = useState<CaseCategory>('Salah laku ringan');
  const [severity, setSeverity] = useState<CaseSeverity>('Ringan');
  const [demeritAdded, setDemeritAdded] = useState<number>(5);
  const [location, setLocation] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [actionTaken, setActionTaken] = useState<string>('');
  const [reportedBy, setReportedBy] = useState<string>(initialReporter);
  const [status, setStatus] = useState<CaseStatus>('Baharu');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingCaseNumber, setPendingCaseNumber] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<SavedBannerInfo | null>(null);

  const effectiveMode: 'existing' | 'new' =
    students.length === 0 ? 'new' : studentEntryMode;

  const availableYears = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lvl of FORM_LEVELS) {
      counts.set(lvl, 0);
    }
    for (const s of students) {
      counts.set(s.formLevel, (counts.get(s.formLevel) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([year, count]) => ({ year, count }));
  }, [students]);

  const allSchoolClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) set.add(s.className);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (selectedYearFilter !== 'Semua' && s.formLevel !== selectedYearFilter) {
        continue;
      }
      set.add(s.className);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, selectedYearFilter]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedYearFilter !== 'Semua' && s.formLevel !== selectedYearFilter) {
        return false;
      }
      if (selectedClassFilter !== 'Semua' && s.className !== selectedClassFilter) {
        return false;
      }
      if (q) {
        const hay = `${s.fullName} ${s.studentCode} ${s.className} ${s.formLevel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, selectedYearFilter, selectedClassFilter, studentSearch]);

  const effectiveStudentId = filteredStudents.some((s) => s.id === studentDocId)
    ? studentDocId
    : filteredStudents[0]?.id || '';

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === effectiveStudentId) || null,
    [students, effectiveStudentId]
  );

  const existingCaseNumbers = useMemo(
    () => new Set(cases.map((c) => c.caseNumber)),
    [cases]
  );

  const handleCategoryChange = (nextCategory: CaseCategory) => {
    setCategory(nextCategory);
    if (nextCategory === 'Salah laku ringan') {
      setSeverity('Ringan');
      setDemeritAdded(DEFAULT_DEMERIT_BY_SEVERITY.Ringan);
    } else if (nextCategory === 'Salah laku sederhana') {
      setSeverity('Sederhana');
      setDemeritAdded(DEFAULT_DEMERIT_BY_SEVERITY.Sederhana);
    } else if (nextCategory === 'Salah laku berat') {
      setSeverity('Berat');
      setDemeritAdded(DEFAULT_DEMERIT_BY_SEVERITY.Berat);
    }
  };

  const handleSeverityChange = (nextSeverity: CaseSeverity) => {
    setSeverity(nextSeverity);
    setDemeritAdded(DEFAULT_DEMERIT_BY_SEVERITY[nextSeverity]);
  };

  const handleReset = () => {
    setStudentEntryMode('existing');
    setSelectedYearFilter('Semua');
    setSelectedClassFilter('Semua');
    setStudentSearch('');
    setStudentDocId(students[0]?.id || '');
    setNewStudentName('');
    setNewStudentYear('Tahun 4');
    setNewStudentClass('');
    setNewStudentGender('Lelaki');
    setNewStudentCode('');
    setIncidentDate(todayStr);
    setCategory('Salah laku ringan');
    setSeverity('Ringan');
    setDemeritAdded(DEFAULT_DEMERIT_BY_SEVERITY.Ringan);
    setLocation('');
    setDescription('');
    setActionTaken('');
    setStatus('Baharu');
    setErrorMsg(null);
    setSavedBanner(null);
    setConfirmOpen(false);
    setPendingCaseNumber('');
  };

  const handleRequestConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedBanner(null);

    if (effectiveMode === 'existing') {
      if (!selectedStudent) {
        setErrorMsg('Sila pilih murid daripada senarai atau tukar ke mod "Murid Baharu".');
        return;
      }
    } else {
      if (newStudentName.trim().length < 2 || newStudentClass.trim().length < 2) {
        setErrorMsg('Sila masukkan nama penuh dan kelas murid baharu (minimum 2 aksara).');
        return;
      }
    }

    if (!BLUEPRINT_LIMITS.datePattern.test(incidentDate.trim())) {
      setErrorMsg('Sila pilih tarikh kejadian yang sah.');
      return;
    }
    if (location.trim().length < 2) {
      setErrorMsg('Sila nyatakan lokasi kejadian (minimum 2 aksara).');
      return;
    }
    if (description.trim().length < 5) {
      setErrorMsg('Sila nyatakan keterangan kejadian dengan jelas (minimum 5 aksara).');
      return;
    }
    if (actionTaken.trim().length < 2) {
      setErrorMsg('Sila nyatakan tindakan yang diambil (minimum 2 aksara).');
      return;
    }
    if (reportedBy.trim().length < 2) {
      setErrorMsg('Sila masukkan nama guru pelapor (minimum 2 aksara).');
      return;
    }

    const generated = generateCaseNumber(incidentDate, existingCaseNumbers);
    setPendingCaseNumber(generated);
    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (effectiveMode === 'existing' && !selectedStudent) return;
    const cleanReporter = reportedBy.trim().slice(0, BLUEPRINT_LIMITS.personNameMax);
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload: CreateCaseInput =
        effectiveMode === 'existing' && selectedStudent
          ? {
              caseNumber: pendingCaseNumber,
              studentDocId: selectedStudent.id,
              category,
              severity,
              incidentDate,
              location,
              description,
              actionTaken,
              demeritAdded,
              reportedBy: cleanReporter,
              status,
            }
          : {
              caseNumber: pendingCaseNumber,
              newStudent: {
                studentCode: newStudentCode.trim() || undefined,
                fullName: newStudentName.trim(),
                className: newStudentClass.trim().toUpperCase(),
                formLevel: newStudentYear,
                gender: newStudentGender,
              },
              category,
              severity,
              incidentDate,
              location,
              description,
              actionTaken,
              demeritAdded,
              reportedBy: cleanReporter,
              status,
            };

      const saved = await onRegisterCase(payload);

      if (!saved?.caseNumber) {
        throw new Error(
          'Tiada pengesahan penyimpanan diterima daripada pangkalan data awan.'
        );
      }

      try {
        localStorage.setItem('edisiplin_reporter_name', cleanReporter);
      } catch {
        // ignore storage unavailability
      }

      setSavedBanner({
        caseNumber: saved.caseNumber,
        studentName: saved.studentName,
        className: saved.className,
        incidentDate,
        status,
        autoCreatedStudent: saved.autoCreatedStudent,
      });
      setConfirmOpen(false);
      setPendingCaseNumber('');
      setNewStudentName('');
      setNewStudentClass('');
      setNewStudentCode('');
      setStudentEntryMode('existing');
      setLocation('');
      setDescription('');
      setActionTaken('');
      setStatus('Baharu');
    } catch (err) {
      setConfirmOpen(false);
      setErrorMsg(formatSaveErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmStudentDisplayName =
    effectiveMode === 'existing' && selectedStudent
      ? selectedStudent.fullName
      : newStudentName.trim();
  const confirmStudentDisplayClass =
    effectiveMode === 'existing' && selectedStudent
      ? `${selectedStudent.className} (${selectedStudent.formLevel})`
      : `${newStudentClass.trim().toUpperCase()} (${newStudentYear})`;

  const canSubmit =
    effectiveMode === 'existing'
      ? Boolean(selectedStudent)
      : newStudentName.trim().length >= 2 && newStudentClass.trim().length >= 2;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
          Daftar Kes Disiplin
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Rekod kesalahan murid melalui telefon atau laptop. Maklumat murid dan kes akan disimpan secara automatik ke awan untuk dilihat oleh semua guru lain.
        </p>
      </div>

      {dataLoading && students.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4 animate-pulse">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded-lg" />
          <div className="h-10 w-full bg-slate-100 rounded-lg" />
          <div className="h-24 w-full bg-slate-100 rounded-lg" />
        </div>
      ) : (
        <form
          onSubmit={handleRequestConfirmation}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6"
        >
          {savedBanner && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-emerald-900">
                    Rekod Kes &amp; Maklumat Murid Disimpan Secara Automatik
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                    No. Rujukan:{' '}
                    <span className="font-mono font-semibold">
                      {savedBanner.caseNumber}
                    </span>{' '}
                    · {savedBanner.studentName} ({savedBanner.className}) · Status:{' '}
                    {savedBanner.status}
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-1">
                    {savedBanner.autoCreatedStudent
                      ? 'Maklumat murid baharu telah didaftarkan secara automatik ke Data Murid dan kini boleh dilihat oleh semua guru di peranti masing-masing.'
                      : 'Mata demerit dan status murid telah dikemas kini secara automatik untuk paparan semua guru di telefon & laptop.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('senarai-rekod')}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
              >
                Lihat Senarai Rekod
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Row 1: Incident Date & Auto Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="incident-date"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tarikh Kejadian <span className="text-red-600">*</span>
              </label>
              <input
                id="incident-date"
                type="date"
                required
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nombor Rujukan Kes (Dijana Automatik)
              </label>
              <div className="w-full px-3.5 py-2.5 text-sm font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg min-h-[44px] flex items-center justify-between">
                <span>KES-{incidentDate.slice(0, 4) || '2027'}-AUTO</span>
                <span className="text-[11px] font-sans text-slate-500">
                  Dijana unik sebelum simpan
                </span>
              </div>
            </div>
          </div>

          {/* Row 2: Student Selection OR Auto-Create New Student */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F2544]">
                Maklumat Murid ({students.length} Murid Berdaftar)
              </h3>

              {students.length > 0 && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setStudentEntryMode('existing')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                      effectiveMode === 'existing'
                        ? 'bg-white text-[#0F2544] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Murid Berdaftar
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentEntryMode('new')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                      effectiveMode === 'new'
                        ? 'bg-white text-[#0F2544] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Murid Baharu
                  </button>
                </div>
              )}
            </div>

            {effectiveMode === 'existing' ? (
              <>
                <div className="relative w-full sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="student-search"
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Carian pantas nama / ID murid..."
                    aria-label="Carian pantas nama atau ID murid"
                    className="w-full pl-8 pr-3 py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[40px]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-3">
                    <label
                      htmlFor="year-filter"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Tahun <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="year-filter"
                      value={selectedYearFilter}
                      onChange={(e) => {
                        setSelectedYearFilter(e.target.value);
                        setSelectedClassFilter('Semua');
                        setStudentDocId('');
                      }}
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                    >
                      <option value="Semua">Semua Tahun ({students.length})</option>
                      {availableYears.map(({ year, count }) => (
                        <option key={year} value={year}>
                          {year} ({count})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <label
                      htmlFor="class-filter"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kelas <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="class-filter"
                      value={selectedClassFilter}
                      onChange={(e) => {
                        setSelectedClassFilter(e.target.value);
                        setStudentDocId('');
                      }}
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                    >
                      <option value="Semua">
                        Semua Kelas ({uniqueClasses.length} kelas)
                      </option>
                      {uniqueClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-5">
                    <label
                      htmlFor="student-select"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Murid <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="student-select"
                      required
                      value={effectiveStudentId}
                      onChange={(e) => setStudentDocId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                    >
                      {filteredStudents.length === 0 ? (
                        <option value="">Tiada murid ditemui dalam pilihan ini</option>
                      ) : (
                        filteredStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.className})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {selectedStudent && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-slate-700">
                      Murid Dipilih:{' '}
                      <span className="font-semibold text-slate-900">
                        {selectedStudent.fullName}
                      </span>{' '}
                      · Tahun:{' '}
                      <span className="font-semibold text-[#0F2544]">
                        {selectedStudent.formLevel}
                      </span>{' '}
                      · Kelas:{' '}
                      <span className="font-semibold text-[#0F2544]">
                        {selectedStudent.className}
                      </span>
                    </div>
                    <div className="text-slate-700 tabular-nums">
                      ID:{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {selectedStudent.studentCode}
                      </span>{' '}
                      · Demerit Semasa:{' '}
                      <span className="font-mono font-semibold text-[#0F2544]">
                        {selectedStudent.demeritPoints}
                      </span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Masukkan maklumat murid yang tiada dalam senarai. Selepas anda menyimpan kes ini, profil murid akan <strong>disimpan secara automatik</strong> ke dalam Data Murid untuk rujukan semua guru lain.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="new-student-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Penuh Murid <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="new-student-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={BLUEPRINT_LIMITS.personNameMax}
                      value={newStudentName}
                      onChange={(e) => setNewStudentName(e.target.value)}
                      placeholder="Contoh: MUHAMMAD AMIRUL BIN RAZAK"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="new-student-class"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kelas <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="new-student-class"
                      type="text"
                      required
                      list="school-classes-datalist"
                      minLength={2}
                      maxLength={BLUEPRINT_LIMITS.classNameMax}
                      value={newStudentClass}
                      onChange={(e) => setNewStudentClass(e.target.value)}
                      placeholder="Contoh: 4 DAISY"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                    />
                    <datalist id="school-classes-datalist">
                      {allSchoolClasses.map((cls) => (
                        <option key={cls} value={cls} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="new-student-year"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Tahun <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="new-student-year"
                      value={newStudentYear}
                      onChange={(e) => setNewStudentYear(e.target.value as FormLevel)}
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
                    >
                      {FORM_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="new-student-gender"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Jantina <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="new-student-gender"
                      value={newStudentGender}
                      onChange={(e) => setNewStudentGender(e.target.value as Gender)}
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
                    >
                      <option value="Lelaki">Lelaki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="new-student-code"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      ID / No. KP Murid (Pilihan)
                    </label>
                    <input
                      id="new-student-code"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.studentCodeMax}
                      value={newStudentCode}
                      onChange={(e) => setNewStudentCode(e.target.value)}
                      placeholder="Dijana automatik jika kosong"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Row 3: Category, Severity, Demerit */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label
                htmlFor="case-category"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Kategori Kesalahan <span className="text-red-600">*</span>
              </label>
              <select
                id="case-category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as CaseCategory)}
                className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
              >
                {CASE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="case-severity"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tahap Keseriusan
              </label>
              <select
                id="case-severity"
                value={severity}
                onChange={(e) => handleSeverityChange(e.target.value as CaseSeverity)}
                className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
              >
                {CASE_SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="case-demerit"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Mata Demerit Ditambah
              </label>
              <input
                id="case-demerit"
                type="number"
                min={0}
                max={100}
                required
                value={demeritAdded}
                onChange={(e) => setDemeritAdded(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
              />
            </div>
          </div>

          {/* Row 4: Description */}
          <div>
            <label
              htmlFor="case-description"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Keterangan Kejadian <span className="text-red-600">*</span>
            </label>
            <textarea
              id="case-description"
              required
              rows={3}
              minLength={5}
              maxLength={BLUEPRINT_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nyatakan kronologi ringkas kejadian salah laku yang berlaku..."
              className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544]"
            />
          </div>

          {/* Row 5: Location & Action Taken */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="case-location"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Lokasi Kejadian <span className="text-red-600">*</span>
              </label>
              <input
                id="case-location"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.locationMax}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Contoh: Kantin Sekolah / Kelas 4 Daisy / Dataran Perhimpunan"
                className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
              />
            </div>

            <div>
              <label
                htmlFor="case-action"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tindakan yang Diambil <span className="text-red-600">*</span>
              </label>
              <input
                id="case-action"
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.actionTakenMax}
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="Contoh: Amaran lisan, sesi bimbingan & makluman penjaga"
                className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
              />
            </div>
          </div>

          {/* Row 6: Reporter (Logged-in Teacher) & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="case-reporter"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Guru Pelapor <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-[#0F2544] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="case-reporter"
                  type="text"
                  required
                  minLength={2}
                  maxLength={BLUEPRINT_LIMITS.personNameMax}
                  value={reportedBy}
                  onChange={(e) => setReportedBy(e.target.value)}
                  placeholder="Contoh: Cikgu Ahmad / Pn. Siti"
                  className="w-full pl-9 pr-3.5 py-2.5 text-base sm:text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                />
              </div>
              {reporterEmail && !reporterEmail.endsWith('@skspp.edu.my') && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Akaun aktif: {reporterEmail}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="case-status"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Status Tindakan <span className="text-red-600">*</span>
              </label>
              <select
                id="case-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as CaseStatus)}
                className="w-full px-3.5 py-2.5 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544] min-h-[44px]"
              >
                {CASE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Actions: RESET & SIMPAN REKOD */}
          <div className="pt-5 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleReset}
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              RESET
            </button>

            <button
              type="submit"
              disabled={submitting || !canSubmit}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer min-h-[44px]"
            >
              <FilePlus2 className="w-4 h-4" />
              SIMPAN REKOD
            </button>
          </div>
        </form>
      )}

      {/* Confirmation Modal Before Saving */}
      {confirmOpen && canSubmit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-save-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden shadow-xl max-h-[90dvh] flex flex-col">
            <div className="px-6 py-4 bg-[#0F2544] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-white shrink-0" />
                <div>
                  <h3 id="confirm-save-title" className="text-base font-semibold">
                    Pengesahan Sebelum Simpan Rekod
                  </h3>
                  <p className="text-xs text-slate-200">
                    Maklumat murid &amp; kes akan disimpan secara automatik untuk semua guru.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="p-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Tutup pengesahan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs sm:text-sm">
              <div className="bg-slate-50 border border-slate-200 rounded-lg divide-y divide-slate-200">
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">No. Rujukan Kes</span>
                  <span className="font-mono font-bold text-[#0F2544] tabular-nums">
                    {pendingCaseNumber}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Tarikh Kejadian</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatDateMalay(incidentDate)}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Nama Murid</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {confirmStudentDisplayName}
                    {effectiveMode === 'new' && (
                      <span className="block text-[11px] font-medium text-emerald-700">
                        Murid baharu (simpan automatik)
                      </span>
                    )}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Kelas</span>
                  <span className="font-semibold text-slate-900">
                    {confirmStudentDisplayClass}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Kategori Kesalahan</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {category} ({severity} · +{demeritAdded} demerit)
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Lokasi Kejadian</span>
                  <span className="font-medium text-slate-900 text-right">
                    {location.trim()}
                  </span>
                </div>
                <div className="px-4 py-2.5 space-y-1">
                  <span className="text-slate-500 block">Keterangan Kejadian</span>
                  <p className="text-slate-800 leading-relaxed">{description.trim()}</p>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Tindakan Diambil</span>
                  <span className="font-medium text-slate-900 text-right">
                    {actionTaken.trim()}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Guru Pelapor</span>
                  <span className="font-medium text-slate-900 text-right">
                    {reportedBy.trim()}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Status Tindakan</span>
                  <span className="font-semibold text-[#0F2544]">{status}</span>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer min-h-[44px]"
              >
                Semak Semula
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmSave()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 rounded-lg cursor-pointer min-h-[44px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Menyimpan ke Awan...' : 'Sahkan & Simpan Rekod'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
