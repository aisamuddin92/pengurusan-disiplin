import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, Save, Shield } from 'lucide-react';
import { BLUEPRINT_LIMITS, type SchoolSettings, type UserProfile } from '../../types/discipline';
import type { UpdateSettingsInput } from '../../hooks/useDisciplineData';

interface SettingsViewProps {
  settings: SchoolSettings | null;
  userProfile: UserProfile | null;
  studentCount: number;
  seeding: boolean;
  onSaveSettings: (updates: UpdateSettingsInput) => Promise<void>;
  onLoadSample: () => Promise<void>;
}

export function SettingsView({
  settings,
  userProfile,
  studentCount,
  seeding,
  onSaveSettings,
  onLoadSample,
}: SettingsViewProps) {
  const [schoolName, setSchoolName] = useState(settings?.schoolName || 'SK Sri Pulai Perdana');
  const [schoolCode, setSchoolCode] = useState(settings?.schoolCode || 'JBA1092');
  const [academicYear, setAcademicYear] = useState(settings?.academicYear || '2027');
  const [principalName, setPrincipalName] = useState(
    settings?.principalName || 'Guru Besar SK Sri Pulai Perdana'
  );
  const [disciplineHeadName, setDisciplineHeadName] = useState(
    settings?.disciplineHeadName || 'Ketua Guru Disiplin'
  );
  const [autoNotifyThreshold, setAutoNotifyThreshold] = useState<number>(
    settings?.autoNotifyThreshold || 3
  );

  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!settings) return;
    setSchoolName(settings.schoolName);
    setSchoolCode(settings.schoolCode);
    setAcademicYear(settings.academicYear);
    setPrincipalName(settings.principalName);
    setDisciplineHeadName(settings.disciplineHeadName);
    setAutoNotifyThreshold(settings.autoNotifyThreshold);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);
    setErrorMsg(null);
    try {
      await onSaveSettings({
        schoolName,
        schoolCode,
        academicYear,
        principalName,
        disciplineHeadName,
        autoNotifyThreshold,
      });
      setSavedSuccess(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan tetapan sistem.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
          Tetapan Sistem
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Konfigurasi profil sekolah, pengetua, ketua guru disiplin, dan ambang pemantauan kes.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* School Configuration Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <h3 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            Maklumat Rasmi Sekolah
          </h3>

          {savedSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Tetapan sekolah berjaya disimpan dan dikemas kini pada pengepala sistem.</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Sekolah (Dipaparkan di Header & Laporan)
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.schoolNameMax}
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kod Sekolah
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.schoolCodeMax}
                value={schoolCode}
                onChange={(e) => setSchoolCode(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sesi Akademik
              </label>
              <input
                type="text"
                required
                maxLength={4}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Guru Besar
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.personNameMax}
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ketua Guru Disiplin
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.personNameMax}
                value={disciplineHeadName}
                onChange={(e) => setDisciplineHeadName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ambang Amaran Kes Berulang (Bilangan Kes)
            </label>
            <input
              type="number"
              min={1}
              max={20}
              required
              value={autoNotifyThreshold}
              onChange={(e) => setAutoNotifyThreshold(Number(e.target.value))}
              className="w-32 px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2544]"
            />
            <p className="text-xs text-slate-500 mt-1">
              Menetapkan bilangan kes ambang untuk memaparkan amaran pemantauan murid.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Tetapan'}
            </button>
          </div>
        </form>

        {/* Account & Sample Data Card */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#0F2544]">
              <Shield className="w-4 h-4" />
              <h3 className="text-sm font-semibold text-slate-900">
                Akaun Pengguna Aktif
              </h3>
            </div>
            <div className="text-xs space-y-1.5 pt-2 border-t border-slate-100">
              <div>
                <span className="text-slate-500 block">Nama Paparan</span>
                <span className="font-semibold text-slate-900">
                  {userProfile?.displayName || 'Guru Disiplin'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Kaedah Pengesahan</span>
                <span className="font-medium text-slate-800 break-all">
                  {userProfile?.email && !userProfile.email.endsWith('@skspp.edu.my')
                    ? userProfile.email
                    : 'Log Masuk Kata Laluan Sekolah'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Peranan Sistem</span>
                <span className="font-semibold text-[#0F2544]">
                  {userProfile?.role === 'guru_biasa'
                    ? 'Guru Biasa'
                    : 'Guru Disiplin / Admin'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#0F2544]">
              <Database className="w-4 h-4" />
              <h3 className="text-sm font-semibold text-slate-900">
                Status Pangkalan Data Murid
              </h3>
            </div>
            {studentCount > 0 ? (
              <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                Sistem kini menggunakan data murid sekolah yang telah diimport (<strong>{studentCount} murid</strong> berdaftar). Data contoh rekaan dinyahaktifkan supaya tidak bercampur dengan rekod rasmi sekolah.
              </p>
            ) : (
              <>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Muatkan 5 murid contoh dan 5 kes disiplin contoh sekiranya anda ingin menguji carta dan laporan sebelum mengimport data rasmi sekolah.
                </p>
                <button
                  type="button"
                  onClick={() => void onLoadSample()}
                  disabled={seeding}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? 'Sedang Memuatkan...' : 'Muatkan Data Contoh Rekaan'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
