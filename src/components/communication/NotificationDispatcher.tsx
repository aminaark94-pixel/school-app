import React, { useState, useEffect, useMemo } from 'react';
import { Check, ChevronRight, MessageSquare, Search, Send, Users } from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import { Student, Fee } from '../../types';

const DEFAULT_TEMPLATES = [
  {
    id: 'fee_reminder',
    name: 'Fee Reminder (Personalized)',
    text: 'Assalam-o-Alaikum {parent_name}, aap ke bachay {student_name} ({class_id}) ki Rs. {amount} school fee pending hai (Due: {due_date}). Please jaldi pay kar dein. Shukriya — {school_name}',
  },
  {
    id: 'absence_alert',
    name: 'Absent Alert',
    text: 'Assalam-o-Alaikum {parent_name}, aap ka bacha {student_name} ({class_id}) aaj school se absent hai. Please app mein aaj ka homework check kar lein. — {school_name}',
  },
  {
    id: 'exam_datesheet',
    name: 'Exam Schedule',
    text: 'Assalam-o-Alaikum {parent_name}, {student_name} ({class_id}) ke exams jald shuru ho rahe hain. App mein Exam Schedule check kar lein. — {school_name}',
  },
  {
    id: 'general_circular',
    name: 'Holiday Notice',
    text: 'Assalam-o-Alaikum {parent_name}, kal {school_name} band rahega. Tafseel app ke Notices section mein dekh lein.',
  },
];

interface NotificationDispatcherProps {
  initialMessageText?: string;
}

export const NotificationDispatcher: React.FC<NotificationDispatcherProps> = ({ initialMessageText }) => {
  const { currentSchool, students, fees } = useSchoolData();

  const [audienceFilter, setAudienceFilter] = useState<'defaulters' | 'all'>('defaulters');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [queueIndex, setQueueIndex] = useState<number | null>(null);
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

  // Auto-select visible unpaid parents when switching to Fee Pending
  useEffect(() => {
    setSelectedIds(new Set(recipients.map((r) => r.student.id)));
    setQueueIndex(null);
  }, [audienceFilter, selectedClass, recipients.length]);

  const buildWhatsAppMessage = (baseText: string, student: Student, fee?: Fee): string => {
    const schoolName = currentSchool?.name || 'High Star School';
    const parentName = student.parent_name || 'Parent';
    const amount = fee ? fee.amount.toLocaleString() : '0';
    const dueDate = fee ? fee.due_date : 'Soon';

    const replaced = baseText
      .replace(/{parent_name}/g, parentName)
      .replace(/{student_name}/g, student.name)
      .replace(/{class_id}/g, student.class_id)
      .replace(/{roll_number}/g, student.roll_number)
      .replace(/{school_name}/g, schoolName)
      .replace(/{amount}/g, amount)
      .replace(/{due_date}/g, dueDate);

    if (replaced === baseText && !baseText.includes(student.name)) {
      return `${baseText}\n\nStudent: ${student.name} (${student.class_id})\nFrom: ${schoolName}`;
    }
    return replaced;
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedList = useMemo(
    () => recipients.filter((r) => selectedIds.has(r.student.id)),
    [recipients, selectedIds]
  );

  const openWhatsAppFor = (item: (typeof recipients)[number]) => {
    const cleanPhone = item.phone.replace(/[^0-9]/g, '');
    const text = buildWhatsAppMessage(messageTemplate, item.student, item.fee);
    const href = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(href, '_blank', 'noopener,noreferrer');
    setSentIds((prev) => new Set(prev).add(item.student.id));
  };

  const startGuidedSend = () => {
    if (selectedList.length === 0) return;
    setQueueIndex(0);
    openWhatsAppFor(selectedList[0]);
  };

  const sendNextInQueue = () => {
    if (queueIndex === null) return;
    const nextIdx = queueIndex + 1;
    if (nextIdx >= selectedList.length) {
      setQueueIndex(null);
      return;
    }
    setQueueIndex(nextIdx);
    openWhatsAppFor(selectedList[nextIdx]);
  };

  const sampleRecipient = selectedList[0] || recipients[0];

  return (
    <div className="space-y-4">
      {/* Clear explanation */}
      <div className="bg-emerald-50/80 rounded-2xl border border-emerald-200 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-emerald-950">
              Personalized WhatsApp Alerts
            </h2>
            <p className="text-xs sm:text-sm text-emerald-900 mt-1 leading-relaxed">
              Filter <strong>Fee Pending</strong> parents, tick who to message, and send each parent their exact pending amount and child&apos;s name automatically filled in.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Step 1: Pick or Write Message */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Step 1: Message Template</h3>
            <p className="text-xs text-slate-500">Har parent ko uska apna naam aur pending amount khud fill hoga:</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DEFAULT_TEMPLATES.map((tmpl) => (
              <button
                key={tmpl.id}
                type="button"
                onClick={() => setMessageTemplate(tmpl.text)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition text-left ${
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
            rows={5}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full text-xs sm:text-sm leading-relaxed p-3 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-emerald-600 focus:bg-white focus:outline-hidden"
            placeholder="Write your WhatsApp message here..."
          />

          {sampleRecipient && (
            <div className="rounded-xl bg-[#EFEAE2] p-3 border border-slate-200 space-y-1">
              <p className="text-[11px] font-bold text-emerald-900">
                Preview for {sampleRecipient.student.parent_name || 'Parent'}:
              </p>
              <p className="text-xs text-slate-800 bg-white rounded-lg p-2.5 leading-relaxed">
                {buildWhatsAppMessage(messageTemplate, sampleRecipient.student, sampleRecipient.fee)}
              </p>
            </div>
          )}
        </div>

        {/* Step 2: Select Unpaid Parents & Send */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Step 2: Select Parents ({selectedList.length} selected)</span>
              </h3>
              <p className="text-xs text-slate-500">Sirf unpaid parents tick karein aur ek sath send queue chalayein.</p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setAudienceFilter('defaulters')}
                className={`px-3 py-1 rounded-full font-bold transition ${
                  audienceFilter === 'defaulters'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Fee Pending Only
              </button>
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

          {/* 1-Go Guided Queue Bar */}
          {selectedList.length > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              {queueIndex === null ? (
                <>
                  <span className="text-xs font-bold text-emerald-950">
                    {selectedList.length} {selectedList.length === 1 ? 'parent' : 'parents'} ready with personalized message
                  </span>
                  <button
                    type="button"
                    onClick={startGuidedSend}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send All ({selectedList.length}) Step-by-Step</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs font-bold text-emerald-950">
                    Sending {queueIndex + 1} of {selectedList.length}: {selectedList[queueIndex]?.student.parent_name || 'Parent'}
                  </span>
                  <button
                    type="button"
                    onClick={sendNextInQueue}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <span>
                      {queueIndex + 1 < selectedList.length
                        ? `Next Parent (${queueIndex + 2}/${selectedList.length})`
                        : 'Finish Queue'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[320px] overflow-y-auto">
            {recipients.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No unpaid students found for this filter.
              </p>
            ) : (
              recipients.map((item) => {
                const isSelected = selectedIds.has(item.student.id);
                const isSent = sentIds.has(item.student.id);
                return (
                  <div
                    key={item.student.id}
                    onClick={() => toggleSelect(item.student.id)}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="mt-1 rounded accent-emerald-600"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {item.student.name}
                          </p>
                          {item.isDefaulter && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-bold">
                              Unpaid: Rs. {item.fee?.amount.toLocaleString()}
                            </span>
                          )}
                          {isSent && (
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                              <Check className="w-3 h-3" /> Opened
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          Parent: {item.student.parent_name || 'Parent'} · {item.student.class_id}
                          {item.phone ? ` · ${item.phone}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openWhatsAppFor(item);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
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
