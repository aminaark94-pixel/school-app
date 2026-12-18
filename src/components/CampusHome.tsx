import React, { useMemo, useState } from 'react';
import { todayPK } from '../lib/dates';
import { useSchoolData } from '../hooks/useSchoolData';
import type { AppModule } from './Navbar';
import type { UserRole } from '../types';
import {
  BellIcon,
  CalendarCheckIcon,
  DiaryIcon,
  EyeIcon,
} from './icons/DuotoneIcons';

export const diarySubjects = [
  'Mathematics', 'English Literature', 'Urdu', 'Physics', 'Chemistry',
  'Biology', 'Computer Science', 'Islamiat', 'Social Studies',
];

export const pageNames: Record<AppModule, string> = {
  portal: 'Home', diary: 'Daily Diary Pics', attendance: 'Attendance', results: 'Report cards',
  progress: 'Student progress', 'teacher-progress': 'Teachers',
  'parents-report': 'Parent Views', communication: 'Notices & Messages',
  datesheets: 'Exam schedule', updates: 'App updates', admin: 'School settings',
};

interface NavigationProps {
  role?: UserRole;
  onNavigate: (module: AppModule) => void;
}

export function CampusNavigation(_props: NavigationProps & { activeModule: AppModule }) {
  // Navigation is handled by the sticky 5-slot center-FAB BottomNavBar
  return null;
}

const cardClass =
  'bg-white rounded-2xl border border-[#F1F5F9] shadow-[0_2px_10px_rgba(15,23,42,0.04)]';

export function CampusHome({
  role,
  onNavigate,
}: NavigationProps & { onSubject: (subject: string) => void }) {
  const {
    currentUser,
    students,
    attendance,
    diary,
    notices,
    markAttendance,
  } = useSchoolData();

  const today = useMemo(() => todayPK(), []);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const activeStudents = useMemo(
    () => students.filter((s) => !s.is_deleted),
    [students]
  );

  // ---------------- PARENT VIEW ----------------
  const parentStudents = useMemo(
    () =>
      activeStudents.filter(
        (s) =>
          s.parent_id === currentUser?.id ||
          (currentUser?.email && s.parent_email === currentUser.email)
      ),
    [activeStudents, currentUser]
  );
  const child = parentStudents[0] || activeStudents[0];

  const childAttendance = useMemo(
    () => (child ? attendance.filter((a) => a.student_id === child.id) : []),
    [attendance, child]
  );
  const todayAtt = childAttendance.find((a) => a.date === today);
  const presentDays = childAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;
  const totalDays = childAttendance.length;
  const attPct = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

  const childDiary = useMemo(() => {
    if (!child) return diary;
    return diary.filter(
      (d) =>
        d.class_id === child.class_id &&
        (d.section === 'All' || d.section === child.section)
    );
  }, [diary, child]);
  const todayDiaryCount = childDiary.filter((d) => d.date === today).length || childDiary.length;
  const latestDiary = childDiary[0];

  // ---------------- TEACHER VIEW ----------------
  const [teacherClass] = useState<string>(() => activeStudents[0]?.class_id || 'All');
  const teacherRoster = useMemo(() => {
    const list =
      teacherClass === 'All'
        ? activeStudents
        : activeStudents.filter((s) => s.class_id === teacherClass);
    return list.slice(0, 8);
  }, [activeStudents, teacherClass]);

  const todayAttMap = useMemo(
    () =>
      new Map(
        attendance
          .filter((a) => a.date === today)
          .map((a) => [a.student_id, a.status])
      ),
    [attendance, today]
  );

  const teacherPresentCount = teacherRoster.filter(
    (s) => todayAttMap.get(s.id) !== 'absent'
  ).length;

  const handleOneTapToggle = async (studentId: string) => {
    if (togglingId) return;
    const currentStatus = todayAttMap.get(studentId);
    const nextStatus = currentStatus === 'absent' ? 'present' : 'absent';
    setTogglingId(studentId);
    try {
      await markAttendance([{ student_id: studentId, status: nextStatus, date: today }]);
    } catch {
      /* handled by store */
    } finally {
      setTogglingId(null);
    }
  };

  // ---------------- ADMIN VIEW ----------------
  const classSummary = useMemo(() => {
    const byClass = new Map<string, { studentsCount: number; teacherName: string; diaryToday: boolean; reads: number }>();
    for (const s of activeStudents) {
      const existing = byClass.get(s.class_id) || {
        studentsCount: 0,
        teacherName: 'Class Teacher',
        diaryToday: false,
        reads: 0,
      };
      existing.studentsCount += 1;
      byClass.set(s.class_id, existing);
    }
    for (const d of diary) {
      const existing = byClass.get(d.class_id);
      if (existing) {
        if (!existing.diaryToday) {
          existing.diaryToday = true;
          existing.teacherName = d.teacher_name || existing.teacherName;
          existing.reads = d.read_by_parents?.length || 0;
        }
      }
    }
    return Array.from(byClass.entries()).map(([className, info]) => ({
      className,
      ...info,
    }));
  }, [activeStudents, diary]);

  const postedClasses = classSummary.filter((c) => c.diaryToday).length;
  const totalClasses = classSummary.length || 1;
  const totalReads = classSummary.reduce((acc, c) => acc + c.reads, 0);

  if (role === 'teacher') {
    return (
      <div className="space-y-4">
        {/* Class Attendance Header Card */}
        <div className={`${cardClass} p-4 flex items-center justify-between gap-3`}>
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              {teacherClass === 'All' ? 'Class' : teacherClass} Attendance
            </h2>
            <p className="text-xs text-[#64748B]">Sirf Absent student par tap karein</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#ECFDF5] text-[#38A13C] text-xs font-extrabold">
            {teacherPresentCount}/{teacherRoster.length}
          </span>
        </div>

        {/* 1-Tap Student Roster */}
        <div className={`${cardClass} p-3 space-y-2`}>
          {teacherRoster.length === 0 ? (
            <p className="p-4 text-center text-xs text-[#64748B]">No students in roster yet.</p>
          ) : (
            teacherRoster.map((student) => {
              const status = todayAttMap.get(student.id);
              const isAbsent = status === 'absent';
              const initials = student.name
                .split(' ')
                .slice(0, 2)
                .map((p) => p[0])
                .join('')
                .toUpperCase();

              return (
                <button
                  key={student.id}
                  type="button"
                  disabled={togglingId === student.id}
                  onClick={() => handleOneTapToggle(student.id)}
                  className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border transition text-left cursor-pointer ${
                    isAbsent
                      ? 'bg-[#FFF1F2] border-[#FECDD3]'
                      : 'bg-white border-[#F1F5F9] hover:border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        isAbsent
                          ? 'bg-[#FFE4E6] text-[#E11D48]'
                          : 'bg-[#F1F5F9] text-[#0F172A]'
                      }`}
                    >
                      {initials || 'ST'}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-bold truncate ${
                          isAbsent ? 'text-[#E11D48]' : 'text-[#0F172A]'
                        }`}
                      >
                        {student.name}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {student.roll_number} · Sec {student.section}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold text-white shrink-0 ${
                      isAbsent ? 'bg-[#E11D48]' : 'bg-[#38A13C]'
                    }`}
                  >
                    {isAbsent ? 'Absent' : 'Present'}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Full-Width Blue CTA */}
        <button
          type="button"
          onClick={() => onNavigate('diary')}
          className="w-full py-3.5 px-4 rounded-2xl bg-[#1D74C6] hover:bg-[#1662AB] text-white text-sm font-bold shadow-[0_6px_16px_rgba(29,116,198,0.28)] transition active:scale-[0.99] cursor-pointer"
        >
          Next: Post Today&apos;s Diary →
        </button>

        {/* Quick Links to Other Tools */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(['attendance', 'results', 'datesheets', 'parents-report', 'communication'] as AppModule[]).map(
            (mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => onNavigate(mod)}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#F1F5F9] text-xs font-semibold text-[#64748B] hover:text-[#0F172A] shadow-2xs cursor-pointer"
              >
                {pageNames[mod]}
              </button>
            )
          )}
        </div>
      </div>
    );
  }

  if (role === 'admin') {
    return (
      <div className="space-y-4">
        {/* Top 2 KPI Cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('teacher-progress')}
            className={`${cardClass} p-4 text-left flex items-center gap-3 hover:border-[#1D74C6]/30 transition cursor-pointer`}
          >
            <DiaryIcon className="w-7 h-7 text-[#1D74C6] shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#64748B]">Teachers</p>
              <p className="text-xl font-extrabold text-[#1D74C6]">
                {postedClasses}/{totalClasses}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('parents-report')}
            className={`${cardClass} p-4 text-left flex items-center gap-3 hover:border-[#38A13C]/30 transition cursor-pointer`}
          >
            <EyeIcon className="w-7 h-7 text-[#38A13C] shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#64748B]">Viewed</p>
              <p className="text-xl font-extrabold text-[#38A13C]">
                {totalReads}/{activeStudents.length || 0}
              </p>
            </div>
          </button>
        </div>

        {/* Class Oversight Card */}
        <div className={`${cardClass} p-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A]">Class Oversight</h2>
            <button
              type="button"
              onClick={() => onNavigate('parents-report')}
              className="text-xs font-bold text-[#1D74C6] hover:underline cursor-pointer"
            >
              Parent Views →
            </button>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {classSummary.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#64748B]">No classes found yet.</p>
            ) : (
              classSummary.map((row) => {
                const pct =
                  row.studentsCount > 0
                    ? Math.round((row.reads / row.studentsCount) * 100)
                    : 0;
                return (
                  <div
                    key={row.className}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">
                        {row.className}{' '}
                        <span className="font-medium text-xs text-[#64748B]">
                          ({row.teacherName})
                        </span>
                      </p>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          row.diaryToday ? 'text-[#38A13C]' : 'text-[#E11D48]'
                        }`}
                      >
                        {row.diaryToday ? '✓ Diary Posted' : '✕ Diary Pending'}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          row.diaryToday
                            ? 'bg-[#ECFDF5] text-[#38A13C]'
                            : 'bg-[#FFF1F2] text-[#E11D48]'
                        }`}
                      >
                        {row.diaryToday ? 'OK' : 'Remind'}
                      </span>
                      <p className="text-[11px] text-[#64748B] mt-1 font-medium">
                        {row.reads}/{row.studentsCount} ({pct}%)
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Admin Quick Links */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(['admin', 'attendance', 'diary', 'results', 'datesheets', 'progress', 'communication'] as AppModule[]).map(
            (mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => onNavigate(mod)}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#F1F5F9] text-xs font-semibold text-[#64748B] hover:text-[#0F172A] shadow-2xs cursor-pointer"
              >
                {pageNames[mod]}
              </button>
            )
          )}
        </div>
      </div>
    );
  }

  // ---------------- DEFAULT: PARENT VIEW ----------------
  const childName = child?.name || 'Your Child';
  const statusText =
    todayAtt?.status === 'absent'
      ? `${childName} is Absent`
      : todayAtt?.status === 'late'
        ? `${childName} is Late`
        : `${childName} is Present`;
  const statusDotColor =
    todayAtt?.status === 'absent' ? 'bg-[#E11D48]' : 'bg-[#38A13C]';

  return (
    <div className="space-y-4">
      {/* Today Attendance Pill */}
      <div className={`${cardClass} px-4 py-3 flex items-center justify-between`}>
        <div className="flex items-center gap-2.5">
          <span className={`w-2.5 h-2.5 rounded-full ${statusDotColor}`} />
          <span className="text-sm font-bold text-[#0F172A]">{statusText}</span>
        </div>
        <span className="text-sm font-extrabold text-[#38A13C]">{attPct}%</span>
      </div>

      {/* Daily Quick Access */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-[#0F172A]">Daily Quick Access</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('diary')}
            className="rounded-2xl bg-[#38A13C] hover:bg-[#318E34] text-white p-4 text-left shadow-[0_6px_16px_rgba(56,161,60,0.22)] transition active:scale-[0.98] cursor-pointer space-y-2.5"
          >
            <DiaryIcon className="w-6 h-6 text-white" />
            <div>
              <p className="text-sm font-bold">Daily Diary Pics</p>
              <p className="text-xs text-white/85">{todayDiaryCount} Subjects Today</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="rounded-2xl bg-[#1D74C6] hover:bg-[#1662AB] text-white p-4 text-left shadow-[0_6px_16px_rgba(29,116,198,0.22)] transition active:scale-[0.98] cursor-pointer space-y-2.5"
          >
            <CalendarCheckIcon className="w-6 h-6 text-white" />
            <div>
              <p className="text-sm font-bold">Attendance</p>
              <p className="text-xs text-white/85">
                {presentDays} / {totalDays || 1} Days
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* School Notices */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F172A]">School Notices</h2>
          <button
            type="button"
            onClick={() => onNavigate('communication')}
            className="text-xs font-bold text-[#1D74C6] hover:underline cursor-pointer"
          >
            See All
          </button>
        </div>

        <div className="space-y-2.5">
          {notices.length === 0 ? (
            <div className={`${cardClass} p-4 text-xs text-[#64748B]`}>
              No notices posted yet.
            </div>
          ) : (
            notices.slice(0, 2).map((notice, idx) => (
              <button
                key={notice.id}
                type="button"
                onClick={() => onNavigate('communication')}
                className={`${cardClass} w-full p-3.5 flex items-center justify-between gap-3 text-left hover:border-[#1D74C6]/30 transition cursor-pointer`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <BellIcon className="w-5 h-5 text-[#1D74C6] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] truncate">{notice.title}</p>
                    <p className="text-xs text-[#64748B] truncate">{notice.content}</p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                    idx === 0
                      ? 'bg-[#FFF1F2] text-[#E11D48]'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {idx === 0 ? 'New' : 'Read'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Latest Subject Diary */}
      {latestDiary && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Latest: {latestDiary.subject}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('diary')}
              className="text-xs font-bold text-[#1D74C6] hover:underline cursor-pointer"
            >
              View
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('diary')}
            className={`${cardClass} w-full p-3.5 text-left space-y-2 hover:border-[#1D74C6]/30 transition cursor-pointer`}
          >
            <div className="rounded-lg bg-[#0F172A] text-white px-3 py-1.5 text-xs font-bold truncate">
              Daily Diary &amp; Classwork — {latestDiary.subject} ({latestDiary.class_id})
            </div>
            <p className="text-xs text-[#64748B] truncate">
              <strong className="text-[#0F172A]">Classwork:</strong> {latestDiary.classwork} ·{' '}
              <strong className="text-[#1D74C6]">Diary:</strong> {latestDiary.homework}
            </p>
          </button>
        </div>
      )}

      {/* Other Parent Features */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {(['results', 'datesheets', 'progress', 'communication'] as AppModule[]).map((mod) => (
          <button
            key={mod}
            type="button"
            onClick={() => onNavigate(mod)}
            className="px-3 py-1.5 rounded-xl bg-white border border-[#F1F5F9] text-xs font-semibold text-[#64748B] hover:text-[#0F172A] shadow-2xs cursor-pointer"
          >
            {pageNames[mod]}
          </button>
        ))}
      </div>
    </div>
  );
}
