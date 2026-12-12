import { useMemo, useState } from 'react';
import {
  CASE_CATEGORIES,
  FORM_LEVELS,
  type DisciplineCaseRecord,
  type StudentRecord,
} from '../../types/discipline';
import {
  CategoryBreakdownChart,
  MonthlyCasesChart,
  SeverityDistributionChart,
  type CategoryDatum,
  type MonthlyDatum,
} from '../Charts';

interface AnalyticsViewProps {
  students: StudentRecord[];
  cases: DisciplineCaseRecord[];
}

export function AnalyticsView({ students, cases }: AnalyticsViewProps) {
  const [formFilter, setFormFilter] = useState<string>('Semua');

  const studentMap = useMemo(() => {
    const map = new Map<string, StudentRecord>();
    for (const s of students) {
      map.set(s.id, s);
    }
    return map;
  }, [students]);

  const filteredCases = useMemo(() => {
    if (formFilter === 'Semua') return cases;
    return cases.filter((c) => {
      const stu = studentMap.get(c.studentDocId);
      return stu?.formLevel === formFilter;
    });
  }, [cases, formFilter, studentMap]);

  const analytics = useMemo(() => {
    const total = filteredCases.length;
    const resolved = filteredCases.filter((c) => c.status === 'Selesai').length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    const ringan = filteredCases.filter((c) => c.severity === 'Ringan').length;
    const sederhana = filteredCases.filter((c) => c.severity === 'Sederhana').length;
    const berat = filteredCases.filter((c) => c.severity === 'Berat').length;

    const totalDemerit = filteredCases.reduce((sum, c) => sum + c.demeritAdded, 0);

    // Monthly
    const monthMap = new Map<string, MonthlyDatum>();
    for (const c of filteredCases) {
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

    // Category
    const catMap = new Map<string, number>();
    for (const cat of CASE_CATEGORIES) catMap.set(cat, 0);
    for (const c of filteredCases) {
      catMap.set(c.category, (catMap.get(c.category) || 0) + 1);
    }
    const categoryData: CategoryDatum[] = Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .filter((d) => d.count > 0)
      .sort((a, b) => b.count - a.count);

    // Form level breakdown
    const formStats = FORM_LEVELS.map((lvl) => {
      const stuInForm = students.filter((s) => s.formLevel === lvl);
      const stuIds = new Set(stuInForm.map((s) => s.id));
      const formCases = cases.filter((c) => stuIds.has(c.studentDocId));
      return {
        formLevel: lvl,
        studentCount: stuInForm.length,
        caseCount: formCases.length,
        severeCount: formCases.filter((c) => c.severity === 'Berat').length,
      };
    });

    // Top demerit students
    const topStudents = [...students]
      .filter((s) => formFilter === 'Semua' || s.formLevel === formFilter)
      .sort((a, b) => b.demeritPoints - a.demeritPoints)
      .slice(0, 5);

    return {
      total,
      resolved,
      resolutionRate,
      ringan,
      sederhana,
      berat,
      totalDemerit,
      monthlyData,
      categoryData,
      formStats,
      topStudents,
    };
  }, [filteredCases, students, cases, formFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Analisis dan Statistik
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Cerapan menyeluruh pola salah laku murid mengikut bulan, kategori, tahap keseriusan, dan tingkatan.
          </p>
        </div>

        <select
          value={formFilter}
          onChange={(e) => setFormFilter(e.target.value)}
          aria-label="Tapis analisis mengikut tahun"
          className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#0F2544] shrink-0"
        >
          <option value="Semua">Semua Tahun</option>
          {FORM_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Kes Dianalisis</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {analytics.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Kadar Penyelesaian</p>
          <p className="text-2xl font-bold text-[#0F2544] tabular-nums mt-1">
            {analytics.resolutionRate}%
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Kes Tahap Berat</p>
          <p className="text-2xl font-bold text-red-700 tabular-nums mt-1">
            {analytics.berat}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jumlah Demerit Direkod</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {analytics.totalDemerit}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900">
            Trend Kes Bulanan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Perbandingan bilangan kes yang dilaporkan sepanjang bulan
          </p>
          <MonthlyCasesChart data={analytics.monthlyData} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900">
            Pecahan Tahap Keseriusan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-6">
            Nisbah kes ringan, sederhana, dan berat
          </p>
          <SeverityDistributionChart
            ringan={analytics.ringan}
            sederhana={analytics.sederhana}
            berat={analytics.berat}
          />
        </div>
      </div>

      {/* Category & Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-1">
            Taburan Kategori Kesalahan
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            Kategori yang paling kerap berlaku dalam tempoh pemantauan
          </p>
          <CategoryBreakdownChart
            data={analytics.categoryData}
            total={analytics.total}
          />
        </div>

        <div className="lg:col-span-7 space-y-6">
          {/* Form Level Comparison */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Statistik Mengikut Tahun
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Tahun</th>
                    <th className="py-2.5 px-4 text-right">Bil. Murid</th>
                    <th className="py-2.5 px-4 text-right">Jumlah Kes</th>
                    <th className="py-2.5 px-4 text-right">Kes Berat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.formStats.map((row) => (
                    <tr key={row.formLevel}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {row.formLevel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.studentCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.caseCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700">
                        {row.severeCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Demerit Students */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Murid Memerlukan Pemantauan Tertinggi
              </h3>
            </div>
            {analytics.topStudents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Tiada rekod murid untuk dinilai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Nama Murid</th>
                      <th className="py-2.5 px-4">Kelas</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Demerit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.topStudents.map((stu) => (
                      <tr key={stu.id}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {stu.fullName}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {stu.className}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-semibold text-slate-700">
                          {stu.status}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#0F2544]">
                          {stu.demeritPoints}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
