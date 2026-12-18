import { formatDate, todayPK } from '../../lib/dates';
import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CalendarOff, Plus, UserPlus, X } from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import type { AttendanceStatus } from '../../types';

const statuses: { value: AttendanceStatus; label: string; active: string; badge: string }[] = [
  {
    value: 'present',
    label: 'Present',
    active: 'border-[var(--school-success)] bg-[var(--school-success-bg)] text-[var(--school-success)]',
    badge: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  {
    value: 'absent',
    label: 'Absent',
    active: 'border-[var(--school-danger)] bg-[var(--school-danger-bg)] text-[var(--school-danger)]',
    badge: 'border-rose-300 bg-rose-50 text-rose-800',
  },
  {
    value: 'late',
    label: 'Late',
    active: 'border-[var(--school-warning)] bg-[var(--school-warning-bg)] text-[var(--school-warning)]',
    badge: 'border-amber-300 bg-amber-50 text-amber-800',
  },
];

interface LeaveRecord {
  id: string;
  student_id: string;
  from_date: string;
  to_date: string;
  reason: string;
  created_at: string;
}

const LEAVES_KEY_PREFIX = 'sms_attendance_leaves_v1:';

function readLeaves(schoolId: string): LeaveRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(`${LEAVES_KEY_PREFIX}${schoolId}`) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeLeaves(schoolId: string, leaves: LeaveRecord[]) {
  try {
    localStorage.setItem(`${LEAVES_KEY_PREFIX}${schoolId}`, JSON.stringify(leaves));
  } catch {
    /* ignore storage quota errors */
  }
}

function enumerateDates(from: string, to: string, maxDays = 14): string[] {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

const field = 'mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[var(--t-primary)]';

export function AttendanceModule() {
  const {
    currentSchool,
    students,
    attendance,
    markAttendance,
    bulkImportStudents,
    currentUser,
    dataState,
  } = useSchoolData();

  const canEditAttendance = currentUser?.role === 'admin' || currentUser?.role === 'teacher';
  const canAddStudents = currentUser?.role === 'admin';
  const isParent = currentUser?.role === 'parent';
  const schoolId = currentSchool?.id || 'default';

  const todayStr = useMemo(() => todayPK(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'mark' | 'register'>('mark');

  // Saved leave applications (multi-day leave metadata layered on top of attendance records)
  const [leaves, setLeaves] = useState<LeaveRecord[]>(() => readLeaves(schoolId));
  useEffect(() => {
    setLeaves(readLeaves(schoolId));
  }, [schoolId]);

  const activeStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          !s.is_deleted &&
          (!isParent || s.parent_id === currentUser?.id || s.parent_email === currentUser?.email)
      ),
    [students, isParent, currentUser]
  );

  const classes = useMemo(() => {
    const set = new Set(activeStudents.map((s) => s.class_id));
    return Array.from(set).sort();
  }, [activeStudents]);

  const [selectedClass, setSelectedClass] = useState<string>('All');
  const [selectedSection, setSelectedSection] = useState<string>('All');

  useEffect(() => {
    if (selectedClass !== 'All' && classes.length > 0 && !classes.includes(selectedClass)) {
      setSelectedClass('All');
      setSelectedSection('All');
    }
  }, [classes, selectedClass]);

  const sections = useMemo(() => {
    const set = new Set(
      activeStudents
        .filter((s) => selectedClass === 'All' || s.class_id === selectedClass)
        .map((s) => s.section)
    );
    return Array.from(set).sort();
  }, [activeStudents, selectedClass]);

  useEffect(() => {
    if (selectedSection !== 'All' && !sections.includes(selectedSection)) {
      setSelectedSection('All');
    }
  }, [sections, selectedSection]);

  const roster = useMemo(() => {
    return activeStudents.filter((s) => {
      const matchClass = selectedClass === 'All' || s.class_id === selectedClass;
      const matchSection = selectedSection === 'All' || s.section === selectedSection;
      return matchClass && matchSection;
    });
  }, [activeStudents, selectedClass, selectedSection]);

  const [draft, setDraft] = useState<Record<string, AttendanceStatus>>({});
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  useEffect(() => {
    setDraft({});
    setSaveState('idle');
  }, [selectedClass, selectedSection, selectedDate, currentUser?.id]);

  const recorded = useMemo(
    () =>
      new Map(
        attendance
          .filter((entry) => entry.date === selectedDate)
          .map((entry) => [entry.student_id, entry.status])
      ),
    [attendance, selectedDate]
  );

  const leaveForStudentOnDate = (studentId: string, date: string): LeaveRecord | undefined =>
    leaves.find((l) => l.student_id === studentId && date >= l.from_date && date <= l.to_date);

  const rows = roster.map((student) => ({
    student,
    status: draft[student.id] ?? recorded.get(student.id),
    leave: leaveForStudentOnDate(student.id, selectedDate),
  }));

  const changes = rows.filter(
    ({ student, status }) => draft[student.id] && status !== recorded.get(student.id)
  );
  const unmarked = rows.filter(({ status }) => !status).length;
  const saving = saveState === 'saving';

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let onLeave = 0;
    for (const r of rows) {
      if (r.leave) onLeave++;
      else if (r.status === 'present') present++;
      else if (r.status === 'absent') absent++;
      else if (r.status === 'late') late++;
    }
    return { present, absent, late, onLeave, unmarked };
  }, [rows, unmarked]);

  const changeFilter = (apply: () => void) => {
    if (
      saveState === 'saved' ||
      !changes.length ||
      window.confirm('Leave without saving these attendance changes?')
    ) {
      apply();
    }
  };

  const chooseStatus = (studentId: string, status: AttendanceStatus) => {
    setDraft((current) => ({ ...current, [studentId]: status }));
    setSaveState('idle');
  };

  const save = async () => {
    if (!canEditAttendance || !selectedDate || saving || !changes.length) return;
    setSaveState('saving');
    try {
      await markAttendance(
        changes.map(({ student }) => ({
          student_id: student.id,
          status: draft[student.id],
          date: selectedDate,
        }))
      );
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  };

  // Leave Application Modal state
  const [leaveModalStudent, setLeaveModalStudent] = useState<{ id: string; name: string } | null>(null);
  const [leaveFrom, setLeaveFrom] = useState(todayStr);
  const [leaveTo, setLeaveTo] = useState(todayStr);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveError, setLeaveError] = useState('');

  const openLeaveModal = (studentId: string, studentName: string) => {
    setLeaveModalStudent({ id: studentId, name: studentName });
    setLeaveFrom(selectedDate || todayStr);
    setLeaveTo(selectedDate || todayStr);
    setLeaveReason('');
    setLeaveError('');
  };

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveModalStudent || !canEditAttendance) return;
    const dates = enumerateDates(leaveFrom, leaveTo);
    if (dates.length === 0) {
      setLeaveError('End date must be on or after start date (max 14 days).');
      return;
    }
    setLeaveBusy(true);
    setLeaveError('');
    try {
      await markAttendance(
        dates.map((date) => ({
          student_id: leaveModalStudent.id,
          status: 'absent' as const,
          date,
        }))
      );
      const nextLeave: LeaveRecord = {
        id: `leave-${Date.now()}`,
        student_id: leaveModalStudent.id,
        from_date: leaveFrom,
        to_date: leaveTo,
        reason: leaveReason.trim() || 'Approved leave',
        created_at: new Date().toISOString(),
      };
      const updated = [nextLeave, ...leaves];
      setLeaves(updated);
      writeLeaves(schoolId, updated);
      setLeaveModalStudent(null);
    } catch {
      setLeaveError('Could not save leave application. Please try again.');
    } finally {
      setLeaveBusy(false);
    }
  };

  // Quick Add Student Modal (so Admin can add more students directly from Attendance)
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentRoll, setNewStudentRoll] = useState('');
  const [newStudentClass, setNewStudentClass] = useState('Class 10');
  const [newStudentSection, setNewStudentSection] = useState('A');
  const [addingStudent, setAddingStudent] = useState(false);
  const [addStudentError, setAddStudentError] = useState('');

  const submitNewStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddStudents) return;
    if (!newStudentName.trim() || !newStudentRoll.trim()) {
      setAddStudentError('Student name and roll number are required.');
      return;
    }
    setAddingStudent(true);
    setAddStudentError('');
    try {
      await bulkImportStudents([
        {
          name: newStudentName.trim(),
          roll_number: newStudentRoll.trim(),
          class_id: newStudentClass.trim() || 'Class 10',
          section: newStudentSection.trim() || 'A',
        },
      ]);
      setNewStudentName('');
      setNewStudentRoll('');
      setIsAddStudentOpen(false);
    } catch {
      setAddStudentError('Could not add student. Check if roll number already exists.');
    } finally {
      setAddingStudent(false);
    }
  };

  // Saved Register view filters
  const [registerStatusFilter, setRegisterStatusFilter] = useState<'all' | AttendanceStatus | 'leave'>('all');
  const [registerDateFilter, setRegisterDateFilter] = useState<string>('');

  const savedRegisterRows = useMemo(() => {
    const studentMap = new Map(activeStudents.map((s) => [s.id, s]));
    return attendance
      .filter((entry) => studentMap.has(entry.student_id))
      .map((entry) => {
        const student = studentMap.get(entry.student_id)!;
        const leave = leaveForStudentOnDate(entry.student_id, entry.date);
        const displayStatus: AttendanceStatus | 'leave' = leave ? 'leave' : entry.status;
        return { entry, student, leave, displayStatus };
      })
      .filter(({ entry, displayStatus }) => {
        if (registerDateFilter && entry.date !== registerDateFilter) return false;
        if (registerStatusFilter !== 'all' && displayStatus !== registerStatusFilter) return false;
        return true;
      })
      .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  }, [attendance, activeStudents, leaves, registerDateFilter, registerStatusFilter]);

  const saveMessage =
    saveState === 'saved'
      ? 'Attendance saved.'
      : saveState === 'error'
        ? 'Attendance could not be saved. Your changes are still here.'
        : changes.length
          ? `${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}`
          : '';

  return (
    <div className="space-y-5">
      {/* Top Header & Tab Switcher */}
      <div className="bg-white p-4 sm:p-5 rounded-[var(--t-radius-card,1.25rem)] border border-[var(--t-sand)] shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--t-primary)] text-white flex items-center justify-center shrink-0">
            <CalendarCheck className="w-5 h-5 text-[var(--t-accent)]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[var(--t-ink)]">
                {isParent ? 'Attendance' : 'Daily Attendance'}
              </h2>
              {isParent && (
                <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  Read-Only
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {isParent
                ? 'View daily attendance and approved leave records.'
                : 'Mark Present, Absent, Late, or multi-day Leave and view saved records.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAddStudents && (
            <button
              type="button"
              onClick={() => {
                if (selectedClass !== 'All') setNewStudentClass(selectedClass);
                setAddStudentError('');
                setIsAddStudentOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--t-sand)] bg-[var(--t-bg)] px-3 py-2 text-xs font-bold text-[var(--t-primary)] hover:bg-[var(--t-sand)]/60 transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Student</span>
            </button>
          )}

          <div className="flex items-center p-1 bg-[var(--t-bg)] rounded-xl border border-[var(--t-sand)] text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('mark')}
              className={`px-3 py-1.5 rounded-lg transition ${
                activeTab === 'mark'
                  ? 'bg-white text-[var(--t-primary)] shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isParent ? "Today's Attendance" : 'Mark Attendance'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`px-3 py-1.5 rounded-lg transition ${
                activeTab === 'register'
                  ? 'bg-white text-[var(--t-primary)] shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Attendance History ({savedRegisterRows.length})
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'mark' ? (
        <>
          {/* Filters */}
          <section className="school-card" aria-labelledby="attendance-filters-title">
            <h3 id="attendance-filters-title" className="text-sm font-bold text-slate-700">
              {isParent ? 'Filter by date and class' : 'Choose date and class'}
            </h3>
            <fieldset
              disabled={saving}
              data-tour="attendance-filters"
              className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <label className="text-xs font-semibold text-slate-700">
                Date
                <input
                  type="date"
                  className={field}
                  value={selectedDate}
                  onChange={(event) => {
                    const date = event.target.value;
                    changeFilter(() => setSelectedDate(date));
                  }}
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Class
                <select
                  className={field}
                  value={selectedClass}
                  disabled={!classes.length}
                  onChange={(event) => {
                    const name = event.target.value;
                    changeFilter(() => {
                      setSelectedClass(name);
                      setSelectedSection('All');
                    });
                  }}
                >
                  <option value="All">All classes ({activeStudents.length})</option>
                  {classes.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {!isParent && (
                <label className="text-xs font-semibold text-slate-700">
                  Section
                  <select
                    className={field}
                    value={selectedSection}
                    onChange={(event) => {
                      const section = event.target.value;
                      changeFilter(() => setSelectedSection(section));
                    }}
                  >
                    <option value="All">All sections</option>
                    {sections.map((section) => (
                      <option key={section} value={section}>
                        Section {section}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </fieldset>

            {/* Summary Pills */}
            {rows.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Present: {counts.present}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                  Absent: {counts.absent}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Late: {counts.late}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                  Leave: {counts.onLeave}
                </span>
                {counts.unmarked > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    Unmarked: {counts.unmarked}
                  </span>
                )}
              </div>
            )}
          </section>

          {/* Student Roster */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden" aria-labelledby="attendance-students-title">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
              <div>
                <h2 id="attendance-students-title" className="text-lg font-bold">
                  {isParent ? 'Attendance Status' : 'Students'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isParent
                    ? `${rows.length} ${rows.length === 1 ? 'child' : 'children'} enrolled`
                    : `${rows.length} ${rows.length === 1 ? 'student' : 'students'} · ${unmarked} unmarked`}
                </p>
              </div>
              {canEditAttendance && Boolean(unmarked) && (
                <button
                  type="button"
                  disabled={saving || !selectedDate}
                  onClick={() => {
                    const unmarkedStudents = rows.filter(({ status }) => !status);
                    setDraft((current) => ({
                      ...current,
                      ...Object.fromEntries(unmarkedStudents.map(({ student }) => [student.id, 'present' as const])),
                    }));
                    setSaveState('idle');
                  }}
                  className="min-h-10 rounded-xl border border-slate-300 px-3 text-xs font-bold hover:bg-slate-50 transition active:scale-95"
                >
                  Mark remaining present
                </button>
              )}
            </div>

            {!selectedDate || dataState === 'loading' || dataState === 'remote_error' || !rows.length ? (
              <p className="p-4 text-sm text-slate-700" role="status">
                {!selectedDate
                  ? 'Choose a date to see attendance.'
                  : dataState === 'loading'
                    ? 'Loading students…'
                    : dataState === 'remote_error'
                      ? 'Could not load attendance. Refresh the page to try again.'
                      : isParent
                        ? 'No linked students in this class. Contact the school if you expected to see your child.'
                        : 'No students in this class and section.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {rows.map(({ student, status, leave }, index) => {
                  const matchedStatus = statuses.find(({ value }) => value === status);
                  return (
                    <li
                      key={student.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">{student.name}</p>
                          {leave && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                              <CalendarOff className="w-3 h-3" />
                              Leave ({formatDate(leave.from_date)} – {formatDate(leave.to_date)}): {leave.reason}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {student.roll_number} · {student.class_id}
                        </p>
                      </div>

                      {canEditAttendance ? (
                        <div
                          role="group"
                          aria-label={`Attendance for ${student.name}`}
                          data-tour={index === 0 ? 'attendance-roster' : undefined}
                          className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full sm:w-auto"
                        >
                          {statuses.map(({ value, label, active }) => (
                            <button
                              key={value}
                              type="button"
                              disabled={saving}
                              aria-pressed={status === value && !leave}
                              onClick={() => chooseStatus(student.id, value)}
                              className={`min-h-10 rounded-xl border px-3 text-xs font-bold transition active:scale-95 ${
                                status === value && !leave
                                  ? active
                                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => openLeaveModal(student.id, student.name)}
                            className={`min-h-10 rounded-xl border px-3 text-xs font-bold transition active:scale-95 ${
                              leave
                                ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                                : 'border-slate-300 text-slate-700 hover:bg-indigo-50/50'
                            }`}
                          >
                            Leave
                          </button>
                        </div>
                      ) : (
                        <span
                          data-tour={index === 0 ? 'attendance-roster' : undefined}
                          className={`inline-flex items-center self-start rounded-xl border px-3.5 py-1.5 text-xs font-bold ${
                            leave
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                              : matchedStatus?.badge ?? 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {leave
                            ? `${student.name} is On Leave`
                            : matchedStatus
                              ? `${student.name} is ${matchedStatus.label}`
                              : 'Not recorded'}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {canEditAttendance &&
            selectedDate &&
            rows.length > 0 &&
            dataState !== 'loading' &&
            dataState !== 'remote_error' && (
              <div className="sticky bottom-16 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:bottom-4">
                <p role="status" className={saveState === 'error' ? 'text-xs font-semibold text-rose-800' : 'text-xs font-semibold text-slate-700'}>
                  {saveMessage || 'Choose Present, Absent, Late, or Leave.'}
                </p>
                <div className="flex items-center gap-2">
                  {saveState === 'saved' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('register')}
                      className="text-xs font-bold text-[var(--t-primary)] underline"
                    >
                      View in Saved Register →
                    </button>
                  )}
                  <button
                    type="button"
                    data-tour="attendance-save"
                    disabled={saving || changes.length === 0 || saveState === 'saved'}
                    onClick={save}
                    className="school-button"
                  >
                    {saving ? 'Saving…' : 'Save attendance'}
                  </button>
                </div>
              </div>
            )}
        </>
      ) : (
        /* Saved Register Tab: clear place showing all saved attendance & leaves */
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Saved Attendance Register</h3>
              <p className="text-xs text-slate-500">
                All saved daily attendance and leave records ({savedRegisterRows.length})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                aria-label="Filter saved register by date"
                value={registerDateFilter}
                onChange={(e) => setRegisterDateFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800"
              />
              {registerDateFilter && (
                <button
                  type="button"
                  onClick={() => setRegisterDateFilter('')}
                  className="text-xs font-semibold text-slate-600 underline"
                >
                  All dates
                </button>
              )}
              <select
                aria-label="Filter saved register by status"
                value={registerStatusFilter}
                onChange={(e) => setRegisterStatusFilter(e.target.value as typeof registerStatusFilter)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800"
              >
                <option value="all">All statuses</option>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
                <option value="leave">Leave</option>
              </select>
            </div>
          </div>

          {savedRegisterRows.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No saved attendance records match this filter yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Class</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {savedRegisterRows.map(({ entry, student, leave, displayStatus }) => {
                    const matched = statuses.find((s) => s.value === entry.status);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-800">
                          {formatDate(entry.date)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 block">{student.name}</span>
                          <span className="text-slate-500">{student.roll_number}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                          {student.class_id} · Sec {student.section}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 font-bold ${
                              displayStatus === 'leave'
                                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                                : matched?.badge ?? 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            {displayStatus === 'leave' ? 'Leave' : matched?.label ?? entry.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {leave ? `${leave.reason} (${formatDate(leave.from_date)} – ${formatDate(leave.to_date)})` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Multi-Day Leave Application Modal */}
      {leaveModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={submitLeave}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Student Leave</h3>
                <p className="text-xs text-slate-500">{leaveModalStudent.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setLeaveModalStudent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="font-semibold text-slate-700">
                From Date
                <input
                  type="date"
                  required
                  value={leaveFrom}
                  onChange={(e) => setLeaveFrom(e.target.value)}
                  className={field}
                />
              </label>
              <label className="font-semibold text-slate-700">
                To Date
                <input
                  type="date"
                  required
                  value={leaveTo}
                  onChange={(e) => setLeaveTo(e.target.value)}
                  className={field}
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Leave Reason / Application Note
              <input
                type="text"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="e.g. Fever (3 days application)"
                className={field}
              />
            </label>

            {leaveError && <p className="text-xs font-semibold text-rose-700">{leaveError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLeaveModalStudent(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={leaveBusy}
                className="school-button text-xs"
              >
                {leaveBusy ? 'Saving…' : 'Save Leave'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Add Student Modal (Admin) */}
      {isAddStudentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={submitNewStudent}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[var(--t-primary)]" />
                <h3 className="text-base font-bold text-slate-900">Add Student to Roster</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddStudentOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block font-semibold text-slate-700">
                Student Name
                <input
                  type="text"
                  required
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  placeholder="e.g. Ayesha Khan"
                  className={field}
                />
              </label>
              <label className="block font-semibold text-slate-700">
                Roll Number
                <input
                  type="text"
                  required
                  value={newStudentRoll}
                  onChange={(e) => setNewStudentRoll(e.target.value)}
                  placeholder="e.g. 10-A-02"
                  className={field}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold text-slate-700">
                  Class
                  <input
                    type="text"
                    required
                    value={newStudentClass}
                    onChange={(e) => setNewStudentClass(e.target.value)}
                    className={field}
                  />
                </label>
                <label className="block font-semibold text-slate-700">
                  Section
                  <input
                    type="text"
                    required
                    value={newStudentSection}
                    onChange={(e) => setNewStudentSection(e.target.value)}
                    className={field}
                  />
                </label>
              </div>
            </div>

            {addStudentError && <p className="text-xs font-semibold text-rose-700">{addStudentError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddStudentOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingStudent}
                className="school-button text-xs"
              >
                {addingStudent ? 'Adding…' : 'Add Student'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
