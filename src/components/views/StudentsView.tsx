import React, { useMemo, useRef, useState } from 'react';
import type * as XLSX from 'xlsx';
import {
  Search,
  UserPlus,
  Pencil,
  Trash2,
  X,
  Users,
  Upload,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  FileSpreadsheet,
  AlertTriangle,
  Download,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  FORM_LEVELS,
  STUDENT_STATUSES,
  type FormLevel,
  type Gender,
  type StudentRecord,
  type StudentStatus,
} from '../../types/discipline';
import type { CreateStudentInput } from '../../hooks/useDisciplineData';
import {
  downloadExcelTemplate,
  parseExcelSheet,
  readExcelWorkbook,
  type ExcelImportRow,
  type ExcelParseResult,
} from '../../utils/excelStudents';

interface StudentsViewProps {
  students: StudentRecord[];
  seeding: boolean;
  canManage?: boolean;
  onAddStudent: (input: CreateStudentInput) => Promise<void>;
  onUpdateStudent: (id: string, input: CreateStudentInput) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onImportCsv: (rawCsvText?: string) => Promise<number | undefined>;
  onImportExcel: (
    rows: ExcelImportRow[]
  ) => Promise<{ importedCount: number; skippedDuplicates: number } | undefined>;
}

const EMPTY_FORM: CreateStudentInput = {
  studentCode: '',
  fullName: '',
  className: '',
  formLevel: 'Tahun 4',
  gender: 'Lelaki',
  guardianName: 'Penjaga Berdaftar',
  status: 'Aktif',
};

const PAGE_SIZE = 25;

export function StudentsView({
  students,
  seeding,
  canManage = true,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onImportCsv,
  onImportExcel,
}: StudentsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<CreateStudentInput>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [noticeBanner, setNoticeBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Excel Import State
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelWorkbook, setExcelWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelPreview, setExcelPreview] = useState<ExcelParseResult | null>(null);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [excelImporting, setExcelImporting] = useState(false);

  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (yearFilter === 'Semua' || s.formLevel === yearFilter) {
        set.add(s.className);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, yearFilter]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (yearFilter !== 'Semua' && s.formLevel !== yearFilter) return false;
      if (classFilter !== 'Semua' && s.className !== classFilter) return false;
      if (statusFilter !== 'Semua' && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.studentCode} ${s.fullName} ${s.formLevel} ${s.className} ${s.guardianName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, searchQuery, yearFilter, classFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, safePage]);

  const openAddModal = () => {
    const nextNum = String(students.length + 1).padStart(3, '0');
    setEditingId(null);
    setFormState({
      ...EMPTY_FORM,
      studentCode: `M-2027-${nextNum}`,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (student: StudentRecord) => {
    setEditingId(student.id);
    setFormState({
      studentCode: student.studentCode,
      fullName: student.fullName,
      className: student.className,
      formLevel: student.formLevel,
      gender: student.gender,
      guardianName: student.guardianName,
      status: student.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateStudent(editingId, formState);
        setNoticeBanner({
          type: 'success',
          message: `Rekod murid "${formState.fullName}" berjaya dikemas kini.`,
        });
      } else {
        await onAddStudent(formState);
        setNoticeBanner({
          type: 'success',
          message: `Murid baharu "${formState.fullName}" berjaya ditambah.`,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan rekod murid.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setSubmitting(true);
    try {
      await onDeleteStudent(id);
      setConfirmDeleteId(null);
      setNoticeBanner({
        type: 'success',
        message: 'Rekod murid berjaya dipadam daripada pangkalan data.',
      });
    } catch (err) {
      setNoticeBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memadam rekod murid.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const openExcelImportModal = () => {
    setExcelWorkbook(null);
    setExcelFileName('');
    setExcelPreview(null);
    setExcelError(null);
    setExcelModalOpen(true);
  };

  const handleExcelFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelError(null);
    setExcelPreview(null);
    try {
      const wb = await readExcelWorkbook(file);
      setExcelWorkbook(wb);
      setExcelFileName(file.name);
      const firstSheet = wb.SheetNames[0];
      const parsed = parseExcelSheet(wb, file.name, firstSheet, students);
      setExcelPreview(parsed);
    } catch (err) {
      setExcelWorkbook(null);
      setExcelFileName(file.name);
      setExcelPreview(null);
      setExcelError(
        err instanceof Error ? err.message : 'Gagal memproses fail Excel.'
      );
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const handleSwitchExcelSheet = (sheetName: string) => {
    if (!excelWorkbook) return;
    setExcelError(null);
    try {
      const parsed = parseExcelSheet(
        excelWorkbook,
        excelFileName,
        sheetName,
        students
      );
      setExcelPreview(parsed);
    } catch (err) {
      setExcelPreview(null);
      setExcelError(
        err instanceof Error ? err.message : 'Helaian yang dipilih tidak sah.'
      );
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!excelPreview || excelPreview.validNewCount === 0) return;
    setExcelImporting(true);
    setExcelError(null);
    try {
      const result = await onImportExcel(excelPreview.rows);
      const importedCount = result?.importedCount ?? 0;
      const skipped = result?.skippedDuplicates ?? 0;
      setExcelModalOpen(false);
      setPage(1);
      setNoticeBanner({
        type: 'success',
        message: `Import Excel berjaya: ${importedCount} murid baharu daripada fail "${excelPreview.fileName}" telah disimpan ke pangkalan data awan.${
          skipped > 0
            ? ` ${skipped} rekod berganda atau tidak sah telah dihalang secara automatik.`
            : ''
        }`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Import data Excel gagal. Sila cuba semula.';
      setExcelError(msg);
      setNoticeBanner({ type: 'error', message: msg });
    } finally {
      setExcelImporting(false);
    }
  };

  const handleSyncSchoolCsv = async () => {
    setNoticeBanner(null);
    try {
      const count = await onImportCsv();
      setNoticeBanner({
        type: 'success',
        message: `Berjaya menyegerakkan ${count || 0} rekod murid daripada senarai CSV sekolah.`,
      });
      setPage(1);
    } catch (err) {
      setNoticeBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memuatkan senarai murid CSV.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Data Murid
          </h2>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            Senarai murid berpusat mengikut nama, tahun, dan kelas · {students.length} murid berdaftar (disegerakkan untuk semua guru)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
          {canManage && (
            <button
              type="button"
              disabled={seeding || excelImporting}
              onClick={openExcelImportModal}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-white border border-[#0F2544] text-[#0F2544] hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              IMPORT DATA EXCEL (.xlsx)
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#0F2544] hover:bg-[#1A365D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Tambah Murid Baharu
          </button>
        </div>
      </div>

      {noticeBanner && (
        <div
          className={`p-3.5 border rounded-lg flex items-center justify-between gap-3 text-xs ${
            noticeBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {noticeBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            )}
            <span>{noticeBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="hover:opacity-75 cursor-pointer"
            aria-label="Tutup notis"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama murid, ID murid, tahun, atau kelas..."
            className="w-full pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setClassFilter('Semua');
              setPage(1);
            }}
            aria-label="Tapis mengikut tahun"
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F2544]"
          >
            <option value="Semua">Semua Tahun</option>
            {FORM_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Tapis mengikut kelas"
            className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F2544]"
          >
            <option value="Semua">Semua Kelas</option>
            {uniqueClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {['Semua', ...STUDENT_STATUSES].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Student Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-10 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-800">
              Tiada rekod murid ditemui
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Laraskan carian anda, import fail Excel (.xlsx), atau tambah rekod murid baharu.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={openExcelImportModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Import Data Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSyncSchoolCsv()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {seeding ? 'Mengimport...' : 'Muatkan Senarai CSV'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2544] text-white text-xs font-semibold rounded-lg hover:bg-[#1A365D] transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Murid
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {paginatedStudents.map((student, idx) => {
                const rowNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
                return (
                  <div key={student.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                            #{rowNumber}
                          </span>
                          {student.fullName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono tabular-nums">{student.studentCode}</span> ·{' '}
                          {student.formLevel} · <strong className="text-slate-700">{student.className}</strong>
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          student.status === 'Amaran'
                            ? 'text-red-700'
                            : student.status === 'Dipantau'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {student.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-xs text-slate-600 tabular-nums">
                        {student.gender} · Demerit:{' '}
                        <span className="font-mono font-bold text-[#0F2544]">
                          {student.demeritPoints}
                        </span>
                      </div>

                      {canManage &&
                        (confirmDeleteId === student.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleConfirmDelete(student.id)}
                              className="px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700 cursor-pointer min-h-[36px]"
                            >
                              Padam
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs rounded-lg hover:bg-slate-200 cursor-pointer min-h-[36px]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(student)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2544] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer min-h-[36px]"
                              aria-label={`Sunting ${student.fullName}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(student.id)}
                              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                              aria-label={`Padam ${student.fullName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Laptop / Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">Bil.</th>
                    <th className="py-3 px-4 whitespace-nowrap">ID Murid</th>
                    <th className="py-3 px-4">Nama Murid</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tahun</th>
                    <th className="py-3 px-4 whitespace-nowrap">Kelas</th>
                    <th className="py-3 px-4 whitespace-nowrap">Jantina</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Demerit</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    {canManage && (
                      <th className="py-3 px-4 whitespace-nowrap text-right">Tindakan</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedStudents.map((student, idx) => {
                    const rowNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
                    return (
                      <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                          {rowNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                          {student.studentCode}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {student.fullName}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {student.formLevel}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                          {student.className}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {student.gender}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-slate-900">
                          {student.demeritPoints}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              student.status === 'Amaran'
                                ? 'text-red-700'
                                : student.status === 'Dipantau'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {student.status}
                          </span>
                        </td>
                        {canManage && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {confirmDeleteId === student.id ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => void handleConfirmDelete(student.id)}
                                  className="px-2.5 py-1 bg-red-600 text-white text-xs font-medium rounded hover:bg-red-700 cursor-pointer"
                                >
                                  Sahkan Padam
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 bg-slate-100 text-slate-700 text-xs rounded hover:bg-slate-200 cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(student)}
                                  className="p-1.5 text-slate-500 hover:text-[#0F2544] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                  aria-label={`Sunting ${student.fullName}`}
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(student.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                  aria-label={`Padam ${student.fullName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <div className="tabular-nums">
                Memaparkan{' '}
                <span className="font-semibold text-slate-900">
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredStudents.length)}
                </span>{' '}
                daripada{' '}
                <span className="font-semibold text-slate-900">
                  {filteredStudents.length}
                </span>{' '}
                murid
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Sebelum
                </button>
                <span className="font-mono tabular-nums px-2 text-slate-700">
                  Halaman {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  Seterusnya
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Excel (.xlsx) Import Preview Modal */}
      {excelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[#0F2544]" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Import Data Murid daripada Fail Excel (.xlsx)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Kenal pasti lajur Bil., Nama Murid, dan Kelas secara automatik dengan semakan pendua.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExcelModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup tetingkap import Excel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {/* File Picker & Template Download */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Pilih Fail Excel (.xlsx / .xls) daripada Komputer
                  </p>
                  <p className="text-xs text-slate-600">
                    Lajur diperlukan: <strong>Bil.</strong>, <strong>Nama Murid</strong>, dan <strong>Kelas</strong>. Saiz maksimum 5 MB.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    onChange={(e) => void handleExcelFileSelected(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={downloadExcelTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Templat Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2544] hover:bg-[#1A365D] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {excelFileName ? 'Tukar Fail Excel' : 'Pilih Fail Excel'}
                  </button>
                </div>
              </div>

              {excelError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{excelError}</span>
                </div>
              )}

              {excelPreview && (
                <>
                  {/* File Metadata & Sheet Switcher */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-900">
                        Fail: {excelPreview.fileName}
                      </div>
                      <div className="text-slate-600">
                        Lajur dikesan:{' '}
                        {excelPreview.detectedColumns.bil ? 'Bil. (Ya)' : 'Bil. (Auto)'} ·{' '}
                        Nama Murid (Ya) · Kelas (Ya)
                        {excelPreview.detectedColumns.tahun ? ' · Tahun (Ya)' : ''}
                        {excelPreview.detectedColumns.jantina ? ' · Jantina (Ya)' : ''}
                      </div>
                    </div>

                    {excelPreview.sheetNames.length > 1 && (
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="font-semibold text-slate-700">Helaian:</label>
                        <select
                          value={excelPreview.selectedSheet}
                          onChange={(e) => handleSwitchExcelSheet(e.target.value)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {excelPreview.sheetNames.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Import Counts Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="text-xs text-slate-500">Jumlah Rekod dalam Fail</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {excelPreview.totalRows}
                      </p>
                    </div>
                    <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <p className="text-xs text-emerald-800">Jumlah Murid Akan Diimport</p>
                      <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-0.5">
                        {excelPreview.validNewCount}
                      </p>
                    </div>
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg">
                      <p className="text-xs text-amber-800">Rekod Berganda / Tidak Sah</p>
                      <p className="text-2xl font-bold text-amber-700 tabular-nums mt-0.5">
                        {excelPreview.duplicateCount + excelPreview.invalidCount}
                      </p>
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div>
                    <h4 className="text-xs font-semibold text-slate-700 mb-2">
                      Pratonton Senarai Murid Sebelum Import ({excelPreview.rows.length} baris)
                    </h4>
                    <div className="border border-slate-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                          <tr>
                            <th className="py-2.5 px-3">Bil.</th>
                            <th className="py-2.5 px-3">Nama Murid</th>
                            <th className="py-2.5 px-3">Tahun</th>
                            <th className="py-2.5 px-3">Kelas</th>
                            <th className="py-2.5 px-3">Semakan Rekod</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {excelPreview.rows.map((row) => (
                            <tr
                              key={`${row.rowIndex}-${row.studentCode}`}
                              className={
                                row.willImport ? 'bg-white' : 'bg-slate-50/70 text-slate-500'
                              }
                            >
                              <td className="py-2 px-3 font-mono tabular-nums">
                                {row.bilLabel}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-900">
                                {row.fullName}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {row.formLevel}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap font-medium">
                                {row.className}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {row.willImport ? (
                                  <span className="font-semibold text-emerald-700">
                                    Sedia diimport
                                  </span>
                                ) : (
                                  <span className="font-semibold text-amber-700">
                                    {row.validationError || row.duplicateReason}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <p className="text-xs text-slate-500">
                Data disimpan terus ke pangkalan data awan Firestore dengan kawalan akses akaun guru.
              </p>
              <div className="flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setExcelModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={
                    excelImporting ||
                    !excelPreview ||
                    excelPreview.validNewCount === 0
                  }
                  onClick={() => void handleConfirmExcelImport()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {excelImporting
                    ? 'Sedang Mengimport...'
                    : excelPreview
                    ? `Import ${excelPreview.validNewCount} Murid`
                    : 'Import Murid'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden shadow-xl max-h-[90dvh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? 'Sunting Rekod Murid' : 'Tambah Murid Baharu'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Murid
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.studentCodeMax}
                    value={formState.studentCode}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, studentCode: e.target.value }))
                    }
                    placeholder="Contoh: 230101031254"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tahun
                  </label>
                  <select
                    value={formState.formLevel}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        formLevel: e.target.value as FormLevel,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                  >
                    {FORM_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Penuh Murid
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.personNameMax}
                  value={formState.fullName}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  placeholder="Nama penuh murid"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kelas
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.classNameMax}
                    value={formState.className}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, className: e.target.value }))
                    }
                    placeholder="Contoh: 4 DAISY"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jantina
                  </label>
                  <select
                    value={formState.gender}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        gender: e.target.value as Gender,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                  >
                    <option value="Lelaki">Lelaki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Penjaga
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.personNameMax}
                    value={formState.guardianName}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, guardianName: e.target.value }))
                    }
                    placeholder="Penjaga Berdaftar"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status Pemantauan
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        status: e.target.value as StudentStatus,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
                  >
                    {STUDENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingId
                    ? 'Simpan Perubahan'
                    : 'Daftar Murid'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
