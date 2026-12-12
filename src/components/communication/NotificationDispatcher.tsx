import React, { useState, useEffect, useMemo } from 'react';
import { MessageSquare, Search, Send, Users } from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import { Student, Fee } from '../../types';

const DEFAULT_TEMPLATES = [
  {
    id: 'fee_reminder',
    name: 'Fee Reminder',
    text: 'Assalam-o-Alaikum, this is a reminder regarding your child\'s pending school fee. Please clear the fee at your earliest convenience. Thank you!',
  },
  {
    id: 'absence_alert',
    name: 'Absent Alert',
    text: 'Assalam-o-Alaikum, your child is marked absent today. Please check today\'s homework in the school app.',
  },
  {
    id: 'exam_datesheet',
    name: 'Exam Schedule',
    text: 'Assalam-o-Alaikum, school exams are starting soon. Please check the Exam Schedule in the school app.',
  },
  {
    id: 'general_circular',
    name: 'Holiday Notice',
    text: 'Assalam-o-Alaikum, school will remain closed tomorrow. Please check the Notices section in the school app for details.',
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

  const buildWhatsAppMessage = (baseText: string, student: Student, fee?: Fee): string => {
    const schoolName = currentSchool?.name || 'School';
    const parentName = student.parent_name || 'Parent';
    const amount = fee ? fee.amount.toLocaleString() : '0';
    const dueDate = fee ? fee.due_date : 'Soon';

    const replaced = baseText
      .replace(/{parent_name}/g, parentName)
      .replace(/{student_name}/g, student.name)
      .replace(/{roll_number}/g, student.roll_number)
      .replace(/{school_name}/g, schoolName)
      .replace(/{amount}/g, amount)
      .replace(/{due_date}/g, dueDate);

    // If the user wrote a plain message without tags, include student & school context clearly
    if (replaced === baseText && !baseText.includes(student.name)) {
      return `${baseText}\n\nStudent: ${student.name} (${student.class_id})\nFrom: ${schoolName}`;
    }
    return replaced;
  };

  return (
    <div className="space-y-4">
      {/* Crystal-clear explanation of what WhatsApp Alerts does */}
      <div className="bg-emerald-50/80 rounded-2xl border border-emerald-200 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-emerald-950">
              What is WhatsApp Alerts?
            </h2>
            <p className="text-xs sm:text-sm text-emerald-900 mt-1 leading-relaxed">
              This tool lets you send <strong>Fee Reminders, Absent Alerts, Exam Dates, or Holiday Notices</strong> directly to parents on WhatsApp in 1 click — without saving their phone numbers.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Step 1: Pick or Write Message */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 1: Pick or Write Message</h3>
            <p className="text-xs text-slate-500">Tap any ready-made message or type your own:</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DEFAULT_TEMPLATES.map((tmpl) => (
              <button
                key={tmpl.id}
                type="button"
                onClick={() => setMessageTemplate(tmpl.text)}
                className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition text-left ${
                  messageTemplate === tmpl.text
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                }`}
              >
                {tmpl.name}
              </button>
            ))}
          </div>

          <textarea
            rows={6}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full text-xs sm:text-sm leading-relaxed p-3 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-emerald-600 focus:bg-white focus:outline-hidden"
            placeholder="Write your WhatsApp message here..."
          />
        </div>

        {/* Step 2: Pick Parent & Click Send on WhatsApp */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Step 2: Click &quot;Send on WhatsApp&quot; ({recipients.length})</span>
              </h3>
              <p className="text-xs text-slate-500">Opens WhatsApp with the message ready to send.</p>
            </div>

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

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[340px] overflow-y-auto">
            {recipients.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No students found.
              </p>
            ) : (
              recipients.map((item) => {
                const cleanPhone = item.phone.replace(/[^0-9]/g, '');
                const text = buildWhatsAppMessage(messageTemplate, item.student, item.fee);
                const whatsappHref = cleanPhone
                  ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
                  : `https://wa.me/?text=${encodeURIComponent(text)}`;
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
                        {item.student.class_id} · Parent: {item.student.parent_name || 'Parent'}
                        {item.phone ? ` · ${item.phone}` : ''}
                      </p>
                      {item.isDefaulter && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-bold">
                          Fee Pending: Rs. {item.fee?.amount.toLocaleString()}
                        </span>
                      )}
                    </div>

                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{cleanPhone ? 'Send on WhatsApp' : 'Pick Contact in WhatsApp'}</span>
                    </a>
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
