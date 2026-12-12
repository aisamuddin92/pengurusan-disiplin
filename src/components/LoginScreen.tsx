import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppRole } from '../types/discipline';
import type { RoleAuthStatus } from '../hooks/useDisciplineData';
import { SchoolEmblem } from './SchoolEmblem';

interface LoginScreenProps {
  user: User | null;
  authStatus: RoleAuthStatus | null;
  loading: boolean;
  error: string | null;
  onLoginWithRole: (role: AppRole, passcode: string) => Promise<void>;
  onSetupPasscodes: (
    adminDisciplinePasscode: string,
    teacherPasscode: string
  ) => Promise<void>;
  onSwitchGoogleAccount: () => Promise<void>;
}

const ROLE_OPTIONS: {
  id: AppRole;
  title: string;
  subtitle: string;
  accessSummary: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'pentadbir',
    title: 'Guru Disiplin / Admin',
    subtitle: 'Akses Penuh Pengurusan',
    accessSummary:
      'Boleh melihat semua maklumat, mengurus data murid, daftar & kemas kini kes, analisis, laporan serta tetapan sistem.',
    icon: Shield,
  },
  {
    id: 'guru_biasa',
    title: 'Guru Biasa',
    subtitle: 'Pelapor & Paparan Rekod',
    accessSummary:
      'Hanya boleh melaporkan kes disiplin baharu dan melihat senarai rekod disiplin sahaja.',
    icon: Users,
  },
];

export function LoginScreen({
  user,
  authStatus,
  loading,
  error,
  onLoginWithRole,
  onSetupPasscodes,
  onSwitchGoogleAccount,
}: LoginScreenProps) {
  const [selectedRole, setSelectedRole] = useState<AppRole>('pentadbir');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const passcodeInputRef = useRef<HTMLInputElement | null>(null);

  // First-run setup form state (when server secrets/hashes are not configured yet)
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupTeacherPass, setSetupTeacherPass] = useState('');
  const [showSetupPass, setShowSetupPass] = useState(false);
  const [setupSuccess, setSetupSuccess] = useState(false);

  const selectedMeta =
    ROLE_OPTIONS.find((r) => r.id === selectedRole) || ROLE_OPTIONS[0];

  const handleSelectRole = (roleId: AppRole) => {
    setSelectedRole(roleId);
    setPasscode('');
    setLocalError(null);
    if (authStatus && !authStatus.setupRequired) {
      setTimeout(() => passcodeInputRef.current?.focus(), 0);
    }
  };

  const handleRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!passcode.trim()) {
      setLocalError('Sila masukkan kata laluan peranan terlebih dahulu.');
      return;
    }
    await onLoginWithRole(selectedRole, passcode);
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (setupAdminPass.trim().length < 4 || setupTeacherPass.trim().length < 4) {
      setLocalError('Kedua-dua kata laluan hendaklah sekurang-kurangnya 4 aksara.');
      return;
    }
    try {
      await onSetupPasscodes(setupAdminPass.trim(), setupTeacherPass.trim());
      setSetupSuccess(true);
      setSetupAdminPass('');
      setSetupTeacherPass('');
      setTimeout(() => passcodeInputRef.current?.focus(), 50);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan tetapan kata laluan awal.'
      );
    }
  };

  const displayError = localError || error;
  const needsInitialSetup = authStatus?.setupRequired === true;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-[#0F2544] text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolEmblem className="w-9 h-9" />
            <span className="font-semibold text-base tracking-tight truncate">
              Portal Pengurusan Disiplin · SK Sri Pulai Perdana
            </span>
          </div>
          <span className="text-xs text-slate-300 whitespace-nowrap shrink-0">
            Sesi Akademik 2027
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {/* Left Column: Role Selection + Password Login / First-Run Activation */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-[#1E3A8A] tracking-wide mb-2">
                Unit Hal Ehwal Murid · Kawalan Akses Berperanan
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight mb-2 [text-wrap:balance]">
                Log Masuk Khas E-DISIPLIN
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Klik peranan anda sama ada <strong>Guru Disiplin / Admin</strong> atau{' '}
                <strong>Guru Biasa</strong>, kemudian masukkan kata laluan yang ditetapkan.
              </p>

              {setupSuccess && (
                <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Kata laluan peranan telah diaktifkan. Klik peranan di bawah dan masukkan kata laluan untuk log masuk.
                  </span>
                </div>
              )}

              {displayError && (
                <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {displayError}
                </div>
              )}

              {/* Step 1: Always display the two clickable role cards */}
              <div className="mb-5">
                <span className="block text-xs font-semibold text-slate-700 mb-2">
                  1. Pilih Peranan Pengguna
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ROLE_OPTIONS.map((role) => {
                    const Icon = role.icon;
                    const isSelected = selectedRole === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => handleSelectRole(role.id)}
                        className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#0F2544] bg-[#0F2544]/5 ring-2 ring-[#0F2544]'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? 'text-[#0F2544]' : 'text-slate-500'
                              }`}
                            />
                            <span
                              className={`text-sm font-bold truncate ${
                                isSelected ? 'text-[#0F2544]' : 'text-slate-900'
                              }`}
                            >
                              {role.title}
                            </span>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-[#0F2544] shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-slate-500 leading-snug">
                          {role.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-600 mt-2.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <strong>Skop Akses ({selectedMeta.title}):</strong>{' '}
                  {selectedMeta.accessSummary}
                </p>
              </div>

              {needsInitialSetup ? (
                <form
                  onSubmit={(e) => void handleSetupSubmit(e)}
                  className="space-y-4 pt-4 border-t border-slate-200"
                >
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F2544]">
                      <KeyRound className="w-4 h-4" />
                      <span>2. Pengaktifan Kata Laluan Kali Pertama (Sekali Sahaja)</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Sistem belum mempunyai kata laluan tersimpan. Sila daftarkan kata laluan bagi kedua-dua peranan di bawah sebelum log masuk buat kali pertama.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="setup-admin-pass"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Kata Laluan Guru Disiplin / Admin
                      </label>
                      <input
                        id="setup-admin-pass"
                        type={showSetupPass ? 'text' : 'password'}
                        required
                        minLength={4}
                        maxLength={64}
                        value={setupAdminPass}
                        onChange={(e) => setSetupAdminPass(e.target.value)}
                        placeholder="Tetapkan kata laluan"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-teacher-pass"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Kata Laluan Guru Biasa
                      </label>
                      <input
                        id="setup-teacher-pass"
                        type={showSetupPass ? 'text' : 'password'}
                        required
                        minLength={4}
                        maxLength={64}
                        value={setupTeacherPass}
                        onChange={(e) => setSetupTeacherPass(e.target.value)}
                        placeholder="Tetapkan kata laluan"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showSetupPass}
                      onChange={(e) => setShowSetupPass(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Papar kata laluan
                  </label>

                  <div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer min-h-[44px]"
                    >
                      <KeyRound className="w-4 h-4" />
                      {loading ? 'Menyimpan...' : 'Aktifkan Kata Laluan & Teruskan'}
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={(e) => void handleRoleSubmit(e)}
                  className="space-y-4 pt-4 border-t border-slate-200"
                >
                  <div>
                    <label
                      htmlFor="role-passcode"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      2. Masukkan Kata Laluan ({selectedMeta.title})
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        ref={passcodeInputRef}
                        id="role-passcode"
                        type={showPasscode ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder={`Masukkan kata laluan ${selectedMeta.title}`}
                        className="w-full pl-9 pr-11 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2544]/20 focus:border-[#0F2544] min-h-[44px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={
                          showPasscode ? 'Sembunyikan kata laluan' : 'Papar kata laluan'
                        }
                      >
                        {showPasscode ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {user ? (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-slate-700 min-w-0">
                        Akaun Google Aktif:{' '}
                        <span className="font-semibold text-slate-900">
                          {user.displayName || user.email}
                        </span>{' '}
                        <span className="text-slate-500">({user.email})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onSwitchGoogleAccount()}
                        className="text-xs font-semibold text-[#0F2544] hover:underline cursor-pointer shrink-0"
                      >
                        Tukar Akaun Google
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Pengesahan identiti Akaun Google akan diminta secara automatik apabila anda menekan butang log masuk.
                    </p>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={loading || authStatus === null}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 bg-[#0F2544] hover:bg-[#1A365D] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
                    >
                      <LogIn className="w-4 h-4" />
                      {loading
                        ? 'Mengesahkan Akses...'
                        : `Log Masuk · ${selectedMeta.title}`}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right Column: School & RBAC Information */}
          <div className="lg:col-span-5 bg-[#0F2544] text-white p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-6">
                <SchoolEmblem className="w-12 h-12" />
                <div>
                  <p className="text-xs text-slate-300">Sekolah Kebangsaan</p>
                  <p className="text-base font-semibold">SK Sri Pulai Perdana</p>
                </div>
              </div>

              <div className="space-y-4 text-sm text-slate-200 leading-relaxed">
                <div className="p-4 bg-white/10 rounded-lg space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-white">
                    <ClipboardList className="w-4 h-4" />
                    <span>Tahap Kebenaran Sistem</span>
                  </div>
                  <div className="space-y-2 text-xs text-slate-200">
                    <div>
                      <strong className="text-white">Guru Disiplin / Admin:</strong>{' '}
                      Akses penuh ke semua modul termasuk Dashboard, Data Murid, Daftar Kes, Senarai Rekod, Analisis, Laporan, dan Tetapan Sistem.
                    </div>
                    <div className="pt-2 border-t border-white/15">
                      <strong className="text-white">Guru Biasa:</strong>{' '}
                      Akses khusus untuk melaporkan kes disiplin baharu dan melihat senarai rekod disiplin sahaja.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-8 border-t border-slate-700 flex items-center gap-2.5 text-xs text-slate-300">
              <ShieldCheck className="w-4 h-4 text-slate-200 shrink-0" />
              <span>Pengesahan Pelayan &amp; Pengasingan Akses Berperanan</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Dashboard Pengurusan Disiplin Murid Sekolah</span>
          <span>SK Sri Pulai Perdana · Bahasa Melayu</span>
        </div>
      </footer>
    </div>
  );
}
