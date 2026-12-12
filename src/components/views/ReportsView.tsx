import { useMemo, useState } from 'react';
import { Download, Printer, FileText } from 'lucide-react';
import {
  CASE_CATEGORIES,
  formatDateMalay,
  formatMonthMalay,
  type DisciplineCaseRecord,
  type SchoolSettings,
  type StudentRecord,
} from '../../types/discipline';
import { SchoolEmblem } from '../SchoolEmblem';

interface ReportsViewProps {
  students: StudentRecord[];
  cases: DisciplineCaseRecord[];
  settings: SchoolSettings | null;
}

function escapeCsv(val: string | number): string {
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ReportsView({ students, cases, settings }: ReportsViewProps) {
  const [monthFilter, setMonthFilter] = useState<string>('Semua');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const c of cases) {
      set.add(c.incidentMonth);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [cases]);

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (monthFilter !== 'Semua' && c.incidentMonth !== monthFilter) return false;
      if (categoryFilter !== 'Semua' && c.category !== categoryFilter) return false;
      return true;
    });
  }, [cases, monthFilter, categoryFilter]);

  const summary = useMemo(() => {
    const total = filteredCases.length;
    const resolved = filteredCases.filter((c) => c.status === 'Selesai').length;
    const severe = filteredCases.filter((c) => c.severity === 'Berat').length;
    const demeritTotal = filteredCases.reduce((s, c) => s + c.demeritAdded, 0);
    return { total, resolved, severe, demeritTotal };
  }, [filteredCases]);

  const handleDownloadCsv = () => {
    const headers = [
      'No. Kes',
      'Kod Murid',
      'Nama Murid',
      'Kelas',
      'Kategori',
      'Tahap',
      'Tarikh Kejadian',
      'Lokasi',
      'Tindakan',
      'Mata Demerit',
      'Pelapor',
      'Status',
    ];
    const rows = filteredCases.map((c) => [
      escapeCsv(c.caseNumber),
      escapeCsv(c.studentCode),
      escapeCsv(c.studentName),
      escapeCsv(c.className),
      escapeCsv(c.category),
      escapeCsv(c.severity),
      escapeCsv(c.incidentDate),
      escapeCsv(c.location),
      escapeCsv(c.actionTaken),
      escapeCsv(c.demeritAdded),
      escapeCsv(c.reportedBy),
      escapeCsv(c.status),
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-disiplin-${monthFilter === 'Semua' ? 'keseluruhan' : monthFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const schoolName = settings?.schoolName || 'SK Sri Pulai Perdana';
  const schoolCode = settings?.schoolCode || 'JBA1092';
  const academicYear = settings?.academicYear || '2027';
  const principalName = settings?.principalName || 'Guru Besar SK Sri Pulai Perdana';
  const disciplineHeadName = settings?.disciplineHeadName || 'Ketua Guru Disiplin';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Laporan Pengurusan Disiplin
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Jana laporan rasmi sekolah untuk cetakan mesyuarat atau muat turun fail CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Muat Turun CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2544] hover:bg-[#1A365D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Laporan Rasmi
          </button>
        </div>
      </div>

      {/* Report Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4 no-print">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Bulan:</label>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#0F2544]"
          >
            <option value="Semua">Semua Bulan</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthMalay(m)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Kategori:</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#0F2544]"
          >
            <option value="Semua">Semua Kategori</option>
            {CASE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Printable Official Document Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
        {/* Letterhead */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-[#0F2544]">
          <div className="flex items-center gap-4">
            <SchoolEmblem className="w-14 h-14" />
            <div>
              <h3 className="text-lg font-bold text-[#0F2544]">{schoolName}</h3>
              <p className="text-xs text-slate-600">
                Unit Hal Ehwal Murid & Lembaga Disiplin Sekolah · Kod Sekolah: {schoolCode}
              </p>
              <p className="text-xs font-semibold text-slate-800 mt-1">
                LAPORAN REKOD DISIPLIN MURID SESI AKADEMIK {academicYear}
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-slate-500 space-y-0.5">
            <div>
              Tempoh: <span className="font-semibold text-slate-800">{monthFilter === 'Semua' ? 'Keseluruhan Sesi' : formatMonthMalay(monthFilter)}</span>
            </div>
            <div>
              Kategori: <span className="font-semibold text-slate-800">{categoryFilter}</span>
            </div>
            <div>
              Jumlah Murid Berdaftar: <span className="font-mono font-semibold text-slate-800 tabular-nums">{students.length}</span>
            </div>
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-[11px] text-slate-500">Jumlah Kes Dilaporkan</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{summary.total}</p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-[11px] text-slate-500">Kes Selesai</p>
            <p className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">{summary.resolved}</p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-[11px] text-slate-500">Kes Tahap Berat</p>
            <p className="text-xl font-bold text-red-700 tabular-nums mt-0.5">{summary.severe}</p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-[11px] text-slate-500">Jumlah Mata Demerit</p>
            <p className="text-xl font-bold text-[#0F2544] tabular-nums mt-0.5">{summary.demeritTotal}</p>
          </div>
        </div>

        {/* Report Table */}
        {filteredCases.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-600">
              Tiada rekod kes disiplin untuk kriteria laporan yang dipilih.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-300 text-xs font-semibold text-slate-700">
                  <th className="py-2.5 px-3">Bil.</th>
                  <th className="py-2.5 px-3">No. Kes</th>
                  <th className="py-2.5 px-3">Nama Murid & Kelas</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Tarikh</th>
                  <th className="py-2.5 px-3">Tindakan Diambil</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCases.map((c, idx) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      {c.caseNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-slate-900">{c.studentName}</span>
                      <span className="text-xs text-slate-500 block">{c.className}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {c.category} ({c.severity})
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-slate-600">
                      {formatDateMalay(c.incidentDate)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{c.actionTaken}</td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap">
                      {c.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Official Sign-Off Block */}
        <div className="pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs text-slate-700">
          <div>
            <p className="text-slate-500 mb-10">Disediakan oleh:</p>
            <div className="border-t border-slate-300 pt-2 max-w-xs">
              <p className="font-semibold text-slate-900">{disciplineHeadName}</p>
              <p className="text-slate-500">Ketua Guru Disiplin, {schoolName}</p>
            </div>
          </div>
          <div>
            <p className="text-slate-500 mb-10">Disahkan oleh:</p>
            <div className="border-t border-slate-300 pt-2 max-w-xs">
              <p className="font-semibold text-slate-900">{principalName}</p>
              <p className="text-slate-500">Guru Besar, {schoolName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
