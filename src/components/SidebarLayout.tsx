import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  FilePlus2,
  ClipboardList,
  BarChart3,
  FileText,
  Settings,
  Menu,
  X,
  LogOut,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { AppRole, NavSection, SchoolSettings } from '../types/discipline';
import { SchoolEmblem } from './SchoolEmblem';

export interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'murid', label: 'Data Murid', icon: Users },
  { id: 'daftar-kes', label: 'Daftar Kes Disiplin', icon: FilePlus2 },
  { id: 'senarai-rekod', label: 'Senarai Rekod Disiplin', icon: ClipboardList },
  { id: 'analisis', label: 'Analisis dan Statistik', icon: BarChart3 },
  { id: 'laporan', label: 'Laporan', icon: FileText },
  { id: 'tetapan', label: 'Tetapan Sistem', icon: Settings },
];

const ROLE_LABELS: Record<AppRole, string> = {
  pentadbir: 'Guru Disiplin / Admin',
  guru_disiplin: 'Guru Disiplin / Admin',
  guru_biasa: 'Guru Biasa',
};

interface SidebarLayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  settings: SchoolSettings | null;
  userName: string;
  userEmail: string;
  userRole: AppRole;
  onChangeRole: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export function SidebarLayout({
  activeSection,
  onNavigate,
  settings,
  userName,
  userEmail,
  userRole,
  onChangeRole,
  onLogout,
  children,
}: SidebarLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const schoolName = settings?.schoolName || 'SK Sri Pulai Perdana';
  const schoolCode = settings?.schoolCode || 'JBA1092';
  const academicYear = settings?.academicYear || '2027';

  const allowedItems =
    userRole === 'guru_biasa'
      ? NAV_ITEMS.filter(
          (item) =>
            item.id === 'dashboard' ||
            item.id === 'murid' ||
            item.id === 'daftar-kes' ||
            item.id === 'senarai-rekod'
        )
      : NAV_ITEMS;

  const mobileQuickItems = NAV_ITEMS.filter(
    (item) =>
      item.id === 'dashboard' ||
      item.id === 'daftar-kes' ||
      item.id === 'senarai-rekod' ||
      item.id === 'murid'
  );

  const currentNav =
    allowedItems.find((n) => n.id === activeSection) || allowedItems[0];

  const handleSelectNav = (id: NavSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full bg-[#0F2544] text-white">
      {/* Brand / School Identity */}
      <div className="px-5 py-5 border-b border-slate-700/70 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <SchoolEmblem className="w-10 h-10" />
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white truncate">
              Unit Disiplin
            </p>
            <p className="text-xs text-slate-300 truncate">
              {schoolCode} · {academicYear}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 px-3 py-5 space-y-1 overflow-y-auto"
        aria-label="Menu Utama"
      >
        {allowedItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors text-left cursor-pointer ${
                isActive
                  ? 'bg-white text-[#0F2544] font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-[#0F2544]' : 'text-slate-300'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Signed-in Officer Footer */}
      <div className="p-4 border-t border-slate-700/70 bg-[#0A1B33] space-y-2.5">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">{userName}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {userEmail || `${schoolName} · ${schoolCode}`}
          </p>
          <p className="text-[11px] font-semibold text-slate-200 mt-1">
            Peranan: {ROLE_LABELS[userRole]}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onChangeRole}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 min-h-[40px] text-[11px] font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            Tukar Peranan
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 min-h-[40px] text-[11px] font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3 h-3" />
            Log Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 no-print sticky top-0 h-dvh">
        {renderNavContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-dvh z-10 shadow-xl">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Header */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30 no-print">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2.5 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Buka menu navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>

              <SchoolEmblem className="w-8 h-8 sm:w-9 sm:h-9" />

              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-[#0F2544] truncate">
                  {schoolName}
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  {ROLE_LABELS[userRole]} / {currentNav.label}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {activeSection !== 'daftar-kes' && (
                <button
                  type="button"
                  onClick={() => onNavigate('daftar-kes')}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[40px] bg-[#0F2544] hover:bg-[#1A365D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Daftar Kes Baharu</span>
                  <span className="sm:hidden">Daftar Kes</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Navigasi Pantas Telefon"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 no-print pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-4 h-16">
            {mobileQuickItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const shortLabel =
                item.id === 'daftar-kes'
                  ? 'Daftar Kes'
                  : item.id === 'senarai-rekod'
                  ? 'Rekod'
                  : item.id === 'murid'
                  ? 'Murid'
                  : 'Dashboard';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#0F2544] font-bold bg-slate-50/80 border-t-2 border-[#0F2544]'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? 'text-[#0F2544]' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate max-w-full">{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
