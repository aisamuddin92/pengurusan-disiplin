import { useMemo } from 'react';
import {
  Users,
  ShieldAlert,
  FolderKanban,
  CalendarDays,
  ArrowRight,
  Database,
  FilePlus2,
} from 'lucide-react';
import {
  CASE_CATEGORIES,
  formatDateMalay,
  formatMonthMalay,
  type DisciplineCaseRecord,
  type NavSection,
  type SchoolSettings,
  type StudentRecord,
} from '../../types/discipline';
import {
  CategoryBreakdownChart,
  MonthlyCasesChart,
  type CategoryDatum,
  type MonthlyDatum,
} from '../Charts';

interface DashboardViewProps {
  students: StudentRecord[];
  cases: DisciplineCaseRecord[];
  settings: SchoolSettings | null;
  dataLoading: boolean;
  seeding: boolean;
  canManage?: boolean;
  onLoadSample: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  students,
  cases,
  settings,
  dataLoading,
  seeding,
  canManage = true,
  onLoadSample,
  onNavigate,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const totalStudents = students.length;
    const monitoredOrWarned = students.filter(
      (s) => s.status === 'Dipantau' || s.status === 'Amaran'
    ).length;

    const totalCases = cases.length;
    const openCases = cases.filter((c) => c.status !== 'Selesai').length;
    const severeCases = cases.filter((c) => c.severity === 'Berat').length;

    // Category aggregation
    const catMap = new Map<string, number>();
    for (const cat of CASE_CATEGORIES) {
      catMap.set(cat, 0);
    }
    for (const c of cases) {
      catMap.set(c.category, (catMap.get(c.category) || 0) + 1);
    }
    const categoryData: CategoryDatum[] = Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count);

    const topCategory = categoryData[0] || null;

    // Monthly aggregation
    const monthMap = new Map<string, MonthlyDatum>();
    for (const c of cases) {
      const existing = monthMap.get(c.incidentMonth) || {
        month: c.incidentMonth,
        count: 0,
        ringan: 0,
        sederhana: 0,
        berat: 0,
      };
      existing.count += 1;
      if (c.severity === 'Ringan') existing.ringan += 1;
      else if (c.severity === 'Sederhana') existing.sederhana += 1;
      else existing.berat += 1;
      monthMap.set(c.incidentMonth, existing);
    }
    const monthlyData = Array.from(monthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
    const latestMonth = monthlyData[monthlyData.length - 1] || null;

    return {
      totalStudents,
      monitoredOrWarned,
      totalCases,
      openCases,
      severeCases,
      categoryData,
      topCategory,
      monthlyData,
      latestMonth,
    };
  }, [students, cases]);

  const recentCases = cases.slice(0, 6);

  if (dataLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            >
              <div className="h-3 w-24 bg-slate-200 rounded mb-4" />
              <div className="h-7 w-16 bg-slate-200 rounded mb-2" />
              <div className="h-3 w-32 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Ringkasan Pengurusan Disiplin
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Pemantauan berpusat rekod murid, kes salah laku, dan trend bulanan sekolah di semua peranti guru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canManage && !settings?.seededDemo && students.length === 0 && (
            <button
              type="button"
              onClick={() => void onLoadSample()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Memuatkan Data Contoh...' : 'Muatkan Data Contoh Rekaan'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('daftar-kes')}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] bg-[#0F2544] hover:bg-[#1A365D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            Daftar Kes Disiplin
          </button>
        </div>
      </div>

      {/* Empty Onboarding Prompt */}
      {students.length === 0 && cases.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h3 className="text-base font-semibold text-slate-900">
              Pangkalan Data Masih Kosong
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {canManage
                ? 'Anda boleh memuatkan 10 rekod contoh rekaan (5 murid contoh dan 5 kes disiplin contoh) untuk meneroka carta statistik serta jadual, atau mula mendaftarkan rekod murid dan kes disiplin.'
                : 'Belum ada kes disiplin direkodkan. Anda boleh terus mendaftarkan kes disiplin dan maklumat murid baharu akan disimpan secara automatik.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {canManage && (
              <button
                type="button"
                onClick={() => void onLoadSample()}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Memuatkan...' : 'Muatkan Data Contoh'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(canManage ? 'murid' : 'daftar-kes')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              {canManage ? 'Tambah Murid Manual' : 'Daftar Kes Baharu'}
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-xs font-medium text-slate-500">Jumlah Murid</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[#0F2544]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 tabular-nums">
            {stats.totalStudents}
          </div>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {stats.monitoredOrWarned} murid dalam pemantauan / amaran
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-xs font-medium text-slate-500">Jumlah Kes Disiplin</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[#0F2544]">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 tabular-nums">
            {stats.totalCases}
          </div>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {stats.openCases} kes aktif · {stats.severeCases} kategori berat
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-xs font-medium text-slate-500">Kategori Tertinggi</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[#0F2544]">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-bold text-slate-900 truncate">
            {stats.topCategory ? stats.topCategory.category : 'Tiada Rekod'}
          </div>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {stats.topCategory
              ? `${stats.topCategory.count} kes direkodkan`
              : 'Belum ada kes didaftarkan'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-xs font-medium text-slate-500">Kes Bulan Terkini</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[#0F2544]">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 tabular-nums">
            {stats.latestMonth ? stats.latestMonth.count : 0}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {stats.latestMonth
              ? `Bulan ${formatMonthMalay(stats.latestMonth.month)}`
              : 'Tiada rekod bulanan'}
          </p>
        </div>
      </section>

      {/* Statistical Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Kes Mengikut Bulan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Carta statistik jumlah kes disiplin yang dilaporkan setiap bulan
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => onNavigate('analisis')}
                className="text-xs font-semibold text-[#0F2544] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Analisis Penuh
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <MonthlyCasesChart data={stats.monthlyData} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-900">
              Kes Mengikut Kategori
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Taburan jenis salah laku murid yang direkodkan
            </p>
          </div>
          <CategoryBreakdownChart
            data={stats.categoryData}
            total={stats.totalCases}
          />
        </div>
      </section>

      {/* Recent Discipline Records Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Rekod Disiplin Terkini
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Senarai kes terbaharu yang didaftarkan dalam sistem
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('daftar-kes')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Daftar Kes
            </button>
            <button
              type="button"
              onClick={() => onNavigate('senarai-rekod')}
              className="text-xs font-semibold text-[#0F2544] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Lihat Semua
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recentCases.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tiada rekod kes disiplin terkini untuk dipaparkan.
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {recentCases.map((item) => (
                <div key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {item.studentName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.className} ·{' '}
                        <span className="font-mono tabular-nums">{item.caseNumber}</span>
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
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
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
                </div>
              ))}
            </div>

            {/* Laptop / Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">No. Kes</th>
                    <th className="py-3 px-4">Nama Murid</th>
                    <th className="py-3 px-4 whitespace-nowrap">Kelas</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tahap</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tarikh</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentCases.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {item.caseNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {item.studentName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {item.className}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {item.category}
                      </td>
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
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
