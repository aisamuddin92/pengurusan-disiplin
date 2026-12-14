import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { SidebarLayout } from './components/SidebarLayout';
import { DashboardView } from './components/views/DashboardView';
import { StudentsView } from './components/views/StudentsView';
import { RegisterCaseView } from './components/views/RegisterCaseView';
import { CaseListView } from './components/views/CaseListView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';
import { useDisciplineData } from './hooks/useDisciplineData';
import type { NavSection } from './types/discipline';

function AppShell() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const {
    user,
    authReady,
    authLoading,
    authError,
    authStatus,
    needsAnonymousEnableHint,
    sessionRole,
    roleLoading,
    roleError,
    userProfile,
    settings,
    students,
    cases,
    dataLoading,
    seeding,
    isAdmin,
    canManageRecords,
    loginWithGoogleFallback,
    setupInitialPasscodes,
    loginWithRole,
    changeRole,
    logout,
    loadSampleData,
    importCsvStudents,
    importExcelStudents,
    addStudent,
    updateStudent,
    deleteStudent,
    registerCase,
    updateCaseStatus,
    deleteCase,
    saveSchoolSettings,
  } = useDisciplineData();

  useEffect(() => {
    if (!sessionRole) return;
    if (
      sessionRole === 'guru_biasa' &&
      activeSection !== 'dashboard' &&
      activeSection !== 'murid' &&
      activeSection !== 'daftar-kes' &&
      activeSection !== 'senarai-rekod'
    ) {
      setActiveSection('dashboard');
    }
  }, [sessionRole, activeSection]);

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#0F2544] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">
            Menyediakan Sistem Pengurusan Disiplin...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !sessionRole) {
    return (
      <LoginScreen
        authStatus={authStatus}
        needsAnonymousEnableHint={needsAnonymousEnableHint}
        loading={roleLoading || authLoading}
        error={roleError || authError}
        onLoginWithRole={loginWithRole}
        onSetupPasscodes={setupInitialPasscodes}
        onGoogleFallback={loginWithGoogleFallback}
      />
    );
  }

  const resolvedSection: NavSection =
    sessionRole === 'guru_biasa' &&
    activeSection !== 'dashboard' &&
    activeSection !== 'murid' &&
    activeSection !== 'daftar-kes' &&
    activeSection !== 'senarai-rekod'
      ? 'dashboard'
      : activeSection;

  const fallbackRoleLabel =
    sessionRole === 'guru_biasa' ? 'Guru Biasa' : 'Guru Disiplin / Admin';

  return (
    <SidebarLayout
      activeSection={resolvedSection}
      onNavigate={setActiveSection}
      settings={settings}
      userName={user.displayName || fallbackRoleLabel}
      userEmail={user.email || ''}
      userRole={sessionRole}
      onChangeRole={() => void changeRole()}
      onLogout={() => void logout()}
    >
      {resolvedSection === 'dashboard' && (
        <DashboardView
          students={students}
          cases={cases}
          settings={settings}
          dataLoading={dataLoading}
          seeding={seeding}
          canManage={canManageRecords}
          onLoadSample={loadSampleData}
          onNavigate={setActiveSection}
        />
      )}

      {resolvedSection === 'murid' && (
        <StudentsView
          students={students}
          seeding={seeding}
          canManage={canManageRecords}
          onAddStudent={addStudent}
          onUpdateStudent={updateStudent}
          onDeleteStudent={deleteStudent}
          onImportCsv={importCsvStudents}
          onImportExcel={importExcelStudents}
        />
      )}

      {resolvedSection === 'daftar-kes' && (
        <RegisterCaseView
          students={students}
          cases={cases}
          dataLoading={dataLoading}
          defaultReporter={
            userProfile?.displayName || user.displayName || 'Guru Pelapor'
          }
          reporterEmail={userProfile?.email || user.email || ''}
          onRegisterCase={registerCase}
          onNavigate={setActiveSection}
        />
      )}

      {resolvedSection === 'senarai-rekod' && (
        <CaseListView
          cases={cases}
          students={students}
          isAdmin={isAdmin}
          canManage={canManageRecords}
          onUpdateCaseStatus={updateCaseStatus}
          onDeleteCase={deleteCase}
          onNavigate={setActiveSection}
        />
      )}

      {resolvedSection === 'analisis' && canManageRecords && (
        <AnalyticsView students={students} cases={cases} />
      )}

      {resolvedSection === 'laporan' && canManageRecords && (
        <ReportsView
          students={students}
          cases={cases}
          settings={settings}
        />
      )}

      {resolvedSection === 'tetapan' && canManageRecords && (
        <SettingsView
          settings={settings}
          userProfile={userProfile}
          studentCount={students.length}
          seeding={seeding}
          onSaveSettings={saveSchoolSettings}
          onLoadSample={loadSampleData}
        />
      )}
    </SidebarLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
