import React, { useState, useEffect, useMemo } from 'react';
import { MessageSquare, Search, Send, Users } from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import { Student, Fee } from '../../types';

const DEFAULT_TEMPLATES = [
  {
    id: 'fee_reminder',
    name: 'Fee Reminder',
    text: 'Assalam-o-Alaikum {parent_name},\n\nThis is a reminder from {school_name} regarding pending tuition fee for {student_name} (Roll No: {roll_number}).\nAmount: PKR {amount}\nDue Date: {due_date}\n\nPlease clear the fee at your earliest convenience. Thank you!',
  },
  {
    id: 'absence_alert',
    name: 'Absent Alert',
    text: 'Assalam-o-Alaikum {parent_name},\n\nYour child {student_name} (Roll No: {roll_number}) is absent today at {school_name}. Please check today\'s homework in the school app.\n\nRegards,\n{school_name}',
  },
  {
    id: 'exam_datesheet',
    name: 'Exam Schedule',
    text: 'Assalam-o-Alaikum {parent_name},\n\nExams for {student_name} are starting soon at {school_name}. Please check the Exam Schedule in the school app.\n\nRegards,\n{school_name}',
  },
  {
    id: 'general_circular',
    name: 'Holiday Notice',
    text: 'Assalam-o-Alaikum {parent_name},\n\nSchool will remain closed tomorrow at {school_name}. Please check the Notices section in the school app for details.\n\nRegards,\n{school_name}',
  },
];

interface NotificationDispatcherProps {
  initialMessageText?: string;
}

export const NotificationDispatcher: React.FC<NotificationDispatcherProps> = ({ initialMessageText }) => {
  const { currentSchool, students, fees } = useSchoolData();

  const [audienceFilter, setAudienceFilter] = useState<'all' | 'defaulters'>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [messageTemplate, setMessageTemplate] = useState<string>(() => {
    return initialMessageText || DEFAULT_TEMPLATES[0].text;
  });

  useEffect(() => {
    if (initialMessageText) {
      setMessageTemplate(initialMessageText);
    }
  }, [initialMessageText]);

  const uniqueClasses = useMemo(
    () => Array.from(new Set(students.filter((s) => !s.is_deleted).map((s) => s.class_id))).sort(),
    [students]
  );

  const recipients = useMemo(() => {
    return students
      .filter((s) => !s.is_deleted)
      .map((student) => {
        const fee = fees.find((f) => f.student_id === student.id && f.status === 'pending');
        const phone = student.parent_phone || '';
        return {
          student,
          fee,
          isDefaulter: Boolean(fee),
          phone,
        };
      })
      .filter((item) => {
        if (audienceFilter === 'defaulters' && !item.isDefaulter) return false;
        if (selectedClass !== 'all' && item.student.class_id !== selectedClass) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            item.student.name.toLowerCase().includes(q) ||
            (item.student.parent_name || '').toLowerCase().includes(q) ||
            item.student.roll_number.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [students, fees, audienceFilter, selectedClass, searchQuery]);

  const renderMessage = (template: string, student: Student, fee?: Fee): string => {
    const schoolName = currentSchool?.name || 'School';
    const parentName = student.parent_name || 'Parent';
    const amount = fee ? fee.amount.toLocaleString() : '0';
    const dueDate = fee ? fee.due_date : 'Soon';

    return template
      .replace(/{parent_name}/g, parentName)
      .replace(/{student_name}/g, student.name)
      .replace(/{roll_number}/g, student.roll_number)
      .replace(/{school_name}/g, schoolName)
      .replace(/{amount}/g, amount)
      .replace(/{due_date}/g, dueDate);
  };

  return (
    <div className="space-y-4">
      {/* Simple Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Send WhatsApp Alerts to Parents
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              1. Pick a message below &nbsp;·&nbsp; 2. Click &quot;Send on WhatsApp&quot; next to any parent&apos;s name.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Step 1: Message Picker & Editor */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">1. Choose Message</h3>

          <div className="grid grid-cols-2 gap-2">
            {DEFAULT_TEMPLATES.map((tmpl) => (
              <button
                key={tmpl.id}
                type="button"
                onClick={() => setMessageTemplate(tmpl.text)}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-800 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 transition text-left"
              >
                {tmpl.name}
              </button>
            ))}
          </div>

          <textarea
            rows={7}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full text-xs sm:text-sm leading-relaxed p-3 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-emerald-600 focus:bg-white focus:outline-hidden"
            placeholder="Write your WhatsApp message here..."
          />
        </div>

        {/* Step 2: Parent List with 1-Click Send */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-600" />
              <span>2. Send to Parent ({recipients.length})</span>
            </h3>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setAudienceFilter('all')}
                className={`px-3 py-1 rounded-full font-bold transition ${
                  audienceFilter === 'all'
                    ? 'bg-[var(--t-primary)] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                All Students
              </button>
              <button
                type="button"
                onClick={() => setAudienceFilter('defaulters')}
                className={`px-3 py-1 rounded-full font-bold transition ${
                  audienceFilter === 'defaulters'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Fee Pending
              </button>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-700"
              >
                <option value="all">All Classes</option>
                {uniqueClasses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or parent name..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:bg-white focus:outline-hidden"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[360px] overflow-y-auto">
            {recipients.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No students found for this filter.
              </p>
            ) : (
              recipients.map((item) => {
                const cleanPhone = item.phone.replace(/[^0-9]/g, '');
                const text = renderMessage(messageTemplate, item.student, item.fee);
                return (
                  <div
                    key={item.student.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {item.student.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {item.student.class_id} · Parent: {item.student.parent_name || 'N/A'}
                        {item.phone ? ` · ${item.phone}` : ' · No phone number'}
                      </p>
                      {item.isDefaulter && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-bold">
                          Fee Pending: Rs. {item.fee?.amount.toLocaleString()}
                        </span>
                      )}
                    </div>

                    {cleanPhone ? (
                      <a
                        href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send on WhatsApp</span>
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400 font-medium shrink-0">
                        Add phone in Student settings
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
