/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Cropper, { Area } from 'react-easy-crop';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Briefcase,
  Plus,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Upload,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileSpreadsheet,
  FileDown,
  Download,
  Clock,
  Award,
  Search,
  CreditCard,
  BarChart3,
  ArrowLeft,
  Save,
  X,
  Check,
  Loader2,
  BookOpen,
  Image as ImageIcon,
  ShieldCheck,
  XCircle,
  Tag,
  Bold,
  Italic,
  Sparkles,
  Filter,
  CheckSquare,
  Link2,
  RefreshCw,
  FileText,
  HelpCircle,
} from 'lucide-react';
import { toBengaliDigits } from '../lib/dateUtils';
import { formatInlineRichText } from '../lib/formatInlineText';
import { detectQuestionSubject } from '../lib/subjectClassifier';
import { MathEditorField } from './MathEditorField';
import { isMathSubject, MathRichText } from '../lib/mathText';
import {
  JobExamCourse,
  JobExamTest,
  JobExamQuestionWithKey,
  JobExamPurchase,
  JobExamAttempt,
  JobExamMarksDistributionItem,
  UserProfile,
} from '../types';
import {
  CANONICAL_HOME_SUBJECTS,
  normalizeCanonicalSubject,
  getJobExamQuestionIssues,
  bulkUpdateJobExamQuestionsSubject,
  JobExamQuestionIssue,
  subscribeAllJobCoursesAdmin,
  saveJobExamCourse,
  toggleJobExamCourseStatus,
  deleteJobExamCourse,
  subscribeCourseTestsAdmin,
  saveJobExamTest,
  validateExamReadyToPublish,
  toggleJobExamTestPublish,
  deleteJobExamTest,
  fetchJobExamQuestionsWithKeysAdmin,
  saveSingleJobExamQuestion,
  deleteJobExamQuestion,
  saveJobExamQuestionsBatch,
  parseJobExamCsvData,
  revalidateJobExamCsvRows,
  downloadJobExamCsvTemplate,
  JobExamCsvRow,
  JobExamCsvParseResult,
  subscribeAllJobPurchasesAdmin,
  approveJobExamPurchase,
  rejectJobExamPurchase,
  subscribeAllJobExamAttemptsAdmin,
  generateCourseSlug,
  formatCourseSlug,
  sanitizeCourseSlugTyping,
} from '../services/jobExamBatchService';
import { uploadImageToCloudinary } from '../services/cloudinaryUploadService';
import { auth } from '../lib/firebase';
import { generateJobExamAttemptsPdfReport } from '../services/pdfReportService';
import {
  downloadJobExamQuestionPdf,
  JobExamQuestionPdfMode,
} from '../services/jobExamQuestionPdfService';

const PRIMARY_ADMIN_EMAIL = 'pbprosen1971@gmail.com';

interface AdminJobExamBatchManagerProps {
  currentUser?: UserProfile | null;
}

type AdminSubTab = 'courses' | 'purchases' | 'attempts';

const DEFAULT_MARKS_DIST: JobExamMarksDistributionItem[] = [
  {
    subject: 'বাংলা',
    marks: '১৫',
    syllabusTopics: 'সন্ধি, কারক, সমাস ও বাংলা কবি পরিচিতি',
  },
  {
    subject: 'ইংরেজি',
    marks: '১৫',
    syllabusTopics: 'Parts of Speech, Tense, Voice, Narration, Synonym & Antonym',
  },
  {
    subject: 'গণিত',
    marks: '১০',
    syllabusTopics: 'শতকরা, লাভ-ক্ষতি, অনুপাত, বীজগণিত ও জ্যামিতি',
  },
  {
    subject: 'বাংলাদেশ বিষয়াবলি',
    marks: '১০',
    syllabusTopics: 'মুক্তিযুদ্ধ, সংবিধান, ইতিহাস, অর্থনীতি ও সাম্প্রতিক বিষয়াবলি',
  },
  {
    subject: 'আন্তর্জাতিক বিষয়াবলি',
    marks: '৫',
    syllabusTopics: 'জাতিসংঘ, আন্তর্জাতিক সংস্থা, চুক্তি, রাজধানী ও মুদ্রা',
  },
  {
    subject: 'সাধারণ বিজ্ঞান',
    marks: '১৫',
    syllabusTopics: 'ভৌত বিজ্ঞান, জীববিজ্ঞান, দৈনন্দিন বিজ্ঞান ও আইসিটি',
  },
];

async function create16x9CroppedBlob(imageSrc: string, pixelCrop: Area): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => resolve(i);
    i.onerror = (e) => reject(e);
    i.src = imageSrc;
  });

  const targetW = 1280;
  const targetH = 720;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas তৈরি করা যায়নি।');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    targetW,
    targetH
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('ব্যানার ছবি প্রসেস করতে ব্যর্থ হয়েছে।'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      0.88
    );
  });
}

export default function AdminJobExamBatchManager({
  currentUser,
}: AdminJobExamBatchManagerProps) {
  const adminIdentity = currentUser?.email || currentUser?.name || 'Admin';

  const [authEmail, setAuthEmail] = useState<string>(
    () => (auth.currentUser?.email || '').toLowerCase().trim()
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setAuthEmail((fbUser?.email || '').toLowerCase().trim());
    });
    return () => unsub();
  }, []);

  const isVerifiedAdmin = useMemo(() => {
    const currentEmail = (currentUser?.email || '').toLowerCase().trim();
    return currentEmail === PRIMARY_ADMIN_EMAIL || authEmail === PRIMARY_ADMIN_EMAIL;
  }, [currentUser?.email, authEmail]);

  const [subTab, setSubTab] = useState<AdminSubTab>('courses');

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Global Firestore data subscriptions
  const [courses, setCourses] = useState<JobExamCourse[]>([]);
  const [purchases, setPurchases] = useState<JobExamPurchase[]>([]);
  const [attempts, setAttempts] = useState<JobExamAttempt[]>([]);

  useEffect(() => {
    const u1 = subscribeAllJobCoursesAdmin(setCourses);
    const u2 = subscribeAllJobPurchasesAdmin(setPurchases);
    const u3 = subscribeAllJobExamAttemptsAdmin(setAttempts);
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  // Navigation inside Courses tab: Course List -> Selected Course (Tests) -> Selected Test (Questions)
  const [selectedCourse, setSelectedCourse] = useState<JobExamCourse | null>(null);
  const [courseTests, setCourseTests] = useState<JobExamTest[]>([]);
  const [selectedTest, setSelectedTest] = useState<JobExamTest | null>(null);
  const [testQuestions, setTestQuestions] = useState<JobExamQuestionWithKey[]>([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);

  const isFirstNavRenderRef = useRef(true);
  const scrollPageToTop = useCallback(() => {
    const reset = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    reset();
    requestAnimationFrame(reset);
  }, []);

  // Scroll page to top whenever navigating between Course List -> Course Tests -> Test Questions or sub-tabs
  useEffect(() => {
    if (isFirstNavRenderRef.current) {
      isFirstNavRenderRef.current = false;
      return;
    }
    scrollPageToTop();
  }, [selectedCourse?.id, selectedTest?.id, subTab, scrollPageToTop]);

  // Keep selectedCourse synced with live courses list
  useEffect(() => {
    if (!selectedCourse) return;
    const fresh = courses.find((c) => c.id === selectedCourse.id);
    if (fresh) setSelectedCourse(fresh);
  }, [courses, selectedCourse?.id]);

  // Subscribe to selected course's tests
  useEffect(() => {
    if (!selectedCourse?.id) {
      setCourseTests([]);
      return;
    }
    const unsub = subscribeCourseTestsAdmin(selectedCourse.id, (tests) => {
      setCourseTests(tests);
      if (selectedTest) {
        const freshT = tests.find((t) => t.id === selectedTest.id);
        if (freshT) setSelectedTest(freshT);
      }
    });
    return () => unsub();
  }, [selectedCourse?.id]);

  const loadQuestionsForTest = useCallback(async (examId: string) => {
    setIsLoadingQuestions(true);
    try {
      const list = await fetchJobExamQuestionsWithKeysAdmin(examId);
      setTestQuestions(list);
    } catch (err) {
      console.error('Failed to fetch questions:', err);
      showToast('error', 'প্রশ্নগুলো লোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsLoadingQuestions(false);
    }
  }, [showToast]);

  useEffect(() => {
    setSelectedSavedQuestionIds(new Set());
    setSavedQuestionFilter('all');
    setSavedSubjectFilter('all');
    setCsvFilterMode('all');
    setCsvSubjectFilter('all');
    setInlineEditQuestionId(null);
    if (selectedTest?.id) {
      loadQuestionsForTest(selectedTest.id);
    } else {
      setTestQuestions([]);
    }
  }, [selectedTest?.id, loadQuestionsForTest]);

  // ==========================================
  // COURSE FORM & CLOUDINARY 16:9 BANNER UPLOAD
  // ==========================================
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseSlug, setCourseSlug] = useState('');
  const [courseSlugMode, setCourseSlugMode] = useState<'auto' | 'custom'>('auto');
  const [courseFee, setCourseFee] = useState('199');
  const [courseBannerUrl, setCourseBannerUrl] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseTotalExams, setCourseTotalExams] = useState('10');
  const [courseTargetPostsInput, setCourseTargetPostsInput] = useState('');
  const [courseMarksDist, setCourseMarksDist] = useState<JobExamMarksDistributionItem[]>(
    DEFAULT_MARKS_DIST
  );
  const [courseStatus, setCourseStatus] = useState<'draft' | 'published'>('draft');
  const [courseCouponCode, setCourseCouponCode] = useState('');
  const [courseCouponDiscount, setCourseCouponDiscount] = useState('0');
  const [isSavingCourse, setIsSavingCourse] = useState(false);
  const syllabusTextareaRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});

  const handleApplySyllabusFormat = (idx: number, type: 'bold' | 'italic') => {
    const textarea = syllabusTextareaRefs.current[idx];
    const currentVal = courseMarksDist[idx]?.syllabusTopics || '';
    const marker = type === 'bold' ? '**' : '*';
    const placeholder = type === 'bold' ? 'বোল্ড লেখা' : 'ইটালিক লেখা';

    const start = textarea ? textarea.selectionStart : currentVal.length;
    const end = textarea ? textarea.selectionEnd : currentVal.length;
    const selected = currentVal.slice(start, end);

    let nextVal = '';
    let nextSelStart = start;
    let nextSelEnd = end;

    if (selected.length > 0) {
      if (
        selected.startsWith(marker) &&
        selected.endsWith(marker) &&
        selected.length > marker.length * 2
      ) {
        const unwrapped = selected.slice(marker.length, -marker.length);
        nextVal = currentVal.slice(0, start) + unwrapped + currentVal.slice(end);
        nextSelStart = start;
        nextSelEnd = start + unwrapped.length;
      } else if (
        currentVal.slice(Math.max(0, start - marker.length), start) === marker &&
        currentVal.slice(end, end + marker.length) === marker
      ) {
        nextVal =
          currentVal.slice(0, start - marker.length) +
          selected +
          currentVal.slice(end + marker.length);
        nextSelStart = start - marker.length;
        nextSelEnd = end - marker.length;
      } else {
        nextVal =
          currentVal.slice(0, start) + marker + selected + marker + currentVal.slice(end);
        nextSelStart = start + marker.length;
        nextSelEnd = end + marker.length;
      }
    } else {
      nextVal =
        currentVal.slice(0, start) + marker + placeholder + marker + currentVal.slice(end);
      nextSelStart = start + marker.length;
      nextSelEnd = start + marker.length + placeholder.length;
    }

    setCourseMarksDist((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, syllabusTopics: nextVal } : row))
    );

    requestAnimationFrame(() => {
      const el = syllabusTextareaRefs.current[idx];
      if (el) {
        el.focus();
        el.setSelectionRange(nextSelStart, nextSelEnd);
      }
    });
  };

  // 16:9 Cropper state for Cloudinary upload
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState('course-banner.jpg');
  const [cropPos, setCropPos] = useState({ x: 0, y: 0 });
  const [cropZoom, setCropZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [bannerUploadProgress, setBannerUploadProgress] = useState<number | null>(null);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseTitle('');
    setCourseSlug('');
    setCourseSlugMode('auto');
    setCourseFee('199');
    setCourseBannerUrl('');
    setCourseDescription('');
    setCourseTotalExams('10');
    setCourseTargetPostsInput('');
    setCourseMarksDist(DEFAULT_MARKS_DIST);
    setCourseStatus('draft');
    setCourseCouponCode('');
    setCourseCouponDiscount('0');
  };

  const openCreateCourseForm = () => {
    resetCourseForm();
    setShowCourseForm(true);
  };

  const openEditCourseForm = (c: JobExamCourse) => {
    const autoFromTitle = formatCourseSlug(c.title);
    const existingSlug = c.slug ? formatCourseSlug(c.slug) || c.slug.trim() : autoFromTitle;
    const isAutoMatch = !c.slug || existingSlug === autoFromTitle;

    setEditingCourseId(c.id);
    setCourseTitle(c.title);
    setCourseSlug(existingSlug);
    setCourseSlugMode(isAutoMatch ? 'auto' : 'custom');
    setCourseFee(String(c.fee));
    setCourseBannerUrl(c.bannerUrl);
    setCourseDescription(c.description);
    setCourseTotalExams(String(c.totalExamsCount));
    setCourseTargetPostsInput((c.targetPosts || []).join(', '));
    setCourseMarksDist(
      c.marksDistribution && c.marksDistribution.length > 0
        ? c.marksDistribution.map((m) => ({
            subject: m.subject || '',
            marks: m.marks ?? '',
            syllabusTopics: m.syllabusTopics || '',
          }))
        : [{ subject: '', marks: '', syllabusTopics: '' }]
    );
    setCourseStatus(c.status);
    setCourseCouponCode(c.couponCode || '');
    setCourseCouponDiscount(String(c.couponDiscountPercent ?? 0));
    setShowCourseForm(true);
  };

  const handleBannerFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'অনুগ্রহ করে একটি সঠিক ছবি (JPG, PNG, WebP) নির্বাচন করুন।');
      return;
    }
    setCropFileName(file.name || 'course-banner.jpg');
    setCropPos({ x: 0, y: 0 });
    setCropZoom(1);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmBannerUpload = async () => {
    if (!cropSrc || !croppedAreaPixels) return;
    setIsUploadingBanner(true);
    setBannerUploadProgress(0);
    try {
      const blob = await create16x9CroppedBlob(cropSrc, croppedAreaPixels);
      const res = await uploadImageToCloudinary(blob, cropFileName, {
        preserveAspectRatio: true,
        maxWidth: 1280,
        maxHeight: 720,
        onProgress: (pct) => setBannerUploadProgress(pct),
      });
      setCourseBannerUrl(res.secureUrl);
      setCropSrc(null);
      showToast('success', 'কোর্স ব্যানার (16:9) সফলভাবে Cloudinary-তে আপলোড হয়েছে।');
    } catch (err: any) {
      showToast('error', err?.message || 'ব্যানার আপলোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsUploadingBanner(false);
      setBannerUploadProgress(null);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseTitle.trim()) {
      showToast('error', 'কোর্সের নাম লিখুন।');
      return;
    }
    if (!courseBannerUrl.trim()) {
      showToast('error', '16:9 কোর্স ব্যানার ইমেজ আপলোড করুন।');
      return;
    }
    const parsedFee = Number(courseFee);
    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      showToast('error', 'সঠিক কোর্স ফি (৳) প্রদান করুন।');
      return;
    }

    const cleanCouponCode = courseCouponCode.trim().toUpperCase().replace(/\s+/g, '');
    const parsedDiscount = Number(courseCouponDiscount || 0);
    if (
      cleanCouponCode &&
      (Number.isNaN(parsedDiscount) || parsedDiscount <= 0 || parsedDiscount > 100)
    ) {
      showToast('error', 'কুপন কোডের জন্য ১ থেকে ১০০ এর মধ্যে সঠিক ছাড় (%) লিখুন।');
      return;
    }
    if (!cleanCouponCode && parsedDiscount > 0) {
      showToast('error', 'ছাড় (%) সেট করতে চাইলে প্রথমে Set Coupon Code লিখুন।');
      return;
    }

    const targetPosts = courseTargetPostsInput
      .split(/[,|\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const marksDistribution = courseMarksDist
      .map((m) => ({
        subject: m.subject.trim(),
        marks: String(m.marks).trim(),
        syllabusTopics: String(m.syllabusTopics || '').trim(),
      }))
      .filter((m) => m.subject && m.marks);

    const resolvedSlug =
      courseSlugMode === 'custom'
        ? formatCourseSlug(courseSlug)
        : formatCourseSlug(courseTitle.trim());

    if (courseSlugMode === 'custom' && !resolvedSlug) {
      showToast(
        'error',
        'সঠিক কাস্টম URL Slug লিখুন অথবা "টাইটেল অনুযায়ী" অপশন নির্বাচন করুন।'
      );
      return;
    }

    const finalSlug = resolvedSlug || generateCourseSlug(courseTitle.trim());
    const isDuplicateSlug = courses.some(
      (c) =>
        c.id !== editingCourseId &&
        (c.slug || '').trim().toLowerCase() === finalSlug.toLowerCase()
    );
    if (isDuplicateSlug) {
      showToast(
        'error',
        `"${finalSlug}" URL Slug ইতিমধ্যে অন্য একটি কোর্সে ব্যবহৃত হয়েছে। অনুগ্রহ করে ভিন্ন Slug দিন।`
      );
      return;
    }

    setIsSavingCourse(true);
    try {
      const existing = editingCourseId
        ? courses.find((c) => c.id === editingCourseId)
        : undefined;
      await saveJobExamCourse(
        {
          id: editingCourseId || undefined,
          createdAt: existing?.createdAt,
          createdBy: existing?.createdBy,
          title: courseTitle.trim(),
          slug: finalSlug,
          fee: parsedFee,
          bannerUrl: courseBannerUrl.trim(),
          description: courseDescription.trim(),
          totalExamsCount: Math.max(1, Number(courseTotalExams || 1)),
          targetPosts,
          marksDistribution,
          couponCode: cleanCouponCode,
          couponDiscountPercent: cleanCouponCode ? parsedDiscount : 0,
          status: courseStatus,
        },
        adminIdentity
      );
      showToast(
        'success',
        editingCourseId ? 'কোর্স সফলভাবে আপডেট করা হয়েছে।' : 'নতুন Job Exam কোর্স তৈরি হয়েছে!'
      );
      setShowCourseForm(false);
      resetCourseForm();
    } catch (err: any) {
      showToast('error', err?.message || 'কোর্স সংরক্ষণ করতে ব্যর্থ হয়েছে।');
    } finally {
      setIsSavingCourse(false);
    }
  };

  // Delete confirmation state
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'course' | 'test' | 'question';
    id: string;
    title: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const executeConfirmDelete = async () => {
    if (!confirmDelete) return;
    setIsDeleting(true);
    try {
      if (confirmDelete.type === 'course') {
        await deleteJobExamCourse(confirmDelete.id);
        if (selectedCourse?.id === confirmDelete.id) {
          setSelectedCourse(null);
          setSelectedTest(null);
        }
        showToast('success', 'কোর্স মুছে ফেলা হয়েছে।');
      } else if (confirmDelete.type === 'test') {
        await deleteJobExamTest(confirmDelete.id);
        if (selectedTest?.id === confirmDelete.id) {
          setSelectedTest(null);
        }
        showToast('success', 'পরীক্ষা মুছে ফেলা হয়েছে।');
      } else if (confirmDelete.type === 'question' && selectedTest) {
        await deleteJobExamQuestion(selectedTest.id, confirmDelete.id);
        await loadQuestionsForTest(selectedTest.id);
        showToast('success', 'প্রশ্ন মুছে ফেলা হয়েছে।');
      }
      setConfirmDelete(null);
    } catch (err: any) {
      showToast('error', err?.message || 'ডিলিট করতে সমস্যা হয়েছে।');
    } finally {
      setIsDeleting(false);
    }
  };

  // ==========================================
  // COURSE-WISE EXAM FORM & PUBLISH VALIDATION
  // ==========================================
  const [showTestForm, setShowTestForm] = useState(false);
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [testTitle, setTestTitle] = useState('');
  const [testDuration, setTestDuration] = useState('30');
  const [testMarksPerQ, setTestMarksPerQ] = useState('1');
  const [testNegativeMark, setTestNegativeMark] = useState('0.25');
  const [isSavingTest, setIsSavingTest] = useState(false);
  const [publishValidationErrors, setPublishValidationErrors] = useState<string[]>([]);

  const resetTestForm = () => {
    setEditingTestId(null);
    setTestTitle('');
    setTestDuration('30');
    setTestMarksPerQ('1');
    setTestNegativeMark('0.25');
  };

  const openEditTestForm = (t: JobExamTest) => {
    setEditingTestId(t.id);
    setTestTitle(t.title);
    setTestDuration(String(t.durationMinutes));
    setTestMarksPerQ(String(t.marksPerQuestion));
    setTestNegativeMark(String(t.negativeMark));
    setShowTestForm(true);
  };

  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    if (!testTitle.trim()) {
      showToast('error', 'পরীক্ষার শিরোনাম (Title) দিন।');
      return;
    }
    const dur = Number(testDuration);
    const mpq = Number(testMarksPerQ);
    const neg = Number(testNegativeMark);
    if (Number.isNaN(dur) || dur <= 0) {
      showToast('error', 'পরীক্ষার সময় ০ মিনিটের বেশি হতে হবে।');
      return;
    }
    if (Number.isNaN(mpq) || mpq <= 0) {
      showToast('error', 'প্রতি প্রশ্নের নম্বর ০-এর বেশি হতে হবে।');
      return;
    }
    if (Number.isNaN(neg) || neg < 0) {
      showToast('error', 'নেগেটিভ মার্কিং ০ বা তার বেশি হতে হবে।');
      return;
    }

    setIsSavingTest(true);
    try {
      const existing = editingTestId
        ? courseTests.find((t) => t.id === editingTestId)
        : undefined;
      await saveJobExamTest(
        {
          id: editingTestId || undefined,
          createdAt: existing?.createdAt,
          createdBy: existing?.createdBy,
          order: existing?.order ?? courseTests.length + 1,
          courseId: selectedCourse.id,
          title: testTitle.trim(),
          durationMinutes: dur,
          marksPerQuestion: mpq,
          negativeMark: neg,
          totalQuestions: existing?.totalQuestions ?? 0,
          totalMarks: existing?.totalMarks ?? 0,
          status: existing?.status || 'draft', // New exams always start as draft
        },
        adminIdentity
      );
      showToast(
        'success',
        editingTestId
          ? 'পরীক্ষার তথ্য আপডেট করা হয়েছে।'
          : 'নতুন পরীক্ষা Draft হিসেবে যুক্ত হয়েছে! প্রশ্ন যুক্ত করে Publish করুন।'
      );
      setShowTestForm(false);
      resetTestForm();
    } catch (err: any) {
      showToast('error', err?.message || 'পরীক্ষা সংরক্ষণ করতে ব্যর্থ হয়েছে।');
    } finally {
      setIsSavingTest(false);
    }
  };

  const handleToggleTestPublish = async (
    test: JobExamTest,
    loadedQuestions?: JobExamQuestionWithKey[]
  ) => {
    const nextStatus = test.status === 'published' ? 'draft' : 'published';
    setPublishValidationErrors([]);
    try {
      const res = await toggleJobExamTestPublish(test, nextStatus, loadedQuestions);
      if (!res.success) {
        setPublishValidationErrors(res.errors || ['Publish শর্তাবলী পূরণ হয়নি।']);
        showToast('error', 'Publish করা যায়নি — নিচের শর্তগুলো পূরণ করুন।');
        return;
      }
      showToast(
        'success',
        nextStatus === 'published'
          ? `"${test.title}" সফলভাবে Published হয়েছে! শিক্ষার্থীরা এখন পরীক্ষা দিতে পারবেন।`
          : `"${test.title}" Draft-এ সরানো হয়েছে (পূর্ববর্তী ফলাফল অক্ষুণ্ণ থাকবে)।`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'স্ট্যাটাস পরিবর্তন করতে সমস্যা হয়েছে।');
    }
  };

  // ==========================================
  // QUESTION MANAGEMENT (MANUAL + SEPARATE CSV)
  // ==========================================
  const [questionTabMode, setQuestionTabMode] = useState<'manual' | 'csv'>('manual');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qText, setQText] = useState('');
  const [qSubject, setQSubject] = useState<string>(CANONICAL_HOME_SUBJECTS[0]);
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQText('');
    setQSubject(CANONICAL_HOME_SUBJECTS[0]);
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQOptD('');
    setQCorrect(0);
    setQExplanation('');
  };

  const handleLoadQuestionForEdit = (q: JobExamQuestionWithKey) => {
    setQuestionTabMode('manual');
    setEditingQuestionId(q.id);
    setQText(q.questionText);
    setQSubject(
      CANONICAL_HOME_SUBJECTS.includes(q.subject)
        ? q.subject
        : CANONICAL_HOME_SUBJECTS[0]
    );
    setQOptA(q.options?.[0] || '');
    setQOptB(q.options?.[1] || '');
    setQOptC(q.options?.[2] || '');
    setQOptD(q.options?.[3] || '');
    setQCorrect([0, 1, 2, 3].includes(q.correctAnswer) ? q.correctAnswer : 0);
    setQExplanation(q.explanation || '');
    setTimeout(() => {
      manualFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const handleSaveManualQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !selectedTest) return;
    if (!qText.trim() || !qOptA.trim() || !qOptB.trim() || !qOptC.trim() || !qOptD.trim()) {
      showToast('error', 'প্রশ্ন এবং ৪টি অপশন (ক, খ, গ, ঘ) সঠিকভাবে পূরণ করুন।');
      return;
    }
    if (!CANONICAL_HOME_SUBJECTS.includes(qSubject)) {
      showToast('error', 'Homepage ক্যাটাগরি থেকে সঠিক বিষয় সিলেক্ট করুন।');
      return;
    }

    setIsSavingQuestion(true);
    try {
      const existing = editingQuestionId
        ? testQuestions.find((q) => q.id === editingQuestionId)
        : undefined;
      await saveSingleJobExamQuestion(selectedCourse.id, selectedTest.id, {
        id: editingQuestionId || undefined,
        questionNumber: existing?.questionNumber,
        questionText: qText.trim(),
        subject: qSubject,
        options: [qOptA.trim(), qOptB.trim(), qOptC.trim(), qOptD.trim()],
        correctAnswer: qCorrect,
        explanation: qExplanation.trim(),
      });
      await loadQuestionsForTest(selectedTest.id);
      showToast(
        'success',
        editingQuestionId ? 'প্রশ্ন আপডেট হয়েছে।' : 'নতুন প্রশ্ন পরীক্ষায় যুক্ত হয়েছে!'
      );
      resetQuestionForm();
    } catch (err: any) {
      showToast('error', err?.message || 'প্রশ্ন সংরক্ষণ করতে ব্যর্থ হয়েছে।');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  // Saved Question Error Marking & Bulk Subject/Topic Matching State
  const savedQuestionsSectionRef = useRef<HTMLDivElement | null>(null);
  const manualFormRef = useRef<HTMLFormElement | null>(null);
  const [selectedSavedQuestionIds, setSelectedSavedQuestionIds] = useState<Set<string>>(
    new Set()
  );
  const [savedQuestionFilter, setSavedQuestionFilter] = useState<'all' | 'errors' | 'mismatched'>(
    'all'
  );
  const [savedSubjectFilter, setSavedSubjectFilter] = useState<string>('all');
  const [savedBulkSubjectTarget, setSavedBulkSubjectTarget] = useState<string>(
    CANONICAL_HOME_SUBJECTS[0]
  );
  const [isBulkUpdatingSaved, setIsBulkUpdatingSaved] = useState(false);

  // Inline Edit State for Saved Questions List
  const [inlineEditQuestionId, setInlineEditQuestionId] = useState<string | null>(null);
  const [inlineQText, setInlineQText] = useState('');
  const [inlineQSubject, setInlineQSubject] = useState<string>(CANONICAL_HOME_SUBJECTS[0]);
  const [inlineQOptA, setInlineQOptA] = useState('');
  const [inlineQOptB, setInlineQOptB] = useState('');
  const [inlineQOptC, setInlineQOptC] = useState('');
  const [inlineQOptD, setInlineQOptD] = useState('');
  const [inlineQCorrect, setInlineQCorrect] = useState<number>(0);
  const [inlineQExplanation, setInlineQExplanation] = useState('');
  const [isSavingInlineQuestion, setIsSavingInlineQuestion] = useState(false);

  const handleOpenInlineEdit = (q: JobExamQuestionWithKey) => {
    const norm = normalizeCanonicalSubject(q.subject || '');
    const resolvedSubj = CANONICAL_HOME_SUBJECTS.includes(q.subject)
      ? q.subject
      : norm.matched
      ? norm.canonical
      : isMathSubject(q.subject)
      ? 'গণিত'
      : CANONICAL_HOME_SUBJECTS[0];

    setInlineEditQuestionId(q.id);
    setInlineQText(q.questionText);
    setInlineQSubject(resolvedSubj);
    setInlineQOptA(q.options?.[0] || '');
    setInlineQOptB(q.options?.[1] || '');
    setInlineQOptC(q.options?.[2] || '');
    setInlineQOptD(q.options?.[3] || '');
    setInlineQCorrect([0, 1, 2, 3].includes(q.correctAnswer) ? q.correctAnswer : 0);
    setInlineQExplanation(q.explanation || '');
  };

  const handleSaveInlineEdit = async (e: React.FormEvent, originalQ: JobExamQuestionWithKey) => {
    e.preventDefault();
    if (!selectedCourse || !selectedTest) return;
    if (
      !inlineQText.trim() ||
      !inlineQOptA.trim() ||
      !inlineQOptB.trim() ||
      !inlineQOptC.trim() ||
      !inlineQOptD.trim()
    ) {
      showToast('error', 'প্রশ্ন এবং ৪টি অপশন (ক, খ, গ, ঘ) সঠিকভাবে পূরণ করুন।');
      return;
    }
    setIsSavingInlineQuestion(true);
    try {
      const nextPayload = {
        id: originalQ.id,
        questionNumber: originalQ.questionNumber,
        questionText: inlineQText.trim(),
        subject: inlineQSubject,
        options: [
          inlineQOptA.trim(),
          inlineQOptB.trim(),
          inlineQOptC.trim(),
          inlineQOptD.trim(),
        ] as [string, string, string, string],
        correctAnswer: inlineQCorrect,
        explanation: inlineQExplanation.trim(),
      };
      await saveSingleJobExamQuestion(selectedCourse.id, selectedTest.id, nextPayload);
      setTestQuestions((prev) =>
        prev.map((item) =>
          item.id === originalQ.id
            ? {
                ...item,
                questionText: nextPayload.questionText,
                subject: nextPayload.subject,
                options: nextPayload.options,
                correctAnswer: nextPayload.correctAnswer,
                explanation: nextPayload.explanation,
              }
            : item
        )
      );
      setInlineEditQuestionId(null);
      setPublishValidationErrors([]);
      showToast('success', 'প্রশ্ন ও ব্যাখ্যা সফলভাবে আপডেট হয়েছে।');
    } catch (err: any) {
      showToast('error', err?.message || 'প্রশ্ন আপডেট করতে ব্যর্থ হয়েছে।');
    } finally {
      setIsSavingInlineQuestion(false);
    }
  };

  // Separate CSV Preview & Validation State (NEVER writes directly to Firestore on upload)
  const [csvResult, setCsvResult] = useState<JobExamCsvParseResult | null>(null);
  const [selectedCsvRowIds, setSelectedCsvRowIds] = useState<Set<string>>(new Set());
  const [csvFilterMode, setCsvFilterMode] = useState<'all' | 'errors'>('all');
  const [csvSubjectFilter, setCsvSubjectFilter] = useState<string>('all');
  const [bulkTopicTarget, setBulkTopicTarget] = useState<string>(CANONICAL_HOME_SUBJECTS[0]);
  const [csvImportProgress, setCsvImportProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [isImportingCsv, setIsImportingCsv] = useState(false);

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      showToast('error', 'শুধুমাত্র .csv ফাইল আপলোড করুন।');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseJobExamCsvData(text, testQuestions);
      setCsvResult(parsed);
      setSelectedCsvRowIds(new Set());
      setCsvSubjectFilter('all');
      if (parsed.fileErrors.length > 0) {
        showToast('error', parsed.fileErrors[0]);
      } else {
        showToast(
          'success',
          `${parsed.totalCount}টি প্রশ্ন Preview-তে লোড হয়েছে। যাচাই করে Confirm Import চাপুন।`
        );
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const updateCsvRowsAndRevalidate = (
    updater: (rows: JobExamCsvRow[]) => JobExamCsvRow[]
  ) => {
    if (!csvResult) return;
    const nextRows = updater(csvResult.rows);
    const reval = revalidateJobExamCsvRows(nextRows, testQuestions);
    setCsvResult(reval);
  };

  const handleBulkAssignTopic = () => {
    if (selectedCsvRowIds.size === 0) {
      showToast('error', 'কমপক্ষে একটি প্রশ্ন সারি সিলেক্ট করুন।');
      return;
    }
    updateCsvRowsAndRevalidate((rows) =>
      rows.map((r) =>
        selectedCsvRowIds.has(r.id) ? { ...r, subject: bulkTopicTarget } : r
      )
    );
    showToast(
      'success',
      `${selectedCsvRowIds.size}টি প্রশ্নে "${bulkTopicTarget}" বিষয় সেট করা হয়েছে।`
    );
  };

  const handleAutoMatchCsvSubjects = (onlySelected: boolean) => {
    if (!csvResult) return;
    const targets = csvResult.rows.filter((r) =>
      onlySelected ? selectedCsvRowIds.has(r.id) : !r.topicMatched
    );
    if (targets.length === 0) {
      showToast('error', 'অটো-ম্যাচ করার মতো কোনো প্রশ্ন সারি পাওয়া যায়নি।');
      return;
    }
    const targetIds = new Set(targets.map((t) => t.id));
    updateCsvRowsAndRevalidate((rows) =>
      rows.map((r) => {
        if (!targetIds.has(r.id)) return r;
        const norm = normalizeCanonicalSubject(r.subject || r.rawSubject);
        const matched = norm.matched
          ? norm.canonical
          : detectQuestionSubject(
              r.questionText,
              [r.optionA, r.optionB, r.optionC, r.optionD],
              r.explanation
            );
        return { ...r, subject: matched };
      })
    );
    showToast(
      'success',
      `${targets.length}টি প্রশ্নের Subject/Topic স্বয়ংক্রিয়ভাবে ম্যাচ করা হয়েছে!`
    );
  };

  const handleConfirmCsvImport = async () => {
    if (!selectedCourse || !selectedTest || !csvResult) return;
    if (csvResult.validCount === 0 || csvResult.invalidCount > 0) {
      showToast(
        'error',
        'সবগুলো ত্রুটি ও অমিল টপিক সমাধান না করা পর্যন্ত Import সম্পন্ন করা যাবে না।'
      );
      return;
    }

    setIsImportingCsv(true);
    setCsvImportProgress({ current: 0, total: csvResult.rows.length });
    try {
      const payload = csvResult.rows.map((r) => ({
        questionText: r.questionText,
        subject: r.subject,
        options: [r.optionA, r.optionB, r.optionC, r.optionD] as [
          string,
          string,
          string,
          string
        ],
        correctAnswer: r.correctAnswerIndex,
        explanation: r.explanation,
      }));

      const count = await saveJobExamQuestionsBatch(
        selectedCourse.id,
        selectedTest.id,
        payload,
        (cur, tot) => setCsvImportProgress({ current: cur, total: tot })
      );

      await loadQuestionsForTest(selectedTest.id);
      setCsvResult(null);
      setSelectedCsvRowIds(new Set());
      showToast('success', `${count}টি প্রশ্ন সফলভাবে এই পরীক্ষায় Import করা হয়েছে!`);
    } catch (err: any) {
      showToast('error', err?.message || 'CSV প্রশ্ন Import করতে ব্যর্থ হয়েছে।');
    } finally {
      setIsImportingCsv(false);
      setCsvImportProgress(null);
    }
  };

  // ==========================================
  // PURCHASES & ATTEMPTS STATE
  // ==========================================
  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [purchaseActionId, setPurchaseActionId] = useState<string | null>(null);
  const [adminNotesById, setAdminNotesById] = useState<Record<string, string>>({});

  const [attemptCourseFilter, setAttemptCourseFilter] = useState<string>('all');
  const [attemptExamFilter, setAttemptExamFilter] = useState<string>('all');
  const [attemptTypeFilter, setAttemptTypeFilter] = useState<'all' | 'first_only' | 'retake_only'>('all');
  const [attemptSearch, setAttemptSearch] = useState('');
  const [isGeneratingAttemptsPdf, setIsGeneratingAttemptsPdf] = useState(false);

  // Admin-only Question Set PDF Download modal & state
  const [isQuestionPdfModalOpen, setIsQuestionPdfModalOpen] = useState(false);
  const [downloadingQuestionPdfMode, setDownloadingQuestionPdfMode] =
    useState<JobExamQuestionPdfMode | null>(null);
  const [questionPdfProgress, setQuestionPdfProgress] = useState<string>('');
  const [questionPdfScope, setQuestionPdfScope] = useState<'all' | 'displayed'>('all');

  const pendingPurchasesCount = purchases.filter((p) => p.status === 'pending').length;

  const filteredPurchases = purchases.filter((p) => {
    if (purchaseFilter !== 'all' && p.status !== purchaseFilter) return false;
    if (purchaseSearch.trim()) {
      const q = purchaseSearch.toLowerCase();
      return (
        p.userName?.toLowerCase().includes(q) ||
        p.userEmail?.toLowerCase().includes(q) ||
        p.transactionId?.toLowerCase().includes(q) ||
        p.senderNumber?.toLowerCase().includes(q) ||
        p.courseTitle?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredAttempts = (() => {
    const baseMatches = attempts.filter((a) => {
      if (attemptCourseFilter !== 'all' && a.courseId !== attemptCourseFilter) return false;
      if (attemptExamFilter !== 'all' && a.examId !== attemptExamFilter) return false;
      if (attemptTypeFilter === 'first_only') {
        const isFirst =
          a.isFirstAttempt === true ||
          (a.isFirstAttempt === undefined && a.id === `${a.userId}_${a.examId}`);
        if (!isFirst) return false;
      } else if (attemptTypeFilter === 'retake_only') {
        if (a.isFirstAttempt !== false) return false;
      }
      if (attemptSearch.trim()) {
        const q = attemptSearch.toLowerCase();
        return (
          a.studentName?.toLowerCase().includes(q) ||
          a.studentEmail?.toLowerCase().includes(q) ||
          a.examTitle?.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (attemptTypeFilter !== 'first_only') {
      return baseMatches;
    }

    // Strictly guarantee no duplicate exam per student when 'প্রথমবার' filter is active
    const dedupedByStudentExam = new Map<string, JobExamAttempt>();
    for (const a of baseMatches) {
      const studentKey = (a.userId || a.studentEmail || a.studentName || a.id)
        .toLowerCase()
        .trim();
      const examKey = (a.examId || a.examTitle || '').toLowerCase().trim();
      const compositeKey = `${studentKey}__${examKey}`;
      const existing = dedupedByStudentExam.get(compositeKey);
      if (!existing) {
        dedupedByStudentExam.set(compositeKey, a);
      } else {
        const existingTime = new Date(existing.attemptDate || 0).getTime();
        const currentTime = new Date(a.attemptDate || 0).getTime();
        if (currentTime < existingTime) {
          dedupedByStudentExam.set(compositeKey, a);
        }
      }
    }

    return Array.from(dedupedByStudentExam.values()).sort(
      (a, b) =>
        new Date(b.attemptDate || 0).getTime() - new Date(a.attemptDate || 0).getTime()
    );
  })();

  const uniqueExamsInAttempts = Array.from(
    new Map<string, { id: string; title: string }>(
      attempts
        .filter((a) => attemptCourseFilter === 'all' || a.courseId === attemptCourseFilter)
        .map((a) => [a.examId, { id: a.examId, title: a.examTitle }] as const)
    ).values()
  );

  const handleDownloadAttemptsPdf = async () => {
    if (!isVerifiedAdmin) {
      showToast('error', 'শুধুমাত্র এডমিন এই রেজাল্ট শীট PDF ডাউনলোড করতে পারবেন।');
      return;
    }
    if (filteredAttempts.length === 0) {
      showToast('error', 'ডাউনলোড করার জন্য কোনো ফলাফল পাওয়া যায়নি।');
      return;
    }

    setIsGeneratingAttemptsPdf(true);
    try {
      const courseTitlesById: Record<string, string> = {};
      courses.forEach((c) => {
        courseTitlesById[c.id] = c.title;
      });
      const selectedCourseTitle =
        attemptCourseFilter === 'all'
          ? 'সকল কোর্স'
          : courseTitlesById[attemptCourseFilter] || 'নির্বাচিত কোর্স';
      const selectedExamTitle =
        attemptExamFilter === 'all'
          ? 'সকল পরীক্ষা'
          : uniqueExamsInAttempts.find((ex) => ex.id === attemptExamFilter)?.title || 'নির্বাচিত পরীক্ষা';
      const selectedAttemptTypeLabel =
        attemptTypeFilter === 'first_only'
          ? 'প্রথমবার (ডুপ্লিকেট ছাড়া)'
          : attemptTypeFilter === 'retake_only'
            ? 'পুনরায় অনুশীলন'
            : 'সকল প্রচেষ্টা';
      const safeAdminName =
        currentUser?.name && !currentUser.name.includes('@')
          ? currentUser.name
          : 'মেধা এক্সাম এডমিন';

      // Load questions with answer keys for subject-wise marks (capped for quota safety; reuses selectedTest cache)
      const uniqueExamIds: string[] = Array.from(
        new Set<string>(
          filteredAttempts
            .map((a) => String(a.examId || '').trim())
            .filter((id): id is string => Boolean(id))
        )
      ).slice(0, 6);
      const questionsByExamId: Record<string, JobExamQuestionWithKey[]> = {};
      await Promise.all(
        uniqueExamIds.map(async (examId) => {
          if (selectedTest?.id === examId && testQuestions.length > 0) {
            questionsByExamId[examId] = testQuestions;
            return;
          }
          try {
            const list = await fetchJobExamQuestionsWithKeysAdmin(examId);
            if (list && list.length > 0) {
              questionsByExamId[examId] = list;
            }
          } catch {
            // Non-blocking: PDF still generates without subject columns if lookup fails
          }
        })
      );

      const ok = await generateJobExamAttemptsPdfReport(filteredAttempts, {
        siteName: 'মেধা এক্সাম',
        courseTitleFilter: selectedCourseTitle,
        examTitleFilter: selectedExamTitle,
        attemptTypeLabel: selectedAttemptTypeLabel,
        generatedBy: safeAdminName,
        courseTitlesById,
        questionsByExamId,
      });

      if (ok) {
        showToast(
          'success',
          attemptTypeFilter === 'first_only'
            ? 'প্রথমবার পরীক্ষার মেধা তালিকা PDF ডাউনলোড হয়েছে (জিমেইল ছাড়া)।'
            : 'মেধা তালিকা PDF সফলভাবে ডাউনলোড হয়েছে (জিমেইল ছাড়া)।'
        );
      } else {
        showToast('error', 'রেজাল্ট শীট PDF তৈরি করতে সমস্যা হয়েছে।');
      }
    } catch (err: any) {
      console.error('Result sheet PDF error:', err);
      const detail = err?.message ? ` (${err.message})` : '';
      showToast('error', `রেজাল্ট শীট PDF তৈরি করতে সমস্যা হয়েছে${detail}`);
    } finally {
      setIsGeneratingAttemptsPdf(false);
    }
  };

  const handleOpenQuestionPdfModal = () => {
    if (!isVerifiedAdmin) {
      showToast('error', 'শুধুমাত্র এডমিন প্রশ্ন সেট PDF ডাউনলোড করতে পারবেন।');
      return;
    }
    if (!selectedTest || testQuestions.length === 0) {
      showToast('error', 'ডাউনলোড করার জন্য এই পরীক্ষায় কোনো প্রশ্ন পাওয়া যায়নি।');
      return;
    }
    const isFiltered =
      (savedSubjectFilter !== 'all' || savedQuestionFilter !== 'all') &&
      displayedSavedQuestions.length > 0 &&
      displayedSavedQuestions.length < testQuestions.length;
    setQuestionPdfScope(isFiltered ? 'displayed' : 'all');
    setQuestionPdfProgress('');
    setIsQuestionPdfModalOpen(true);
  };

  const handleDownloadQuestionPdf = async (mode: JobExamQuestionPdfMode) => {
    if (!isVerifiedAdmin) {
      showToast('error', 'শুধুমাত্র এডমিন প্রশ্ন সেট PDF ডাউনলোড করতে পারবেন।');
      return;
    }
    if (!selectedTest || downloadingQuestionPdfMode) return;

    const targetQuestions =
      questionPdfScope === 'displayed' && displayedSavedQuestions.length > 0
        ? displayedSavedQuestions
        : testQuestions;

    if (targetQuestions.length === 0) {
      showToast('error', 'ডাউনলোড করার মতো কোনো প্রশ্ন পাওয়া যায়নি।');
      return;
    }

    setDownloadingQuestionPdfMode(mode);
    setQuestionPdfProgress('PDF প্রস্তুত করা হচ্ছে...');
    try {
      const filterLabel =
        questionPdfScope === 'displayed' && savedSubjectFilter !== 'all'
          ? savedSubjectFilter
          : 'সকল বিষয়';

      const ok = await downloadJobExamQuestionPdf({
        courseTitle: selectedCourse?.title,
        exam: selectedTest,
        questions: targetQuestions,
        mode,
        filterLabel,
        siteName: 'মেধা এক্সাম (Medha Exam)',
        onProgress: (status) => setQuestionPdfProgress(status),
      });

      if (ok) {
        showToast(
          'success',
          mode === 'questions_only'
            ? 'প্রশ্ন ও অপশন PDF সফলভাবে ডাউনলোড হয়েছে!'
            : 'প্রশ্ন, সঠিক উত্তর ও ব্যাখ্যাসহ PDF সফলভাবে ডাউনলোড হয়েছে!'
        );
        setIsQuestionPdfModalOpen(false);
      }
    } catch (err: any) {
      console.error('Job exam question PDF download error:', err);
      showToast(
        'error',
        err?.message || 'প্রশ্ন সেট PDF তৈরি করতে সমস্যা হয়েছে।'
      );
    } finally {
      setDownloadingQuestionPdfMode(null);
      setQuestionPdfProgress('');
    }
  };

  // Live readiness & per-question issue inspection for selected test
  const questionIssuesById = new Map<string, JobExamQuestionIssue>();
  const errorSavedQuestions: JobExamQuestionWithKey[] = [];
  const mismatchedSavedQuestions: JobExamQuestionWithKey[] = [];
  const unmatchedGroupMap = new Map<string, string[]>();

  for (const q of testQuestions) {
    const issue = getJobExamQuestionIssues(q);
    questionIssuesById.set(q.id, issue);
    if (issue.hasAnyError) {
      errorSavedQuestions.push(q);
    }
    if (issue.hasSubjectMismatch) {
      mismatchedSavedQuestions.push(q);
      const label = (q.subject || '').trim() || 'খালি (Empty)';
      const existing = unmatchedGroupMap.get(label) || [];
      existing.push(q.id);
      unmatchedGroupMap.set(label, existing);
    }
  }

  const unmatchedSubjectGroups = Array.from(unmatchedGroupMap.entries()).map(
    ([raw, ids]) => ({ raw, ids, count: ids.length })
  );

  // Subject/Topic distribution for Saved Questions filter
  const savedSubjectCounts = new Map<string, number>();
  for (const q of testQuestions) {
    const key = (q.subject || '').trim() || 'অনির্ধারিত';
    savedSubjectCounts.set(key, (savedSubjectCounts.get(key) || 0) + 1);
  }
  const savedSubjectOptions: Array<{ subject: string; count: number }> = [
    ...CANONICAL_HOME_SUBJECTS.filter((s) => savedSubjectCounts.has(s)).map((s) => ({
      subject: s,
      count: savedSubjectCounts.get(s) || 0,
    })),
    ...Array.from(savedSubjectCounts.entries())
      .filter(([s]) => !CANONICAL_HOME_SUBJECTS.includes(s))
      .map(([subject, count]) => ({ subject, count })),
  ];

  // Subject/Topic distribution for CSV Preview rows filter
  const csvSubjectCounts = new Map<string, number>();
  if (csvResult?.rows) {
    for (const r of csvResult.rows) {
      const key = (r.subject || r.rawSubject || '').trim() || 'অনির্ধারিত';
      csvSubjectCounts.set(key, (csvSubjectCounts.get(key) || 0) + 1);
    }
  }
  const csvSubjectOptions: Array<{ subject: string; count: number }> = [
    ...CANONICAL_HOME_SUBJECTS.filter((s) => csvSubjectCounts.has(s)).map((s) => ({
      subject: s,
      count: csvSubjectCounts.get(s) || 0,
    })),
    ...Array.from(csvSubjectCounts.entries())
      .filter(([s]) => !CANONICAL_HOME_SUBJECTS.includes(s))
      .map(([subject, count]) => ({ subject, count })),
  ];
  const displayedCsvRows = (csvResult?.rows || []).filter((r) => {
    if (csvFilterMode === 'errors' && r.isValid) return false;
    if (csvSubjectFilter !== 'all') {
      const key = (r.subject || r.rawSubject || '').trim() || 'অনির্ধারিত';
      if (key !== csvSubjectFilter) return false;
    }
    return true;
  });

  const handleSelectSavedSubjectFilter = (subjectKey: string) => {
    setSavedSubjectFilter(subjectKey);
    if (
      subjectKey !== 'all' &&
      !editingQuestionId &&
      !qText.trim() &&
      !qExplanation.trim() &&
      !qOptA.trim() &&
      CANONICAL_HOME_SUBJECTS.includes(subjectKey)
    ) {
      setQSubject(subjectKey);
    }
  };

  const displayedSavedQuestions = testQuestions.filter((q) => {
    if (savedSubjectFilter !== 'all') {
      const key = (q.subject || '').trim() || 'অনির্ধারিত';
      if (key !== savedSubjectFilter) return false;
    }
    const issue = questionIssuesById.get(q.id);
    if (savedQuestionFilter === 'mismatched') return Boolean(issue?.hasSubjectMismatch);
    if (savedQuestionFilter === 'errors') return Boolean(issue?.hasAnyError);
    return true;
  });

  const handleMarkAndFocusErrorQuestions = (mode: 'errors' | 'mismatched' = 'errors') => {
    const list =
      mode === 'mismatched' && mismatchedSavedQuestions.length > 0
        ? mismatchedSavedQuestions
        : errorSavedQuestions;
    if (list.length === 0) {
      showToast('success', 'কোনো ত্রুটিযুক্ত বা অমিল প্রশ্ন পাওয়া যায়নি।');
      return;
    }
    setSelectedSavedQuestionIds(new Set(list.map((q) => q.id)));
    setSavedSubjectFilter('all');
    setSavedQuestionFilter(
      mode === 'mismatched' && mismatchedSavedQuestions.length > 0 ? 'mismatched' : 'errors'
    );
    setTimeout(() => {
      savedQuestionsSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
    showToast(
      'success',
      `${list.length}টি ত্রুটিযুক্ত/অমিল প্রশ্ন মার্ক করা হয়েছে — নিচ থেকে Subject/Topic ম্যাচ করুন।`
    );
  };

  const handleBulkMatchSavedSubject = async () => {
    if (!selectedTest || selectedSavedQuestionIds.size === 0) {
      showToast('error', 'কমপক্ষে একটি প্রশ্ন মার্ক করুন।');
      return;
    }
    setIsBulkUpdatingSaved(true);
    try {
      const updates = testQuestions
        .filter((q) => selectedSavedQuestionIds.has(q.id))
        .map((q) => ({
          id: q.id,
          subject: savedBulkSubjectTarget,
        }));
      const count = await bulkUpdateJobExamQuestionsSubject(updates);
      await loadQuestionsForTest(selectedTest.id);
      setSelectedSavedQuestionIds(new Set());
      setPublishValidationErrors([]);
      showToast(
        'success',
        `${count}টি প্রশ্নে "${savedBulkSubjectTarget}" ক্যাটাগরি ম্যাচ ও সংরক্ষণ করা হয়েছে!`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'প্রশ্নের বিষয় আপডেট করতে সমস্যা হয়েছে।');
    } finally {
      setIsBulkUpdatingSaved(false);
    }
  };

  const handleAutoMatchSavedSubjects = async (onlySelected: boolean) => {
    if (!selectedTest) return;
    const targets =
      onlySelected && selectedSavedQuestionIds.size > 0
        ? testQuestions.filter((q) => selectedSavedQuestionIds.has(q.id))
        : mismatchedSavedQuestions;

    if (targets.length === 0) {
      showToast('error', 'ম্যাচ করার মতো অমিল প্রশ্ন পাওয়া যায়নি।');
      return;
    }

    setIsBulkUpdatingSaved(true);
    try {
      const updates = targets.map((q) => {
        const norm = normalizeCanonicalSubject(q.subject || '');
        const resolved = norm.matched
          ? norm.canonical
          : detectQuestionSubject(q.questionText, q.options, q.explanation);
        return { id: q.id, subject: resolved };
      });
      const count = await bulkUpdateJobExamQuestionsSubject(updates);
      await loadQuestionsForTest(selectedTest.id);
      setSelectedSavedQuestionIds(new Set());
      setPublishValidationErrors([]);
      showToast(
        'success',
        `${count}টি প্রশ্নের Subject/Topic স্বয়ংক্রিয়ভাবে ম্যাচ ও সংরক্ষণ করা হয়েছে!`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'অটো-ম্যাচ করতে সমস্যা হয়েছে।');
    } finally {
      setIsBulkUpdatingSaved(false);
    }
  };

  const handleSingleInlineMatchSubject = async (
    questionId: string,
    nextSubject: string
  ) => {
    if (!selectedTest || !CANONICAL_HOME_SUBJECTS.includes(nextSubject)) return;
    setIsBulkUpdatingSaved(true);
    try {
      await bulkUpdateJobExamQuestionsSubject([{ id: questionId, subject: nextSubject }]);
      setTestQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, subject: nextSubject } : q))
      );
      setSelectedSavedQuestionIds((prev) => {
        const next = new Set(prev);
        next.delete(questionId);
        return next;
      });
      setPublishValidationErrors([]);
      showToast('success', `প্রশ্নের বিষয় "${nextSubject}"-এ ম্যাচ করা হয়েছে।`);
    } catch (err: any) {
      showToast('error', err?.message || 'বিষয় পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setIsBulkUpdatingSaved(false);
    }
  };

  const selectedTestReadiness = selectedTest
    ? validateExamReadyToPublish(selectedTest, testQuestions)
    : null;

  return (
    <div className="space-y-6">
      {/* Top-Left Back Button for Course/Test Navigation */}
      {subTab === 'courses' && selectedCourse && (
        <div className="flex items-center justify-start">
          {selectedTest ? (
            <button
              type="button"
              onClick={() => {
                setSelectedTest(null);
                setCsvResult(null);
                setPublishValidationErrors([]);
                resetQuestionForm();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-300 transition-all shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{selectedCourse.title} — পরীক্ষা তালিকায় ফিরুন</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSelectedCourse(null);
                setPublishValidationErrors([]);
                setShowTestForm(false);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-300 transition-all shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>সব কোর্সের তালিকায় ফিরুন</span>
            </button>
          )}
        </div>
      )}

      {/* Header & Sub-Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
        <div>
          <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-emerald-600" />
            <span>Job Exam কোর্স ব্যবস্থাপক</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            পেইড চাকরির প্রস্তুতি কোর্স, কোর্স-ভিত্তিক পরীক্ষা, CSV প্রশ্ন আমদানি, পেমেন্ট ও ফলাফল পরিচালনা।
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('courses')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              subTab === 'courses'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>কোর্স ও পরীক্ষা ({courses.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('purchases')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              subTab === 'purchases'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>পেমেন্ট যাচাই</span>
            {pendingPurchasesCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {pendingPurchasesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('attempts')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              subTab === 'attempts'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>কোর্স ফলাফল ({attempts.length})</span>
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold ${
            toast.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="p-1 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ================================================= */}
      {/* SUBTAB 1: COURSES -> TESTS -> QUESTIONS            */}
      {/* ================================================= */}
      {subTab === 'courses' && (
        <>
          {/* LEVEL 3: QUESTION MANAGER INSIDE SELECTED EXAM */}
          {selectedCourse && selectedTest ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="space-y-1">
                  <h4 className="text-lg font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>{selectedTest.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        selectedTest.status === 'published'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}
                    >
                      {selectedTest.status === 'published' ? 'Published' : 'Draft'}
                    </span>
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    সময়: {selectedTest.durationMinutes} মিনিট • প্রতি প্রশ্ন: +{selectedTest.marksPerQuestion} • নেগেটিভ: -{selectedTest.negativeMark} • মোট প্রশ্ন: {testQuestions.length}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleTestPublish(selectedTest, testQuestions)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      selectedTest.status === 'published'
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                    }`}
                  >
                    {selectedTest.status === 'published' ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Unpublish (Draft করুন)</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Publish Exam</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Publish Validation Checklist / Errors */}
              {publishValidationErrors.length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-xs font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>পরীক্ষা Publish করার আগে নিচের শর্তাবলী পূরণ করুন:</span>
                    </p>
                    {errorSavedQuestions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleMarkAndFocusErrorQuestions(
                              mismatchedSavedQuestions.length > 0 ? 'mismatched' : 'errors'
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                          <span>
                            ত্রুটিযুক্ত/অমিল প্রশ্ন মার্ক করুন ({errorSavedQuestions.length}টি)
                          </span>
                        </button>
                        {mismatchedSavedQuestions.length > 0 && (
                          <button
                            type="button"
                            disabled={isBulkUpdatingSaved}
                            onClick={() => handleAutoMatchSavedSubjects(false)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-60"
                          >
                            {isBulkUpdatingSaved ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            <span>
                              অটো Subject/Topic ম্যাচ ({mismatchedSavedQuestions.length}টি)
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <ul className="list-disc pl-5 text-xs text-rose-700 dark:text-rose-300 space-y-0.5">
                    {publishValidationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedTest.status === 'draft' && selectedTestReadiness && (
                <div
                  className={`px-4 py-3 rounded-xl border text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    selectedTestReadiness.valid
                      ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span>
                    {selectedTestReadiness.valid
                      ? '✅ সকল শর্ত পূরণ হয়েছে — পরীক্ষাটি এখন Publish করার জন্য প্রস্তুত!'
                      : `⚠️ Publish প্রস্তুতি: ${selectedTestReadiness.errors[0]}`}
                  </span>
                  {!selectedTestReadiness.valid && errorSavedQuestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleMarkAndFocusErrorQuestions(
                            mismatchedSavedQuestions.length > 0 ? 'mismatched' : 'errors'
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <CheckSquare className="h-3.5 w-3.5" />
                        <span>
                          অমিল/ত্রুটিযুক্ত প্রশ্ন মার্ক করুন ({errorSavedQuestions.length}টি)
                        </span>
                      </button>
                      {mismatchedSavedQuestions.length > 0 && (
                        <button
                          type="button"
                          disabled={isBulkUpdatingSaved}
                          onClick={() => handleAutoMatchSavedSubjects(false)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-60"
                        >
                          {isBulkUpdatingSaved ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>
                            অটো টপিক ম্যাচ ({mismatchedSavedQuestions.length}টি)
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Question Entry Mode Switch */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setQuestionTabMode('manual')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    questionTabMode === 'manual'
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>ম্যানুয়াল প্রশ্ন যুক্ত করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionTabMode('csv')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    questionTabMode === 'csv'
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>CSV আপলোড ও Preview</span>
                </button>
              </div>

              {/* MANUAL QUESTION FORM */}
              {questionTabMode === 'manual' && (
                <form
                  ref={manualFormRef}
                  onSubmit={handleSaveManualQuestion}
                  className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-black text-slate-800 dark:text-white">
                      {editingQuestionId ? 'প্রশ্ন এডিট করুন' : 'নতুন প্রশ্ন যুক্ত করুন'}
                    </h5>
                    {editingQuestionId && (
                      <button
                        type="button"
                        onClick={resetQuestionForm}
                        className="text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        বাতিল করুন
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      {isMathSubject(qSubject) ? (
                        <MathEditorField
                          mode="question"
                          label="প্রশ্ন বিবরণ (গণিত ফরম্যাট সাপোর্টেড) *"
                          rows={2}
                          value={qText}
                          onChange={setQText}
                          placeholder="প্রশ্নটি লিখুন... (ভগ্নাংশ, মিশ্র ভগ্নাংশ, পাওয়ার বা রুট বসাতে উপরের প্রশ্নের ম্যাথ টুলস ব্যবহার করুন)"
                          required
                        />
                      ) : (
                        <>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            প্রশ্ন বিবরণ *
                          </label>
                          <textarea
                            rows={2}
                            value={qText}
                            onChange={(e) => setQText(e.target.value)}
                            placeholder="প্রশ্নটি লিখুন..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                            required
                          />
                        </>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        বিষয় / টপিক (Homepage Category) *
                      </label>
                      <select
                        value={qSubject}
                        onChange={(e) => setQSubject(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-semibold focus:ring-2 focus:ring-emerald-500 outline-none"
                      >
                        {CANONICAL_HOME_SUBJECTS.map((subj) => (
                          <option key={subj} value={subj}>
                            {subj}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                        অপশন ক (A) *
                      </label>
                      <input
                        type="text"
                        value={qOptA}
                        onChange={(e) => setQOptA(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                        অপশন খ (B) *
                      </label>
                      <input
                        type="text"
                        value={qOptB}
                        onChange={(e) => setQOptB(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                        অপশন গ (C) *
                      </label>
                      <input
                        type="text"
                        value={qOptC}
                        onChange={(e) => setQOptC(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                        অপশন ঘ (D) *
                      </label>
                      <input
                        type="text"
                        value={qOptD}
                        onChange={(e) => setQOptD(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        সঠিক উত্তর *
                      </label>
                      <select
                        value={qCorrect}
                        onChange={(e) => setQCorrect(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value={0}>ক (Option A)</option>
                        <option value={1}>খ (Option B)</option>
                        <option value={2}>গ (Option C)</option>
                        <option value={3}>ঘ (Option D)</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      {isMathSubject(qSubject) ? (
                        <MathEditorField
                          mode="explanation"
                          label="ব্যাখ্যা / সমাধান — গণিত ফরম্যাট টুলস (ঐচ্ছিক)"
                          rows={3}
                          value={qExplanation}
                          onChange={setQExplanation}
                          placeholder="গণিতের সমাধান লিখুন (ভগ্নাংশ, ধাপ ⇒, বা সমীকরণ ব্লক টুল ব্যবহার করুন)..."
                        />
                      ) : (
                        <>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            ব্যাখ্যা / সমাধান (ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            value={qExplanation}
                            onChange={(e) => setQExplanation(e.target.value)}
                            placeholder="উত্তরের ব্যাখ্যা লিখুন..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingQuestion}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isSavingQuestion ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>{editingQuestionId ? 'আপডেট সংরক্ষণ করুন' : 'প্রশ্ন যুক্ত করুন'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* SEPARATE CSV UPLOAD + PREVIEW & TOPIC SYNC */}
              {questionTabMode === 'csv' && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h5 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                        <span>CSV প্রশ্ন আপলোড ও যাচাইকরণ (Preview মোড)</span>
                      </h5>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        কলাম ফরম্যাট: <code className="text-emerald-600">question, subject, optionA, optionB, optionC, optionD, correctAnswer, explanation</code>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={downloadJobExamCsvTemplate}
                        className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>টেমপ্লেট ডাউনলোড</span>
                      </button>
                      <label className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm">
                        <Upload className="h-3.5 w-3.5" />
                        <span>CSV ফাইল বাছাই করুন</span>
                        <input
                          type="file"
                          accept=".csv,text/csv"
                          onChange={handleCsvFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {csvResult && (
                    <div className="space-y-4">
                      {/* File errors */}
                      {csvResult.fileErrors.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                          {csvResult.fileErrors.map((fe, idx) => (
                            <p key={idx}>{fe}</p>
                          ))}
                        </div>
                      )}

                      {csvResult.rows.length > 0 && (
                        <>
                          {/* Summary Counters */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                              <p className="text-[11px] font-bold text-slate-500">মোট প্রশ্ন</p>
                              <p className="text-xl font-black text-slate-900 dark:text-white">
                                {csvResult.totalCount}
                              </p>
                            </div>
                            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center">
                              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                প্রস্তুত (Valid)
                              </p>
                              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                                {csvResult.validCount}
                              </p>
                            </div>
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center">
                              <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                ত্রুটিযুক্ত (Error)
                              </p>
                              <p className="text-xl font-black text-rose-600 dark:text-rose-400">
                                {csvResult.invalidCount}
                              </p>
                            </div>
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-center">
                              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                অমিল টপিক
                              </p>
                              <p className="text-xl font-black text-amber-600 dark:text-amber-400">
                                {csvResult.unmatchedTopicCount}
                              </p>
                            </div>
                          </div>

                          {/* Bulk Topic Assignment Toolbar */}
                          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedCsvRowIds(new Set(csvResult.rows.map((r) => r.id)))
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  সব সিলেক্ট
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCsvRowIds(
                                      new Set(
                                        csvResult.rows
                                          .filter((r) => !r.topicMatched)
                                          .map((r) => r.id)
                                      )
                                    );
                                    if (csvResult.unmatchedTopicCount > 0) setCsvFilterMode('errors');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold cursor-pointer"
                                >
                                  অমিল টপিক মার্ক ({csvResult.unmatchedTopicCount})
                                </button>
                                {csvResult.invalidCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCsvRowIds(
                                        new Set(
                                          csvResult.rows
                                            .filter((r) => !r.isValid)
                                            .map((r) => r.id)
                                        )
                                      );
                                      setCsvFilterMode('errors');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-200 text-[11px] font-bold cursor-pointer"
                                  >
                                    সব ত্রুটিযুক্ত মার্ক ({csvResult.invalidCount})
                                  </button>
                                )}
                                {csvSubjectOptions.length > 1 && (
                                  <select
                                    value={csvSubjectFilter}
                                    onChange={(e) => setCsvSubjectFilter(e.target.value)}
                                    aria-label="CSV বিষয়/টপিক ফিল্টার"
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                                  >
                                    <option value="all">
                                      সকল বিষয়/টপিক ({csvResult.rows.length})
                                    </option>
                                    {csvSubjectOptions.map((opt) => (
                                      <option key={opt.subject} value={opt.subject}>
                                        {opt.subject} ({opt.count})
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCsvFilterMode((prev) =>
                                      prev === 'all' ? 'errors' : 'all'
                                    )
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    csvFilterMode === 'errors'
                                      ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <Filter className="h-3 w-3" />
                                  <span>
                                    {csvFilterMode === 'errors'
                                      ? 'সব সারি দেখুন'
                                      : `শুধু ত্রুটি/অমিল (${csvResult.invalidCount})`}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedCsvRowIds(new Set())}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  সিলেকশন বাতিল
                                </button>
                                {selectedCsvRowIds.size > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateCsvRowsAndRevalidate((rows) =>
                                        rows.filter((r) => !selectedCsvRowIds.has(r.id))
                                      );
                                      setSelectedCsvRowIds(new Set());
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>নির্বাচিত মুছুন ({selectedCsvRowIds.size})</span>
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={bulkTopicTarget}
                                  onChange={(e) => setBulkTopicTarget(e.target.value)}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-semibold"
                                >
                                  {CANONICAL_HOME_SUBJECTS.map((subj) => (
                                    <option key={subj} value={subj}>
                                      {subj}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={handleBulkAssignTopic}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  নির্বাচিত সারিগুলোতে বিষয় দিন ({selectedCsvRowIds.size})
                                </button>
                                {(csvResult.unmatchedTopicCount > 0 || selectedCsvRowIds.size > 0) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAutoMatchCsvSubjects(selectedCsvRowIds.size > 0)
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    <span>
                                      অটো টপিক ম্যাচ (
                                      {selectedCsvRowIds.size > 0
                                        ? selectedCsvRowIds.size
                                        : csvResult.unmatchedTopicCount}
                                      )
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Preview Editable Table */}
                          <div className="overflow-auto max-h-[540px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 relative">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 sticky top-0 z-20 shadow-xs">
                                <tr>
                                  <th className="p-2.5 w-8">#</th>
                                  <th className="p-2.5 min-w-[260px]">প্রশ্ন</th>
                                  <th className="p-2.5 min-w-[160px]">বিষয়/টপিক (Homepage Sync)</th>
                                  <th className="p-2.5 min-w-[210px]">৪টি অপশন (A-D)</th>
                                  <th className="p-2.5 w-24">উত্তর</th>
                                  <th className="p-2.5 min-w-[150px]">স্ট্যাটাস / ত্রুটি</th>
                                  <th className="p-2.5 w-14 text-center sticky right-0 z-30 bg-slate-100 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.18)]">
                                    মুছুন
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                {displayedCsvRows.map((row) => (
                                  <tr
                                    key={row.id}
                                    className={
                                      row.isValid
                                        ? 'bg-white dark:bg-slate-800'
                                        : !row.topicMatched
                                        ? 'bg-amber-50/70 dark:bg-amber-950/20'
                                        : 'bg-rose-50/70 dark:bg-rose-950/20'
                                    }
                                  >
                                    <td className="p-2.5 align-top">
                                      <input
                                        type="checkbox"
                                        checked={selectedCsvRowIds.has(row.id)}
                                        onChange={(e) => {
                                          const next = new Set(selectedCsvRowIds);
                                          if (e.target.checked) next.add(row.id);
                                          else next.delete(row.id);
                                          setSelectedCsvRowIds(next);
                                        }}
                                      />
                                      <div className="text-[10px] text-slate-400 mt-1">
                                        {row.serial}
                                      </div>
                                    </td>
                                    <td className="p-2.5 align-top space-y-2 min-w-[280px]">
                                      {isMathSubject(row.subject) ? (
                                        <>
                                          <MathEditorField
                                            mode="question"
                                            compact
                                            rows={2}
                                            value={row.questionText}
                                            onChange={(nextVal) =>
                                              updateCsvRowsAndRevalidate((rows) =>
                                                rows.map((r) =>
                                                  r.id === row.id
                                                    ? { ...r, questionText: nextVal }
                                                    : r
                                                )
                                              )
                                            }
                                            placeholder="গণিত প্রশ্ন লিখুন..."
                                          />
                                          <MathEditorField
                                            mode="explanation"
                                            compact
                                            rows={3}
                                            value={row.explanation}
                                            onChange={(nextVal) =>
                                              updateCsvRowsAndRevalidate((rows) =>
                                                rows.map((r) =>
                                                  r.id === row.id
                                                    ? { ...r, explanation: nextVal }
                                                    : r
                                                )
                                              )
                                            }
                                            placeholder="ব্যাখ্যা / সমাধান (ভগ্নাংশ, ধাপ ⇒ বা সমীকরণ ব্লক ব্যবহার করুন)"
                                          />
                                        </>
                                      ) : (
                                        <>
                                          <textarea
                                            rows={2}
                                            value={row.questionText}
                                            onChange={(e) =>
                                              updateCsvRowsAndRevalidate((rows) =>
                                                rows.map((r) =>
                                                  r.id === row.id
                                                    ? { ...r, questionText: e.target.value }
                                                    : r
                                                )
                                              )
                                            }
                                            className="w-full p-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                                          />
                                          <input
                                            type="text"
                                            value={row.explanation}
                                            placeholder="ব্যাখ্যা (ঐচ্ছিক)"
                                            onChange={(e) =>
                                              updateCsvRowsAndRevalidate((rows) =>
                                                rows.map((r) =>
                                                  r.id === row.id
                                                    ? { ...r, explanation: e.target.value }
                                                    : r
                                                )
                                              )
                                            }
                                            className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px]"
                                          />
                                        </>
                                      )}
                                    </td>
                                    <td className="p-2.5 align-top space-y-1">
                                      {!row.topicMatched && row.rawSubject && (
                                        <span className="inline-block px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 text-[10px] font-bold">
                                          CSV: &quot;{row.rawSubject}&quot;
                                        </span>
                                      )}
                                      <select
                                        value={row.subject || ''}
                                        onChange={(e) =>
                                          updateCsvRowsAndRevalidate((rows) =>
                                            rows.map((r) =>
                                              r.id === row.id
                                                ? { ...r, subject: e.target.value }
                                                : r
                                            )
                                          )
                                        }
                                        className={`w-full p-1.5 rounded-lg border text-xs font-semibold ${
                                          row.topicMatched
                                            ? 'border-emerald-300 bg-white dark:bg-slate-900'
                                            : 'border-amber-500 bg-amber-50 dark:bg-amber-950/30'
                                        }`}
                                      >
                                        <option value="">-- বিষয় সিলেক্ট করুন --</option>
                                        {CANONICAL_HOME_SUBJECTS.map((subj) => (
                                          <option key={subj} value={subj}>
                                            {subj}
                                          </option>
                                        ))}
                                      </select>
                                    </td>
                                    <td className="p-2.5 align-top space-y-1.5">
                                      {(['optionA', 'optionB', 'optionC', 'optionD'] as const).map(
                                        (field, idx) => {
                                          const letter = ['A', 'B', 'C', 'D'][idx];
                                          const isCorrect = row.correctAnswerIndex === idx;
                                          return (
                                            <div
                                              key={field}
                                              className={`flex items-center gap-1.5 rounded-md p-0.5 transition-colors ${
                                                isCorrect
                                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 ring-1 ring-emerald-500/80 dark:ring-emerald-500/70'
                                                  : ''
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateCsvRowsAndRevalidate((rows) =>
                                                    rows.map((r) =>
                                                      r.id === row.id
                                                        ? { ...r, correctAnswerRaw: letter }
                                                        : r
                                                    )
                                                  )
                                                }
                                                title={
                                                  isCorrect
                                                    ? `সঠিক উত্তর: ${letter}`
                                                    : `সঠিক উত্তর হিসেবে ${letter} নির্ধারণ করুন`
                                                }
                                                aria-label={
                                                  isCorrect
                                                    ? `অপশন ${letter} সঠিক উত্তর হিসেবে নির্বাচিত`
                                                    : `অপশন ${letter} সঠিক উত্তর হিসেবে নির্বাচন করুন`
                                                }
                                                className={`w-5 h-5 shrink-0 rounded flex items-center justify-center text-[10px] font-bold transition-colors cursor-pointer ${
                                                  isCorrect
                                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:text-emerald-700 dark:hover:text-emerald-300'
                                                }`}
                                              >
                                                {letter}
                                              </button>
                                              <input
                                                type="text"
                                                value={row[field]}
                                                onChange={(e) =>
                                                  updateCsvRowsAndRevalidate((rows) =>
                                                    rows.map((r) =>
                                                      r.id === row.id
                                                        ? { ...r, [field]: e.target.value }
                                                        : r
                                                    )
                                                  )
                                                }
                                                className={`w-full p-1 rounded border text-[11px] transition-colors ${
                                                  isCorrect
                                                    ? 'border-emerald-400 dark:border-emerald-600 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-semibold'
                                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                                                }`}
                                              />
                                              {isCorrect && (
                                                <CheckCircle2
                                                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mr-0.5"
                                                  aria-label="সঠিক উত্তর"
                                                />
                                              )}
                                            </div>
                                          );
                                        }
                                      )}
                                    </td>
                                    <td className="p-2.5 align-top">
                                      <select
                                        value={row.correctAnswerLetter || ''}
                                        onChange={(e) =>
                                          updateCsvRowsAndRevalidate((rows) =>
                                            rows.map((r) =>
                                              r.id === row.id
                                                ? { ...r, correctAnswerRaw: e.target.value }
                                                : r
                                            )
                                          )
                                        }
                                        className="w-full p-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold"
                                      >
                                        <option value="">?</option>
                                        <option value="A">A (ক)</option>
                                        <option value="B">B (খ)</option>
                                        <option value="C">C (গ)</option>
                                        <option value="D">D (ঘ)</option>
                                      </select>
                                    </td>
                                    <td className="p-2.5 align-top">
                                      {row.isValid ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px] font-bold">
                                          <CheckCircle2 className="h-3 w-3" />
                                          প্রস্তুত
                                        </span>
                                      ) : (
                                        <ul className="space-y-0.5 text-[10px] text-rose-600 dark:text-rose-400 font-semibold">
                                          {row.errors.map((err, i) => (
                                            <li key={i}>• {err}</li>
                                          ))}
                                        </ul>
                                      )}
                                    </td>
                                    <td
                                      className={`p-2.5 align-top text-center sticky right-0 z-10 border-l border-slate-200 dark:border-slate-700 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.18)] ${
                                        row.isValid
                                          ? 'bg-white dark:bg-slate-800'
                                          : !row.topicMatched
                                          ? 'bg-amber-50 dark:bg-amber-950'
                                          : 'bg-rose-50 dark:bg-rose-950'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateCsvRowsAndRevalidate((rows) =>
                                            rows.filter((r) => r.id !== row.id)
                                          )
                                        }
                                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer inline-flex items-center justify-center"
                                        title="সারি বাদ দিন"
                                        aria-label="প্রশ্ন সারি বাদ দিন"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Confirm Import CTA */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {csvResult.invalidCount > 0
                                ? `⚠️ আরো ${csvResult.invalidCount}টি সারিতে ত্রুটি বা অমিল টপিক রয়েছে। Confirm করতে সব ত্রুটি সংশোধন করুন।`
                                : `✅ সবগুলো (${csvResult.validCount}টি) প্রশ্ন যাচাইকৃত ও Import-এর জন্য প্রস্তুত।`}
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setCsvResult(null)}
                                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Preview বাতিল
                              </button>
                              <button
                                type="button"
                                disabled={
                                  isImportingCsv ||
                                  csvResult.validCount === 0 ||
                                  csvResult.invalidCount > 0
                                }
                                onClick={handleConfirmCsvImport}
                                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer disabled:opacity-50"
                              >
                                {isImportingCsv ? (
                                  <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    <span>
                                      Import হচ্ছে ({csvImportProgress?.current || 0}/
                                      {csvImportProgress?.total || 0})...
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="h-4 w-4" />
                                    <span>Confirm Import ({csvResult.validCount}টি প্রশ্ন)</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* EXISTING QUESTIONS LIST FOR THIS EXAM */}
              <div ref={savedQuestionsSectionRef} className="space-y-3 scroll-mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-sm font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>
                      এই পরীক্ষার প্রশ্নসমূহ (
                      {savedSubjectFilter !== 'all' || savedQuestionFilter !== 'all'
                        ? `দেখানো হচ্ছে ${displayedSavedQuestions.length} / ${testQuestions.length}`
                        : testQuestions.length}
                      )
                    </span>
                    {isLoadingQuestions && (
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> লোড হচ্ছে...
                      </span>
                    )}
                  </h5>

                  {testQuestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSavedQuestionFilter('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          savedQuestionFilter === 'all'
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        সব ({testQuestions.length})
                      </button>
                      {errorSavedQuestions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSavedQuestionFilter('errors')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            savedQuestionFilter === 'errors'
                              ? 'bg-rose-600 text-white'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          ত্রুটিযুক্ত ({errorSavedQuestions.length})
                        </button>
                      )}
                      {mismatchedSavedQuestions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSavedQuestionFilter('mismatched')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            savedQuestionFilter === 'mismatched'
                              ? 'bg-amber-600 text-white'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          টপিক অমিল ({mismatchedSavedQuestions.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Subject / Topic Filter Bar */}
                {testQuestions.length > 0 && savedSubjectOptions.length > 0 && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        <Filter className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>বিষয় / টপিক অনুযায়ী প্রশ্ন ফিল্টার করুন:</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={savedSubjectFilter}
                          onChange={(e) => handleSelectSavedSubjectFilter(e.target.value)}
                          aria-label="বিষয়/টপিক ফিল্টার ড্রপডাউন"
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                        >
                          <option value="all">সকল বিষয় / টপিক ({testQuestions.length})</option>
                          {savedSubjectOptions.map((opt) => (
                            <option key={opt.subject} value={opt.subject}>
                              {opt.subject} ({opt.count})
                            </option>
                          ))}
                        </select>
                        {savedSubjectFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setSavedSubjectFilter('all')}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            রিসেট
                          </button>
                        )}
                        {isVerifiedAdmin && (
                          <button
                            type="button"
                            onClick={handleOpenQuestionPdfModal}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                            title="শুধুমাত্র এডমিন: এই প্রশ্ন সেটের PDF ডাউনলোড করুন"
                          >
                            <FileDown className="h-3.5 w-3.5 shrink-0" />
                            <span>Question PDF Download</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectSavedSubjectFilter('all')}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          savedSubjectFilter === 'all'
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-2xs'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        সব বিষয় ({testQuestions.length})
                      </button>
                      {savedSubjectOptions.map((opt) => {
                        const active = savedSubjectFilter === opt.subject;
                        const mathTopic = isMathSubject(opt.subject);
                        return (
                          <button
                            key={opt.subject}
                            type="button"
                            onClick={() => handleSelectSavedSubjectFilter(opt.subject)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              active
                                ? mathTopic
                                  ? 'bg-indigo-600 text-white shadow-2xs'
                                  : 'bg-emerald-600 text-white shadow-2xs'
                                : mathTopic
                                ? 'bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
                                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <span>{opt.subject}</span>
                            <span className="opacity-85">({opt.count})</span>
                          </button>
                        );
                      })}
                    </div>

                    {isMathSubject(savedSubjectFilter) && (
                      <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 px-3 py-1.5 rounded-lg">
                        গণিত ফিল্টার সক্রিয় — প্রতিটি গণিত প্রশ্ন ও ব্যাখ্যায় এডিট বাটনে ক্লিক করলে ভগ্নাংশ, মিশ্র ভগ্নাংশ, পাওয়ার ও রুট সহ গণিত টুলস সরাসরি চালু হবে।
                      </p>
                    )}
                  </div>
                )}

                {/* Error Question Marking & Bulk Subject/Topic Matching Toolbar */}
                {testQuestions.length > 0 &&
                  (errorSavedQuestions.length > 0 || selectedSavedQuestionIds.size > 0) && (
                    <div
                      className={`p-3.5 rounded-2xl border space-y-3 ${
                        errorSavedQuestions.length > 0
                          ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {mismatchedSavedQuestions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSavedQuestionIds(
                                  new Set(mismatchedSavedQuestions.map((q) => q.id))
                                );
                                setSavedQuestionFilter('mismatched');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <CheckSquare className="h-3.5 w-3.5" />
                              <span>
                                অমিল টপিক মার্ক করুন ({mismatchedSavedQuestions.length})
                              </span>
                            </button>
                          )}
                          {errorSavedQuestions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSavedQuestionIds(
                                  new Set(errorSavedQuestions.map((q) => q.id))
                                );
                                setSavedQuestionFilter('errors');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 text-[11px] font-bold cursor-pointer"
                            >
                              সব ত্রুটি মার্ক ({errorSavedQuestions.length})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSavedQuestionIds(
                                new Set(displayedSavedQuestions.map((q) => q.id))
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            দৃশ্যমান সব মার্ক ({displayedSavedQuestions.length})
                          </button>
                          {selectedSavedQuestionIds.size > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedSavedQuestionIds(new Set())}
                              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-500 cursor-pointer"
                            >
                              মার্ক বাতিল ({selectedSavedQuestionIds.size})
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={savedBulkSubjectTarget}
                            onChange={(e) => setSavedBulkSubjectTarget(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-800 dark:text-white"
                          >
                            {CANONICAL_HOME_SUBJECTS.map((subj) => (
                              <option key={subj} value={subj}>
                                {subj}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isBulkUpdatingSaved || selectedSavedQuestionIds.size === 0}
                            onClick={handleBulkMatchSavedSubject}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {isBulkUpdatingSaved ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            <span>
                              মার্ক করা প্রশ্নে বিষয় ম্যাচ করুন ({selectedSavedQuestionIds.size})
                            </span>
                          </button>
                          {(mismatchedSavedQuestions.length > 0 ||
                            selectedSavedQuestionIds.size > 0) && (
                            <button
                              type="button"
                              disabled={isBulkUpdatingSaved}
                              onClick={() =>
                                handleAutoMatchSavedSubjects(selectedSavedQuestionIds.size > 0)
                              }
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>
                                অটো-ম্যাচ (
                                {selectedSavedQuestionIds.size > 0
                                  ? selectedSavedQuestionIds.size
                                  : mismatchedSavedQuestions.length}
                                )
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {unmatchedSubjectGroups.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-amber-200/70 dark:border-amber-800/50">
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            অমিল ক্যাটাগরি অনুযায়ী এক ক্লিকে মার্ক করুন:
                          </span>
                          {unmatchedSubjectGroups.map((grp) => (
                            <button
                              key={grp.raw}
                              type="button"
                              onClick={() => {
                                setSelectedSavedQuestionIds(new Set(grp.ids));
                                setSavedQuestionFilter('mismatched');
                                const norm = normalizeCanonicalSubject(grp.raw);
                                if (norm.matched) {
                                  setSavedBulkSubjectTarget(norm.canonical);
                                }
                              }}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 cursor-pointer"
                            >
                              &quot;{grp.raw}&quot; ({grp.count}টি)
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                {testQuestions.length === 0 && !isLoadingQuestions ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
                    এখনও কোনো প্রশ্ন যুক্ত করা হয়নি। উপরের ম্যানুয়াল ফর্ম বা CSV আপলোড ব্যবহার করুন।
                  </div>
                ) : displayedSavedQuestions.length === 0 ? (
                  <div className="p-6 text-center rounded-2xl border border-dashed border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 space-y-2">
                    <p>
                      {savedSubjectFilter !== 'all'
                        ? `"${savedSubjectFilter}" বিষয়/টপিক ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।`
                        : 'এই ফিল্টারে কোনো ত্রুটিযুক্ত বা অমিল প্রশ্ন নেই!'}
                    </p>
                    {savedSubjectFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSavedSubjectFilter('all');
                          setSavedQuestionFilter('all');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        সব বিষয় দেখুন
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {displayedSavedQuestions.map((q) => {
                      const originalIndex = testQuestions.findIndex((item) => item.id === q.id);
                      const issue = questionIssuesById.get(q.id);
                      const isMarked = selectedSavedQuestionIds.has(q.id);
                      const isInlineEditing = inlineEditQuestionId === q.id;

                      if (isInlineEditing) {
                        const inlineIsMath = isMathSubject(inlineQSubject);
                        return (
                          <form
                            key={q.id}
                            onSubmit={(e) => handleSaveInlineEdit(e, q)}
                            className="p-4 rounded-xl border-2 border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-800/95 space-y-3.5 shadow-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                                  প্রশ্ন #{originalIndex + 1} সম্পাদনা
                                </span>
                                {inlineIsMath && (
                                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                    গণিত টুলস সক্রিয়
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <select
                                  value={inlineQSubject}
                                  onChange={(e) => setInlineQSubject(e.target.value)}
                                  aria-label="প্রশ্নের বিষয় পরিবর্তন করুন"
                                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-800 dark:text-white"
                                >
                                  {CANONICAL_HOME_SUBJECTS.map((subj) => (
                                    <option key={subj} value={subj}>
                                      {subj}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => setInlineEditQuestionId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-200"
                                >
                                  বাতিল
                                </button>
                              </div>
                            </div>

                            <div>
                              {inlineIsMath ? (
                                <MathEditorField
                                  mode="question"
                                  label="প্রশ্ন বিবরণ (গণিত ফরম্যাট ও ভগ্নাংশ টুলস) *"
                                  rows={2}
                                  value={inlineQText}
                                  onChange={setInlineQText}
                                  placeholder="গণিত প্রশ্ন লিখুন... (ভগ্নাংশ, পাওয়ার, √ ইত্যাদি বসাতে উপরের টুলস ব্যবহার করুন)"
                                  required
                                />
                              ) : (
                                <>
                                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    প্রশ্ন বিবরণ *
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={inlineQText}
                                    onChange={(e) => setInlineQText(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    required
                                  />
                                </>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {[
                                { label: 'অপশন ক (A) *', val: inlineQOptA, set: setInlineQOptA },
                                { label: 'অপশন খ (B) *', val: inlineQOptB, set: setInlineQOptB },
                                { label: 'অপশন গ (C) *', val: inlineQOptC, set: setInlineQOptC },
                                { label: 'অপশন ঘ (D) *', val: inlineQOptD, set: setInlineQOptD },
                              ].map((optField) => (
                                <div key={optField.label}>
                                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                    {optField.label}
                                  </label>
                                  <input
                                    type="text"
                                    value={optField.val}
                                    onChange={(e) => optField.set(e.target.value)}
                                    className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                                    required
                                  />
                                </div>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                  সঠিক উত্তর *
                                </label>
                                <select
                                  value={inlineQCorrect}
                                  onChange={(e) => setInlineQCorrect(Number(e.target.value))}
                                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                  <option value={0}>ক (Option A)</option>
                                  <option value={1}>খ (Option B)</option>
                                  <option value={2}>গ (Option C)</option>
                                  <option value={3}>ঘ (Option D)</option>
                                </select>
                              </div>
                              <div className="md:col-span-2">
                                {inlineIsMath ? (
                                  <MathEditorField
                                    mode="explanation"
                                    label="ব্যাখ্যা / সমাধান — গণিত টুলস (ঐচ্ছিক)"
                                    rows={3}
                                    value={inlineQExplanation}
                                    onChange={setInlineQExplanation}
                                    placeholder="গণিতের সমাধান লিখুন (ভগ্নাংশ, ধাপ ⇒ বা সমীকরণ ব্লক টুল ব্যবহার করুন)..."
                                  />
                                ) : (
                                  <>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                      ব্যাখ্যা / সমাধান (ঐচ্ছিক)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={inlineQExplanation}
                                      onChange={(e) => setInlineQExplanation(e.target.value)}
                                      placeholder="উত্তরের ব্যাখ্যা লিখুন..."
                                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setInlineEditQuestionId(null)}
                                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                              >
                                বাতিল
                              </button>
                              <button
                                type="submit"
                                disabled={isSavingInlineQuestion}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                              >
                                {isSavingInlineQuestion ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                                <span>আপডেট সংরক্ষণ করুন</span>
                              </button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={q.id}
                          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                            isMarked
                              ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/30 dark:bg-indigo-950/20'
                              : issue?.hasSubjectMismatch
                              ? 'border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/15'
                              : issue?.hasAnyError
                              ? 'border-rose-300 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/15'
                              : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start gap-3 flex-1">
                            <input
                              type="checkbox"
                              checked={isMarked}
                              onChange={(e) => {
                                const next = new Set(selectedSavedQuestionIds);
                                if (e.target.checked) next.add(q.id);
                                else next.delete(q.id);
                                setSelectedSavedQuestionIds(next);
                              }}
                              aria-label={`প্রশ্ন #${originalIndex + 1} মার্ক করুন`}
                              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                            />
                            <div className="space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-black text-emerald-600">
                                  #{originalIndex + 1}
                                </span>
                                {issue?.hasSubjectMismatch ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                                      অমিল: &quot;{q.subject || 'খালি'}&quot;
                                    </span>
                                    <select
                                      value=""
                                      disabled={isBulkUpdatingSaved}
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          handleSingleInlineMatchSubject(q.id, e.target.value);
                                        }
                                      }}
                                      aria-label="সঠিক বিষয়/টপিক ম্যাচ করুন"
                                      className="px-2 py-0.5 rounded-md border border-amber-400 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-white cursor-pointer"
                                    >
                                      <option value="">-- দ্রুত টপিক ম্যাচ করুন --</option>
                                      {CANONICAL_HOME_SUBJECTS.map((subj) => (
                                        <option key={subj} value={subj}>
                                          {subj}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                                    {q.subject}
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    issue?.hasAnswerError
                                      ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  সঠিক: {['ক', 'খ', 'গ', 'ঘ'][q.correctAnswer] || 'অনির্ধারিত'}
                                </span>
                                {issue?.reasons.map((reason, rIdx) => (
                                  <span
                                    key={rIdx}
                                    className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[10px] font-bold"
                                  >
                                    • {reason}
                                  </span>
                                ))}
                              </div>
                              {isMathSubject(q.subject) ? (
                                <div className="text-sm font-bold text-slate-900 dark:text-white">
                                  <MathRichText text={q.questionText} />
                                </div>
                              ) : (
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                  {q.questionText}
                                </p>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600 dark:text-slate-400">
                                {q.options.map((opt, oIdx) => (
                                  <div
                                    key={oIdx}
                                    className={
                                      oIdx === q.correctAnswer
                                        ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                        : ''
                                    }
                                  >
                                    {['ক)', 'খ)', 'গ)', 'ঘ)'][oIdx]}{' '}
                                    {isMathSubject(q.subject) ? (
                                      <MathRichText text={opt} inline />
                                    ) : (
                                      opt
                                    )}
                                  </div>
                                ))}
                              </div>
                              {q.explanation && (
                                isMathSubject(q.subject) ? (
                                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
                                    <span className="font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">
                                      ব্যাখ্যা:
                                    </span>
                                    <MathRichText text={q.explanation} className="mt-1" />
                                  </div>
                                ) : (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                    ব্যাখ্যা: {q.explanation}
                                  </p>
                                )
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenInlineEdit(q)}
                              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-100 hover:text-indigo-700 cursor-pointer"
                              title={
                                isMathSubject(q.subject)
                                  ? 'এডিট (গণিত ও ভগ্নাংশ টুলস)'
                                  : 'এডিট'
                              }
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'question',
                                  id: q.id,
                                  title: q.questionText.slice(0, 60),
                                })
                              }
                              className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 hover:bg-rose-100 cursor-pointer"
                              title="মুছুন"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : selectedCourse ? (
            /* LEVEL 2: EXAM MANAGEMENT INSIDE SELECTED COURSE */
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <img
                    src={selectedCourse.bannerUrl}
                    alt={selectedCourse.title}
                    className="w-20 aspect-video rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white">
                      {selectedCourse.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ফি: ৳{selectedCourse.fee} • স্ট্যাটাস:{' '}
                      {selectedCourse.status === 'published' ? 'Published' : 'Draft'} • মোট পরীক্ষা: {courseTests.length} / {selectedCourse.totalExamsCount}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    resetTestForm();
                    setShowTestForm((v) => !v);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন পরীক্ষা তৈরি করুন</span>
                </button>
              </div>

              {/* Publish Validation Errors */}
              {publishValidationErrors.length > 0 && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-1">
                  <p className="text-xs font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Publish ব্যর্থ — নিচের শর্তগুলো পূরণ করুন:</span>
                  </p>
                  <ul className="list-disc pl-5 text-xs text-rose-700 dark:text-rose-300">
                    {publishValidationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Create/Edit Test Form */}
              {showTestForm && (
                <form
                  onSubmit={handleSaveTest}
                  className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-black text-slate-900 dark:text-white">
                      {editingTestId ? 'পরীক্ষার তথ্য এডিট করুন' : 'কোর্সে নতুন পরীক্ষা যুক্ত করুন (Draft)'}
                    </h5>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTestForm(false);
                        resetTestForm();
                      }}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Exam Title *
                      </label>
                      <input
                        type="text"
                        value={testTitle}
                        onChange={(e) => setTestTitle(e.target.value)}
                        placeholder="যেমন: মডেল টেস্ট ০১ — পূর্ণাঙ্গ সিলেবাস"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        সময় (মিনিট) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={testDuration}
                        onChange={(e) => setTestDuration(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        প্রতি প্রশ্নের নম্বর *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={testMarksPerQ}
                        onChange={(e) => setTestMarksPerQ(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Negative Marking (প্রতি ভুল উত্তরের জন্য)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={testNegativeMark}
                          onChange={(e) => setTestNegativeMark(e.target.value)}
                          className="w-28 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        {['0', '0.25', '0.5', '1'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setTestNegativeMark(preset)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              testNegativeMark === preset
                                ? 'bg-rose-600 text-white'
                                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {preset === '0' ? 'নেই (0)' : `-${preset}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isSavingTest}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {isSavingTest ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        <span>{editingTestId ? 'পরীক্ষা আপডেট করুন' : 'পরীক্ষা সংরক্ষণ করুন'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Course Tests List */}
              {courseTests.length === 0 ? (
                <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    এই কোর্সে এখনও কোনো পরীক্ষা তৈরি করা হয়নি
                  </p>
                  <p className="text-xs text-slate-500">
                    &quot;নতুন পরীক্ষা তৈরি করুন&quot; বাটনে ক্লিক করে প্রথম পরীক্ষাটি যুক্ত করুন।
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {courseTests.map((t, idx) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black text-emerald-600">
                            পরীক্ষা #{idx + 1}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              t.status === 'published'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                            }`}
                          >
                            {t.status === 'published' ? 'Published' : 'Draft'}
                          </span>
                        </div>
                        <h5 className="text-base font-black text-slate-900 dark:text-white">
                          {t.title}
                        </h5>
                        <div className="flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" /> {t.durationMinutes} মিনিট
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Award className="h-3.5 w-3.5" /> {t.totalQuestions} প্রশ্ন / {t.totalMarks} নম্বর
                          </span>
                          <span>
                            মার্কিং: +{t.marksPerQuestion} / -{t.negativeMark}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPublishValidationErrors([]);
                            setSelectedTest(t);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          প্রশ্ন পরিচালনা ({t.totalQuestions}) →
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTestPublish(t)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${
                            t.status === 'published'
                              ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300'
                          }`}
                        >
                          {t.status === 'published' ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" /> Unpublish
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" /> Publish
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTestForm(t)}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                          title="এডিট"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({ type: 'test', id: t.id, title: t.title })
                          }
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 cursor-pointer"
                          title="মুছুন"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* LEVEL 1: COURSE LIST + CREATE/EDIT COURSE FORM */
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  মোট {courses.length}টি কোর্স ({courses.filter((c) => c.status === 'published').length}টি Public, {courses.filter((c) => c.status === 'draft').length}টি Draft)
                </p>
                <button
                  type="button"
                  onClick={openCreateCourseForm}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন কোর্স তৈরি করুন</span>
                </button>
              </div>

              {/* Course Create/Edit Form */}
              {showCourseForm && (
                <form
                  onSubmit={handleSaveCourse}
                  className="p-5 sm:p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-5"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                    <h4 className="text-base font-black text-slate-900 dark:text-white">
                      {editingCourseId ? 'কোর্স এডিট করুন' : 'নতুন Job Exam কোর্স তৈরি করুন'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCourseForm(false);
                        resetCourseForm();
                      }}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2 space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Course Title *
                        </label>
                        <input
                          type="text"
                          value={courseTitle}
                          onChange={(e) => {
                            const nextTitle = e.target.value;
                            setCourseTitle(nextTitle);
                            if (courseSlugMode === 'auto') {
                              setCourseSlug(formatCourseSlug(nextTitle));
                            }
                          }}
                          placeholder="যেমন: ৪৭তম বিসিএস ও সমন্বিত সরকারি চাকরি স্পেশাল ব্যাচ"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>

                      {/* Course URL Slug Option (Auto from Title or Custom) */}
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <Link2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>কোর্স URL Slug</span>
                          </span>
                          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={() => {
                                setCourseSlugMode('auto');
                                setCourseSlug(formatCourseSlug(courseTitle));
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                courseSlugMode === 'auto'
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                              }`}
                            >
                              টাইটেল অনুযায়ী
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCourseSlugMode('custom');
                                if (!courseSlug.trim()) {
                                  setCourseSlug(formatCourseSlug(courseTitle));
                                }
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                courseSlugMode === 'custom'
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                              }`}
                            >
                              কাস্টম Slug
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <div className="flex-1 flex items-center rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                            <span className="px-2.5 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 shrink-0">
                              /job-exam-batch/
                            </span>
                            <input
                              type="text"
                              value={
                                courseSlugMode === 'auto'
                                  ? formatCourseSlug(courseTitle)
                                  : courseSlug
                              }
                              readOnly={courseSlugMode === 'auto'}
                              onChange={(e) => {
                                if (courseSlugMode === 'custom') {
                                  setCourseSlug(sanitizeCourseSlugTyping(e.target.value));
                                }
                              }}
                              onBlur={() => {
                                if (courseSlugMode === 'custom') {
                                  setCourseSlug((prev) => formatCourseSlug(prev));
                                }
                              }}
                              placeholder={
                                courseSlugMode === 'auto'
                                  ? 'টাইটেল লিখলে স্বয়ংক্রিয়ভাবে তৈরি হবে...'
                                  : 'যেমন: bcs-47-special-batch'
                              }
                              className={`w-full px-2.5 py-2 text-xs font-semibold outline-none ${
                                courseSlugMode === 'auto'
                                  ? 'bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                  : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                              }`}
                            />
                          </div>

                          {courseSlugMode === 'custom' && (
                            <button
                              type="button"
                              onClick={() => setCourseSlug(formatCourseSlug(courseTitle))}
                              className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                              title="টাইটেল থেকে Slug তৈরি করুন"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>টাইটেল থেকে নিন</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Course Fee (৳) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={courseFee}
                          onChange={(e) => setCourseFee(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          মোট পরীক্ষা সংখ্যা *
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={courseTotalExams}
                          onChange={(e) => setCourseTotalExams(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* 16:9 Cloudinary Banner Upload */}
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Course Banner (16:9 Aspect Ratio — Cloudinary Upload) *
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                      <div className="aspect-video rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 flex items-center justify-center">
                        {courseBannerUrl ? (
                          <img
                            src={courseBannerUrl}
                            alt="Course Banner Preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center text-slate-400 space-y-1 p-4">
                            <ImageIcon className="h-8 w-8 mx-auto opacity-60" />
                            <p className="text-xs font-semibold">16:9 ব্যানার প্রিভিউ</p>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-sm">
                          <Upload className="h-4 w-4" />
                          <span>16:9 ব্যানার ছবি নির্বাচন ও আপলোড করুন</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleBannerFilePick}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="url"
                          value={courseBannerUrl}
                          onChange={(e) => setCourseBannerUrl(e.target.value)}
                          placeholder="অথবা Cloudinary ছবির URL দিন..."
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          সবসময় 16:9 অনুপাতে ক্রপ হয়ে Cloudinary-তে নিরাপদভাবে সংরক্ষিত হবে।
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Course Description *
                      </label>
                      <textarea
                        rows={4}
                        value={courseDescription}
                        onChange={(e) => setCourseDescription(e.target.value)}
                        placeholder="কোর্স সম্পর্কে বিস্তারিত বিবরণ লিখুন..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          কোন কোন পদের চাকরির প্রস্তুতি (কমা দিয়ে লিখুন)
                        </label>
                        <input
                          type="text"
                          value={courseTargetPostsInput}
                          onChange={(e) => setCourseTargetPostsInput(e.target.value)}
                          placeholder="যেমন: বিসিএস প্রিলিমিনারি, প্রাথমিক সহকারী শিক্ষক, ১১-২০তম গ্রেড"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          কোর্স স্ট্যাটাস
                        </label>
                        <select
                          value={courseStatus}
                          onChange={(e) =>
                            setCourseStatus(e.target.value === 'published' ? 'published' : 'draft')
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="draft">Draft (শুধু এডমিন দেখতে পাবেন)</option>
                          <option value="published">Published (সবার জন্য উন্মুক্ত)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Admin Single Coupon Code & % Discount */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/70 border border-emerald-200/80 dark:border-emerald-800/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Tag className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                          Set Coupon Code (প্রতি কোর্সের জন্য ১টি কুপন — শুধুমাত্র এডমিন সেট করবেন)
                        </span>
                      </div>
                      {courseCouponCode.trim() && Number(courseCouponDiscount) > 0 && Number(courseCouponDiscount) <= 100 && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                          ছাড়ের পর ফি: ৳
                          {Math.max(
                            0,
                            Math.round((Number(courseFee || 0) * (100 - Number(courseCouponDiscount || 0))) / 100)
                          )}{' '}
                          ({Number(courseCouponDiscount)}% ছাড়)
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Set Coupon Code
                        </label>
                        <input
                          type="text"
                          value={courseCouponCode}
                          onChange={(e) =>
                            setCourseCouponCode(e.target.value.toUpperCase().replace(/\s+/g, ''))
                          }
                          placeholder="যেমন: BCS20 (খালি রাখলে কুপন থাকবে না)"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-sm font-mono font-bold uppercase outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          মূল ফি এর কত % ছাড় (১–১০০%)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={courseCouponDiscount}
                          onChange={(e) => setCourseCouponDiscount(e.target.value)}
                          placeholder="যেমন: 20"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Dynamic Marks Distribution & Topic-wise Syllabus Builder */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          পরীক্ষার মান বণ্টন ও বিষয়ভিত্তিক সিলেবাস (Marks &amp; Syllabus Topics)
                        </label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          প্রতিটি বিষয়ের নম্বর ও কাস্টম টপিকভিত্তিক সিলেবাস লিখুন (যেমন: বাংলাঃ সন্ধি, কারক, সমাস ও বাংলা কবি পরিচিতি)
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setCourseMarksDist(DEFAULT_MARKS_DIST)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          আদর্শ মান বণ্টন ও সিলেবাস লোড করুন
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCourseMarksDist((prev) => [
                              ...prev,
                              { subject: '', marks: '', syllabusTopics: '' },
                            ])
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                        >
                          + সারি যোগ করুন
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {courseMarksDist.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col gap-2 bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs"
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item.subject}
                              onChange={(e) =>
                                setCourseMarksDist((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, subject: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="বিষয় (যেমন: বাংলা)"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                            <input
                              type="text"
                              value={item.marks}
                              onChange={(e) =>
                                setCourseMarksDist((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, marks: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="১৫"
                              className="w-16 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-xs font-black text-center text-emerald-700 dark:text-emerald-400 outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCourseMarksDist((prev) => prev.filter((_, i) => i !== idx))
                              }
                              title="বিষয় সরান"
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                                টপিকভিত্তিক সিলেবাস (কাস্টমাইজযোগ্য)
                              </label>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Bold (Ctrl+B)"
                                  aria-label="Bold text"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleApplySyllabusFormat(idx, 'bold')}
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 border border-slate-200/80 dark:border-slate-600 transition-colors cursor-pointer"
                                >
                                  <Bold className="h-3 w-3 stroke-[2.5]" />
                                </button>
                                <button
                                  type="button"
                                  title="Italic (Ctrl+I)"
                                  aria-label="Italic text"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleApplySyllabusFormat(idx, 'italic')}
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 border border-slate-200/80 dark:border-slate-600 transition-colors cursor-pointer"
                                >
                                  <Italic className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            <textarea
                              ref={(el) => {
                                syllabusTextareaRefs.current[idx] = el;
                              }}
                              rows={2}
                              value={item.syllabusTopics || ''}
                              onChange={(e) =>
                                setCourseMarksDist((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, syllabusTopics: e.target.value }
                                      : row
                                  )
                                )
                              }
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                                  e.preventDefault();
                                  handleApplySyllabusFormat(idx, 'bold');
                                } else if (
                                  (e.ctrlKey || e.metaKey) &&
                                  e.key.toLowerCase() === 'i'
                                ) {
                                  e.preventDefault();
                                  handleApplySyllabusFormat(idx, 'italic');
                                }
                              }}
                              placeholder="যেমন: সন্ধি, কারক, সমাস ও বাংলা কবি পরিচিতি"
                              className="w-full min-h-[60px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-emerald-500 resize-y leading-relaxed"
                            />
                            {item.syllabusTopics && item.syllabusTopics.includes('*') && (
                              <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                <span className="font-bold text-emerald-700 dark:text-emerald-400 mr-1">
                                  প্রিভিউ:
                                </span>
                                {formatInlineRichText(item.syllabusTopics)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCourseForm(false);
                        resetCourseForm();
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCourse}
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isSavingCourse ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>{editingCourseId ? 'আপডেট সংরক্ষণ করুন' : 'কোর্স সংরক্ষণ করুন'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Courses List */}
              {courses.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                  <Briefcase className="h-10 w-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    এখনও কোনো Job Exam কোর্স তৈরি করা হয়নি
                  </p>
                  <p className="text-xs text-slate-500">
                    উপরের &quot;নতুন কোর্স তৈরি করুন&quot; বাটনে ক্লিক করে প্রথম কোর্স তৈরি করুন।
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {courses.map((course) => (
                    <div
                      key={course.id}
                      className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-video relative bg-slate-100 dark:bg-slate-900">
                          <img
                            src={course.bannerUrl}
                            alt={course.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-2.5 left-2.5 flex gap-1.5">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shadow-sm ${
                                course.status === 'published'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                            >
                              {course.status === 'published' ? 'Published' : 'Draft'}
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[10px] font-bold">
                              ৳{course.fee}
                            </span>
                            {course.couponCode && (course.couponDiscountPercent || 0) > 0 && (
                              <span className="px-2.5 py-1 rounded-full bg-indigo-600/90 text-white text-[10px] font-bold font-mono">
                                {course.couponCode} (-{course.couponDiscountPercent}%)
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-4 space-y-2">
                          <h4 className="text-base font-black text-slate-900 dark:text-white line-clamp-2">
                            {course.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {course.description}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {(course.targetPosts || []).slice(0, 3).map((post, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                              >
                                {post}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/40">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCourse(course);
                            setSelectedTest(null);
                            setShowCourseForm(false);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          পরীক্ষা ও প্রশ্ন পরিচালনা →
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const next = course.status === 'published' ? 'draft' : 'published';
                                await toggleJobExamCourseStatus(course.id, next);
                                showToast(
                                  'success',
                                  next === 'published'
                                    ? 'কোর্সটি Public করা হয়েছে।'
                                    : 'কোর্সটি Draft-এ রাখা হয়েছে।'
                                );
                              } catch (err: any) {
                                showToast('error', err?.message || 'স্ট্যাটাস পরিবর্তন হয়নি।');
                              }
                            }}
                            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-emerald-600 cursor-pointer"
                            title={course.status === 'published' ? 'Draft করুন' : 'Publish করুন'}
                          >
                            {course.status === 'published' ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCourseForm(course)}
                            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-indigo-600 cursor-pointer"
                            title="কোর্স এডিট"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                type: 'course',
                                id: course.id,
                                title: course.title,
                              })
                            }
                            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="কোর্স মুছুন"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ================================================= */}
      {/* SUBTAB 2: COURSE PURCHASE APPROVALS                */}
      {/* ================================================= */}
      {subTab === 'purchases' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPurchaseFilter(st)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    purchaseFilter === st
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {st === 'pending' && `অপেক্ষমাণ (${pendingPurchasesCount})`}
                  {st === 'approved' && 'অনুমোদিত'}
                  {st === 'rejected' && 'বাতিল'}
                  {st === 'all' && `সবগুলো (${purchases.length})`}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
                placeholder="নাম, TrxID বা কোর্স খুঁজুন..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {filteredPurchases.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
              এই ক্যাটাগরিতে কোনো কোর্স পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPurchases.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          p.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : p.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                        }`}
                      >
                        {p.status}
                      </span>
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {p.courseTitle}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-black">
                        ৳{p.amount}
                      </span>
                      {p.couponCode && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold font-mono">
                          কুপন: {p.couponCode} (-{p.discountPercent || 0}%)
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <strong>শিক্ষার্থী:</strong> {p.userName} ({p.userEmail})
                      </span>
                      <span>
                        <strong>মাধ্যম:</strong>{' '}
                        <span className="uppercase font-bold">
                          {p.paymentMethod === 'bangla_qr' ? 'Bangla QR' : p.paymentMethod}
                        </span>
                      </span>
                      <span>
                        <strong>TrxID:</strong>{' '}
                        <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 font-bold text-indigo-600 dark:text-indigo-400">
                          {p.paymentMethod === 'bangla_qr' && p.transactionId?.startsWith('BQR-')
                            ? 'QR পেমেন্ট (TrxID নেই)'
                            : p.transactionId}
                        </code>
                      </span>
                      <span>
                        <strong>প্রেরক নম্বর:</strong> {p.senderNumber}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400">
                      সময়: {new Date(p.createdAt).toLocaleString('bn-BD')}
                      {p.note ? ` • নোট: ${p.note}` : ''}
                      {p.adminNote ? ` • এডমিন মন্তব্য: ${p.adminNote}` : ''}
                    </p>
                  </div>

                  {p.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={adminNotesById[p.id] ?? ''}
                        onChange={(e) =>
                          setAdminNotesById((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="মন্তব্য (ঐচ্ছিক)"
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none"
                      />
                      <button
                        type="button"
                        disabled={purchaseActionId === p.id}
                        onClick={async () => {
                          setPurchaseActionId(p.id);
                          try {
                            await approveJobExamPurchase(
                              p,
                              adminIdentity,
                              adminNotesById[p.id]
                            );
                            showToast(
                              'success',
                              `${p.userName}-কে "${p.courseTitle}" কোর্সের অ্যাক্সেস দেওয়া হয়েছে।`
                            );
                          } catch (err: any) {
                            showToast('error', err?.message || 'অনুমোদন করতে ব্যর্থ হয়েছে।');
                          } finally {
                            setPurchaseActionId(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={purchaseActionId === p.id}
                        onClick={async () => {
                          setPurchaseActionId(p.id);
                          try {
                            await rejectJobExamPurchase(
                              p,
                              adminIdentity,
                              adminNotesById[p.id]
                            );
                            showToast('success', 'পেমেন্ট রিকোয়েস্ট বাতিল করা হয়েছে।');
                          } catch (err: any) {
                            showToast('error', err?.message || 'বাতিল করতে ব্যর্থ হয়েছে।');
                          } finally {
                            setPurchaseActionId(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================= */}
      {/* SUBTAB 3: COURSE-WISE RESULTS & ATTEMPTS           */}
      {/* ================================================= */}
      {subTab === 'attempts' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700">
            <div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-emerald-600" />
                <span>কোর্স ফলাফল ও রেজাল্ট শীট ({filteredAttempts.length})</span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                ফিল্টার করা সকল শিক্ষার্থীর ফলাফল পর্যালোচনা ও PDF রেজাল্ট শীট ডাউনলোড করুন (PDF-এ জিমেইল থাকবে না)।
              </p>
            </div>

            {isVerifiedAdmin && (
              <button
                type="button"
                onClick={handleDownloadAttemptsPdf}
                disabled={isGeneratingAttemptsPdf || filteredAttempts.length === 0}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                title="শুধুমাত্র এডমিন: জিমেইল আইডি ছাড়া রেজাল্ট শীট PDF ডাউনলোড করুন"
              >
                {isGeneratingAttemptsPdf ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>PDF তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <FileDown className="h-4 w-4" />
                    <span>রেজাল্ট শীট PDF Download ({filteredAttempts.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={attemptCourseFilter}
              onChange={(e) => {
                setAttemptCourseFilter(e.target.value);
                setAttemptExamFilter('all');
              }}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
            >
              <option value="all">সকল কোর্স</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <select
              value={attemptExamFilter}
              onChange={(e) => setAttemptExamFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
            >
              <option value="all">সকল পরীক্ষা</option>
              {uniqueExamsInAttempts.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>

            <select
              value={attemptTypeFilter}
              onChange={(e) =>
                setAttemptTypeFilter(e.target.value as 'all' | 'first_only' | 'retake_only')
              }
              aria-label="প্রচেষ্টার ধরন ফিল্টার"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
            >
              <option value="all">সকল প্রচেষ্টা</option>
              <option value="first_only">প্রথমবার (ডুপ্লিকেট ছাড়া)</option>
              <option value="retake_only">পুনরায় অনুশীলন</option>
            </select>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={attemptSearch}
                onChange={(e) => setAttemptSearch(e.target.value)}
                placeholder="শিক্ষার্থীর নাম বা ইমেইল খুঁজুন..."
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none"
              />
            </div>
          </div>

          {filteredAttempts.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
              এখনও কোনো Job Exam Batch ফলাফল পাওয়া যায়নি।
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="p-3">তারিখ</th>
                    <th className="p-3">শিক্ষার্থী</th>
                    <th className="p-3">পরীক্ষা</th>
                    <th className="p-3 text-center">সঠিক / ভুল / বাকি</th>
                    <th className="p-3 text-center">নেগেটিভ কাটা</th>
                    <th className="p-3 text-right">চূড়ান্ত স্কোর</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-800">
                  {filteredAttempts.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <td className="p-3 whitespace-nowrap text-slate-500">
                        {new Date(a.attemptDate).toLocaleDateString('bn-BD', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="p-3">
                        <p className="font-bold text-slate-900 dark:text-white">{a.studentName}</p>
                        <p className="text-[11px] text-slate-400">{a.studentEmail}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-bold text-slate-800 dark:text-slate-200">
                          {a.examTitle}
                        </p>
                        <span className="text-[10px] text-slate-400">
                          {a.isFirstAttempt ? 'প্রথমবার' : 'পুনরায় অনুশীলন'}
                        </span>
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <span className="text-emerald-600 font-bold">{a.correctAnswers}</span> /{' '}
                        <span className="text-rose-600 font-bold">{a.wrongAnswers}</span> /{' '}
                        <span className="text-slate-500">{a.unansweredQuestions}</span>
                      </td>
                      <td className="p-3 text-center text-rose-600 font-bold">
                        -{a.negativeMarks}
                      </td>
                      <td className="p-3 text-right font-black text-emerald-600 whitespace-nowrap">
                        {a.finalScore} / {a.totalPossibleMarks}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================================================= */}
      {/* 16:9 BANNER CROPPER MODAL                          */}
      {/* ================================================= */}
      {cropSrc && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-2xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-slate-900 dark:text-white">
                কোর্স ব্যানার 16:9 ফ্রেম সেট করুন
              </h4>
              <button
                type="button"
                disabled={isUploadingBanner}
                onClick={() => setCropSrc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative h-72 sm:h-80 w-full rounded-xl overflow-hidden bg-slate-900">
              <Cropper
                image={cropSrc}
                crop={cropPos}
                zoom={cropZoom}
                aspect={16 / 9}
                onCropChange={setCropPos}
                onZoomChange={setCropZoom}
                onCropComplete={(_, pixels) => setCroppedAreaPixels(pixels)}
              />
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500">জুম:</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={cropZoom}
                onChange={(e) => setCropZoom(Number(e.target.value))}
                className="flex-1"
              />
            </div>

            {bannerUploadProgress !== null && (
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${bannerUploadProgress}%` }}
                  />
                </div>
                <p className="text-[11px] font-bold text-emerald-600 text-right">
                  Cloudinary আপলোড হচ্ছে: {bannerUploadProgress}%
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isUploadingBanner}
                onClick={() => setCropSrc(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isUploadingBanner}
                onClick={handleConfirmBannerUpload}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isUploadingBanner ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>ক্রপ ও আপলোড করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* DELETE CONFIRMATION MODAL                          */}
      {/* ================================================= */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h4 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              <span>নিশ্চিত করুন</span>
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              আপনি কি নিশ্চিতভাবে <strong>&quot;{confirmDelete.title}&quot;</strong> মুছে ফেলতে চান? এই কাজটি ফিরিয়ে আনা যাবে না।
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                না, রাখুন
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={executeConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>হ্যাঁ, মুছে ফেলুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* ADMIN-ONLY QUESTION PDF DOWNLOAD MODAL             */}
      {/* ================================================= */}
      {isVerifiedAdmin && isQuestionPdfModalOpen && selectedTest && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden my-auto">
            {/* Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 text-white flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 bg-white/20 text-white font-black rounded-md flex items-center gap-1">
                    <FileText className="h-3 w-3" />
                    <span>Question PDF Download</span>
                  </span>
                  <span className="px-2 py-0.5 bg-emerald-950/50 text-emerald-100 font-bold rounded-md">
                    {toBengaliDigits(
                      questionPdfScope === 'displayed' && displayedSavedQuestions.length > 0
                        ? displayedSavedQuestions.length
                        : testQuestions.length
                    )}{' '}
                    টি প্রশ্ন
                  </span>
                  <span className="px-2 py-0.5 bg-amber-400/20 text-amber-100 border border-amber-300/30 font-bold rounded-md">
                    শুধুমাত্র এডমিন
                  </span>
                </div>
                <h4 className="text-sm sm:text-base font-black truncate">
                  {selectedTest.title}
                </h4>
              </div>

              <button
                type="button"
                disabled={downloadingQuestionPdfMode !== null}
                onClick={() => setIsQuestionPdfModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer disabled:opacity-50 shrink-0"
                title="বন্ধ করুন"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Optional Scope Selector when Filter is Active */}
              {(savedSubjectFilter !== 'all' || savedQuestionFilter !== 'all') &&
                displayedSavedQuestions.length > 0 &&
                displayedSavedQuestions.length < testQuestions.length && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      ফিল্টার সক্রিয় আছে — কোন প্রশ্ন সেট ডাউনলোড করবেন?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={downloadingQuestionPdfMode !== null}
                        onClick={() => setQuestionPdfScope('displayed')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          questionPdfScope === 'displayed'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        ফিল্টারকৃত ({toBengaliDigits(displayedSavedQuestions.length)}টি)
                      </button>
                      <button
                        type="button"
                        disabled={downloadingQuestionPdfMode !== null}
                        onClick={() => setQuestionPdfScope('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          questionPdfScope === 'all'
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        সকল প্রশ্ন ({toBengaliDigits(testQuestions.length)}টি)
                      </button>
                    </div>
                  </div>
                )}

              {questionPdfProgress && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{questionPdfProgress}</span>
                </div>
              )}

              {/* 2 PDF Categories */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Category 1: Questions & Options Only */}
                <div className="bg-gradient-to-br from-slate-50 via-white to-slate-100/70 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/70 border-2 border-slate-300 dark:border-slate-700 rounded-2xl p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 bg-slate-800 text-white text-[10px] font-black rounded">
                        ক্যাটাগরি ১
                      </span>
                      <span className="flex items-center gap-1 text-[10.5px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                        <HelpCircle className="h-3 w-3 text-slate-500" />
                        <span>Simple Layout + Logo Watermark</span>
                      </span>
                    </div>

                    <h5 className="font-black text-sm text-slate-900 dark:text-white">
                      ১) শুধুমাত্র প্রশ্ন ও অপশনগুলো
                    </h5>
                    <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      সিম্পল ও পরিচ্ছন্ন পেজ লেআউট এবং প্রতিটি পেজে{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        গ্রুপের লগো ওয়াটারমার্ক
                      </strong>{' '}
                      থাকবে। কম পেজে সম্পূর্ণ প্রশ্নপত্র।
                    </p>

                    <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        <span>কোনো উত্তর বা ব্যাখ্যা চিহ্নিত থাকবে না</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        <span>পেজ ওয়াটারমার্ক হিসেবে গ্রুপের লগো সংযুক্ত</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={downloadingQuestionPdfMode !== null}
                    onClick={() => handleDownloadQuestionPdf('questions_only')}
                    className="w-full py-2.5 px-3 bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {downloadingQuestionPdfMode === 'questions_only' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>ডাউনলোড হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        <span>প্রশ্ন ও অপশন PDF ডাউনলোড</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Category 2: Questions, Highlighted Correct Option & Explanations */}
                <div className="bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30 border-2 border-emerald-500/60 dark:border-emerald-500/50 rounded-2xl p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-black rounded">
                        ক্যাটাগরি ২
                      </span>
                      <span className="flex items-center gap-1 text-[10.5px] font-bold text-red-700 dark:text-red-400 bg-red-100/80 dark:bg-red-950/60 px-2 py-0.5 rounded border border-red-200 dark:border-red-800">
                        <CheckCircle2 className="h-3 w-3 text-red-600" />
                        <span>সঠিক অপশন লাল রঙে</span>
                      </span>
                    </div>

                    <h5 className="font-black text-sm text-slate-900 dark:text-white">
                      ২) প্রশ্ন, অপশন ও ব্যাখ্যা সহ
                    </h5>
                    <p className="text-[11.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      ৪টি অপশনের মধ্যে{' '}
                      <strong className="text-red-600 dark:text-red-400">
                        শুধুমাত্র সঠিক অপশনটি লাল রঙে
                      </strong>{' '}
                      থাকবে এবং নিচে বিশদ ব্যাখ্যা সংযুক্ত থাকবে।
                    </p>

                    <div className="space-y-1 text-[11px] text-emerald-900 dark:text-emerald-300 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        <span>সঠিক অপশনটি স্পষ্ট লাল রঙে চিহ্নিত (বক্স ছাড়া)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>কম পেজে ওয়াটারমার্ক ও ব্যাখ্যাসহ পূর্ণ সমাধান</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={downloadingQuestionPdfMode !== null}
                    onClick={() => handleDownloadQuestionPdf('with_answers')}
                    className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {downloadingQuestionPdfMode === 'with_answers' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>ডাউনলোড হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        <span>উত্তর ও ব্যাখ্যাসহ PDF ডাউনলোড</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>কমপ্যাক্ট ২-কলাম A4 ফরম্যাটে পেজ ব্রেক ছাড়া প্রতিটি প্রশ্ন ও অপশন সুরক্ষিত থাকবে।</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  Admin Only
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
