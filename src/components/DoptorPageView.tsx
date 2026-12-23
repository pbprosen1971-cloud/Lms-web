/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookMarked,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  FileCheck,
  FileText,
  GraduationCap,
  Play,
  Radio,
  RotateCcw,
  School,
  Search,
  Share2,
  Sparkles,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Exam, ExamResult, PaymentPlan, Question, UserProfile } from '../types';
import { formatSafeDisplay, toBengaliDigits } from '../lib/dateUtils';
import { normalizeNumericExamId } from '../lib/examIdUtils';
import { MathRichText, shouldRenderMath } from '../lib/mathText';
import {
  DEFAULT_DOPTOR_PAYMENT_PLAN,
  DoptorConfig,
  getLiveExamsForDoptor,
  getQuestionsForDoptor,
  getUserResultForExam,
  isExamSubmittedByUser,
} from '../lib/doptorUtils';
import ManualPaymentModal from './ManualPaymentModal';
import { ExamGridSkeleton } from './SkeletonLoader';

interface DoptorPageViewProps {
  doptor: DoptorConfig;
  exams: Exam[];
  results?: ExamResult[];
  user: UserProfile | null;
  setView: (view: string, customSlug?: string) => void;
  setSelectedExam: (exam: Exam) => void;
  setSelectedResult?: (result: ExamResult) => void;
  isLoadingExams?: boolean;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function DoptorPageView({
  doptor,
  exams,
  results = [],
  user,
  setView,
  setSelectedExam,
  setSelectedResult,
  isLoadingExams = false,
}: DoptorPageViewProps) {
  const BATCH_SIZE = 20;

  const [practiceTab, setPracticeTab] = useState<'qa' | 'interactive' | 'live-exam'>('qa');
  const [practiceSearch, setPracticeSearch] = useState('');
  const [liveExamSearch, setLiveExamSearch] = useState('');
  const [interactiveAnswers, setInteractiveAnswers] = useState<Record<string, number>>({});
  const [selectedExamCount, setSelectedExamCount] = useState<number>(10);
  const [batchItems, setBatchItems] = useState<{ question: Question; examTitle: string }[]>([]);
  const [batchRound, setBatchRound] = useState<number>(1);
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [countdownPaused, setCountdownPaused] = useState<boolean>(false);

  const seenQuestionKeysRef = useRef<Set<string>>(new Set());
  const questionsTopRef = useRef<HTMLDivElement | null>(null);

  // Payment & Share modal state for Live Exams
  const [selectedPlan] = useState<PaymentPlan>(DEFAULT_DOPTOR_PAYMENT_PLAN);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [blockedExam, setBlockedExam] = useState<Exam | null>(null);
  const [sharingExam, setSharingExam] = useState<Exam | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const allDoptorQuestions = useMemo(() => {
    return getQuestionsForDoptor(exams, doptor.name);
  }, [exams, doptor.name]);

  const getQuestionKey = useCallback(
    (item: { question: { id?: string; text: string } }) => item.question.id || item.question.text,
    []
  );

  const selectNextRandomBatch = useCallback(
    (pool: { question: Question; examTitle: string }[], resetSeen = false) => {
      if (pool.length === 0) {
        setBatchItems([]);
        return;
      }

      if (resetSeen) {
        seenQuestionKeysRef.current = new Set();
      }

      if (pool.length <= BATCH_SIZE) {
        const shuffledAll = shuffleArray(pool);
        seenQuestionKeysRef.current = new Set(shuffledAll.map((it) => getQuestionKey(it)));
        setBatchItems(shuffledAll);
        return;
      }

      const unseen = pool.filter((it) => !seenQuestionKeysRef.current.has(getQuestionKey(it)));
      let picked: { question: Question; examTitle: string }[] = [];

      if (unseen.length >= BATCH_SIZE) {
        picked = shuffleArray(unseen).slice(0, BATCH_SIZE);
        picked.forEach((it) => seenQuestionKeysRef.current.add(getQuestionKey(it)));
      } else {
        const shuffledUnseen = shuffleArray(unseen);
        const unseenKeys = new Set(shuffledUnseen.map((it) => getQuestionKey(it)));
        const remainingPool = shuffleArray(pool.filter((it) => !unseenKeys.has(getQuestionKey(it))));
        const needed = BATCH_SIZE - shuffledUnseen.length;
        picked = [...shuffledUnseen, ...remainingPool.slice(0, needed)];
        // Start a fresh cycle tracking only the newly shown batch
        seenQuestionKeysRef.current = new Set(picked.map((it) => getQuestionKey(it)));
      }

      setBatchItems(picked);
    },
    [getQuestionKey]
  );

  // Reset per-doptor UI state when navigating across different Doptor routes
  useEffect(() => {
    setPracticeTab('qa');
    setPracticeSearch('');
    setLiveExamSearch('');
    setInteractiveAnswers({});
    setSelectedExamCount(10);
    setBatchRound(1);
    setAutoNextCountdown(null);
    setCountdownPaused(false);
    setSharingExam(null);
    setShowPaymentModal(false);
    setBlockedExam(null);
    seenQuestionKeysRef.current = new Set();
    selectNextRandomBatch(allDoptorQuestions, true);
  }, [doptor.name]);

  // Populate initial 20 random questions once Firestore exams finish loading (or if pool changes while empty)
  useEffect(() => {
    if (allDoptorQuestions.length > 0 && batchItems.length === 0) {
      selectNextRandomBatch(allDoptorQuestions, true);
    }
  }, [allDoptorQuestions, batchItems.length, selectNextRandomBatch]);

  const handleLoadNewRandomBatch = useCallback(
    (scrollToTop = true) => {
      setInteractiveAnswers({});
      setAutoNextCountdown(null);
      setCountdownPaused(false);
      setBatchRound((r) => r + 1);
      selectNextRandomBatch(allDoptorQuestions, false);
      if (scrollToTop && questionsTopRef.current) {
        questionsTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [allDoptorQuestions, selectNextRandomBatch]
  );

  // Display at most 20 questions: random 20 by default, or up to 20 matching when searching
  const activePracticeQuestions = useMemo(() => {
    if (!practiceSearch.trim()) {
      return batchItems.slice(0, BATCH_SIZE);
    }
    const term = practiceSearch.toLowerCase();
    return allDoptorQuestions
      .filter(
        (item) =>
          item.question.text.toLowerCase().includes(term) ||
          item.question.options.some((opt) => opt.toLowerCase().includes(term)) ||
          (item.question.explanation && item.question.explanation.toLowerCase().includes(term))
      )
      .slice(0, BATCH_SIZE);
  }, [allDoptorQuestions, batchItems, practiceSearch]);

  const isBatchCompleted = useMemo(() => {
    if (practiceTab !== 'interactive' || practiceSearch.trim() || activePracticeQuestions.length === 0) {
      return false;
    }
    return activePracticeQuestions.every(
      (item) => interactiveAnswers[getQuestionKey(item)] !== undefined
    );
  }, [practiceTab, practiceSearch, activePracticeQuestions, interactiveAnswers, getQuestionKey]);

  // Trigger automatic 3-second countdown to load next 20 random questions once all 20 quiz questions are completed
  useEffect(() => {
    if (!isBatchCompleted) {
      setAutoNextCountdown(null);
      setCountdownPaused(false);
      return;
    }
    if (countdownPaused) return;
    if (autoNextCountdown === null) {
      setAutoNextCountdown(3);
      return;
    }
    if (autoNextCountdown <= 0) {
      handleLoadNewRandomBatch(true);
      return;
    }
    const timer = setTimeout(() => {
      setAutoNextCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [isBatchCompleted, countdownPaused, autoNextCountdown, handleLoadNewRandomBatch]);

  const doptorLiveExams = useMemo(() => {
    return getLiveExamsForDoptor(exams, doptor.name);
  }, [exams, doptor.name]);

  const filteredLiveExams = useMemo(() => {
    const q = liveExamSearch.toLowerCase().trim();
    if (!q) return doptorLiveExams;
    return doptorLiveExams.filter(
      (exam) =>
        (exam.title && exam.title.toLowerCase().includes(q)) ||
        (exam.subject && exam.subject.toLowerCase().includes(q)) ||
        (exam.description && exam.description.toLowerCase().includes(q))
    );
  }, [doptorLiveExams, liveExamSearch]);

  const renderDoptorIcon = () => {
    switch (doptor.iconName) {
      case 'GraduationCap':
        return <GraduationCap className="h-5 w-5 sm:h-6 sm:w-6" />;
      case 'Briefcase':
        return <Briefcase className="h-5 w-5 sm:h-6 sm:w-6" />;
      case 'Award':
        return <Award className="h-5 w-5 sm:h-6 sm:w-6" />;
      case 'FileCheck':
        return <FileCheck className="h-5 w-5 sm:h-6 sm:w-6" />;
      case 'School':
        return <School className="h-5 w-5 sm:h-6 sm:w-6" />;
      case 'Stethoscope':
        return <Stethoscope className="h-5 w-5 sm:h-6 sm:w-6" />;
      default:
        return <BookMarked className="h-5 w-5 sm:h-6 sm:w-6" />;
    }
  };

  const handleStartCustomExam = (count?: number) => {
    const allQuestions: Question[] = allDoptorQuestions.map((item) => item.question);
    if (allQuestions.length === 0) return;

    const requestedCount = Math.min(BATCH_SIZE, count || selectedExamCount || 10);
    const shuffled = shuffleArray<Question>(allQuestions);
    const selectedQuestions = shuffled.slice(0, Math.min(requestedCount, shuffled.length));
    const durationMinutes = Math.max(5, Math.ceil(selectedQuestions.length * 1));

    const customExam: Exam = {
      id: `custom-practice-${Date.now()}`,
      title: `${doptor.name} - বিষয়ভিত্তিক মডেল টেস্ট (${selectedQuestions.length}টি প্রশ্ন)`,
      description: `${doptor.name} বিষয়ের সংগৃহীত প্রশ্ন ব্যাংক থেকে নির্বাচিত ${selectedQuestions.length} টি প্রশ্নের বিশেষ মডেল টেস্ট।`,
      subject: doptor.name,
      durationMinutes,
      totalQuestions: selectedQuestions.length,
      totalMarks: selectedQuestions.length,
      status: 'live',
      dateCreated: new Date().toISOString(),
      isPremium: false,
      questions: selectedQuestions,
    };

    setSelectedExam(customExam);
    if (!user) {
      setView('login');
    } else {
      setView('exam');
    }
  };

  const handleStartLiveExam = (exam: Exam) => {
    if (isExamSubmittedByUser(exam.id, results, user)) {
      const existing = getUserResultForExam(exam.id, results, user);
      if (existing && setSelectedResult) {
        setSelectedResult(existing);
        setView('result');
      }
      return;
    }

    if (exam.isPremium && (!user || !user.isPremium)) {
      if (!user) {
        setView('login');
      } else {
        setBlockedExam(exam);
        setShowPaymentModal(true);
      }
      return;
    }

    setSelectedExam(exam);
    if (!user) {
      setView('login');
    } else {
      setView('exam');
    }
  };

  const getExamShareUrl = (exam: Exam): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const numericId = normalizeNumericExamId(exam.id) || exam.id;
    return `${origin}/?examId=${encodeURIComponent(numericId)}#live-exam-${encodeURIComponent(numericId)}`;
  };

  const handleShareLiveExam = async (exam: Exam, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const shareUrl = getExamShareUrl(exam);
    const shareTitle = `${exam.title} - লাইভ পরীক্ষা | মেধা জব এক্সাম`;
    const shareText = `মেধা জব পোর্টালে ${exam.subject} বিষয়ের লাইভ পরীক্ষা "${exam.title}" চলছে! এখনই অংশ নিন:`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    setSharingExam(exam);
    setShareCopied(false);
  };

  const copyShareLink = async (url: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = url;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch (e) {
      console.warn('Failed to copy link', e);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg dark:bg-slate-900 text-slate-800 dark:text-slate-100 py-5 sm:py-8 px-3 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-xl overflow-hidden flex flex-col">
        {/* Top Compact Header (Preserved from popup + Dedicated Back Button) */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-primary/10 via-emerald-500/5 to-transparent border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setView('home', `doptor-card-${doptor.viewKey}`)}
              className="p-2 rounded-xl bg-white/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-primary hover:border-primary/40 transition-colors shrink-0 cursor-pointer"
              title="দপ্তর ক্যাটাগরিতে ফিরে যান"
              aria-label="দপ্তর ক্যাটাগরিতে ফিরে যান"
            >
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
            <span className={`p-2 sm:p-2.5 rounded-xl shadow-xs shrink-0 bg-gradient-to-br ${doptor.colorClass}`}>
              {renderDoptorIcon()}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white truncate">
                  {doptor.name}
                </h1>
                <span className="text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-500/20 shrink-0">
                  র‍্যান্ডম {toBengaliDigits(activePracticeQuestions.length)}টি প্রশ্ন
                </span>
                <span className="text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2.5 py-0.5 rounded-full border border-amber-500/20 shrink-0">
                  {toBengaliDigits(doptorLiveExams.length)}টি লাইভ এক্সাম
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                {doptor.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleStartCustomExam(selectedExamCount)}
              disabled={allDoptorQuestions.length === 0}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
              title="নির্বাচিত প্রশ্নের সংখ্যা অনুযায়ী মডেল টেস্ট শুরু করুন"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>
                {Math.min(BATCH_SIZE, selectedExamCount, allDoptorQuestions.length || selectedExamCount)}টি প্রশ্নে পরীক্ষা শুরু করুন
              </span>
            </button>
          </div>
        </div>

        {/* Action & Filter Toolbar */}
        <div className="px-3.5 py-2.5 sm:px-6 sm:py-3 bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          {/* Left: Mode Tabs (Existing 2 + Live exam option) */}
          <div className="grid grid-cols-3 sm:inline-flex items-stretch sm:items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setPracticeTab('qa')}
              className={`px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight sm:whitespace-nowrap cursor-pointer ${
                practiceTab === 'qa'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
              <span>প্রশ্ন ও উত্তর (ব্যাখ্যা)</span>
            </button>
            <button
              type="button"
              onClick={() => setPracticeTab('interactive')}
              className={`px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight sm:whitespace-nowrap cursor-pointer ${
                practiceTab === 'interactive'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
              <span>অনুশীলন / কুইজ</span>
            </button>
            <button
              type="button"
              onClick={() => setPracticeTab('live-exam')}
              className={`px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight sm:whitespace-nowrap cursor-pointer ${
                practiceTab === 'live-exam'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Radio className={`h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 ${practiceTab === 'live-exam' ? 'text-white' : 'text-emerald-500 animate-pulse'}`} />
              <span>Live exam</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                  practiceTab === 'live-exam'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {toBengaliDigits(doptorLiveExams.length)}
              </span>
            </button>
          </div>

          {/* Right: Question Count Selector & Inline Search */}
          {practiceTab === 'live-exam' ? (
            <div className="flex items-center gap-2 justify-between md:justify-end flex-1">
              <div className="relative min-w-[160px] sm:min-w-[240px] flex-1 sm:flex-none">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="লাইভ পরীক্ষা খুঁজুন..."
                  value={liveExamSearch}
                  onChange={(e) => setLiveExamSearch(e.target.value)}
                  className="w-full pl-8 pr-6 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-primary"
                />
                {liveExamSearch && (
                  <button
                    type="button"
                    onClick={() => setLiveExamSearch('')}
                    className="absolute right-2 top-2 text-xs text-slate-400 hover:text-slate-600"
                    aria-label="সার্চ মুছুন"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-between md:justify-end flex-1">
              {/* Specific Question Count Selection for Exam */}
              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  পরীক্ষার প্রশ্ন সংখ্যা:
                </span>
                <div className="flex items-center gap-1 flex-wrap">
                  {[5, 10, 15, 20]
                    .filter((c) => c <= Math.max(5, allDoptorQuestions.length))
                    .map((count) => (
                      <button
                        type="button"
                        key={count}
                        onClick={() => setSelectedExamCount(count)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          selectedExamCount === count
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {count}টি
                      </button>
                    ))}
                </div>
              </div>

              {/* Inline Compact Search */}
              <div className="relative min-w-[120px] sm:min-w-[160px] flex-1 sm:flex-none">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="প্রশ্ন খুঁজুন..."
                  value={practiceSearch}
                  onChange={(e) => setPracticeSearch(e.target.value)}
                  className="w-full pl-8 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-primary"
                />
                {practiceSearch && (
                  <button
                    type="button"
                    onClick={() => setPracticeSearch('')}
                    className="absolute right-2 top-1.5 text-xs text-slate-400 hover:text-slate-600"
                    aria-label="সার্চ মুছুন"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Mobile Button to Start Exam */}
              <button
                type="button"
                onClick={() => handleStartCustomExam(selectedExamCount)}
                disabled={allDoptorQuestions.length === 0}
                className="sm:hidden flex items-center justify-center gap-1.5 w-full py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  {Math.min(BATCH_SIZE, selectedExamCount, allDoptorQuestions.length || selectedExamCount)}টি প্রশ্নে পরীক্ষা শুরু করুন
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Interactive Mode Score Tracking Ribbon */}
        {practiceTab === 'interactive' && (
          <div className="px-3.5 py-2 sm:px-6 bg-emerald-50/70 dark:bg-emerald-950/20 border-b border-emerald-100 dark:border-emerald-900/30 flex items-center justify-between gap-2 flex-wrap text-xs font-semibold text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> সঠিক:{' '}
                {
                  activePracticeQuestions.filter((item) => {
                    const ansIdx = interactiveAnswers[getQuestionKey(item)];
                    return ansIdx !== undefined && item.question.correctAnswer === ansIdx;
                  }).length
                }
              </span>
              <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                <X className="h-3.5 w-3.5" /> ভুল:{' '}
                {
                  activePracticeQuestions.filter((item) => {
                    const ansIdx = interactiveAnswers[getQuestionKey(item)];
                    return ansIdx !== undefined && item.question.correctAnswer !== ansIdx;
                  }).length
                }
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                সম্পন্ন:{' '}
                {toBengaliDigits(
                  activePracticeQuestions.filter((item) => interactiveAnswers[getQuestionKey(item)] !== undefined).length
                )}
                /{toBengaliDigits(activePracticeQuestions.length)} (সেট #{toBengaliDigits(batchRound)})
              </span>
            </div>
            <div className="flex items-center gap-3">
              {Object.keys(interactiveAnswers).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInteractiveAnswers({});
                    setAutoNextCountdown(null);
                    setCountdownPaused(false);
                  }}
                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>উত্তর রিসেট করুন</span>
                </button>
              )}
              {allDoptorQuestions.length > BATCH_SIZE && (
                <button
                  type="button"
                  onClick={() => handleLoadNewRandomBatch(true)}
                  className="text-[11px] font-bold text-primary dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>নতুন ২০টি প্রশ্ন</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <div ref={questionsTopRef} className="p-4 sm:p-6 space-y-5 flex-1">
          {practiceTab === 'live-exam' ? (
            isLoadingExams ? (
              <ExamGridSkeleton count={4} />
            ) : filteredLiveExams.length === 0 ? (
              <div className="bg-slate-50/70 dark:bg-slate-950/40 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-12 text-center flex flex-col justify-center items-center space-y-3">
                <FileText className="h-12 w-12 text-slate-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {doptor.name} দপ্তরে কোনো চলমান লাইভ পরীক্ষা পাওয়া যায়নি
                </h3>
                <p className="text-slate-600 dark:text-slate-400 text-sm max-w-md">
                  {liveExamSearch
                    ? 'সার্চ ফিল্টারটি পরিবর্তন করে পুনরায় চেষ্টা করুন।'
                    : 'এই দপ্তরের সংরক্ষিত প্রশ্নগুলো অনুশীলন করুন অথবা সকল লাইভ পরীক্ষা পেজ দেখুন।'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {liveExamSearch ? (
                    <button
                      type="button"
                      onClick={() => setLiveExamSearch('')}
                      className="px-4 py-2 bg-primary text-white text-xs font-semibold rounded-xl hover:bg-primary-dark transition-colors cursor-pointer"
                    >
                      সার্চ রিসেট করুন
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setPracticeTab('qa')}
                        className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-dark transition-colors cursor-pointer"
                      >
                        প্রশ্ন ও উত্তর দেখুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('live-exam')}
                        className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        সকল লাইভ পরীক্ষা
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredLiveExams.map((exam, index) => {
                  const submitted = isExamSubmittedByUser(exam.id, results, user);
                  const userResult = submitted ? getUserResultForExam(exam.id, results, user) : undefined;

                  return (
                    <motion.div
                      key={exam.id}
                      id={`live-exam-${exam.id}`}
                      data-exam-id={exam.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.35,
                        delay: Math.min(index * 0.06, 0.25),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden hover:shadow-xl hover:border-primary/40 dark:hover:border-primary/40 transition-all duration-300 flex flex-col justify-between"
                    >
                      {/* Exam Status Badge & Subject */}
                      <div className="p-6 pb-4 space-y-3 flex-grow">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-primary bg-primary/10 dark:bg-primary/20 dark:text-emerald-300 border border-primary/20 px-2.5 py-1 rounded-md capitalize">
                              {exam.subject}
                            </span>
                            {submitted && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-md dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-700">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                সাবমিট হয়েছে
                              </span>
                            )}
                          </div>
                          <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/80">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            চলমান (Live)
                          </span>
                        </div>

                        <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                          {exam.title}
                        </h3>

                        {/* Metadata Row */}
                        <div className="grid grid-cols-3 gap-2 pt-2 text-xs text-slate-600 dark:text-slate-400">
                          <div className="flex flex-col">
                            <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                              {exam.questions && exam.questions.length > 0
                                ? exam.questions.length
                                : exam.totalQuestions ?? 0}
                            </span>
                            <span className="text-slate-600 dark:text-slate-400 font-medium">MCQ প্রশ্ন</span>
                          </div>
                          <div className="flex flex-col border-l border-slate-200/80 dark:border-slate-800 pl-2">
                            <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                              {exam.durationMinutes} মিনিট
                            </span>
                            <span className="text-slate-600 dark:text-slate-400 font-medium">সময়সীমা</span>
                          </div>
                          <div className="flex flex-col border-l border-slate-200/80 dark:border-slate-800 pl-2">
                            <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                              {exam.totalMarks ??
                                (exam.questions && exam.questions.length > 0
                                  ? exam.questions.length
                                  : exam.totalQuestions ?? 0)}
                            </span>
                            <span className="text-slate-600 dark:text-slate-400 font-medium">মোট মার্কস</span>
                          </div>
                        </div>
                      </div>

                      {/* Exam Action Footer */}
                      <div className="p-6 pt-3 pb-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <span className="text-[11px] text-slate-600 dark:text-slate-400 font-medium truncate">
                            তৈরি হয়েছে: {formatSafeDisplay(exam.dateCreated, '—')}
                          </span>
                          {submitted && userResult && setSelectedResult && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedResult(userResult);
                                setView('result');
                              }}
                              className="text-[11px] text-primary hover:text-primary-dark dark:text-emerald-400 font-bold hover:underline shrink-0 cursor-pointer"
                            >
                              • ফলাফল দেখুন
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleShareLiveExam(exam, e)}
                            title="লাইভ পরীক্ষা শেয়ার করুন বা লিংক কপি করুন"
                            className="inline-flex items-center justify-center p-2 rounded-xl text-slate-600 hover:text-primary dark:text-slate-300 dark:hover:text-emerald-400 bg-white hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-sm transition-all duration-200 active:scale-95 cursor-pointer"
                            aria-label="শেয়ার করুন"
                          >
                            <Share2 className="h-4 w-4" />
                          </button>
                          {submitted ? (
                            <button
                              type="button"
                              disabled
                              title="আপনি ইতিমধ্যে এই লাইভ পরীক্ষাটি সম্পন্ন করেছেন। পুনরায় অংশগ্রহণ করা যাবে না।"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700/80 rounded-xl text-xs font-bold shadow-none cursor-not-allowed select-none opacity-95 transition-colors"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              সাবমিট হয়েছে
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartLiveExam(exam)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:shadow-primary/30 transform hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
                            >
                              অংশ নিন
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )
          ) : activePracticeQuestions.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <FileText className="h-10 w-10 mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                এই বিষয়ে বর্তমানে কোনো প্রশ্ন যুক্ত নেই।
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ডাটাবেজে নতুন পরীক্ষা বা প্রশ্ন যুক্ত হলে এখানে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।
              </p>
            </div>
          ) : (
            <>
              {/* Batch Header Info Bar */}
              {!practiceSearch.trim() && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    র‍্যান্ডম সেট #{toBengaliDigits(batchRound)} — {toBengaliDigits(activePracticeQuestions.length)}টি প্রশ্ন প্রদর্শিত হচ্ছে
                  </span>
                  {allDoptorQuestions.length > BATCH_SIZE && (
                    <button
                      type="button"
                      onClick={() => handleLoadNewRandomBatch(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary dark:text-emerald-300 font-bold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>নতুন ২০টি র‍্যান্ডম প্রশ্ন দেখুন</span>
                    </button>
                  )}
                </div>
              )}

              {activePracticeQuestions.map((item, idx) => {
                const q = item.question;
                const qKey = getQuestionKey(item);
                const selectedOpt = interactiveAnswers[qKey];
                const optionLabels = ['ক', 'খ', 'গ', 'ঘ'];

                return (
                  <div
                    key={`${batchRound}-${qKey}-${idx}`}
                    className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-5 hover:border-primary/40 shadow-sm transition-all"
                  >
                    {/* Question Top Metadata */}
                    <div className="flex items-center justify-between text-xs font-bold text-slate-400 border-b border-slate-200/60 dark:border-slate-800 pb-3">
                      <span className="text-primary bg-primary/10 px-2.5 py-1 rounded-lg">
                        প্রশ্ন নং {toBengaliDigits(idx + 1)}
                      </span>
                      <span className="text-slate-500 font-medium">উৎস: {item.examTitle}</span>
                    </div>

                    {/* Question Title */}
                    <h4 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-relaxed sm:leading-loose pt-1">
                      {shouldRenderMath(q.text, q.subject || doptor.name) ? (
                        <MathRichText text={q.text} inline />
                      ) : (
                        q.text
                      )}
                    </h4>

                    {/* Options Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-2">
                      {q.options.map((opt: string, optIdx: number) => {
                        const isCorrect = optIdx === q.correctAnswer;
                        const isSelectedByUser = selectedOpt === optIdx;
                        const optHasMath = shouldRenderMath(opt, q.subject || doptor.name);

                        if (practiceTab === 'qa') {
                          return (
                            <div
                              key={optIdx}
                              className={`p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm flex items-center justify-between font-medium leading-relaxed min-h-[48px] ${
                                isCorrect
                                  ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-900 dark:text-emerald-200 font-bold shadow-sm'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-3 pr-2">
                                <span
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isCorrect
                                      ? 'bg-emerald-500 text-white'
                                      : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {optionLabels[optIdx]}
                                </span>
                                <span>{optHasMath ? <MathRichText text={opt} inline /> : opt}</span>
                              </div>
                              {isCorrect && (
                                <span className="text-[11px] bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 shrink-0 ml-2">
                                  <Check className="h-3.5 w-3.5" /> সঠিক উত্তর
                                </span>
                              )}
                            </div>
                          );
                        }

                        let btnStyle =
                          'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-primary/50';

                        if (selectedOpt !== undefined) {
                          if (isCorrect) {
                            btnStyle =
                              'bg-emerald-500/15 border-emerald-500 text-emerald-950 dark:text-emerald-200 font-bold';
                          } else if (isSelectedByUser && !isCorrect) {
                            btnStyle =
                              'bg-rose-500/15 border-rose-500 text-rose-950 dark:text-rose-200 font-bold';
                          }
                        }

                        return (
                          <button
                            type="button"
                            key={optIdx}
                            onClick={() => {
                              if (selectedOpt === undefined) {
                                setInteractiveAnswers((prev) => ({ ...prev, [qKey]: optIdx }));
                              }
                            }}
                            className={`p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm text-left transition-all flex items-center justify-between min-h-[48px] cursor-pointer ${btnStyle}`}
                          >
                            <div className="flex items-center gap-3 pr-2">
                              <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center text-xs font-bold shrink-0">
                                {optionLabels[optIdx]}
                              </span>
                              <span>{optHasMath ? <MathRichText text={opt} inline /> : opt}</span>
                            </div>
                            {selectedOpt !== undefined && isCorrect && (
                              <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 ml-2" />
                            )}
                            {selectedOpt !== undefined && isSelectedByUser && !isCorrect && (
                              <XCircle className="h-5 w-5 text-rose-500 shrink-0 ml-2" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Explanation Box */}
                    {q.explanation && (practiceTab === 'qa' || selectedOpt !== undefined) && (
                      <div className="p-4 sm:p-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-2 mt-3 animate-fade-in">
                        <p className="font-bold flex items-center gap-1.5 text-xs sm:text-sm text-amber-700 dark:text-amber-400">
                          <Sparkles className="h-4 w-4" />
                          <span>উত্তর বিশ্লেষণ & ব্যাখ্যা:</span>
                        </p>
                        {shouldRenderMath(q.explanation, q.subject || doptor.name) ? (
                          <MathRichText
                            text={q.explanation}
                            className="leading-relaxed sm:leading-loose text-slate-800 dark:text-amber-100/90"
                          />
                        ) : (
                          <p className="leading-relaxed sm:leading-loose text-slate-800 dark:text-amber-100/90 whitespace-pre-line">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Completion Card after finishing all 20 interactive quiz questions */}
              {isBatchCompleted && (
                <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-primary/10 border-2 border-emerald-500/40 text-center space-y-3 animate-fade-in">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{toBengaliDigits(activePracticeQuestions.length)}টি কুইজ সম্পন্ন হয়েছে!</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {!countdownPaused && autoNextCountdown !== null && autoNextCountdown > 0
                      ? `${toBengaliDigits(autoNextCountdown)} সেকেন্ড পর নতুন ২০টি র‍্যান্ডম প্রশ্ন লোড হচ্ছে...`
                      : 'নতুন ২০টি র‍্যান্ডম প্রশ্ন লোড করার জন্য প্রস্তুত!'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleLoadNewRandomBatch(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>এখনই নতুন ২০টি প্রশ্ন দেখুন</span>
                    </button>
                    {!countdownPaused && autoNextCountdown !== null && (
                      <button
                        type="button"
                        onClick={() => setCountdownPaused(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <span>ব্যাখ্যা পড়তে থামুন</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Manual Next 20 button at bottom in Q&A mode */}
              {practiceTab === 'qa' && !practiceSearch.trim() && allDoptorQuestions.length > BATCH_SIZE && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => handleLoadNewRandomBatch(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary/10 hover:bg-primary hover:text-white text-primary dark:text-emerald-300 border border-primary/25 text-xs sm:text-sm font-bold transition-all cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>নতুন ২০টি র‍্যান্ডম প্রশ্ন লোড করুন</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Page Bottom Footer (Preserved from popup) */}
        <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold hidden sm:inline">
            {practiceTab === 'live-exam'
              ? `${doptor.name} দপ্তরে মোট ${toBengaliDigits(doptorLiveExams.length)}টি চলমান লাইভ পরীক্ষা রয়েছে`
              : `${doptor.name} বিভাগে র‍্যান্ডম ${toBengaliDigits(activePracticeQuestions.length)}টি প্রশ্ন প্রদর্শিত হচ্ছে`}
          </span>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => setView('live-exam')}
              className="flex-1 sm:flex-none px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>সকল লাইভ পরীক্ষা</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => handleStartCustomExam(selectedExamCount)}
              disabled={allDoptorQuestions.length === 0}
              className="flex-1 sm:flex-none px-4 sm:px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {Math.min(BATCH_SIZE, selectedExamCount, allDoptorQuestions.length || selectedExamCount)}টি প্রশ্নে পরীক্ষা দিন
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Exam Share Modal */}
      {sharingExam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setSharingExam(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-primary dark:text-emerald-400 rounded-2xl border border-emerald-100 dark:border-emerald-900/50">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100">
                    লাইভ পরীক্ষা শেয়ার করুন
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    বন্ধুদের সাথে লিংকটি শেয়ার করুন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSharingExam(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="বন্ধ করুন"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md capitalize">
                  {sharingExam.subject}
                </span>
                <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-full dark:bg-emerald-950/70 dark:text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  চলমান লাইভ
                </span>
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {sharingExam.title}
              </h4>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                সোশ্যাল মিডিয়ায় সরাসরি শেয়ার
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`🔥 মেধা জব পোর্টালে লাইভ পরীক্ষা "${sharingExam.title}" চলছে! অংশ নিন:\n${getExamShareUrl(sharingExam)}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">💬</span>
                  <span>হোয়াটসঅ্যাপ</span>
                </a>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getExamShareUrl(sharingExam))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-blue-50/80 hover:bg-blue-100/80 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">📘</span>
                  <span>ফেসবুক</span>
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(getExamShareUrl(sharingExam))}&text=${encodeURIComponent(`🔥 মেধা জব পোর্টালে লাইভ পরীক্ষা "${sharingExam.title}" চলছে!`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-sky-50/80 hover:bg-sky-100/80 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 border border-sky-200/80 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">✈️</span>
                  <span>টেলিগ্রাম</span>
                </a>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                পরীক্ষার লিংক কপি করুন
              </span>
              <div className="flex items-center gap-2 p-1.5 pl-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80">
                <span className="text-xs text-slate-700 dark:text-slate-300 truncate flex-1 font-mono select-all">
                  {getExamShareUrl(sharingExam)}
                </span>
                <button
                  type="button"
                  onClick={() => copyShareLink(getExamShareUrl(sharingExam))}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    shareCopied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-primary hover:bg-primary-dark text-white shadow-sm'
                  }`}
                >
                  {shareCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>কপি হয়েছে!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>কপি লিংক</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSharingExam(null)}
                className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Payment Modal for Premium Live Exams */}
      <ManualPaymentModal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setBlockedExam(null);
        }}
        selectedPlan={selectedPlan}
        user={user}
        blockedExam={blockedExam}
        onViewProfile={() => {
          setView('profile');
        }}
        onExamUnlock={(exam) => {
          setSelectedExam(exam);
          setView('exam');
          setBlockedExam(null);
        }}
      />
    </div>
  );
}
