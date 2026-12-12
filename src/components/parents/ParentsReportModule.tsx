import { formatDate } from '../../lib/dates';
import React, { useState, useMemo } from 'react';
import {
  Users,
  AlertTriangle,
  BookOpen,
  Printer,
  Edit3,
  X,
  Search,
  MessageCircle,
  CheckCircle2,
  Sparkles,
  Info,
} from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import { ParentReportCard, ParentVigilanceLevel } from '../../types';

export const ParentsReportModule: React.FC = () => {
  const {
    currentUser,
    currentSchool,
    parentsReports,
    saveParentReportCard,
    students,
    fees,
  } = useSchoolData();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'attention_needed' | 'proactive' | 'multi_kid'
  >('all');
  const [editingCard, setEditingCard] = useState<ParentReportCard | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [printCard, setPrintCard] = useState<ParentReportCard | null>(null);

  const canAccess = currentUser?.role === 'admin' || currentUser?.role === 'teacher';

  // Use saved parent follow-up cards; if none exist yet, build a starter list from enrolled students
  const schoolReports = useMemo(() => {
    const existing = parentsReports.filter((r) => r.school_id === currentSchool?.id);
    if (existing.length > 0 || !currentSchool) return existing;

    const byParent = new Map<string, typeof students>();
    for (const s of students) {
      if (s.is_deleted) continue;
      const key = s.parent_id || s.parent_email || s.parent_phone || `student-${s.id}`;
      const list = byParent.get(key);
      if (list) list.push(s);
      else byParent.set(key, [s]);
    }

    return Array.from(byParent.entries()).map(([key, kids]): ParentReportCard => {
      const first = kids[0];
      const hasPendingFee = kids.some((k) =>
        fees.some((f) => f.student_id === k.id && f.status === 'pending')
      );
      return {
        id: `followup-${key}`,
        school_id: currentSchool.id,
        parent_id: first.parent_id || key,
        parent_name: first.parent_name || `${first.name}'s Parent`,
        parent_email: first.parent_email || '',
        parent_phone: first.parent_phone || '',
        children_count: kids.length,
        children: kids.map((k) => ({
          student_id: k.id,
          student_name: k.name,
          class_id: k.class_id,
          section: k.section,
          roll_number: k.roll_number,
        })),
        vigilance_level: 'cooperative',
        engagement_score: 75,
        metrics: {
          logins_last_30_days: 0,
          days_since_last_active: 0,
          last_active_at: new Date().toISOString(),
          diary_read_rate: 0,
          queries_asked_count: 0,
          alerts_acknowledged_count: 0,
          fee_payment_punctuality: hasPendingFee ? 'requires_reminders' : 'prompt',
          usage_frequency: 'weekly',
        },
        teacher_notes: 'No follow-up note added yet.',
        extense_attention_needed: false,
        attention_reason: '',
        updated_at: new Date().toISOString(),
      };
    });
  }, [parentsReports, currentSchool, students, fees]);

  const filteredReports = useMemo(() => {
    return schoolReports.filter((card) => {
      const query = searchQuery.toLowerCase();
      const matchesParent =
        card.parent_name.toLowerCase().includes(query) ||
        card.parent_email.toLowerCase().includes(query) ||
        card.parent_phone.includes(query);
      const matchesChild = card.children.some(
        (c) =>
          c.student_name.toLowerCase().includes(query) ||
          c.class_id.toLowerCase().includes(query)
      );

      if (!matchesParent && !matchesChild) return false;
      if (filterMode === 'attention_needed') return card.extense_attention_needed;
      if (filterMode === 'proactive') return card.vigilance_level === 'proactive';
      if (filterMode === 'multi_kid') return card.children_count > 1;
      return true;
    });
  }, [schoolReports, searchQuery, filterMode]);

  const kpiStats = useMemo(() => {
    const total = schoolReports.length;
    if (total === 0) {
      return {
        totalParents: 0,
        totalChildren: 0,
        attentionNeededCount: 0,
        proactiveCount: 0,
        avgDiaryReadRate: 0,
      };
    }
    const totalKids = schoolReports.reduce((acc, c) => acc + c.children_count, 0);
    const attentionNeeded = schoolReports.filter((c) => c.extense_attention_needed).length;
    const proactive = schoolReports.filter((c) => c.vigilance_level === 'proactive').length;
    const sumRead = schoolReports.reduce((acc, c) => acc + c.metrics.diary_read_rate, 0);

    return {
      totalParents: total,
      totalChildren: totalKids,
      attentionNeededCount: attentionNeeded,
      proactiveCount: proactive,
      avgDiaryReadRate: Math.round(sumRead / total),
    };
  }, [schoolReports]);

  const [formData, setFormData] = useState<{
    teacher_notes: string;
    extense_attention_needed: boolean;
    attention_reason: string;
    vigilance_level: ParentVigilanceLevel;
  }>({
    teacher_notes: '',
    extense_attention_needed: false,
    attention_reason: '',
    vigilance_level: 'cooperative',
  });

  const handleOpenEdit = (card: ParentReportCard) => {
    setEditingCard(card);
    setFormData({
      teacher_notes: card.teacher_notes || '',
      extense_attention_needed: card.extense_attention_needed,
      attention_reason: card.attention_reason || '',
      vigilance_level: card.vigilance_level,
    });
    setIsModalOpen(true);
  };

  const handleSaveNotes = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;

    const updatedCard: ParentReportCard = {
      ...editingCard,
      teacher_notes: formData.teacher_notes,
      extense_attention_needed: formData.extense_attention_needed,
      attention_reason: formData.attention_reason,
      vigilance_level: formData.vigilance_level,
      last_contacted_date: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    saveParentReportCard(updatedCard);
    setIsModalOpen(false);
  };

  if (!canAccess) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center max-w-xl mx-auto my-8">
        <AlertTriangle className="w-8 h-8 text-amber-700 mx-auto mb-2" />
        <h2 className="text-lg font-bold text-amber-950">Teachers &amp; Admin Only</h2>
        <p className="mt-1 text-xs text-amber-800">
          This page is only for teachers and school administration to track parent follow-ups.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Clear explanation of what Parent Follow-up is for */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--t-primary)] text-white flex items-center justify-center shrink-0">
          <Info className="w-5 h-5 text-[var(--t-accent)]" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">What is Parent Follow-up?</h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
            Teachers and Admin use this page to see which parents are checking daily homework and fees, and which parents need a reminder call or WhatsApp follow-up.
          </p>
        </div>
      </div>

      {/* Simple Summary Numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Total Parents</p>
            <p className="text-xl font-bold text-slate-900">{kpiStats.totalParents}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-rose-700">Needs Follow-Up</p>
            <p className="text-xl font-bold text-rose-700">{kpiStats.attentionNeededCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Active Parents</p>
            <p className="text-xl font-bold text-emerald-700">{kpiStats.proactiveCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Homework Checked</p>
            <p className="text-xl font-bold text-teal-700">{kpiStats.avgDiaryReadRate}%</p>
          </div>
        </div>
      </div>

      {/* Simple Filter Pills & Search */}
      <div
        data-tour="parents-report-tools"
        className="bg-white rounded-2xl p-3.5 border border-slate-200 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-full transition ${
              filterMode === 'all'
                ? 'bg-[var(--t-primary)] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({schoolReports.length})
          </button>
          <button
            onClick={() => setFilterMode('attention_needed')}
            className={`px-3 py-1.5 rounded-full transition ${
              filterMode === 'attention_needed'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-100 text-rose-700 hover:bg-rose-50'
            }`}
          >
            Needs Follow-Up ({kpiStats.attentionNeededCount})
          </button>
          <button
            onClick={() => setFilterMode('proactive')}
            className={`px-3 py-1.5 rounded-full transition ${
              filterMode === 'proactive'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            Active ({kpiStats.proactiveCount})
          </button>
          <button
            onClick={() => setFilterMode('multi_kid')}
            className={`px-3 py-1.5 rounded-full transition ${
              filterMode === 'multi_kid'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            2+ Children
          </button>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:flex-initial">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search parent, student or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[var(--t-primary)] bg-slate-50"
          />
        </div>
      </div>

      {/* Parent Cards List */}
      {filteredReports.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-200">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800">No Follow-Up Records Yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
            Add students to your school or adjust your search/filter to see parent follow-up details here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredReports.map((card) => {
            const isAttention = card.extense_attention_needed;
            const cleanPhone = (card.parent_phone || '').replace(/\D/g, '');
            return (
              <div
                key={card.id}
                className={`bg-white rounded-2xl border overflow-hidden ${
                  isAttention ? 'border-rose-300' : 'border-slate-200'
                }`}
              >
                {/* Parent Header */}
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{card.parent_name}</h3>
                      {isAttention ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          Needs Follow-Up
                        </span>
                      ) : card.vigilance_level === 'proactive' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                          Regular
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500">
                      {card.parent_phone || 'No phone'}
                      {card.parent_email ? ` · ${card.parent_email}` : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {card.children.map((child) => (
                        <span
                          key={child.student_id}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800"
                        >
                          <span>{child.student_name}</span>
                          <span className="text-slate-500">({child.class_id})</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cleanPhone && (
                      <a
                        href={`https://wa.me/${cleanPhone}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(card)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Add Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrintCard(card);
                        setTimeout(() => window.print(), 200);
                      }}
                      title="Print summary"
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Simple 1-Row Stats + Teacher Note */}
                <div className="px-4 py-3 sm:px-5 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-slate-700">
                    <span>
                      Homework Checked: <strong>{card.metrics.diary_read_rate}%</strong>
                    </span>
                    <span>
                      App Visits: <strong>{card.metrics.logins_last_30_days}/mo</strong>
                    </span>
                    <span>
                      Fees:{' '}
                      <strong
                        className={
                          card.metrics.fee_payment_punctuality === 'prompt'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {card.metrics.fee_payment_punctuality === 'prompt' ? 'On Time' : 'Reminder Needed'}
                      </strong>
                    </span>
                  </div>

                  <div className="text-slate-600">
                    <span className="font-semibold text-slate-800">Note:</span>{' '}
                    {card.teacher_notes || 'No note yet'}
                    {card.last_contacted_date && (
                      <span className="text-slate-400 ml-2">
                        ({formatDate(card.last_contacted_date)})
                      </span>
                    )}
                  </div>
                </div>

                {isAttention && card.attention_reason && (
                  <div className="px-4 py-2.5 bg-rose-50 border-t border-rose-200 flex items-center gap-2 text-xs text-rose-900">
                    <CheckCircle2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      <strong>Follow-up reason:</strong> {card.attention_reason}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Note Modal */}
      {isModalOpen && editingCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Parent Follow-Up Note</h3>
                <p className="text-xs text-slate-500">{editingCard.parent_name}</p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNotes} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Parent Status</label>
                <select
                  value={formData.vigilance_level}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      vigilance_level: e.target.value as ParentVigilanceLevel,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-slate-900 bg-slate-50"
                >
                  <option value="proactive">Active (Checks homework regularly)</option>
                  <option value="cooperative">Regular (Cooperative)</option>
                  <option value="passive">Needs Reminders</option>
                  <option value="neglectful">Inactive (Needs Follow-Up)</option>
                </select>
              </div>

              <div className="p-3 bg-rose-50/70 rounded-xl border border-rose-200 space-y-2">
                <label className="flex items-center gap-2 font-bold text-rose-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.extense_attention_needed}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        extense_attention_needed: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 text-rose-600 rounded"
                  />
                  <span>Mark as Needs Follow-Up</span>
                </label>
                {formData.extense_attention_needed && (
                  <textarea
                    rows={2}
                    value={formData.attention_reason}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, attention_reason: e.target.value }))
                    }
                    placeholder="Why does this parent need follow-up?"
                    className="w-full px-3 py-1.5 rounded-lg border border-rose-200 text-slate-900 bg-white"
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Teacher Note</label>
                <textarea
                  rows={3}
                  value={formData.teacher_notes}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, teacher_notes: e.target.value }))
                  }
                  placeholder="Write call or meeting notes here..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 bg-slate-50"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[var(--t-primary)] text-white font-bold cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Summary (Visible during window.print) */}
      {printCard && (
        <div className="hidden print:block fixed inset-0 bg-white p-8 z-50 text-slate-900">
          <div className="border-2 border-slate-800 p-6 rounded-lg max-w-2xl mx-auto">
            <div className="text-center border-b-2 border-slate-800 pb-4 mb-4">
              <h1 className="text-xl font-bold uppercase">{currentSchool?.name}</h1>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                Parent Follow-Up Summary
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs mb-4 pb-4 border-b border-slate-200">
              <div>
                <p><strong>Parent Name:</strong> {printCard.parent_name}</p>
                <p><strong>Phone:</strong> {printCard.parent_phone || '—'}</p>
              </div>
              <div className="text-right">
                <p><strong>Status:</strong> {printCard.extense_attention_needed ? 'Needs Follow-Up' : 'Regular'}</p>
                <p><strong>Homework Checked:</strong> {printCard.metrics.diary_read_rate}%</p>
              </div>
            </div>

            <div className="mb-4 text-xs">
              <p className="font-bold mb-1">Children ({printCard.children_count}):</p>
              <ul className="list-disc pl-5 space-y-0.5">
                {printCard.children.map((c) => (
                  <li key={c.student_id}>
                    {c.student_name} — {c.class_id} (Sec {c.section}, Roll: {c.roll_number})
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-300 pt-3 text-xs mb-8">
              <p><strong>Teacher Note:</strong> {printCard.teacher_notes}</p>
              {printCard.extense_attention_needed && printCard.attention_reason && (
                <p className="mt-2 text-rose-800 font-bold">
                  <strong>Follow-up reason:</strong> {printCard.attention_reason}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs pt-8 border-t border-slate-300">
              <div className="text-center">
                <div className="w-36 border-b border-slate-600 mb-1" />
                <span>Class Teacher</span>
              </div>
              <div className="text-center">
                <div className="w-36 border-b border-slate-600 mb-1" />
                <span>School Office</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
