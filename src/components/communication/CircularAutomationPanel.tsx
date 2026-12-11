import { todayPK, formatDate } from '../../lib/dates';
import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Sparkles,
  CheckCircle2,
  Megaphone,
  Smartphone,
  ChevronDown,
  ChevronUp,
  Sliders,
  Check,
  CreditCard,
} from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import {
  AUTOMATED_HOLIDAY_RULES,
  AUTOMATED_FEE_RULES,
  AutomatedCircularRule,
  getUpcomingMilestones,
} from '../../lib/circularAutomation';

interface Props {
  onSelectForBroadcast?: (text: string) => void;
  onNavigateToNotices?: () => void;
}

export const CircularAutomationPanel: React.FC<Props> = ({
  onSelectForBroadcast,
}) => {
  const { currentSchool, addNotice, notices } = useSchoolData();

  const [activeTab, setActiveTab] = useState<'all' | 'holidays' | 'fees'>('all');
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isPopulatingAll, setIsPopulatingAll] = useState(false);

  const [autoPublishEnabled, setAutoPublishEnabled] = useState(() => {
    return localStorage.getItem('sms_auto_publish_circulars_v1') !== 'false';
  });
  const [autoBroadcastEnabled, setAutoBroadcastEnabled] = useState(() => {
    return localStorage.getItem('sms_auto_broadcast_circulars_v1') === 'true';
  });

  const handleToggleAutoPublish = (enabled: boolean) => {
    setAutoPublishEnabled(enabled);
    localStorage.setItem('sms_auto_publish_circulars_v1', String(enabled));
  };

  const handleToggleAutoBroadcast = (enabled: boolean) => {
    setAutoBroadcastEnabled(enabled);
    localStorage.setItem('sms_auto_broadcast_circulars_v1', String(enabled));
  };

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthName = now.toLocaleString('default', { month: 'long' });

  const nextMilestone = useMemo(() => {
    return getUpcomingMilestones(now)[0];
  }, []);

  const displayedRules = useMemo(() => {
    if (activeTab === 'holidays') return AUTOMATED_HOLIDAY_RULES;
    if (activeTab === 'fees') return AUTOMATED_FEE_RULES;
    return [...AUTOMATED_FEE_RULES, ...AUTOMATED_HOLIDAY_RULES];
  }, [activeTab]);

  const isCircularPublished = (rule: AutomatedCircularRule): boolean => {
    return notices.some((n) => n.title.includes(rule.refNumber) || n.title.includes(rule.title));
  };

  const handlePublishCircular = (rule: AutomatedCircularRule) => {
    const schoolName = currentSchool?.name || 'School System';
    const content = rule.contentTemplate(schoolName, currentYear, currentMonthName);

    addNotice({
      title: `[${rule.refNumber}] ${rule.title}`,
      content,
      category: rule.category,
      target_audience: 'all',
      priority: rule.priority,
      publish_date: todayPK(),
    });

    setSuccessToast(`Notice posted: "${rule.title}"`);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handlePopulateAllCirculars = () => {
    const schoolName = currentSchool?.name || 'School System';
    setIsPopulatingAll(true);

    const rules = [...AUTOMATED_FEE_RULES, ...AUTOMATED_HOLIDAY_RULES];
    let addedCount = 0;

    rules.forEach((rule) => {
      if (!isCircularPublished(rule)) {
        const content = rule.contentTemplate(schoolName, currentYear, currentMonthName);
        addNotice({
          title: `[${rule.refNumber}] ${rule.title}`,
          content,
          category: rule.category,
          target_audience: 'all',
          priority: rule.priority,
          publish_date: todayPK(),
        });
        addedCount++;
      }
    });

    setIsPopulatingAll(false);
    setSuccessToast(
      addedCount > 0
        ? `Posted ${addedCount} holiday & fee notices.`
        : 'All holiday & fee notices are already posted.'
    );
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleBroadcastShortcut = (rule: AutomatedCircularRule) => {
    const schoolName = currentSchool?.name || 'School System';
    const whatsappText = rule.whatsappTemplate(schoolName, currentYear, currentMonthName);
    if (onSelectForBroadcast) {
      onSelectForBroadcast(whatsappText);
    }
  };

  return (
    <div className="space-y-4">
      {/* Clean Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Holidays &amp; Fee Reminders
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ready-made holiday and monthly fee notices. Click &quot;Post Notice&quot; to share with parents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={handlePopulateAllCirculars}
              disabled={isPopulatingAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[var(--t-primary)] hover:opacity-90 transition disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Post All</span>
            </button>
          </div>
        </div>

        {/* Collapsible Auto Settings */}
        {showSettings && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <span className="font-bold text-slate-800 block">Auto-Post Notices</span>
                <span className="text-slate-500">Post 3 days before holiday or fee due date</span>
              </div>
              <input
                type="checkbox"
                checked={autoPublishEnabled}
                onChange={(e) => handleToggleAutoPublish(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--t-primary)]"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <span className="font-bold text-slate-800 block">WhatsApp Reminder</span>
                <span className="text-slate-500">Prepare WhatsApp message when notice posts</span>
              </div>
              <input
                type="checkbox"
                checked={autoBroadcastEnabled}
                onChange={(e) => handleToggleAutoBroadcast(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600"
              />
            </label>
          </div>
        )}
      </div>

      {successToast && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successToast}</span>
          </div>
          <button onClick={() => setSuccessToast(null)} className="text-emerald-700 hover:underline">
            Close
          </button>
        </div>
      )}

      {/* Simple Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl p-1 bg-slate-100 text-xs font-bold border border-slate-200">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-lg transition ${
              activeTab === 'all' ? 'bg-white text-[var(--t-primary)] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({AUTOMATED_FEE_RULES.length + AUTOMATED_HOLIDAY_RULES.length})
          </button>
          <button
            onClick={() => setActiveTab('holidays')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === 'holidays' ? 'bg-white text-[var(--t-primary)] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Holidays ({AUTOMATED_HOLIDAY_RULES.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('fees')}
            className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === 'fees' ? 'bg-white text-[var(--t-primary)] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Fee Reminders ({AUTOMATED_FEE_RULES.length})</span>
          </button>
        </div>

        {nextMilestone && (
          <span className="text-xs text-slate-600 font-medium">
            Next: <strong className="text-slate-900">{nextMilestone.rule.title}</strong> ({formatDate(nextMilestone.targetDate)})
          </span>
        )}
      </div>

      {/* Clean Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {displayedRules.map((rule) => {
          const isPublished = isCircularPublished(rule);
          const isExpanded = expandedRuleId === rule.id;
          const schoolName = currentSchool?.name || 'School System';
          const sampleContent = rule.contentTemplate(schoolName, currentYear, currentMonthName);

          return (
            <div
              key={rule.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">{rule.title}</h4>
                  {isPublished ? (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" /> Posted
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 capitalize shrink-0">
                      {rule.type === 'fee_reminder' ? 'Fee' : 'Holiday'}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{rule.description}</p>

                <button
                  type="button"
                  onClick={() => setExpandedRuleId(isExpanded ? null : rule.id)}
                  className="text-xs font-semibold text-[var(--t-primary)] hover:underline inline-flex items-center gap-1 pt-0.5"
                >
                  <span>{isExpanded ? 'Hide message' : 'Preview message'}</span>
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {isExpanded && (
                  <p className="mt-1.5 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                    {sampleContent}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handlePublishCircular(rule)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--t-primary)] text-white hover:opacity-90 transition"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{isPublished ? 'Post Again' : 'Post Notice'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleBroadcastShortcut(rule)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition"
                >
                  <Smartphone className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Send on WhatsApp</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
