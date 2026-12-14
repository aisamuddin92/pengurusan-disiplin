import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Eye,
  FilePlus2,
  Lock,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CASE_SEVERITIES,
  CASE_STATUSES,
  formatDateMalay,
  type CaseStatus,
  type DisciplineCaseRecord,
  type NavSection,
  type StudentRecord,
} from '../../types/discipline';

interface CaseListViewProps {
  cases: DisciplineCaseRecord[];
  students: StudentRecord[];
  isAdmin: boolean;
  canManage: boolean;
  onUpdateCaseStatus: (
    record: DisciplineCaseRecord,
    newStatus: CaseStatus,
    actionTaken: string
  ) => Promise<void>;
  onDeleteCase: (record: DisciplineCaseRecord) => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

function formatCloudErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        return 'Operasi gagal: Keizinan pangkalan data awan ditolak atau kes berstatus Selesai telah dikunci.';
      }
      if (parsed.error?.toLowerCase().includes('offline')) {
        return 'Operasi gagal: Tiada sambungan ke pangkalan data awan.';
      }
    } catch {
      // fall through
    }
    return fallback;
  }
  return msg;
}

export function CaseListView({
  cases,
  students,
  isAdmin,
  canManage,
  onUpdateCaseStatus,
  onDeleteCase,
  onNavigate,
}: CaseListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [severityFilter, setSeverityFilter] = useState<string>('Semua');

  const [selectedCase, setSelectedCase] = useState<DisciplineCaseRecord | null>(null);
  const [editStatus, setEditStatus] = useState<CaseStatus>('Baharu');
  const [editAction, setEditAction] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [updateBanner, setUpdateBanner] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const c of cases) set.add(c.className);
    for (const s of students) set.add(s.className);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cases, students]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    classFilter !== 'Semua' ||
    dateFilter !== '' ||
    statusFilter !== 'Semua' ||
    severityFilter !== 'Semua';

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases.filter((c) => {
      if (classFilter !== 'Semua' && c.className !== classFilter) return false;
      if (dateFilter && c.incidentDate !== dateFilter) return false;
      if (statusFilter !== 'Semua' && c.status !== statusFilter) return false;
      if (severityFilter !== 'Semua' && c.severity !== severityFilter) return false;
      if (q) {
        const hay = `${c.caseNumber} ${c.studentName} ${c.studentCode} ${c.className} ${c.category} ${c.location} ${c.reportedBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, searchQuery, classFilter, dateFilter, statusFilter, severityFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setClassFilter('Semua');
    setDateFilter('');
    setStatusFilter('Semua');
    setSeverityFilter('Semua');
  };

  const openDetailModal = (record: DisciplineCaseRecord) => {
    setSelectedCase(record);
    setEditStatus(record.status);
    setEditAction(record.actionTaken);
    setModalError(null);
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setModalError(null);
    setUpdateBanner(null);
    setSaving(true);
    try {
      await onUpdateCaseStatus(selectedCase, editStatus, editAction);
      setUpdateBanner(
        `Status tindakan bagi kes ${selectedCase.caseNumber} (${selectedCase.studentName}) telah dikemas kini kepada "${editStatus}".`
      );
      setSelectedCase(null);
    } catch (err) {
      setModalError(
        formatCloudErrorMessage(err, 'Gagal mengemas kini status kes dalam pangkalan data awan.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: DisciplineCaseRecord) => {
    setSaving(true);
    setUpdateBanner(null);
    try {
      await onDeleteCase(record);
      setConfirmDeleteId(null);
      if (selectedCase?.id === record.id) {
        setSelectedCase(null);
      }
      setUpdateBanner(`Rekod kes ${record.caseNumber} telah dipadamkan.`);
    } finally {
      setSaving(false);
    }
  };

  const isLockedForEdit = !canManage || (selectedCase?.status === 'Selesai' && !isAdmin);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Senarai Rekod Disiplin
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {canManage
              ? 'Cari rekod mengikut nama murid, kelas, atau tarikh serta kemas kini status tindakan.'
              : 'Cari dan lihat rekod kes disiplin mengikut nama murid, kelas, atau tarikh kejadian.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('daftar-kes')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2544] hover:bg-[#1A365D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <FilePlus2 className="w-4 h-4" />
          Daftar Kes Baharu
        </button>
      </div>

      {updateBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{updateBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setUpdateBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar (Nama Murid, Kelas, Tarikh, Tahap, Status) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama murid, no. rujukan kes, atau lokasi..."
                aria-label="Cari rekod mengikut nama murid atau no. kes"
                className="w-full pl-9 pr-3 py-2 text-base sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[42px]"
              />
          </div>

          <div className="md:col-span-3">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Tapis mengikut kelas"
              className="w-full px-3 py-2 text-xs sm:text-sm font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F2544] min-h-[42px]"
            >
              <option value="Semua">Semua Kelas</option>
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Tapis mengikut tarikh kejadian"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F2544] min-h-[42px]"
            />
          </div>

          <div className="md:col-span-1 flex items-center justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                title="Set semula semua penapis"
                className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer min-h-[42px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="md:hidden">Set Semula Penapis</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              aria-label="Tapis mengikut tahap keseriusan"
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F2544]"
            >
              <option value="Semua">Semua Tahap</option>
              {CASE_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  Tahap {sev}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['Semua', ...CASE_STATUSES].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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

          <span className="text-xs text-slate-500 tabular-nums">
            Memaparkan {filteredCases.length} daripada {cases.length} rekod
          </span>
        </div>
      </div>

      {/* Cases Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredCases.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-800">
              Tiada rekod kes sepadan ditemui
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Laraskan carian nama murid, kelas, atau tarikh kejadian, atau daftarkan kes baharu.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Set Semula Penapis
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('daftar-kes')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2544] text-white text-xs font-semibold rounded-lg hover:bg-[#1A365D] transition-colors cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Daftar Kes Baharu
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredCases.map((item) => (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {item.studentName}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{item.caseNumber}</span> ·{' '}
                        {item.className}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        item.status === 'Selesai'
                          ? 'text-emerald-700'
                          : item.status === 'Baharu'
                          ? 'text-red-700'
                          : 'text-[#0F2544]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      {item.category} ·{' '}
                      <strong
                        className={
                          item.severity === 'Berat'
                            ? 'text-red-700'
                            : item.severity === 'Sederhana'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }
                      >
                        {item.severity}
                      </strong>
                    </span>
                    <span className="tabular-nums text-slate-500">
                      {formatDateMalay(item.incidentDate)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{item.actionTaken}</p>
                  <p className="text-[11px] text-slate-500">
                    Dilaporkan oleh: <span className="font-medium text-slate-700">{item.reportedBy}</span>
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(item)}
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
                      <>
                        <button
                          type="button"
                          onClick={() => openDetailModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F2544] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer min-h-[36px]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {canManage ? 'Kemas Kini' : 'Lihat Rekod'}
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                            aria-label={`Padam ${item.caseNumber}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Laptop / Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">No. Rujukan</th>
                    <th className="py-3 px-4">Murid & Kelas</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tahap</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tarikh</th>
                    <th className="py-3 px-4">Tindakan</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Urus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredCases.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {item.caseNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{item.studentName}</div>
                        <div className="text-xs text-slate-500">
                          {item.studentCode} · {item.className}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{item.category}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            item.severity === 'Berat'
                              ? 'text-red-700'
                              : item.severity === 'Sederhana'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {item.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateMalay(item.incidentDate)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-[200px]">
                        <div className="truncate">{item.actionTaken}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Pelapor: {item.reportedBy}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            item.status === 'Selesai'
                              ? 'text-emerald-700'
                              : item.status === 'Baharu'
                              ? 'text-red-700'
                              : 'text-[#0F2544]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDelete(item)}
                              className="px-2.5 py-1 bg-red-600 text-white text-xs font-medium rounded hover:bg-red-700 cursor-pointer"
                            >
                              Padam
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
                              onClick={() => openDetailModal(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2544] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              aria-label={`Lihat butiran ${item.caseNumber}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">
                                {canManage ? 'Kemas Kini' : 'Lihat Rekod'}
                              </span>
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                aria-label={`Padam ${item.caseNumber}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Case Detail & Update Modal */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full overflow-hidden shadow-xl max-h-[90dvh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Butiran Kes · {selectedCase.caseNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedCase.studentName} ({selectedCase.className})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup butiran kes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
                <div>
                  <span className="text-slate-500 block">Kategori</span>
                  <span className="font-semibold text-slate-900">{selectedCase.category}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Tahap</span>
                  <span className="font-semibold text-slate-900">{selectedCase.severity}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Tarikh</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatDateMalay(selectedCase.incidentDate)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Mata Demerit</span>
                  <span className="font-semibold font-mono text-slate-900 tabular-nums">
                    +{selectedCase.demeritAdded}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <div className="text-xs text-slate-500">
                  Lokasi: <span className="font-medium text-slate-800">{selectedCase.location}</span> · Pelapor:{' '}
                  <span className="font-medium text-slate-800">{selectedCase.reportedBy}</span>
                </div>
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg text-slate-700 leading-relaxed text-xs sm:text-sm">
                  {selectedCase.description}
                </div>
              </div>

              {!canManage ? (
                <div className="p-3 bg-slate-100 border border-slate-200 rounded-lg flex items-center gap-2 text-xs text-slate-700">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>
                    Mod Paparan Sahaja (<strong>Guru Biasa</strong>): Hanya Admin dan Guru Disiplin dibenarkan mengemas kini status atau memadam rekod.
                  </span>
                </div>
              ) : (
                isLockedForEdit && (
                  <div className="p-3 bg-slate-100 border border-slate-200 rounded-lg flex items-center gap-2 text-xs text-slate-700">
                    <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      Kes berstatus <strong>Selesai</strong> telah dikunci untuk memelihara integriti rekod audit.
                    </span>
                  </div>
                )
              )}

              <form onSubmit={(e) => void handleSaveStatus(e)} className="space-y-4 pt-2 border-t border-slate-200">
                {modalError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                    {modalError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Status Tindakan Kes
                  </label>
                  <select
                    disabled={isLockedForEdit}
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as CaseStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:border-[#0F2544] min-h-[42px]"
                  >
                    {CASE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tindakan Diambil / Catatan Susulan
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isLockedForEdit}
                    maxLength={BLUEPRINT_LIMITS.actionTakenMax}
                    value={editAction}
                    onChange={(e) => setEditAction(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:border-[#0F2544] min-h-[42px]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCase(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer min-h-[40px]"
                  >
                    Tutup
                  </button>
                  {!isLockedForEdit && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 rounded-lg cursor-pointer min-h-[40px]"
                    >
                      {saving ? 'Menyimpan...' : 'Kemas Kini Status'}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
