import { todayPK, formatDate } from '../../lib/dates';
import React, { useState, useRef, useEffect } from 'react';
import { diarySubjects } from '../CampusHome';
import {
  BookOpen,
  Calendar,
  Clock,
  Eye,
  CheckCheck,
  Image as ImageIcon,
  Camera,
  Upload,
  Send,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Trash2,
  Sparkles,
  FileEdit,
  X,
  FileText,
  Download,
  Maximize2,
  Info,
} from 'lucide-react';
import { useSchoolData } from '../../hooks/useSchoolData';
import { DiaryEntry } from '../../types';

interface AttachmentItem {
  id: string;
  url: string;
  caption: string;
  type: 'planner_pdf' | 'classwork_photo' | 'worksheet' | 'handwritten' | 'document' | 'image';
  fileSize?: string;
  fileName?: string;
  isPdf?: boolean;
}


export const DiaryModule: React.FC<{ initialSubject?: string }> = ({ initialSubject = 'All' }) => {
  const {
    currentUser,
    students,
    diary,
    addDiaryEntry,
    markDiaryAsRead,
    deleteDiaryEntry,
    attendance,
    diaryError,
    diaryLoading,
    refreshDiary,
  } = useSchoolData();

  const isTeacherOrAdmin = currentUser?.role === 'teacher' || currentUser?.role === 'admin';
  const isParent = currentUser?.role === 'parent';

  // Parent's linked students
  const parentStudents = students.filter((s) => !s.is_deleted && s.parent_id === currentUser?.id);
  const defaultStudent = isParent ? parentStudents[0] : students[0];
  const [preferredStudentId, setSelectedStudentId] = useState('');
  const selectedStudentId = parentStudents.find((student) => student.id === preferredStudentId)?.id ?? defaultStudent?.id ?? '';

  // Class filters for teachers
  const availableClasses = Array.from(new Set(students.filter((s) => !s.is_deleted).map((s) => s.class_id)));
  const [selectedClass, setSelectedClass] = useState<string>(
    isParent && defaultStudent ? defaultStudent.class_id : 'All'
  );
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  useEffect(() => setSelectedSubject(initialSubject), [initialSubject]);
  const [isComposeOpen, setIsComposeOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'feed' | 'absent_catchup'>('feed');
  const [submitError, setSubmitError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});

  // Input Mode: 'photo' (Primary - Upload Planner PDF / Class Work) vs 'text' (Secondary - Type / write)
  const [primaryInputMode, setPrimaryInputMode] = useState<'photo' | 'text'>('photo');

  // New Diary Form State
  const [preferredClass, setFormClass] = useState('');
  const formClass = availableClasses.includes(preferredClass) ? preferredClass : availableClasses[0] ?? '';
  const sectionsForClass = [...new Set(students.filter((s) => !s.is_deleted && s.class_id === formClass).map((s) => s.section))].sort();
  const [preferredSection, setFormSection] = useState('All');
  const formSection = sectionsForClass.includes(preferredSection) ? preferredSection : 'All';
  const [formSubject, setFormSubject] = useState<string>('Mathematics');
  const [formClasswork, setFormClasswork] = useState<string>('');
  const [formHomework, setFormHomework] = useState<string>('');
  const [formDueDate, setFormDueDate] = useState<string>(
    todayPK(new Date(), 1)
  );

  // Attachment State (PDF / Class Work Photo)
  const [uploadedAttachments, setUploadedAttachments] = useState<AttachmentItem[]>([]);
  const [attachmentCaption, setAttachmentCaption] = useState<string>('Daily Work Planner & Class Work Notes');
  const [attachmentCategory, setAttachmentCategory] = useState<
    'planner_pdf' | 'classwork_photo' | 'worksheet' | 'handwritten'
  >('planner_pdf');

  // Camera Live Capture & In-App CamScanner Enhancer State
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [enableMagicFilter, setEnableMagicFilter] = useState<boolean>(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modals for PDF and Photo Inspection
  const [activePdfModal, setActivePdfModal] = useState<{ url: string; title: string; fileName?: string } | null>(
    null
  );
  const [pdfLoadError, setPdfLoadError] = useState<string>('');
  const [activeImageModal, setActiveImageModal] = useState<{ url: string; caption: string } | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const [modalImageBroken, setModalImageBroken] = useState(false);
  const [readReceiptModalEntry, setReadReceiptModalEntry] = useState<DiaryEntry | null>(null);

  const subjectsList = ['All', ...diarySubjects];

  // Helper to determine if an attachment URL or object is a PDF (never guess from caption text alone)
  const isPdfAttachment = (att: {
    type?: string;
    url: string;
    caption?: string;
    fileName?: string;
    isPdf?: boolean;
  }): boolean => {
    if (att.isPdf) return true;
    if (att.url.startsWith('data:application/pdf')) return true;
    const cleanUrl = att.url.toLowerCase().split('?')[0];
    if (cleanUrl.endsWith('.pdf')) return true;
    if (att.fileName && att.fileName.toLowerCase().endsWith('.pdf')) return true;
    if (att.type === 'document' && !/\.(jpe?g|png|gif|webp)$/i.test(cleanUrl)) return true;
    return false;
  };

  useEffect(() => {
    if (!activePdfModal) {
      setPdfLoadError('');
      return;
    }
    if (activePdfModal.url.startsWith('data:')) {
      setPdfLoadError('');
      return;
    }
    let cancelled = false;
    fetch(activePdfModal.url)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          if (text.includes('Bucket not found') || text.includes('NoSuchBucket')) {
            setPdfLoadError('Storage bucket "diary-media" is not created in Supabase yet. Ask your admin/developer to create the "diary-media" bucket in Supabase Storage.');
          } else {
            setPdfLoadError(`Could not load file (HTTP ${res.status}).`);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setPdfLoadError('');
      });
    return () => {
      cancelled = true;
    };
  }, [activePdfModal]);

  // Camera Stream Handler
  useEffect(() => {
    let stream: MediaStream | null = null;
    if (isCameraActive) {
      navigator.mediaDevices
        ?.getUserMedia({ video: { facingMode: 'environment' } })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch((err) => {
          console.warn('Camera access unavailable or declined:', err);
          setIsCameraActive(false);
          alert(
            'Camera could not be accessed in this browser. You can still use the "Upload Work Planner PDF" or choose file button!'
          );
        });
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isCameraActive]);

  // Capture frame from webcam / phone camera with optional CamScanner Magic Filter
  const capturePhotoFromCamera = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (enableMagicFilter) {
        // CamScanner style enhancement: high contrast, boosted whites, crisp dark ink
        ctx.filter = 'contrast(140%) brightness(110%) saturate(70%)';
      }
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setUploadedAttachments((prev) => [
        ...prev,
        {
          id: `att-cam-${Date.now()}`,
          url: dataUrl,
          caption:
            attachmentCaption ||
            (enableMagicFilter ? 'Class Work Capture (CamScanner Enhanced)' : 'Live Class Work Photo'),
          type: 'classwork_photo',
          isPdf: false,
          fileSize: 'Camera Snap',
          fileName: 'ClassWork_Live_Snap.jpg',
        },
      ]);
      setIsCameraActive(false);
    }
  };

  // File picker handler: Accepts both scanned Work Planner PDFs (from CamScanner) and class work photos
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const fileSizeKb = (file.size / 1024).toFixed(1) + ' KB';
          setUploadedAttachments((prev) => [
            ...prev,
            {
              id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              url: event.target!.result as string,
              caption:
                attachmentCaption ||
                (isPdf
                  ? `Daily Work Planner (${file.name})`
                  : `Class Work Notes - ${file.name.replace(/\.[^/.]+$/, '')}`),
              type: isPdf ? 'planner_pdf' : attachmentCategory,
              fileSize: fileSizeKb,
              fileName: file.name,
              isPdf,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });

    if (e.target) e.target.value = '';
  };

  // Filter diary entries
  const filteredDiary = diary.filter((entry) => {
    if (isParent) {
      const activeStudent = parentStudents.find((s) => s.id === selectedStudentId);
      if (!activeStudent) return false;
      if (activeStudent) {
        const matchesClass = entry.class_id === activeStudent.class_id;
        const matchesSection = entry.section === 'All' || entry.section === activeStudent.section;
        const matchesSubject = selectedSubject === 'All' || entry.subject === selectedSubject;
        return matchesClass && matchesSection && matchesSubject;
      }
    }
    const matchesClass = selectedClass === 'All' || entry.class_id === selectedClass;
    const matchesSubject = selectedSubject === 'All' || entry.subject === selectedSubject;
    return matchesClass && matchesSubject;
  });

  // Group filtered diary entries by subject so each subject appears only once on the page
  const subjectGroups = React.useMemo(() => {
    const map = new Map<string, DiaryEntry[]>();
    for (const entry of filteredDiary) {
      const list = map.get(entry.subject);
      if (list) {
        list.push(entry);
      } else {
        map.set(entry.subject, [entry]);
      }
    }
    return Array.from(map.entries()).map(([subject, entries]) => ({
      subject,
      latest: entries[0],
      older: entries.slice(1),
    }));
  }, [filteredDiary]);

  const currentStudentObj = students.find((s) => s.id === selectedStudentId);
  const todayDateStr = todayPK();
  const isCurrentStudentAbsentToday = attendance.some(
    (a) => a.student_id === selectedStudentId && a.date === todayDateStr && a.status === 'absent'
  );

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClass) {
      alert('Add students to a class before posting homework.');
      return;
    }

    // Validation: Must have either attachments (PDF/photos) or written text
    if (uploadedAttachments.length === 0 && !formClasswork.trim() && !formHomework.trim()) {
      alert('Please either upload a Work Planner PDF / Class Work photo OR write the classwork text!');
      return;
    }

    const attachments = uploadedAttachments.map((att) => ({
      id: att.id,
      type: (att.isPdf ? 'document' : 'image') as 'document' | 'image',
      url: att.url,
      caption: att.caption,
      fileSize: att.fileSize,
      fileName: att.fileName,
    }));

    // Auto-fill fallback text if teacher primarily uploaded files/PDFs
    const finalClasswork =
      formClasswork.trim() ||
      (uploadedAttachments.length > 0
        ? 'See attached classwork / planner.'
        : 'Daily class exercises and discussion.');

    const finalHomework =
      formHomework.trim() ||
      (uploadedAttachments.length > 0
        ? 'Review attached file and complete assigned exercises.'
        : 'Complete daily practice exercises.');

    setSubmitError('');
    setIsSubmitting(true);
    try {
      await addDiaryEntry({
        class_id: formClass,
        section: formSection,
        subject: formSubject,
        date: todayDateStr,
        classwork: finalClasswork,
        homework: finalHomework,
        due_date: formDueDate,
        attachments,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Could not post homework.';
      if (raw.toLowerCase().includes('bucket not found') || raw.toLowerCase().includes('nosuchbucket')) {
        setSubmitError(
          'PDF / photo upload failed: Supabase Storage bucket "diary-media" is missing. Please create the "diary-media" bucket in Supabase Storage, or post text-only homework for now.'
        );
      } else {
        setSubmitError(raw);
      }
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(false);
    // Reset Form
    setFormClasswork('');
    setFormHomework('');
    setUploadedAttachments([]);
    setIsComposeOpen(false);
  };

  const handleParentAcknowledge = (entry: DiaryEntry) => {
    if (!currentStudentObj) return;
    markDiaryAsRead(entry.id, currentStudentObj.id, currentStudentObj.name);
  };

  if (diaryLoading) return <p role="status">Loading diary…</p>;
  if (diaryError) return <div role="alert"><p>Diary could not load.</p><button type="button" className="min-h-11 underline" onClick={refreshDiary}>Try again</button></div>;

  return (
    <div className="space-y-6">

      {/* 2. Top Control & Action Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-[var(--t-radius-card,1.25rem)] border border-[var(--t-sand)] shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--t-primary)] text-[var(--t-on-primary,#fff)] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-[var(--t-accent)]" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[var(--t-ink)] tracking-tight font-[family-name:var(--t-font-display)]">
              Homework &amp; Planner
            </h3>
            <p className="text-xs text-[var(--t-ink)]/65">
              Daily classwork, homework &amp; planner PDFs
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {isTeacherOrAdmin ? (
            <button
              data-tour="diary-post"
              id="btn-new-diary-entry"
              onClick={() => {
                setSubmitError('');
                if (selectedSubject !== 'All') setFormSubject(selectedSubject);
                setIsComposeOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold text-xs text-white bg-[var(--t-primary)] hover:opacity-90 shadow-xs transition active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Post homework</span>
            </button>
          ) : (
            <span className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--t-primary)] bg-[var(--t-bg)] border border-[var(--t-sand)]">
              Parent View
            </span>
          )}

          {/* Sub Tab Switcher */}
          <div className="flex items-center p-1 bg-[var(--t-bg)] rounded-xl border border-[var(--t-sand)] text-xs font-bold">
            <button
              onClick={() => setActiveTab('feed')}
              className={`px-3 py-1.5 rounded-lg transition ${
                activeTab === 'feed'
                  ? 'bg-white text-[var(--t-primary)] shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily Feed ({filteredDiary.length})
            </button>
            <div className="relative group">
              <button
                onClick={() => setActiveTab('absent_catchup')}
                title="Absent students can review today's classwork, homework & planner PDFs here to catch up from home."
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                  activeTab === 'absent_catchup'
                    ? 'bg-amber-500 text-white shadow-xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Absent Catch-Up</span>
                <Info className="w-3 h-3 opacity-70" />
              </button>
              <div
                role="tooltip"
                className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-2 w-64 z-30 rounded-xl bg-slate-900 text-white text-xs font-normal p-3 shadow-lg leading-relaxed"
              >
                Absent students can view today&apos;s classwork, homework, and planner PDFs here to complete missed work from home.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Parent Persona Context Bar */}
      {isParent && (
        <div className="bg-[var(--t-bg)] border border-[var(--t-sand)] rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--t-primary)] text-white flex items-center justify-center font-black text-sm shrink-0">
              {currentStudentObj?.name.charAt(0) || 'S'}
            </div>
            <div>
              <p className="text-[11px] text-[var(--t-primary)] font-bold uppercase tracking-wider">
                Student
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <select
                  id="select-parent-student"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="bg-white border border-[var(--t-sand)] text-slate-900 font-bold text-sm rounded-xl px-3 py-1 focus:ring-2 focus:ring-[var(--t-primary)]"
                >
                  {parentStudents.length > 0 ? (
                    parentStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.class_id} - Sec {s.section}, Roll: {s.roll_number})
                      </option>
                    ))
                  ) : (
                    <option value="">No linked student</option>
                  )}
                </select>
                {isCurrentStudentAbsentToday && (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Absent Today
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="relative group self-start sm:self-center">
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--t-ink)]/75 bg-white px-3 py-1.5 rounded-xl border border-[var(--t-sand)] font-medium cursor-help">
              <Info className="w-3.5 h-3.5 text-[var(--t-primary)]" />
              <span>How to acknowledge</span>
            </span>
            <div
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-2 w-64 z-30 rounded-xl bg-slate-900 text-white text-xs p-3 shadow-lg leading-relaxed"
            >
              Review your child&apos;s planner PDF and classwork notes, then tap &quot;Mark Diary as Read&quot; on any entry.
            </div>
          </div>
        </div>
      )}

      {/* Class & Subject Filter Bar */}
      <div data-tour="diary-filters" className="bg-white p-3.5 rounded-2xl border border-[var(--t-sand)] space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!isParent ? (
            <div className="flex items-center gap-2">
              <label htmlFor="select-diary-class" className="font-semibold text-slate-700">Class</label>
              <select
                id="select-diary-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[var(--t-primary)]"
              >
                <option value="All">All classes</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <span className="font-semibold text-slate-700">Subjects</span>
          )}

          <div className="text-xs font-semibold text-slate-500">
            {subjectGroups.length} {subjectGroups.length === 1 ? 'subject' : 'subjects'}
          </div>
        </div>

        {/* One pill per subject (no duplicates) */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter by subject">
          {subjectsList.map((sub) => {
            const active = selectedSubject === sub;
            const hasEntries =
              sub === 'All'
                ? diary.length > 0
                : diary.some((d) => d.subject === sub && (selectedClass === 'All' || d.class_id === selectedClass));
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubject(sub)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  active
                    ? 'bg-[var(--t-primary)] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <span>{sub === 'All' ? 'All subjects' : sub}</span>
                {sub !== 'All' && hasEntries && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : 'bg-[var(--t-primary)]'}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Compact Absent Catch-up Strip (details on hover) */}
      {activeTab === 'absent_catchup' && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900 font-semibold">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Absent Catch-Up:</span>
            <span className="font-bold">{selectedClass}</span>
            <span className="text-amber-700">·</span>
            <span>{filteredDiary.length} {filteredDiary.length === 1 ? 'lesson' : 'lessons'}</span>
            <span className="text-amber-700">·</span>
            <span className="text-emerald-700 font-bold">
              {filteredDiary.filter((d) => d.attachments && d.attachments.length > 0).length} files/scans
            </span>
          </div>
          <div className="relative group">
            <span className="inline-flex items-center gap-1 text-amber-800 font-semibold cursor-help">
              <Info className="w-3.5 h-3.5" />
              <span>Info</span>
            </span>
            <div
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-2 w-64 z-30 rounded-xl bg-slate-900 text-white text-xs font-normal p-3 shadow-lg leading-relaxed"
            >
              Students who missed school can open the planner PDFs and classwork notes below to catch up from home.
            </div>
          </div>
        </div>
      )}

      {/* 5. Diary Entries Feed (one card per subject, older posts expandable inside) */}
      {subjectGroups.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--t-bg)] text-[var(--t-primary)] mx-auto flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-slate-800 text-sm">
            No homework posted yet
          </h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isParent && !selectedStudentId
              ? 'Ask your school to link your child to this account.'
              : selectedSubject !== 'All'
                ? `No homework posted for ${selectedSubject} yet.`
                : 'No homework matches these filters.'}
          </p>
          {isTeacherOrAdmin && (
            <button
              onClick={() => {
                setSubmitError('');
                if (selectedSubject !== 'All') setFormSubject(selectedSubject);
                setIsComposeOpen(true);
              }}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[var(--t-primary)] hover:opacity-90 transition shadow-xs"
            >
              <Upload className="w-4 h-4" />
              Post {selectedSubject !== 'All' ? selectedSubject : 'homework'}
            </button>
          )}
        </div>
      ) : (
        <div data-tour="diary-feed" className="grid grid-cols-1 gap-4">
          {subjectGroups.map(({ subject, latest, older }) => {
            const isExpanded = Boolean(expandedSubjects[subject]);
            const visibleEntries = isExpanded ? [latest, ...older] : [latest];
            return (
              <div key={subject} className="space-y-2.5">
                {visibleEntries.map((entry, idx) => {
                  const hasParentRead = currentStudentObj
                    ? entry.read_by_parents.some(
                        (r) => r.parent_id === currentUser?.id && r.student_id === currentStudentObj.id
                      )
                    : false;

                  return (
                    <article
                      key={entry.id}
                      className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden transition hover:shadow-sm"
                    >
                      {/* Entry Header */}
                      <div className="px-4 py-3.5 sm:px-5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="w-2.5 h-2.5 rounded-full bg-[var(--t-primary)]" />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold text-slate-900">
                                {entry.subject}
                              </span>
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--t-primary)]/10 text-[var(--t-primary)]">
                                {entry.class_id} (Sec {entry.section})
                              </span>
                              {idx === 0 && older.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSubjects((prev) => ({ ...prev, [subject]: !prev[subject] }))
                                  }
                                  className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700 hover:bg-slate-200 transition"
                                >
                                  {isExpanded ? 'Hide older' : `+${older.length} older`}
                                </button>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {entry.teacher_name} · {formatDate(entry.date)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isTeacherOrAdmin && (
                            <button
                              onClick={() => setReadReceiptModalEntry(entry)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-semibold transition border border-purple-200"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{entry.read_by_parents.length} Signed</span>
                            </button>
                          )}

                          {isTeacherOrAdmin && (
                            <button
                              onClick={() => {
                                if (confirm('Are you sure you want to delete this diary entry?')) {
                                  deleteDiaryEntry(entry.id);
                                }
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                              title="Delete Entry"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                {/* Main Content Area */}
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Attachments Section: Clean inline strip without nested wrapper boxes */}
                  {entry.attachments && entry.attachments.length > 0 && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {entry.attachments.map((att) => {
                          const isPdf = isPdfAttachment(att);

                          if (isPdf) {
                            return (
                              <div
                                key={att.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 hover:border-[var(--t-primary)] transition"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-900 text-xs truncate">{att.caption}</p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      PDF {att.fileSize ? `· ${att.fileSize}` : ''}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActivePdfModal({
                                        url: att.url,
                                        title: att.caption,
                                        fileName: att.fileName,
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-[var(--t-primary)] text-white text-xs font-bold hover:opacity-90 transition"
                                  >
                                    View
                                  </button>
                                  <a
                                    href={att.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    download={att.fileName || 'Daily_Work_Planner.pdf'}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition"
                                    title="Open / Download"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </div>
                            );
                          }

                          // Class Work Photo
                          const isBroken = Boolean(brokenImageIds[att.id]);
                          return (
                            <div
                              key={att.id}
                              className="group relative rounded-xl border border-slate-200 overflow-hidden bg-slate-100 cursor-pointer"
                              onClick={() => {
                                if (!isBroken) {
                                  setModalImageBroken(false);
                                  setActiveImageModal({ url: att.url, caption: att.caption });
                                }
                              }}
                            >
                              {isBroken ? (
                                <div className="w-full h-36 flex flex-col items-center justify-center gap-1.5 p-3 text-center bg-slate-100 text-slate-500">
                                  <ImageIcon className="w-6 h-6 text-slate-400" />
                                  <span className="text-xs font-semibold text-slate-600 line-clamp-1">{att.caption}</span>
                                  <span className="text-[11px] text-slate-400">Image unavailable (please re-upload)</span>
                                </div>
                              ) : (
                                <>
                                  <img
                                    src={att.url}
                                    alt={att.caption}
                                    onError={() => setBrokenImageIds((prev) => ({ ...prev, [att.id]: true }))}
                                    className="w-full h-36 object-cover group-hover:scale-105 transition duration-300"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent flex flex-col justify-end p-3 text-white">
                                    <span className="text-xs font-bold line-clamp-1">{att.caption}</span>
                                    <span className="text-[11px] text-white/80">Tap to view</span>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Two Column Clean Layout: Classwork & Homework without nested boxes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="border-l-2 border-[var(--t-primary)] pl-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1">
                        Classwork
                      </span>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {entry.classwork}
                      </p>
                    </div>

                    <div className="border-l-2 border-amber-500 pl-3">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                          Homework
                        </span>
                        {entry.due_date && (
                          <span className="text-xs font-semibold text-amber-800 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Due {formatDate(entry.due_date)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {entry.homework}
                      </p>
                    </div>
                  </div>

                  {/* Read Receipts Action Bar for Parents */}
                  {isParent && (
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="text-xs">
                        {hasParentRead ? (
                          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Acknowledged by you (Diary &amp; Planner Viewed)
                          </span>
                        ) : (
                          <span className="text-slate-500 italic">
                            Please review today's work planner PDF and class work notes.
                          </span>
                        )}
                      </div>

                      {!hasParentRead && (
                        <button
                          id={`btn-acknowledge-diary-${entry.id}`}
                          onClick={() => handleParentAcknowledge(entry)}
                          className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-xs"
                        >
                          <CheckCheck className="w-4 h-4" />
                          <span>Mark Diary as Read (Sign Acknowledgment)</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* 6. Compose Diary Entry Modal with PRIMARY PDF & CLASS WORK SCAN */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 p-5 sm:p-7 space-y-5 animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#8B0000] text-white flex items-center justify-center shadow-xs">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 font-['Outfit',sans-serif]">
                    Post Class Diary &amp; Work Planner
                  </h3>
                  <p className="text-xs text-slate-500">
                    Upload your daily work planner PDF (CamScanner) or snap class work photos.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsComposeOpen(false);
                  setIsCameraActive(false);
                }}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition"
              >
                ✕
              </button>
            </div>

            {/* PRIMARY VS SECONDARY MODE SELECTOR */}
            <div className="flex items-center p-1.5 bg-[#FAF8F2] rounded-2xl border border-[#D4AF37]/40">
              <button
                type="button"
                onClick={() => setPrimaryInputMode('photo')}
                className={`flex-1 py-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition ${
                  primaryInputMode === 'photo'
                    ? 'bg-[#8B0000] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>PRIMARY: Upload Work Planner PDF / Snap Notes</span>
                <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-xs">Instant</span>
              </button>
              <button
                type="button"
                onClick={() => setPrimaryInputMode('text')}
                className={`flex-1 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition ${
                  primaryInputMode === 'text'
                    ? 'bg-[#8B0000] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileEdit className="w-4 h-4" />
                <span>SECONDARY: Type / Write Notes</span>
              </button>
            </div>

            <form onSubmit={handleCreateEntry} className="space-y-4 text-xs">
              {/* Class, Section, Subject Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Class Grade</label>
                  <select
                    id="modal-input-diary-class"
                    value={formClass}
                    onChange={(e) => setFormClass(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-bold focus:ring-2 focus:ring-[#8B0000]"
                  >
                    {availableClasses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Section</label>
                  <select
                    id="modal-input-diary-section"
                    value={formSection}
                    onChange={(e) => setFormSection(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-bold focus:ring-2 focus:ring-[#8B0000]"
                  >
                    <option value="All">All Sections</option>
                    {sectionsForClass.map((section) => <option key={section} value={section}>Section {section}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Subject</label>
                  <select
                    id="modal-input-diary-subject"
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-bold focus:ring-2 focus:ring-[#8B0000]"
                  >
                    {subjectsList.filter((s) => s !== 'All').map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* PRIMARY OPTION: WORK PLANNER PDF UPLOADER & CLASS WORK CAPTURE */}
              {primaryInputMode === 'photo' && (
                <div className="bg-[#FAF8F2] border-2 border-dashed border-[#8B0000]/40 rounded-3xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 font-['Outfit',sans-serif]">
                        <FileText className="w-4 h-4 text-[#8B0000]" />
                        Upload Daily Work Planner PDF or Class Work Photo
                      </h4>
                      <p className="text-xs text-slate-500">
                        Scan your daily work planner using CamScanner and upload the PDF directly, or snap a class work
                        photo.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl font-extrabold text-xs bg-[#8B0000] text-white hover:opacity-90 shadow-sm transition active:scale-95"
                      >
                        <Upload className="w-3.5 h-3.5 text-white" />
                        <span>Upload PDF or Photo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsCameraActive(!isCameraActive)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs transition border ${
                          isCameraActive
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 shadow-2xs'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5 text-[#8B0000]" />
                        <span>{isCameraActive ? 'Close Camera' : 'Snap Class Work'}</span>
                      </button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/pdf,image/*,.pdf"
                        multiple
                        className="hidden"
                        onChange={handleFileChange}
                      />
                    </div>
                  </div>

                  {/* Live Camera Viewfinder with CamScanner Magic Filter toggle */}
                  {isCameraActive && (
                    <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-[#8B0000] p-1 flex flex-col items-center">
                      <video ref={videoRef} autoPlay playsInline className="w-full max-h-64 object-cover rounded-xl" />
                      <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-xs px-3 py-1 rounded-full text-white text-xs font-bold flex items-center gap-1.5">
                        <Camera className="w-3 h-3 text-red-400" />
                        <span>Live Viewfinder</span>
                      </div>

                      {/* CamScanner Magic Filter Toggle */}
                      <button
                        type="button"
                        onClick={() => setEnableMagicFilter(!enableMagicFilter)}
                        className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1 shadow-md transition ${
                          enableMagicFilter
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800/80 text-slate-300 border border-slate-600'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>CamScanner Enhance: {enableMagicFilter ? 'ON' : 'OFF'}</span>
                      </button>

                      <div className="absolute bottom-3 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={capturePhotoFromCamera}
                          className="px-5 py-2.5 rounded-full font-black text-xs text-white bg-[#8B0000] hover:bg-[#700000] shadow-lg flex items-center gap-2"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Capture Class Work Now</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Category Picker & Caption */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Doc / File Type:</label>
                      <select
                        value={attachmentCategory}
                        onChange={(e) => setAttachmentCategory(e.target.value as any)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-bold focus:ring-2 focus:ring-[#8B0000]"
                      >
                        <option value="planner_pdf">Daily Work Planner (CamScanner PDF)</option>
                        <option value="classwork_photo">Class Work Notes</option>
                        <option value="worksheet">Practice Worksheet</option>
                        <option value="handwritten">Handwritten Notes</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 mb-1">Document Caption:</label>
                      <input
                        type="text"
                        value={attachmentCaption}
                        onChange={(e) => setAttachmentCaption(e.target.value)}
                        placeholder="e.g. Daily Work Planner Grade 10 or Chapter 5 Class Work notes"
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 font-medium focus:ring-2 focus:ring-[#8B0000]"
                      />
                    </div>
                  </div>

                  {/* Attached Files & Gallery Preview */}
                  {uploadedAttachments.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <p className="font-bold text-slate-700">Attached Documents &amp; Photos ({uploadedAttachments.length}):</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {uploadedAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="relative rounded-xl border border-slate-200 p-2.5 bg-white shadow-2xs flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  att.isPdf ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {att.isPdf ? <FileText className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 truncate">{att.caption}</p>
                                <p className="text-xs text-slate-400 truncate">{att.fileName || (att.isPdf ? 'Planner.pdf' : 'Image.jpg')}</p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setUploadedAttachments((prev) => prev.filter((i) => i.id !== att.id))}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                              title="Remove"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SECONDARY OPTION: WRITE / TYPE TEXT CLASSWORK & HOMEWORK */}
              <div className="space-y-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">
                      Classwork Summary (Aaj Class Mein Kya Parhaya / Karwaya)
                    </label>
                    <span className="text-xs text-slate-400">
                      {primaryInputMode === 'photo' ? 'Optional if PDF / photo attached' : 'Required'}
                    </span>
                  </div>
                  <textarea
                    id="modal-textarea-classwork"
                    rows={primaryInputMode === 'photo' ? 2 : 3}
                    value={formClasswork}
                    onChange={(e) => setFormClasswork(e.target.value)}
                    placeholder={
                      primaryInputMode === 'photo'
                        ? 'Brief remarks (e.g. As shown in scanned work planner and class work notes)...'
                        : 'Explain classwork lecture details here...'
                    }
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 font-medium text-slate-900 focus:ring-2 focus:ring-[#8B0000]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">Homework Assignment (Ghar Ka Kaam)</label>
                    <span className="text-xs text-slate-400">
                      {primaryInputMode === 'photo' ? 'Optional if PDF / photo attached' : 'Required'}
                    </span>
                  </div>
                  <textarea
                    id="modal-textarea-homework"
                    rows={primaryInputMode === 'photo' ? 2 : 3}
                    value={formHomework}
                    onChange={(e) => setFormHomework(e.target.value)}
                    placeholder={
                      primaryInputMode === 'photo'
                        ? 'Brief homework assignment instructions or reference page numbers...'
                        : 'List homework tasks, page numbers and exercise questions...'
                    }
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 font-medium text-slate-900 focus:ring-2 focus:ring-[#8B0000]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Submission Due Date</label>
                  <input
                    id="modal-input-due-date"
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-semibold text-slate-900 focus:ring-2 focus:ring-[#8B0000]"
                  />
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Form Action Controls */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setIsComposeOpen(false);
                    setIsCameraActive(false);
                    setSubmitError('');
                  }}
                  className="px-4 py-2.5 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-diary-entry"
                  type="submit"
                  className="px-6 py-2.5 rounded-2xl font-bold text-white bg-[#8B0000] hover:opacity-90 transition shadow-md shadow-[#8B0000]/20 flex items-center gap-2 active:scale-95 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Publish homework</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Full-Screen Interactive PDF Reader Modal */}
      {activePdfModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/80 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            {/* PDF Modal Header */}
            <div className="p-4 sm:p-5 bg-[#FAF8F2] border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-extrabold text-slate-900 text-sm truncate font-['Outfit',sans-serif]">
                    {activePdfModal.title}
                  </h4>
                  <p className="text-xs text-slate-500 truncate">
                    {activePdfModal.fileName || 'Daily_Work_Planner.pdf'} • CamScanner Scanned Work Planner
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={activePdfModal.url}
                  download={activePdfModal.fileName || 'Daily_Work_Planner.pdf'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-2xs transition"
                >
                  <Download className="w-3.5 h-3.5 text-[#8B0000]" />
                  <span>Download</span>
                </a>
                <a
                  href={activePdfModal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-2xs transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Tab</span>
                </a>
                <button
                  onClick={() => setActivePdfModal(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Embedded PDF Viewer */}
            <div className="flex-1 bg-slate-100 p-2 min-h-[60vh] max-h-[75vh] overflow-hidden flex items-center justify-center">
              {pdfLoadError ? (
                <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-2 shadow-xs">
                  <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
                  <h5 className="font-bold text-slate-900 text-sm">File Unavailable</h5>
                  <p className="text-xs text-slate-600 leading-relaxed">{pdfLoadError}</p>
                </div>
              ) : (
                <iframe
                  src={activePdfModal.url}
                  className="w-full h-full rounded-2xl border border-slate-300 bg-white shadow-inner"
                  title={activePdfModal.title}
                />
              )}
            </div>

            {/* PDF Modal Footer */}
            <div className="p-3.5 bg-white border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Tip: You can scroll through all pages, zoom in/out, and print this work planner.</span>
              <button
                onClick={() => setActivePdfModal(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Full-Resolution Class Work Photo Modal */}
      {activeImageModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-xs cursor-pointer"
          onClick={() => setActiveImageModal(null)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[92vh] flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveImageModal(null)}
              className="absolute -top-12 right-0 p-2 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition"
            >
              <X className="w-6 h-6" />
            </button>
            {modalImageBroken ? (
              <div className="bg-white rounded-2xl p-8 text-center space-y-2 max-w-sm shadow-2xl">
                <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-slate-800">Image unavailable</p>
                <p className="text-xs text-slate-500">This attachment could not be loaded. Please re-upload it.</p>
              </div>
            ) : (
              <img
                src={activeImageModal.url}
                alt={activeImageModal.caption}
                onError={() => setModalImageBroken(true)}
                className="max-h-[82vh] w-auto max-w-full rounded-2xl shadow-2xl object-contain border border-white/20"
              />
            )}
            <div className="mt-3 bg-black/70 px-4 py-2 rounded-xl text-white text-xs font-bold max-w-xl text-center">
              {activeImageModal.caption}
            </div>
          </div>
        </div>
      )}

      {/* 9. Read Receipts Verifiable Audit Modal */}
      {readReceiptModalEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 font-['Outfit',sans-serif]">
                  <CheckCheck className="w-4 h-4 text-[#8B0000]" />
                  Verified Parent Read Receipts
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {readReceiptModalEntry.subject} • {readReceiptModalEntry.class_id}
                </p>
              </div>
              <button
                onClick={() => setReadReceiptModalEntry(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-600 font-medium">
                Audited timeline of parents who opened and acknowledged this diary entry on their devices:
              </p>

              {readReceiptModalEntry.read_by_parents.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                  No parent has viewed and signed this entry yet.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {readReceiptModalEntry.read_by_parents.map((r, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-[#FAF8F2] border border-[#D4AF37]/40 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{r.parent_name}</p>
                        <p className="text-xs text-[#8B0000] font-medium">Child: {r.student_name}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-600 font-semibold block">
                          {formatDate(r.read_at)}
                        </span>
                        <span className="text-xs text-[#8B0000] font-bold block">
                          {new Date(r.read_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setReadReceiptModalEntry(null)}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 transition"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
