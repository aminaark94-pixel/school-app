import React, { useState, useEffect, useCallback } from 'react';
import type { AppModule } from './components/Navbar';
import { CampusHome, pageNames } from './components/CampusHome';
import { BottomNavBar } from './components/BottomNavBar';
import { BellIcon } from './components/icons/DuotoneIcons';
import { CircleHelp } from 'lucide-react';
import { SCHOOL_BRANDING } from './config/schoolBranding';
import { useAuth } from './lib/authContext';
import { DiaryModule } from './components/diary/DiaryModule';
import { AttendanceModule } from './components/attendance/AttendanceModule';
import { ResultCardModule } from './components/results/ResultCardModule';
import { KidsProgressModule } from './components/progress/KidsProgressModule';
import { CommunicationModule } from './components/communication/CommunicationModule';
import { ExamsDatesheetModule } from './components/datesheets/ExamsDatesheetModule';
import { UpdatesPage } from './components/updates/UpdatesPage';
import { TeacherProgressModule } from './components/admin/TeacherProgressModule';
import { ParentsReportModule } from './components/parents/ParentsReportModule';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { OwnerDashboard } from './components/owner/OwnerDashboard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdateNotification } from './components/PWAUpdateNotification';
import { useSchoolData } from './hooks/useSchoolData';
import { useSkin } from './hooks/useSkin';
import { ProductTour, triggerPageTour } from './components/ProductTour';

export default function App() {
  const { currentUser, isOwnerCampusView, exitOwnerCampusView, dataState, refreshRemote, isLiveData, isDemoMode, switchRole, notices, students } = useSchoolData();
  const { signOut } = useAuth();
  const skin = useSkin();
  const [homeSubject, setHomeSubject] = useState('All');
  const role = currentUser?.role;
  
  // Keep direct page links and browser Back working. A bare URL opens Subjects.
  const [activeModule, setActiveModuleState] = useState<AppModule>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace('#', '') as AppModule;
      const validModules: AppModule[] = [
        'portal', 'diary', 'attendance', 'results', 'progress', 'teacher-progress', 'parents-report', 'communication', 'datesheets', 'updates', 'admin'
      ];
      if (validModules.includes(hash)) return hash;
    }
    return 'portal';
  });

  const setActiveModule = useCallback((m: AppModule) => {
    setHomeSubject('All');
    setActiveModuleState(m);
    try {
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.hash = m === 'portal' ? '' : m;
        if (url.href !== window.location.href) window.history.pushState(null, '', url);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const handleHash = () => {
      const hash = (window.location.hash.replace('#', '') || 'portal') as AppModule;
      const validModules: AppModule[] = [
        'portal', 'diary', 'attendance', 'results', 'progress', 'teacher-progress', 'parents-report', 'communication', 'datesheets', 'updates', 'admin'
      ];
      if (validModules.includes(hash)) {
        setHomeSubject('All');
        setActiveModuleState(hash);
      }
    };
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('popstate', handleHash);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('popstate', handleHash);
    };
  }, []);

  const openPage = (module: AppModule) => {
    setActiveModule(module);
    window.scrollTo({ top: 0 });
  };

  const openSubject = (subject: string) => {
    openPage('diary');
    setHomeSubject(subject);
  };

  if (!isLiveData && dataState === 'loading') {
    return <main role="status" className="school-workspace mx-auto max-w-xl space-y-4 p-5 text-slate-900">
      <p className="font-semibold">Loading school records…</p>
      <div aria-hidden="true" className="h-20 rounded-xl bg-slate-200 motion-safe:animate-pulse" />
      <div aria-hidden="true" className="h-28 rounded-xl bg-slate-200 motion-safe:animate-pulse" />
    </main>;
  }

  if (!isLiveData && dataState === 'remote_error') {
    return <main role="alert" className="school-workspace mx-auto max-w-xl space-y-4 p-5 text-[#0F172A]">
      <h1 className="text-xl font-bold">School records could not load</h1>
      <button type="button" onClick={refreshRemote} className="min-h-11 rounded-xl bg-[#1D74C6] px-4 font-semibold text-white">Try again</button>
    </main>;
  }

  if (role === 'owner' && !isOwnerCampusView) {
    return (
      <div className="school-app min-h-dvh">
        <main className="school-workspace mx-auto space-y-5 px-4 pb-24 pt-6">
          <h1 data-tour="page-heading" className="mb-5 text-3xl font-bold">Manage schools</h1>
          <OwnerDashboard />
        </main>
        <ProductTour key={role} role={role} activeModule={activeModule} setActiveModule={setActiveModule} />
        <OfflineIndicator />
      </div>
    );
  }

  const allowed = activeModule === 'admin' || activeModule === 'teacher-progress'
    ? role === 'admin'
    : activeModule === 'parents-report'
      ? role === 'admin' || role === 'teacher'
      : true;

  const userInitials = currentUser?.full_name
    ? currentUser.full_name
        .split(' ')
        .slice(0, 2)
        .map((p) => p[0])
        .join('')
        .toUpperCase()
    : SCHOOL_BRANDING.shortInitials;

  const parentChild = students.find(
    (s) =>
      !s.is_deleted &&
      (s.parent_id === currentUser?.id ||
        (currentUser?.email && s.parent_email === currentUser.email))
  );

  const greetingTitle =
    role === 'admin'
      ? 'Principal Oversight'
      : currentUser?.full_name
        ? `Hello, ${currentUser.full_name}`
        : `Hello, ${SCHOOL_BRANDING.shortInitials} Member`;

  const greetingSubtitle =
    role === 'admin'
      ? `${SCHOOL_BRANDING.name} · Live Pulse`
      : role === 'teacher'
        ? `Class Teacher · ${SCHOOL_BRANDING.name}`
        : `${parentChild ? `${parentChild.class_id} · ` : ''}${SCHOOL_BRANDING.name}`;

  return (
    <div className="school-app min-h-dvh bg-[#F7F9FC] text-[#0F172A]">
      {/* Portfolio Demo Switcher (only visible in Demo Mode, never in live production) */}
      {isDemoMode && !isLiveData && (
        <div className="bg-[#0F172A] text-white px-3 py-1.5 text-xs">
          <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-300">Demo Preview:</span>
            <div className="flex items-center gap-1.5">
              {(['parent', 'teacher', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    switchRole(r);
                    openPage('portal');
                  }}
                  className={`px-2.5 py-0.5 rounded-full font-bold capitalize transition cursor-pointer ${
                    role === r
                      ? 'bg-[#1D74C6] text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Clean White Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F1F5F9]">
        <div className="school-workspace max-w-2xl mx-auto flex items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => openPage('portal')}
            className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-[#1D74C6] text-white font-bold text-sm flex items-center justify-center shrink-0">
              {userInitials || SCHOOL_BRANDING.shortInitials}
            </span>
            <span className="min-w-0">
              <span className="block text-sm sm:text-base font-bold text-[#0F172A] truncate leading-tight">
                {greetingTitle}
              </span>
              <span className="block text-xs text-[#64748B] truncate mt-0.5">
                {greetingSubtitle}
              </span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={triggerPageTour}
              aria-label="Guided tour"
              title="Guided tour"
              className="p-2 text-[#64748B] hover:text-[#1D74C6] rounded-full hover:bg-[#F7F9FC] transition cursor-pointer"
            >
              <CircleHelp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => openPage('communication')}
              aria-label="Notifications"
              className="relative p-2 text-[#0F172A] hover:text-[#1D74C6] rounded-full hover:bg-[#F7F9FC] transition cursor-pointer"
            >
              <BellIcon className="w-5 h-5" />
              {notices.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E11D48] ring-2 ring-white" />
              )}
            </button>
            {isLiveData && (
              <button
                type="button"
                onClick={() => void signOut()}
                className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] px-2 py-1 rounded-lg"
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      {isOwnerCampusView && (
        <div className="bg-amber-50 p-3 text-center text-sm">
          Read-only campus view. <button type="button" onClick={exitOwnerCampusView} className="font-bold underline">Back to schools</button>
        </div>
      )}

      <main id="school-content" className={`school-workspace skin-content-${skin.id} max-w-2xl mx-auto space-y-5 px-4 pb-28 pt-4`}>
        {activeModule !== 'portal' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 data-tour="page-heading" className="text-xl font-bold text-[#0F172A] sm:text-2xl">{pageNames[activeModule]}</h1>
          </div>
        )}
        {!allowed ? <p className="rounded-2xl border border-[#F1F5F9] bg-white p-5">This page is available to school staff with access.</p> : <>
          {activeModule === 'portal' && <CampusHome role={role} onNavigate={openPage} onSubject={openSubject} />}
          {activeModule === 'diary' && <DiaryModule initialSubject={homeSubject} />}
          {activeModule === 'attendance' && <AttendanceModule />}
          {activeModule === 'results' && <ResultCardModule />}
          {activeModule === 'progress' && <KidsProgressModule />}
          {activeModule === 'teacher-progress' && <TeacherProgressModule />}
          {activeModule === 'parents-report' && <ParentsReportModule />}
          {activeModule === 'communication' && <CommunicationModule />}
          {activeModule === 'datesheets' && <ExamsDatesheetModule />}
          {activeModule === 'updates' && <UpdatesPage />}
          {activeModule === 'admin' && <AdminDashboard />}
        </>}
      </main>

      <BottomNavBar role={role} activeModule={activeModule} onNavigate={openPage} />
      <OfflineIndicator />
      <PWAUpdateNotification />
      <ProductTour key={role} role={isOwnerCampusView ? 'parent' : role} activeModule={activeModule} setActiveModule={setActiveModule} />
    </div>
  );
}
