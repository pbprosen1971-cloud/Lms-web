/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  BookOpen,
  Languages,
  Calculator,
  Cpu,
  GraduationCap,
  Briefcase,
  Search,
  ArrowRight,
  Clock,
  Calendar,
  Star,
  Flame,
  Trophy,
  Users,
  FileText,
  HelpCircle,
  Play,
  TrendingUp,
  Globe,
  Award,
  FlaskConical,
  Lock,
  Check,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  CreditCard,
  X,
  CheckCircle2,
  XCircle,
  RotateCcw,
  BookMarked,
  Layers,
  Share2,
  Copy,
  Filter,
  FileCheck,
  School,
  Landmark,
  Scale,
  Compass,
  Stethoscope,
} from 'lucide-react';
import { Exam, ExamResult, LeaderboardUser, MinistryQuestionBank, Question, Review, SubjectStats, UserProfile, UpcomingExamSettings, PaymentPlan } from '../types';
import { motion } from 'motion/react';
import { SUBJECTS, MOCK_REVIEWS, MOCK_LEADERBOARD, INITIAL_STATS, INITIAL_MINISTRY_BANKS } from '../data';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { subscribeToUpcomingExamSettings, KNOWN_PURGED_MINISTRY_IDS, compareLiveExams } from '../services/firestoreService';
import { formatSafeDisplay, formatBengaliDateTimeSafe, toBengaliDigits, isScheduledLiveTimeReached } from '../lib/dateUtils';
import { normalizeNumericExamId, matchesExamId } from '../lib/examIdUtils';
import heroExamPrepBg from '../assets/images/hero_exam_prep_1786609165056.jpg';
import DailyChallengeWidget from './DailyChallengeWidget';
import { PlexusHeroBackground } from './PlexusHeroBackground';
import ManualPaymentModal from './ManualPaymentModal';
import UpcomingExamCountdown from './UpcomingExamCountdown';
import ModernNoticeTicker from './ModernNoticeTicker';
import FaqSection from './FaqSection';
import { detectQuestionSubject } from '../lib/subjectClassifier';
import { MathRichText, shouldRenderMath } from '../lib/mathText';
import QuestionBankPdfModal from './QuestionBankPdfModal';
import {
  normalizeMinistryName,
  getMinistryComparisonKey,
  sortMinistryQuestionBanks,
} from '../services/questionBankService';
import { ExamGridSkeleton, Skeleton } from './SkeletonLoader';
import Leaderboard from './Leaderboard';
import OngoingCourseBannerCarousel from './OngoingCourseBannerCarousel';
import { getDoptorByName } from '../lib/doptorUtils';

const formatBanglaDateTime = (dateTimeStr: string) => {
  if (!dateTimeStr) return '';
  const date = new Date(dateTimeStr);
  if (isNaN(date.getTime())) return dateTimeStr;
  try {
    return date.toLocaleDateString('bn-BD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }) + ' ' + date.toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (e) {
    return date.toLocaleString();
  }
};

const PREMIUM_PLANS: PaymentPlan[] = [
  {
    id: '7_days',
    title: '৭ দিনের প্যাকেজ',
    duration: '৭ দিন মেয়াদ',
    durationDays: 7,
    price: 90,
    priceFormatted: '৳ ৯০',
    description: 'স্বল্পমেয়াদী রিভিশন ও দ্রুত প্রস্তুতির জন্য উপযুক্ত',
    badge: null,
    popular: false,
    features: [
      '৭ দিন সকল প্রিমিয়াম মডেল টেস্ট আনলক',
      'প্রতিটি প্রশ্নের বিস্তারিত সমাধান ও ব্যাখ্যা',
      'ইনস্ট্যান্ট মেরিট পজিশন ও রেজাল্ট শিট',
      'স্টাডি ম্যাটেরিয়াল আনলক'
    ]
  },
  {
    id: '30_days',
    title: '৩০ দিনের প্যাকেজ',
    duration: '৩০ দিন মেয়াদ',
    durationDays: 30,
    price: 339,
    priceFormatted: '৳ ৩৩৯',
    originalPrice: 360,
    originalPriceFormatted: '৳ ৩৬০',
    description: '১ মাসের নিবিড় প্রস্তুতি ও নিয়মিত কুইজ প্যাকেজ',
    badge: 'জনপ্রিয় (Popular)',
    popular: true,
    features: [
      '৩০ দিন সকল প্রিমিয়াম ও স্পেশাল পরীক্ষা আনলক',
      'বিষয়ভিত্তিক দুর্বলতা বিশ্লেষণ ও ট্র্যাকিং',
      'ভেরিফাইড পরীক্ষা সার্টিফিকেট',
      'লাইভ কুইজ ও পার্সোনাল ড্যাশবোর্ড',
      'স্টাডি ম্যাটেরিয়াল আনলক'
    ]
  },
  {
    id: '6_months',
    title: '৬ মাসের প্যাকেজ',
    duration: '৬ মাস মেয়াদ',
    durationDays: 180,
    price: 1900,
    priceFormatted: '৳ ১৯০০',
    originalPrice: 2040,
    originalPriceFormatted: '৳ ২০৪০',
    description: '৬ মাসের সম্পূর্ণ নিবিড় প্রস্তুতি ও সকল পরীক্ষার আনলিমিটেড অ্যাক্সেস',
    badge: 'সেরা ডিল (Best Value)',
    popular: false,
    features: [
      '৬ মাস সকল প্রিমিয়াম ও স্পেশাল মডেল টেস্ট আনলক',
      'প্রতিটি প্রশ্নের বিস্তারিত সমাধান ও ব্যাখ্যা',
      'বিষয়ভিত্তিক দুর্বলতা বিশ্লেষণ ও ট্র্যাকিং',
      'বিসিএস ও ব্যাংক স্পেশাল এক্সক্লুসিভ গাইড',
      'স্টাডি ম্যাটেরিয়াল আনলক'
    ]
  }
];

interface HomeViewProps {
  exams: Exam[];
  setView: (view: string, customSlug?: string) => void;
  setSelectedExam: (exam: Exam) => void;
  user: UserProfile | null;
  onUpdateUser?: (updated: UserProfile) => void;
  ministryBanks?: MinistryQuestionBank[];
  upcomingExamSettings?: UpcomingExamSettings | null;
  isLoadingExams?: boolean;
  results?: ExamResult[];
  setSelectedResult?: (result: ExamResult) => void;
}

export default function HomeView({
  exams,
  setView,
  setSelectedExam,
  user,
  onUpdateUser,
  ministryBanks = [],
  upcomingExamSettings: propUpcomingSettings,
  isLoadingExams = false,
  results = [],
  setSelectedResult,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);

  // Firestore upcoming exam settings real-time state with fallback
  const [localUpcomingSettings, setLocalUpcomingSettings] = useState<UpcomingExamSettings | null>(propUpcomingSettings || null);

  // Sync prop changes or subscribe if prop is not passed
  useEffect(() => {
    if (propUpcomingSettings !== undefined) {
      setLocalUpcomingSettings(propUpcomingSettings);
    }
  }, [propUpcomingSettings]);

  useEffect(() => {
    // If not passed from parent, listen directly
    if (propUpcomingSettings !== undefined) return;
    const unsubscribe = subscribeToUpcomingExamSettings((settings) => {
      setLocalUpcomingSettings(settings);
    });
    return () => unsubscribe();
  }, [propUpcomingSettings]);

  const activeUpcomingSetting = propUpcomingSettings || localUpcomingSettings;

  // Filter out upcoming settings if the exam has already been transitioned to live or archive, or if startTime has passed
  const validUpcomingSetting = useMemo(() => {
    if (!activeUpcomingSetting || !activeUpcomingSetting.title || activeUpcomingSetting.isPublished === false) {
      return null;
    }
    const sExamId = activeUpcomingSetting.examId;
    if (sExamId) {
      const matchExam = exams.find(e => e.id === sExamId);
      if (matchExam && (matchExam.status === 'live' || matchExam.status === 'archive' || matchExam.status === 'archived')) {
        if (!activeUpcomingSetting.items || activeUpcomingSetting.items.length <= 1) {
          return null;
        }
      }
    }
    const rawStart = activeUpcomingSetting.startTime;
    if (rawStart && rawStart.trim() && isScheduledLiveTimeReached(rawStart)) {
      if (!activeUpcomingSetting.items || activeUpcomingSetting.items.length <= 1) {
        return null;
      }
    }
    return activeUpcomingSetting;
  }, [activeUpcomingSetting, exams]);

  // Ministry Question Bank Practice Modal State
  const [activeMinistryBank, setActiveMinistryBank] = useState<MinistryQuestionBank | null>(null);
  const [mbPracticeTab, setMbPracticeTab] = useState<'qa' | 'interactive'>('qa');
  const [mbUserAnswers, setMbUserAnswers] = useState<Record<string, number>>({});
  const [selectedMinistryFilter, setSelectedMinistryFilter] = useState<string>('ALL');
  const [ministrySearchQuery, setMinistrySearchQuery] = useState<string>('');

  // Question Bank PDF Download Modal State
  const [pdfBankToDownload, setPdfBankToDownload] = useState<MinistryQuestionBank | null>(null);

  const publishedMinistryBanks = useMemo(() => {
    const raw = Array.isArray(ministryBanks) ? ministryBanks : INITIAL_MINISTRY_BANKS;
    const list = raw.filter(b => b.isPublished !== false && !KNOWN_PURGED_MINISTRY_IDS.includes(b.id));
    return sortMinistryQuestionBanks(list);
  }, [ministryBanks]);

  const existingMinistryFilters = useMemo(() => {
    const map = new Map<string, string>();
    publishedMinistryBanks.forEach(b => {
      const clean = normalizeMinistryName(b.ministryName);
      const key = getMinistryComparisonKey(clean);
      if (clean && key && !map.has(key)) {
        map.set(key, clean);
      }
    });
    return Array.from(map.values());
  }, [publishedMinistryBanks]);

  const filteredMinistryBanks = useMemo(() => {
    let list = publishedMinistryBanks;
    if (selectedMinistryFilter !== 'ALL') {
      const filterKey = getMinistryComparisonKey(selectedMinistryFilter);
      list = list.filter(b => getMinistryComparisonKey(b.ministryName) === filterKey);
    }
    if (ministrySearchQuery.trim()) {
      const q = ministrySearchQuery.trim().toLowerCase();
      list = list.filter(b =>
        (b.title && b.title.toLowerCase().includes(q)) ||
        (b.ministryName && b.ministryName.toLowerCase().includes(q)) ||
        (b.examHeldDate && b.examHeldDate.toLowerCase().includes(q))
      );
    }
    return sortMinistryQuestionBanks(list);
  }, [publishedMinistryBanks, selectedMinistryFilter, ministrySearchQuery]);

  const handleStartMinistryExam = (bank: MinistryQuestionBank) => {
    const convertedExam: Exam = {
      id: `exam-${bank.id}`,
      title: `${bank.ministryName}: ${bank.title}`,
      subject: bank.ministryName,
      durationMinutes: bank.durationMinutes || 10,
      totalQuestions: bank.questions.length,
      totalMarks: bank.questions.length,
      dateCreated: bank.dateCreated || new Date().toLocaleDateString('bn-BD'),
      status: 'live',
      isPremium: bank.isPremium,
      questions: bank.questions.map(q => ({
        id: q.id,
        text: q.text,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        subject: q.subject || bank.ministryName,
      })),
    };

    if (bank.isPremium && (!user || !user.isPremium)) {
      if (!user) {
        setView('login');
      } else {
        setBlockedExam(convertedExam);
        setShowPaymentModal(true);
      }
      return;
    }

    if (!user) {
      setView('login');
      return;
    }

    setSelectedExam(convertedExam);
    setView('exam');
  };

  // Manual Mobile Banking billing states
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan>(PREMIUM_PLANS[1]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [blockedExam, setBlockedExam] = useState<Exam | null>(null);

  // Live Exam Share state
  const [sharingExam, setSharingExam] = useState<Exam | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [highlightedExamId, setHighlightedExamId] = useState<string | null>(null);

  const getExamShareUrl = (exam: Exam): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const numericId = normalizeNumericExamId(exam.id) || exam.id;
    return `${origin}/?examId=${encodeURIComponent(numericId)}#live-exam-${encodeURIComponent(numericId)}`;
  };

  const handleShareLiveExam = async (exam: Exam, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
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
        // If user aborted/cancelled native share sheet, do not fallback to modal
        if (err?.name === 'AbortError') return;
      }
    }
    // Fallback or full share options modal
    setSharingExam(exam);
    setShareCopied(false);
  };

  // Ministry Bank Share state
  const [sharingMinistryBank, setSharingMinistryBank] = useState<MinistryQuestionBank | null>(null);

  const getBankShareUrl = (bank: MinistryQuestionBank): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/#ministry-banks-section`;
  };

  const handleShareMinistryBank = async (bank: MinistryQuestionBank, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    const shareUrl = getBankShareUrl(bank);
    const shareTitle = `${bank.title} - ${bank.ministryName} প্রশ্ন ব্যাংক | মেধা জব প্রিপারেশন`;
    const shareText = `মেধা পোর্টালে ${bank.ministryName}-এর "${bank.title}" প্রশ্ন ব্যাংকটি পরীক্ষা ও অনুশীলনের জন্য দেখুন:\n${shareUrl}`;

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
    setSharingMinistryBank(bank);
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

  // Practice modal state
  const [practiceSubject, setPracticeSubject] = useState<string | null>(null);
  const [practiceSearch, setPracticeSearch] = useState('');
  const [practiceTab, setPracticeTab] = useState<'qa' | 'interactive'>('qa');
  const [interactiveAnswers, setInteractiveAnswers] = useState<Record<string, number>>({});
  const [selectedExamCount, setSelectedExamCount] = useState<number>(10);

  // Helper to determine if a question matches a subject or department category
  const isQuestionMatchForSubject = (q: Question, subjectName: string, exam?: Exam): boolean => {
    let qSub = (q.subject || '').trim();

    // If question subject is empty or generic, infer it
    if (!qSub || qSub === 'BCS' || qSub === 'Model Test' || qSub === 'বিসিএস') {
      if (exam && exam.subject && !['BCS', 'Bank', '11th - 20th Grade Job', 'NTRCA - নিবন্ধন', 'Primary', 'Nurse 10th Grade (BPSC)', 'Nurse 9th & 10th Grade'].includes(exam.subject)) {
        qSub = exam.subject;
      } else {
        qSub = detectQuestionSubject(q.text, q.options, q.explanation);
      }
    }

    // Exact match
    if (qSub === subjectName) return true;

    // GK specialization
    if (subjectName === 'বাংলাদেশ বিষয়াবলি -GK') {
      if (qSub === 'বাংলাদেশ বিষয়াবলি -GK' || qSub === 'বাংলাদেশ বিষয়াবলী' || qSub === 'বাংলাদেশ বিষয়াবলি') return true;
      if (qSub === 'GK' || qSub === 'সাধারণ জ্ঞান') {
        const isWorld = q.text && (q.text.includes('জাতিসংঘ') || q.text.includes('মহাসাগর') || q.text.includes('নোবেল') || q.text.includes('বিশ্ব'));
        return !isWorld;
      }
    }

    if (subjectName === 'আন্তর্জাতিক বিষয়াবলি-GK') {
      if (qSub === 'আন্তর্জাতিক বিষয়াবলি-GK' || qSub === 'আন্তর্জাতিক সাধারন জ্ঞান' || qSub === 'আন্তর্জাতিক সাধারণ জ্ঞান' || qSub === 'আন্তর্জাতিক বিষয়াবলি' || qSub === 'আন্তর্জাতিক বিষয়াবলী' || qSub === 'আন্তর্জাতিক') return true;
      if (qSub === 'GK' || qSub === 'সাধারণ জ্ঞান') {
        const isWorld = q.text && (q.text.includes('জাতিসংঘ') || q.text.includes('মহাসাগর') || q.text.includes('নোবেল') || q.text.includes('বিশ্ব'));
        return !!isWorld;
      }
    }

    if (subjectName === 'বাংলা ব্যাকরণ') {
      return qSub === 'বাংলা ব্যাকরণ' || qSub.includes('ব্যাকরণ');
    }

    if (subjectName === 'বাংলা সাহিত্য') {
      return qSub === 'বাংলা সাহিত্য' || qSub === 'বাংলা' || qSub === 'বাংলা ভাষা ও সাহিত্য';
    }

    if (subjectName === 'ইংরেজি') {
      return qSub === 'ইংরেজি' || qSub.toLowerCase() === 'english';
    }

    if (subjectName === 'গণিত') {
      return qSub === 'গণিত' || qSub.toLowerCase() === 'math' || qSub.toLowerCase() === 'mathematics';
    }

    if (subjectName === 'ICT') {
      return qSub === 'ICT' || qSub.toLowerCase() === 'ict' || qSub.includes('কম্পিউটার') || qSub.includes('তথ্যপ্রযুক্তি');
    }

    if (subjectName === 'বিজ্ঞান') {
      return qSub === 'বিজ্ঞান' || qSub.toLowerCase() === 'science' || qSub.includes('সাধারণ বিজ্ঞান');
    }

    if (subjectName === 'নৈতিকতা মূল্যবোধ ও সুশাসন') {
      return qSub.includes('নৈতিকতা') || qSub.includes('সুশাসন');
    }

    if (subjectName === 'ভূগোল') {
      return qSub.includes('ভূগোল');
    }

    // Doptor categories:
    // CRITICAL for Primary: Only match if explicitly for Primary department category
    if (subjectName === 'Primary') {
      return qSub === 'Primary' || qSub === 'প্রাথমিক সহকারী শিক্ষক' || (exam ? (exam.subject === 'Primary' || exam.subject === 'প্রাথমিক সহকারী শিক্ষক') : false);
    }

    if (subjectName === 'BCS') {
      return qSub === 'BCS' || (exam ? (exam.subject === 'BCS' || exam.title.toUpperCase().includes('BCS') || exam.title.includes('বিসিএস')) : false);
    }

    if (subjectName === 'Bank') {
      return qSub === 'Bank' || (exam ? (exam.subject === 'Bank' || exam.title.toLowerCase().includes('bank') || exam.title.includes('ব্যাংক')) : false);
    }

    if (subjectName === '11th - 20th Grade Job') {
      const isNurse = exam ? (exam.subject === 'Nurse 10th Grade (BPSC)' || exam.subject === 'Nurse 9th & 10th Grade' || exam.subject.toLowerCase().includes('nurse') || exam.subject.toLowerCase().includes('nursing') || exam.subject.includes('নার্স') || exam.title.toLowerCase().includes('nurse') || exam.title.toLowerCase().includes('nursing') || exam.title.includes('নার্স')) : false;
      if (isNurse) return false;
      return qSub === '11th - 20th Grade Job' || (exam ? (exam.subject === '11th - 20th Grade Job' || exam.title.toLowerCase().includes('11th') || exam.title.includes('গ্রেড')) : false);
    }

    if (subjectName === 'Nurse 10th Grade (BPSC)') {
      return qSub === 'Nurse 10th Grade (BPSC)' || qSub === 'Nurse 9th & 10th Grade' || qSub.toLowerCase().includes('nurse') || qSub.toLowerCase().includes('nursing') || qSub.includes('নার্স') || (exam ? (exam.subject === 'Nurse 10th Grade (BPSC)' || exam.subject === 'Nurse 9th & 10th Grade' || exam.subject.toLowerCase().includes('nurse') || exam.subject.toLowerCase().includes('nursing') || exam.subject.includes('নার্স') || exam.title.toLowerCase().includes('nurse') || exam.title.toLowerCase().includes('nursing') || exam.title.includes('নার্স') || exam.title.includes('মিডওয়াইফ') || exam.title.includes('মিডওয়াইফ')) : false);
    }

    if (subjectName === 'NTRCA - নিবন্ধন') {
      return qSub === 'NTRCA - নিবন্ধন' || (exam ? (exam.subject === 'NTRCA - নিবন্ধন' || exam.title.toLowerCase().includes('ntrca') || exam.title.includes('নিবন্ধন')) : false);
    }

    return false;
  };

  // Get practice questions for a specific subject or department category
  const getQuestionsForSubject = (subjectName: string): { question: Question; examTitle: string }[] => {
    const result: { question: Question; examTitle: string }[] = [];

    exams.forEach(exam => {
      // Exclude upcoming exams only if they are draft/unpublished
      if (exam.status === 'upcoming' && exam.isPublished === false) return;

      if (exam.questions && exam.questions.length > 0) {
        exam.questions.forEach(q => {
          if (isQuestionMatchForSubject(q, subjectName, exam)) {
            if (!result.some(it => (it.question.id && it.question.id === q.id) || it.question.text === q.text)) {
              result.push({
                question: q,
                examTitle: exam.title
              });
            }
          }
        });
      }
    });

    return result;
  };

  const handleStartCustomExam = (count?: number) => {
    if (!practiceSubject) return;
    const allItems = getQuestionsForSubject(practiceSubject);
    const allQuestions = allItems.map(item => item.question);
    if (allQuestions.length === 0) {
      return;
    }

    const questionCount = count || selectedExamCount || 10;
    const shuffled = [...allQuestions].sort(() => 0.5 - Math.random());
    const selectedQuestions = shuffled.slice(0, Math.min(questionCount, shuffled.length));
    const durationMinutes = Math.max(5, Math.ceil(selectedQuestions.length * 1));

    const customExam: Exam = {
      id: `custom-practice-${Date.now()}`,
      title: `${practiceSubject} - বিষয়ভিত্তিক মডেল টেস্ট (${selectedQuestions.length}টি প্রশ্ন)`,
      description: `${practiceSubject} বিষয়ের সংগৃহীত প্রশ্ন ব্যাংক থেকে নির্বাচিত ${selectedQuestions.length} টি প্রশ্নের বিশেষ মডেল টেস্ট।`,
      subject: practiceSubject,
      durationMinutes: durationMinutes,
      totalQuestions: selectedQuestions.length,
      totalMarks: selectedQuestions.length,
      status: 'live',
      dateCreated: new Date().toISOString(),
      isPremium: false,
      questions: selectedQuestions,
    };

    setPracticeSubject(null);
    setSelectedExam(customExam);
    if (!user) {
      setView('login');
    } else {
      setView('exam');
    }
  };

  // Dynamic Subjects calculation based on exams and question bank
  const dynamicSubjects = useMemo(() => {
    const DEFAULT_SUBJECT_CONFIGS: Record<string, { iconName: string; colorClass: string }> = {
      'বাংলা সাহিত্য': { iconName: 'BookOpen', colorClass: 'from-emerald-500/10 to-emerald-500/20 text-emerald-600 dark:text-emerald-400' },
      'ইংরেজি': { iconName: 'Languages', colorClass: 'from-blue-500/10 to-blue-500/20 text-blue-600 dark:text-blue-400' },
      'গণিত': { iconName: 'Calculator', colorClass: 'from-amber-500/10 to-amber-500/20 text-amber-600 dark:text-amber-400' },
      'বাংলাদেশ বিষয়াবলি -GK': { iconName: 'Landmark', colorClass: 'from-rose-500/10 to-rose-500/20 text-rose-600 dark:text-rose-400' },
      'আন্তর্জাতিক বিষয়াবলি-GK': { iconName: 'Globe', colorClass: 'from-purple-500/10 to-purple-500/20 text-purple-600 dark:text-purple-400' },
      'ICT': { iconName: 'Cpu', colorClass: 'from-cyan-500/10 to-cyan-500/20 text-cyan-600 dark:text-cyan-400' },
      'বিজ্ঞান': { iconName: 'FlaskConical', colorClass: 'from-teal-500/10 to-teal-500/20 text-teal-600 dark:text-teal-400' },
      'বাংলা ব্যাকরণ': { iconName: 'BookMarked', colorClass: 'from-emerald-600/10 to-emerald-600/20 text-emerald-700 dark:text-emerald-300' },
      'নৈতিকতা মূল্যবোধ ও সুশাসন': { iconName: 'Scale', colorClass: 'from-violet-500/10 to-violet-500/20 text-violet-600 dark:text-violet-400' },
      'ভূগোল': { iconName: 'Compass', colorClass: 'from-lime-500/10 to-lime-500/20 text-lime-600 dark:text-lime-400' },
      'BCS': { iconName: 'GraduationCap', colorClass: 'from-rose-500/10 to-rose-500/20 text-rose-600 dark:text-rose-400' },
      'Bank': { iconName: 'Briefcase', colorClass: 'from-indigo-500/10 to-indigo-500/20 text-indigo-600 dark:text-indigo-400' },
      '11th - 20th Grade Job': { iconName: 'Award', colorClass: 'from-orange-500/10 to-orange-500/20 text-orange-600 dark:text-orange-400' },
      'NTRCA - নিবন্ধন': { iconName: 'FileCheck', colorClass: 'from-sky-500/10 to-sky-500/20 text-sky-600 dark:text-sky-400' },
      'Primary': { iconName: 'School', colorClass: 'from-teal-500/10 to-teal-500/20 text-teal-600 dark:text-teal-400' },
      'Nurse 10th Grade (BPSC)': { iconName: 'Stethoscope', colorClass: 'from-pink-500/10 to-pink-500/20 text-pink-600 dark:text-pink-400' },
    };

    const ALL_KNOWN_SUBJECTS = [
      'বাংলা সাহিত্য',
      'বাংলা ব্যাকরণ',
      'ইংরেজি',
      'গণিত',
      'বাংলাদেশ বিষয়াবলি -GK',
      'আন্তর্জাতিক বিষয়াবলি-GK',
      'ICT',
      'বিজ্ঞান',
      'নৈতিকতা মূল্যবোধ ও সুশাসন',
      'ভূগোল',
      'BCS',
      'Bank',
      '11th - 20th Grade Job',
      'NTRCA - নিবন্ধন',
      'Primary',
      'Nurse 10th Grade (BPSC)'
    ];
    const examSubjects = exams.map(e => {
      const raw = e.subject?.trim();
      if (!raw) return '';
      if (raw === 'Nurse 9th & 10th Grade') {
        return 'Nurse 10th Grade (BPSC)';
      }
      if (raw === 'বাংলা' || raw === 'বাংলা ভাষা ও সাহিত্য') {
        return 'বাংলা সাহিত্য';
      }
      if (raw === 'আন্তর্জাতিক সাধারন জ্ঞান' || raw === 'আন্তর্জাতিক সাধারণ জ্ঞান') {
        return 'আন্তর্জাতিক বিষয়াবলি-GK';
      }
      if (raw === 'GK' || raw === 'সাধারণ জ্ঞান') {
        return (raw.includes('আন্তর্জাতিক') || e.title?.includes('বিশ্ব') || e.title?.includes('আন্তর্জাতিক'))
          ? 'আন্তর্জাতিক বিষয়াবলি-GK'
          : 'বাংলাদেশ বিষয়াবলি -GK';
      }
      return raw;
    }).filter(Boolean);
    const uniqueSubjects = Array.from(new Set([...ALL_KNOWN_SUBJECTS, ...examSubjects]))
      .filter(sub => sub !== 'GK' && sub !== 'সাধারণ জ্ঞান');

    const DOPTOR_LIST = ['BCS', 'Bank', '11th - 20th Grade Job', 'NTRCA - নিবন্ধন', 'Primary', 'Nurse 10th Grade (BPSC)'];

    return uniqueSubjects.map(subName => {
      const isDoptor = DOPTOR_LIST.includes(subName);

      // Matching exams for this subject / doptor category
      const matchingExams = exams.filter(e => {
        if (e.status === 'upcoming' && e.isPublished === false) return false;

        if (isDoptor) {
          const examSub = (e.subject || '').trim();
          const examTitle = (e.title || '').trim();

          // CRITICAL: Primary must strictly match Primary department exams only.
          // Do NOT match unrelated exams (like math or general prep) just because title mentions 'প্রাথমিক'
          if (subName === 'Primary') {
            return examSub === 'Primary' || examSub === 'প্রাথমিক সহকারী শিক্ষক' || (examSub === 'প্রাথমিক' && !examTitle.includes('গণিত') && !examTitle.includes('বাংলা'));
          }
          if (subName === 'BCS') {
            return examSub.toUpperCase().includes('BCS') || examTitle.toUpperCase().includes('BCS') || examSub.includes('বিসিএস') || examTitle.includes('বিসিএস');
          }
          if (subName === 'Bank') {
            return examSub.toLowerCase().includes('bank') || examTitle.toLowerCase().includes('bank') || examSub.includes('ব্যাংক') || examTitle.includes('ব্যাংক');
          }
          if (subName === '11th - 20th Grade Job') {
            const isNurse = examSub.toLowerCase().includes('nurse') || examSub.toLowerCase().includes('nursing') || examSub.includes('নার্স') || examSub.includes('মিডওয়াইফ') || examSub.includes('মিডওয়াইফ') || examTitle.toLowerCase().includes('nurse') || examTitle.toLowerCase().includes('nursing') || examTitle.includes('নার্স') || examTitle.includes('মিডওয়াইফ') || examTitle.includes('মিডওয়াইফ');
            if (isNurse) return false;
            return examSub.toLowerCase().includes('11th') || examSub.toLowerCase().includes('grade') || examSub.includes('গ্রেড') || examTitle.toLowerCase().includes('11th') || examTitle.includes('গ্রেড');
          }
          if (subName === 'Nurse 10th Grade (BPSC)') {
            return examSub === 'Nurse 10th Grade (BPSC)' || examSub === 'Nurse 9th & 10th Grade' || examSub.toLowerCase().includes('nurse') || examSub.toLowerCase().includes('nursing') || examSub.includes('নার্স') || examSub.includes('মিডওয়াইফ') || examSub.includes('মিডওয়াইফ') || examTitle.toLowerCase().includes('nurse') || examTitle.toLowerCase().includes('nursing') || examTitle.includes('নার্স') || examTitle.includes('মিডওয়াইফ') || examTitle.includes('মিডওয়াইফ');
          }
          if (subName === 'NTRCA - নিবন্ধন') {
            return examSub.toLowerCase().includes('ntrca') || examSub.includes('নিবন্ধন') || examTitle.toLowerCase().includes('ntrca') || examTitle.includes('নিবন্ধন');
          }
          return examSub === subName;
        }

        // Subject Category: Exam matches if dedicated to this subject OR has questions for this subject
        if (
          e.subject === subName ||
          (subName === 'বাংলা সাহিত্য' && (e.subject === 'বাংলা' || e.subject === 'বাংলা ভাষা ও সাহিত্য')) ||
          (subName === 'আন্তর্জাতিক বিষয়াবলি-GK' && (e.subject === 'আন্তর্জাতিক সাধারন জ্ঞান' || e.subject === 'আন্তর্জাতিক সাধারণ জ্ঞান'))
        ) return true;
        if (e.questions && e.questions.some(q => isQuestionMatchForSubject(q, subName, e))) return true;
        return false;
      });

      const questionsForSub = getQuestionsForSubject(subName);
      const realQuestionsCount = questionsForSub.length;

      const config = DEFAULT_SUBJECT_CONFIGS[subName] || {
        iconName: 'BookOpen',
        colorClass: 'from-emerald-500/10 to-emerald-500/20 text-emerald-600 dark:text-emerald-400'
      };

      return {
        subject: subName,
        examsCount: matchingExams.length,
        questionsCount: realQuestionsCount,
        iconName: config.iconName,
        colorClass: config.colorClass,
      };
    });
  }, [exams]);

  const DOPTOR_LIST = ['BCS', 'Bank', '11th - 20th Grade Job', 'NTRCA - নিবন্ধন', 'Primary', 'Nurse 10th Grade (BPSC)'];

  const subjectCategories = useMemo(() => {
    return dynamicSubjects.filter(s => !DOPTOR_LIST.includes(s.subject));
  }, [dynamicSubjects]);

  const doptorCategories = useMemo(() => {
    return dynamicSubjects.filter(s => DOPTOR_LIST.includes(s.subject));
  }, [dynamicSubjects]);

  const activePracticeQuestions = useMemo(() => {
    if (!practiceSubject) return [];
    let list = getQuestionsForSubject(practiceSubject);

    if (practiceSearch.trim()) {
      const term = practiceSearch.toLowerCase();
      list = list.filter(item => 
        item.question.text.toLowerCase().includes(term) ||
        item.question.options.some(opt => opt.toLowerCase().includes(term)) ||
        (item.question.explanation && item.question.explanation.toLowerCase().includes(term))
      );
    }
    return list;
  }, [exams, practiceSubject, practiceSearch]);

  const getGreetingText = () => {
    const hour = new Date().getHours();
    let timeGreeting = '';
    if (hour >= 5 && hour < 12) {
      timeGreeting = 'শুভ সকাল';
    } else if (hour >= 12 && hour < 17) {
      timeGreeting = 'শুভ দুপুর';
    } else if (hour >= 17 && hour < 20) {
      timeGreeting = 'শুভ সন্ধ্যা';
    } else {
      timeGreeting = 'শুভ রাত্রি';
    }

    if (user) {
      return `${timeGreeting}, ${user.name}`;
    }
    return `${timeGreeting}, সুধী`;
  };

  // Helper to render subject-specific icons safely
  const getSubjectIcon = (iconName: string) => {
    switch (iconName) {
      case 'BookOpen':
        return <BookOpen className="h-6 w-6" />;
      case 'Languages':
        return <Languages className="h-6 w-6" />;
      case 'Calculator':
        return <Calculator className="h-6 w-6" />;
      case 'Cpu':
        return <Cpu className="h-6 w-6" />;
      case 'GraduationCap':
        return <GraduationCap className="h-6 w-6" />;
      case 'Briefcase':
        return <Briefcase className="h-6 w-6" />;
      case 'Globe':
        return <Globe className="h-6 w-6" />;
      case 'FlaskConical':
        return <FlaskConical className="h-6 w-6" />;
      case 'Award':
        return <Award className="h-6 w-6" />;
      case 'FileCheck':
        return <FileCheck className="h-6 w-6" />;
      case 'School':
        return <School className="h-6 w-6" />;
      case 'Stethoscope':
        return <Stethoscope className="h-6 w-6" />;
      case 'Landmark':
        return <Landmark className="h-6 w-6" />;
      case 'Scale':
        return <Scale className="h-6 w-6" />;
      case 'Compass':
        return <Compass className="h-6 w-6" />;
      case 'BookMarked':
        return <BookMarked className="h-6 w-6" />;
      default:
        return <BookOpen className="h-6 w-6" />;
    }
  };

  // Dynamic category options for featured exams filter
  const featuredCategoryOptions = useMemo(() => {
    const base = [
      { id: 'ALL', label: 'সবগুলো' },
      { id: 'BCS', label: 'BCS' },
      { id: 'Bank', label: 'Bank' },
      { id: '11th - 20th Grade Job', label: '11th - 20th Grade' },
      { id: 'NTRCA - নিবন্ধন', label: 'NTRCA - নিবন্ধন' },
      { id: 'Primary', label: 'Primary' },
      { id: 'Nurse 10th Grade (BPSC)', label: 'Nurse 10th Grade (BPSC)' },
      { id: 'বাংলা সাহিত্য', label: 'বাংলা সাহিত্য' },
      { id: 'ইংরেজি', label: 'ইংরেজি' },
      { id: 'গণিত', label: 'গণিত' },
      { id: 'বাংলাদেশ বিষয়াবলি -GK', label: 'বাংলাদেশ বিষয়াবলি -GK' },
      { id: 'আন্তর্জাতিক বিষয়াবলি-GK', label: 'আন্তর্জাতিক বিষয়াবলি-GK' },
      { id: 'ICT', label: 'ICT' },
      { id: 'বিজ্ঞান', label: 'বিজ্ঞান' },
      { id: 'বাংলা ব্যাকরণ', label: 'বাংলা ব্যাকরণ' },
      { id: 'নৈতিকতা মূল্যবোধ ও সুশাসন', label: 'নৈতিকতা মূল্যবোধ ও সুশাসন' },
      { id: 'ভূগোল', label: 'ভূগোল' },
    ];
    const registered = new Set(base.map(b => b.id.toLowerCase()));
    exams.forEach(e => {
      if (e.subject && e.subject.trim()) {
        const rawSubject = e.subject.trim();
        const mappedSubject =
          (rawSubject === 'GK' || rawSubject === 'সাধারণ জ্ঞান')
            ? 'বাংলাদেশ বিষয়াবলি -GK'
            : (rawSubject === 'বাংলা' || rawSubject === 'বাংলা ভাষা ও সাহিত্য')
              ? 'বাংলা সাহিত্য'
              : (rawSubject === 'আন্তর্জাতিক সাধারন জ্ঞান' || rawSubject === 'আন্তর্জাতিক সাধারণ জ্ঞান')
                ? 'আন্তর্জাতিক বিষয়াবলি-GK'
                : rawSubject;
        const lower = mappedSubject.toLowerCase();
        if (!registered.has(lower)) {
          registered.add(lower);
          base.push({ id: mappedSubject, label: mappedSubject });
        }
      }
    });
    return base;
  }, [exams]);

  // Filter exams based on search query and subject card selection
  const filteredExams = useMemo(() => {
    return exams.filter((exam) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        (exam.title && exam.title.toLowerCase().includes(q)) ||
        (exam.subject && exam.subject.toLowerCase().includes(q)) ||
        (exam.description && exam.description.toLowerCase().includes(q));

      if (!selectedSubject || selectedSubject === 'ALL' || selectedSubject === 'সবগুলো') {
        return matchesSearch;
      }

      const sub = selectedSubject.toLowerCase();
      const examSub = (exam.subject || '').toLowerCase();
      const examTitle = (exam.title || '').toLowerCase();

      let matchesSubject = examSub === sub;

      if (!matchesSubject) {
        if (sub === 'bcs') {
          matchesSubject = examSub.includes('bcs') || examSub.includes('বিসিএস') || examTitle.includes('bcs') || examTitle.includes('বিসিএস');
        } else if (sub === 'bank') {
          matchesSubject = examSub.includes('bank') || examSub.includes('ব্যাংক') || examTitle.includes('bank') || examTitle.includes('ব্যাংক');
        } else if (sub === 'বাংলাদেশ বিষয়াবলি -gk' || sub.includes('বাংলাদেশ')) {
          matchesSubject = examSub.includes('বাংলাদেশ') || examTitle.includes('বাংলাদেশ');
        } else if (sub === 'আন্তর্জাতিক বিষয়াবলি-gk' || sub === 'আন্তর্জাতিক সাধারন জ্ঞান' || sub.includes('আন্তর্জাতিক')) {
          matchesSubject = examSub.includes('আন্তর্জাতিক') || examTitle.includes('আন্তর্জাতিক');
        } else if (sub === 'বাংলা ব্যাকরণ' || sub.includes('ব্যাকরণ')) {
          matchesSubject = examSub.includes('ব্যাকরণ') || examTitle.includes('ব্যাকরণ');
        } else if (sub === 'নৈতিকতা মূল্যবোধ ও সুশাসন' || sub.includes('নৈতিকতা')) {
          matchesSubject = examSub.includes('নৈতিকতা') || examSub.includes('সুশাসন') || examTitle.includes('নৈতিকতা') || examTitle.includes('সুশাসন');
        } else if (sub === 'ভূগোল') {
          matchesSubject = examSub.includes('ভূগোল') || examTitle.includes('ভূগোল');
        } else if (sub === 'ict' || sub === 'তথ্য ও যোগাযোগ প্রযুক্তি') {
          matchesSubject = examSub.includes('ict') || examSub.includes('কম্পিউটার') || examSub.includes('তথ্য') || examTitle.includes('ict');
        } else if (sub.includes('grade') || sub.includes('গ্রেড')) {
          matchesSubject = examSub.includes('grade') || examSub.includes('গ্রেড') || examTitle.includes('grade') || examTitle.includes('গ্রেড');
        } else if (sub === 'বাংলা সাহিত্য' || sub === 'বাংলা') {
          matchesSubject =
            examSub === 'বাংলা' ||
            examSub.includes('বাংলা সাহিত্য') ||
            examTitle.includes('বাংলা সাহিত্য') ||
            (examTitle.includes('বাংলা') && !examTitle.includes('বাংলাদেশ') && !examTitle.includes('ব্যাকরণ'));
        } else if (sub === 'ইংরেজি' || sub === 'গণিত' || sub === 'বিজ্ঞান') {
          matchesSubject = examSub.includes(sub) || examTitle.includes(sub);
        } else {
          matchesSubject = examSub.includes(sub) || examTitle.includes(sub);
        }
      }

      return matchesSearch && matchesSubject;
    });
  }, [exams, searchQuery, selectedSubject]);

  const liveExams = useMemo(() => {
    const now = Date.now();
    const list = filteredExams.filter((exam) => {
      if (exam.status === 'archive' || exam.status === 'archived') return false;

      // Check if this upcoming exam's scheduled time has arrived -> auto-transition to live
      // CRITICAL: Must have an explicit scheduled timestamp with hours:minutes set by admin
      if (exam.status === 'upcoming') {
        const hasReachedSchedule = isScheduledLiveTimeReached(
          exam.startTime, 
          (exam as any).examDateTime
        );
        if (hasReachedSchedule) {
          // Check if it also passed archive time
          const archStr = exam.archiveDateTime || exam.archiveTime || (exam as any).archiveDate;
          if (archStr && archStr.trim()) {
            const archDate = new Date(archStr);
            if (!isNaN(archDate.getTime()) && now >= archDate.getTime()) {
              return false;
            }
          }
          return true; // Scheduled time reached, allowed in Live section
        }
        return false;
      }

      const archStr = exam.archiveDateTime || exam.archiveTime || (exam as any).archiveDate;
      if (archStr && archStr.trim()) {
        const archDate = new Date(archStr);
        if (!isNaN(archDate.getTime()) && now >= archDate.getTime()) {
          return false;
        }
      }
      return exam.status === 'live';
    });

    // Intelligent sorting: Latest published live exam first at #1 position
    return [...list].sort(compareLiveExams);
  }, [filteredExams]);

  const archiveExams = useMemo(() => {
    const now = Date.now();
    return filteredExams.filter((exam) => {
      if (exam.status === 'archive' || exam.status === 'archived') return true;

      if (exam.status === 'upcoming') {
        const hasReachedSchedule = isScheduledLiveTimeReached(
          exam.startTime, 
          (exam as any).examDateTime
        );
        if (!hasReachedSchedule) return false;
      }

      const archStr = exam.archiveDateTime || exam.archiveTime || (exam as any).archiveDate;
      if (archStr && archStr.trim()) {
        const archDate = new Date(archStr);
        if (!isNaN(archDate.getTime()) && now >= archDate.getTime()) {
          return true;
        }
      }
      return false;
    });
  }, [filteredExams]);

  const upcomingExams = useMemo(() => {
    return exams.filter((exam) => {
      if (exam.status !== 'upcoming') return false;
      // An upcoming exam stays in Upcoming UNLESS it has an explicit scheduled date/time set by admin that arrived
      if (isScheduledLiveTimeReached(
        exam.startTime, 
        (exam as any).examDateTime
      )) {
        return false; // Reached schedule, moves to Live
      }
      return true;
    });
  }, [exams]);

  // Unified list of upcoming exams combining admin upcoming settings and exams
  const unifiedUpcomingExams = useMemo(() => {
    const upcomingList: Array<{
      id: string;
      title: string;
      subject?: string;
      description?: string;
      startTime?: string;
      examDate?: string;
      startDate?: string;
      dateCreated?: string;
      durationMinutes?: number;
      totalQuestions?: number;
      totalMarks?: number;
      isPremium?: boolean;
    }> = [];

    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();

    const itemsToProcess = (validUpcomingSetting?.items && Array.isArray(validUpcomingSetting.items) && validUpcomingSetting.items.length > 0)
      ? validUpcomingSetting.items
      : (validUpcomingSetting && validUpcomingSetting.title ? [validUpcomingSetting] : []);

    itemsToProcess.forEach(item => {
      if (item && item.title && item.isPublished !== false) {
        if (isScheduledLiveTimeReached(
          item.startTime, 
          (item as any).examDateTime
        )) {
          return;
        }

        const titleKey = item.title.trim().toLowerCase();
        const itemId = item.examId || item.id || `featured-${titleKey}`;
        if (!seenIds.has(itemId) && !seenTitles.has(titleKey)) {
          upcomingList.push({
            id: itemId,
            title: item.title,
            subject: item.subject || 'BCS',
            description: item.description || '',
            startTime: item.startTime || '',
            examDate: item.examDate || '',
            startDate: (item as any).startDate || '',
            dateCreated: (item as any).dateCreated || '',
            durationMinutes: item.durationMinutes || (item as any).duration || 30,
            totalQuestions: item.totalQuestions || 0,
            totalMarks: item.totalMarks || 0,
            isPremium: !!item.isPremium,
          });
          seenIds.add(itemId);
          seenTitles.add(titleKey);
        }
      }
    });

    upcomingExams.forEach(exam => {
      const normTitle = (exam.title || '').trim().toLowerCase();
      if (!seenIds.has(exam.id) && !seenTitles.has(normTitle)) {
        const qCount = (exam.questions && exam.questions.length > 0) 
          ? exam.questions.length 
          : (exam.totalQuestions || 0);
        upcomingList.push({
          id: exam.id,
          title: exam.title,
          subject: exam.subject || 'BCS',
          description: exam.description || '',
          startTime: exam.startTime || '',
          examDate: (exam as any).examDate || '',
          startDate: (exam as any).startDate || '',
          dateCreated: exam.dateCreated || '',
          durationMinutes: exam.durationMinutes || 30,
          totalQuestions: qCount,
          totalMarks: exam.totalMarks || qCount,
          isPremium: !!exam.isPremium,
        });
        seenIds.add(exam.id);
        seenTitles.add(normTitle);
      }
    });

    return upcomingList;
  }, [validUpcomingSetting, upcomingExams]);

  // Strictly count only current Live and Upcoming exams (excluding all archive exams)
  const activeLiveAndUpcomingCount = useMemo(() => {
    return liveExams.length + unifiedUpcomingExams.length;
  }, [liveExams.length, unifiedUpcomingExams.length]);

  // Auto-scroll to specific shared exam when entering via ?examId=... or #live-exam-...
  useEffect(() => {
    if (isLoadingExams) return;

    // Detect target exam ID from search params (?examId=... or ?exam=...) or hash
    const searchParams = new URLSearchParams(window.location.search);
    const queryExamId = searchParams.get('examId') || searchParams.get('exam');
    let hashExamId = '';
    if (window.location.hash) {
      hashExamId = window.location.hash
        .replace(/^#live-exam-/, '')
        .replace(/^#upcoming-exam-/, '')
        .replace(/^#/, '');
    }

    const targetExamId = (queryExamId || hashExamId)?.trim();
    if (!targetExamId) return;

    const matchedExam =
      liveExams.find(e => matchesExamId(e.id, targetExamId)) ||
      unifiedUpcomingExams.find(e => matchesExamId(e.id, targetExamId));
    const resolvedDomId = matchedExam?.id || targetExamId;

    // If an active subject filter would hide this exam, clear filter to ensure visibility
    if (selectedSubject) {
      const isVisibleInFiltered = liveExams.some(e => matchesExamId(e.id, targetExamId)) ||
                                  unifiedUpcomingExams.some(e => matchesExamId(e.id, targetExamId));
      if (!isVisibleInFiltered) {
        setSelectedSubject(null);
      }
    }
    if (searchQuery) {
      setSearchQuery('');
    }

    let attempts = 0;
    const maxAttempts = 30; // Retry up to 4.5 seconds to accommodate Firestore snapshot load and DOM mounting

    const tryScrollToExam = () => {
      attempts++;
      const numericTarget = normalizeNumericExamId(targetExamId);
      const el = document.getElementById(`live-exam-${resolvedDomId}`) ||
                 document.getElementById(`live-exam-${targetExamId}`) ||
                 (numericTarget ? document.getElementById(`live-exam-${numericTarget}`) : null) ||
                 document.getElementById(`upcoming-exam-${resolvedDomId}`) ||
                 document.getElementById(`upcoming-exam-${targetExamId}`) ||
                 document.getElementById(resolvedDomId) ||
                 document.getElementById(targetExamId) ||
                 document.querySelector(`[data-exam-id="${resolvedDomId}"]`) ||
                 document.querySelector(`[data-exam-id="${targetExamId}"]`);

      if (el) {
        setHighlightedExamId(resolvedDomId);

        // Smoothly scroll the page so the target exam card is centered in the viewport
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // Auto-dismiss the highlight ring after 6 seconds
        const timer = setTimeout(() => {
          setHighlightedExamId(prev => (prev === resolvedDomId ? null : prev));
        }, 6000);

        return () => clearTimeout(timer);
      } else if (attempts < maxAttempts) {
        setTimeout(tryScrollToExam, 150);
      }
    };

    const initialTimer = setTimeout(tryScrollToExam, 150);
    return () => clearTimeout(initialTimer);
  }, [exams, isLoadingExams, liveExams.length, unifiedUpcomingExams.length]);

  // User submissions tracking for "One-time Live Exam" enforcement
  const currentUid = user?.id || user?.uid;
  const currentEmail = user?.email?.toLowerCase().trim();

  const isExamSubmitted = useCallback((examId: string): boolean => {
    if (!examId) return false;
    const numericExamId = normalizeNumericExamId(examId);

    // 1. Check realtime Firestore results prop
    if (Array.isArray(results) && (currentUid || currentEmail)) {
      const found = results.some((r) => {
        if (!matchesExamId(r.examId, examId)) return false;
        const matchesUser =
          (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
          (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail);
        return matchesUser;
      });
      if (found) return true;
    }

    // 2. Check localStorage results sheet
    try {
      const savedResults = localStorage.getItem('exam_results_sheet');
      if (savedResults) {
        const parsed = JSON.parse(savedResults);
        if (Array.isArray(parsed)) {
          const found = parsed.some((r: any) => {
            if (!matchesExamId(r.examId, examId)) return false;
            const matchesUser =
              (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
              (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail);
            return matchesUser;
          });
          if (found) return true;
        }
      }
    } catch (e) {}

    // 3. Check explicit per-user submission keys
    if (currentUid) {
      try {
        if (
          localStorage.getItem(`medha_submitted_${currentUid}_${examId}`) === 'true' ||
          (numericExamId && localStorage.getItem(`medha_submitted_${currentUid}_${numericExamId}`) === 'true')
        ) {
          return true;
        }
        const userSubList = JSON.parse(localStorage.getItem(`medha_submitted_exams_${currentUid}`) || '[]');
        if (Array.isArray(userSubList) && userSubList.some((id: string) => matchesExamId(id, examId))) {
          return true;
        }
      } catch (e) {}
    }

    // 4. Check device/browser submission log
    try {
      const browserSubs = JSON.parse(localStorage.getItem('medha_submitted_exam_ids') || '[]');
      if (Array.isArray(browserSubs) && browserSubs.some((id: string) => matchesExamId(id, examId))) {
        return true;
      }
    } catch (e) {}

    return false;
  }, [results, currentUid, currentEmail]);

  const getUserResult = useCallback((examId: string): ExamResult | undefined => {
    if (!examId) return undefined;
    if (Array.isArray(results)) {
      const found = results.find((r) => {
        if (!matchesExamId(r.examId, examId)) return false;
        const matchesUser =
          (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
          (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail);
        return matchesUser;
      });
      if (found) return found;
    }
    try {
      const savedResults = localStorage.getItem('exam_results_sheet');
      if (savedResults) {
        const parsed = JSON.parse(savedResults);
        if (Array.isArray(parsed)) {
          const found = parsed.find((r: any) => {
            if (!matchesExamId(r.examId, examId)) return false;
            const matchesUser =
              (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
              (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail);
            return matchesUser;
          });
          if (found) return found;
        }
      }
    } catch (e) {}
    return undefined;
  }, [results, currentUid, currentEmail]);

  const handleStartExam = (exam: Exam) => {
    // Enforce One-time Live Exam policy: If already submitted, open results and prevent retake
    if (isExamSubmitted(exam.id)) {
      const existing = getUserResult(exam.id);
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

  const handleSubjectClick = (subjectName: string) => {
    if (selectedSubject === subjectName) {
      setSelectedSubject(null); // Deselect if clicked again
    } else {
      setSelectedSubject(subjectName);
    }
  };

  return (
    <div className="space-y-16 pb-16 bg-brand-bg dark:bg-slate-900 text-slate-800 dark:text-slate-100 theme-transition">
      {/* Horizontal Scrolling Modern Notice Bar right below Header */}
      <ModernNoticeTicker />

      {/* 1. Hero Section (Welcome + Start Exam CTA) */}
      <section className="relative overflow-hidden py-16 sm:py-24 min-h-[460px] flex items-center bg-slate-900 text-white shadow-2xl rounded-b-3xl">
        {/* Background Plexus Video & Image with Readability Overlays */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <PlexusHeroBackground opacity={0.88} />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/40 to-slate-950/20 dark:from-slate-950/85 dark:via-slate-950/45 dark:to-slate-950/25 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/20 pointer-events-none" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full transition-transform duration-300 ease-out hover:-translate-y-1">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-6 text-left">
              
              <div className="inline-flex items-center px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-yellow-400 text-black text-xs sm:text-sm font-extrabold border border-yellow-300 shadow-md shadow-yellow-500/20 transition-all duration-300 cursor-default">
                <span className="tracking-wide text-black">{getGreetingText()}!</span>
              </div>
              
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-tight tracking-tight drop-shadow-md">
                বিসিএস ও সরকারি চাকরির <br className="hidden sm:inline" />
                <span className="animated-gradient-text font-black drop-shadow-sm">MCQ ও অনলাইন</span> মডেল টেস্ট
              </h1>
              
              <p className="text-base sm:text-lg text-slate-200/90 max-w-2xl font-normal leading-relaxed drop-shadow-sm">
                মেধা এক্সাম-এ বিসিএস, ব্যাংক, প্রাথমিক শিক্ষক ও সরকারি নিয়োগ পরীক্ষার সেরা প্রস্তুতি নিন লাইভ মডেল টেস্ট, বিষয়ভিত্তিক কুইজ এবং ব্যাখ্যাসহ নির্ভুল প্রশ্নের মাধ্যমে।
              </p>

              {/* Subtle decorative gradient divider separating top hero content */}
              <div className="pt-2 w-full max-w-md">
                <div className="h-px bg-gradient-to-r from-emerald-500/60 via-teal-400/40 to-transparent" />
              </div>

              {/* CTA Buttons & Navigation */}
              <div className="flex flex-wrap items-center justify-start gap-4 pt-2">
                <a
                  href="#featured-exams"
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-base font-bold text-white bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 rounded-xl shadow-xl shadow-emerald-950/40 hover:from-emerald-400 hover:via-teal-500 hover:to-emerald-600 hover:shadow-emerald-500/30 hover:shadow-2xl hover:border-emerald-300/60 transform hover:-translate-y-1 hover:scale-[1.03] active:scale-95 transition-all duration-300 ease-out border border-emerald-400/30 group"
                >
                  <span>এক্সাম শুরু করুন</span>
                  <Play className="h-5 w-5 fill-current transition-transform duration-300 group-hover:scale-125 group-hover:translate-x-0.5 text-white" />
                </a>
              </div>

            </div>

            {/* Daily Challenge Widget - Fetches live random question from Firebase */}
            <div className="lg:col-span-5 w-full mt-4 lg:mt-0">
              <DailyChallengeWidget
                onStartExam={(examId) => {
                  if (examId) {
                    const match = exams.find(e => e.id === examId);
                    if (match) {
                      handleStartExam(match);
                      return;
                    }
                  }
                  const live = exams.find(e => e.status === 'live');
                  if (live) {
                    handleStartExam(live);
                  } else if (exams.length > 0) {
                    handleStartExam(exams[0]);
                  } else {
                    setView('exams');
                  }
                }}
              />
            </div>

          </div>
        </div>
      </section>

      {/* Decorative Subtle Gradient Divider */}
      <div className="relative -mt-10 mb-2 flex items-center justify-center px-4">
        <div className="w-full max-w-5xl h-px bg-gradient-to-r from-transparent via-emerald-500/30 dark:via-emerald-400/25 to-transparent" />
      </div>

      {/* Ongoing Published Courses Banner Carousel */}
      <OngoingCourseBannerCarousel
        onSelectCourse={(courseSlug) => setView('job-exam-batch', courseSlug)}
      />

      {/* 2. Search & Subject Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        
        {/* Search Box */}
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">বিসিএস ও চাকরির মডেল টেস্ট অনুসন্ধান</h2>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="পরীক্ষার নাম বা বিষয় লিখে সার্চ করুন (যেমন: BCS, বাংলা, গণিত...)"
              className="block w-full pl-11 pr-4 py-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent shadow-md transition-all duration-300"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-4 flex items-center text-xs font-semibold text-slate-400 hover:text-slate-600"
              >
                মুছে ফেলুন
              </button>
            )}
          </div>
        </div>

        {/* Subject Cards & Doptor Category Cards */}
        <div className="space-y-8">
          {/* 1. বিষয়সমূহ ক্যাটাগরি */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookMarked className="h-5 w-5 text-primary" />
                  <span>বিষয়সমূহ ক্যাটাগরি</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">শিক্ষাভিত্তিক বিষয়সমূহের মডেল টেস্ট, অনুশীলন ও প্রশ্ন-উত্তর</p>
              </div>
              {selectedSubject && (
                <button
                  onClick={() => setSelectedSubject(null)}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  <span>সব বিষয় ফিল্টার তুলুন</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-3 sm:gap-4">
              {subjectCategories.map((subject) => {
                return (
                  <div
                    key={subject.subject}
                    onClick={() => {
                      setPracticeSubject(subject.subject);
                      setInteractiveAnswers({});
                      setPracticeSearch('');
                    }}
                    className="group relative cursor-pointer rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-center transition-all duration-300 transform hover:-translate-y-1 hover:shadow-xl hover:border-primary/60 flex flex-col justify-between items-center select-none outline-none focus:outline-none"
                  >
                    <div className="flex flex-col items-center w-full">
                      <div
                        className={`inline-flex p-3 rounded-xl mb-2.5 transition-transform duration-300 group-hover:scale-110 ${subject.colorClass}`}
                      >
                        {getSubjectIcon(subject.iconName)}
                      </div>
                      <h4 
                        title={subject.subject}
                        className="font-extrabold text-xs sm:text-sm leading-tight line-clamp-2 min-h-[2.25rem] flex items-center justify-center text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors"
                      >
                        {subject.subject}
                      </h4>
                      <div className="text-[11px] mt-1 space-y-0.5 text-slate-600 dark:text-slate-400 font-medium">
                        <p>{toBengaliDigits(subject.examsCount)} টি এক্সাম</p>
                        <p className="font-bold text-slate-800 dark:text-slate-200">{toBengaliDigits(subject.questionsCount)} টি প্রশ্ন</p>
                      </div>
                    </div>

                    <div className="mt-3 py-1 px-2.5 w-full rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1 bg-primary/10 text-primary dark:bg-primary/20 dark:text-emerald-300 group-hover:bg-primary group-hover:text-white">
                      <span>অনুশীলন করুন</span>
                      <ArrowRight className="h-2.5 w-2.5" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. দপ্তর ক্যাটাগরি (BCS, Bank, 11th - 20th Grade Job) */}
          <div id="doptor-categories" className="space-y-4 pt-2 scroll-mt-24">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-amber-500" />
                  <span>দপ্তর ক্যাটাগরি</span>
                  <span className="px-2.5 py-0.5 bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-bold rounded-full">
                    জব প্রিপারেশন
                  </span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">বিসিএস, ব্যাংক, শিক্ষক নিবন্ধন, প্রাইমারি, নার্সিং (১০ম গ্রেড - BPSC) ও ১১তম-২০তম গ্রেডের স্পেশাল মডেল টেস্ট ও প্রশ্ন ব্যাংক</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {doptorCategories.map((subject) => {
                const doptorCfg = getDoptorByName(subject.subject);
                return (
                  <div
                    key={subject.subject}
                    id={doptorCfg ? `doptor-card-${doptorCfg.viewKey}` : undefined}
                    onClick={() => {
                      if (doptorCfg) {
                        setView(doptorCfg.viewKey);
                      } else {
                        setPracticeSubject(subject.subject);
                        setInteractiveAnswers({});
                        setPracticeSearch('');
                      }
                    }}
                    className="group relative cursor-pointer rounded-2xl p-4 sm:p-5 border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-left transition-all duration-300 transform hover:-translate-y-1 hover:shadow-xl hover:border-amber-500/60 flex items-center justify-between gap-4 select-none outline-none focus:outline-none scroll-mt-28"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`p-3.5 rounded-2xl shrink-0 transition-transform duration-300 group-hover:scale-110 ${subject.colorClass}`}
                      >
                        {getSubjectIcon(subject.iconName)}
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-extrabold text-base sm:text-lg leading-tight text-slate-900 dark:text-slate-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          {subject.subject}
                        </h4>
                        <div className="text-xs space-x-2 text-slate-600 dark:text-slate-400">
                          <span>{toBengaliDigits(subject.examsCount)} টি এক্সাম</span>
                          <span>•</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{toBengaliDigits(subject.questionsCount)} টি প্রশ্ন</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl shrink-0 transition-all flex items-center gap-1 text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 group-hover:bg-amber-500 group-hover:text-white">
                      <span className="hidden sm:inline">অনুশীলন</span>
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Featured Exams Section */}
      <section id="featured-exams" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-20">
        <div className="space-y-4 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm transition-all">
          {/* Header Row: Title, Subtitle and Filter Status */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="p-2 rounded-xl bg-primary/10 text-primary dark:bg-primary/20 dark:text-emerald-400">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  চলতি ও আসন্ন লাইভ মডেল টেস্ট
                </h2>
                <span className="px-2.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-bold rounded-full">
                  {toBengaliDigits(activeLiveAndUpcomingCount)} টি পরীক্ষা
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                আপনার সুবিধাজনক সময়ে পরীক্ষায় অংশ নিয়ে মেধা যাচাই করুন।
              </p>
            </div>

            {/* Active Filter Indicators and Reset Button */}
            {(selectedSubject || searchQuery) && (
              <div className="flex items-center gap-2 self-start md:self-center flex-wrap">
                {selectedSubject && (
                  <span className="px-2.5 py-1 bg-primary/10 text-primary dark:bg-primary/20 dark:text-emerald-300 text-xs font-bold rounded-lg border border-primary/20">
                    বিষয়: {selectedSubject}
                  </span>
                )}
                {searchQuery && (
                  <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700">
                    সার্চ: "{searchQuery}"
                  </span>
                )}
                <button
                  onClick={() => {
                    setSelectedSubject(null);
                    setSearchQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-semibold rounded-xl border border-rose-200 dark:border-rose-900/50 transition-colors shadow-2xs"
                  title="সব ফিল্টার রিসেট করুন"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>রিসেট</span>
                </button>
              </div>
            )}
          </div>

          {/* Search Bar within #featured-exams */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="পরীক্ষার নাম বা বিষয় দিয়ে দ্রুত খুঁজুন (যেমন: BCS, Bank, বাংলা, ইংরেজি, গণিত...)"
              className="w-full pl-10 pr-10 py-2.5 sm:py-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-2xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-inner/10"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                title="সার্চ মুছুন"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Category Filters row */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-primary" />
                <span>ক্যাটাগরি অনুযায়ী ফিল্টার:</span>
              </span>
              {selectedSubject && (
                <button
                  onClick={() => setSelectedSubject(null)}
                  className="text-xs text-primary hover:underline"
                >
                  ফিল্টার তুলুন
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar scroll-smooth">
              {featuredCategoryOptions.map((cat) => {
                const isAll = cat.id === 'ALL';
                const isSelected = isAll
                  ? !selectedSubject
                  : selectedSubject === cat.id;

                return (
                  <button
                    key={cat.id}
                    onClick={() => {
                      if (isAll) {
                        setSelectedSubject(null);
                      } else {
                        setSelectedSubject(isSelected ? null : cat.id);
                      }
                    }}
                    className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-primary text-white shadow-sm shadow-primary/30 ring-2 ring-primary/20 scale-[1.02]'
                        : 'bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700/80 hover:border-primary/40'
                    }`}
                  >
                    <span>{cat.label}</span>
                    {isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Live Exams Grid */}
          <div className="lg:col-span-8">
            {isLoadingExams ? (
              <ExamGridSkeleton count={4} />
            ) : liveExams.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-12 text-center h-full flex flex-col justify-center items-center">
                <FileText className="h-12 w-12 text-slate-400 mb-4" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">কোনো চলমান পরীক্ষা পাওয়া যায়নি</h3>
                <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">সার্চ ফিল্টারটি পরিবর্তন করে পুনরায় চেষ্টা করুন অথবা ড্যাশবোর্ড দেখুন।</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSubject(null);
                  }}
                  className="mt-4 px-4 py-2 bg-primary text-white text-sm font-semibold rounded-xl hover:bg-primary-dark transition-colors"
                >
                  রিসেট করুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {liveExams.map((exam, index) => (
                  <motion.div
                    key={exam.id}
                    id={`live-exam-${exam.id}`}
                    data-exam-id={exam.id}
                    initial={{ opacity: 0, y: 22 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-30px" }}
                    transition={{
                      duration: 0.45,
                      delay: Math.min(index * 0.08, 0.32),
                      ease: [0.16, 1, 0.3, 1]
                    }}
                    className={`bg-white dark:bg-slate-900 border rounded-2xl overflow-hidden transition-all duration-300 flex flex-col justify-between scroll-mt-28 ${
                      highlightedExamId === exam.id
                        ? 'border-primary ring-4 ring-primary ring-offset-4 ring-offset-white dark:ring-offset-slate-900 shadow-2xl scale-[1.02] z-10'
                        : 'border-slate-200/90 dark:border-slate-800 hover:shadow-xl hover:border-primary/40 dark:hover:border-primary/40'
                    }`}
                  >
                    {highlightedExamId === exam.id && (
                      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white text-xs font-bold px-4 py-2 flex items-center justify-between shadow-sm animate-pulse">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4" />
                          <span>শেয়ারকৃত নির্দিষ্ট লাইভ পরীক্ষা</span>
                        </span>
                        <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full uppercase tracking-wider font-extrabold">
                          সরাসরি লিংক
                        </span>
                      </div>
                    )}
                    {/* Exam Status Badge & Subject */}
                    <div className="p-6 pb-4 space-y-3 flex-grow animate-fade-in-up">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-primary bg-primary/10 dark:bg-primary/20 dark:text-emerald-300 border border-primary/20 px-2.5 py-1 rounded-md capitalize">
                            {exam.subject}
                          </span>
                          {isExamSubmitted(exam.id) && (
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
                            {exam.questions && exam.questions.length > 0 ? exam.questions.length : (exam.totalQuestions ?? 0)}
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
                            {exam.totalMarks ?? (exam.questions && exam.questions.length > 0 ? exam.questions.length : (exam.totalQuestions ?? 0))}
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
                        {isExamSubmitted(exam.id) && getUserResult(exam.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              const r = getUserResult(exam.id);
                              if (r && setSelectedResult) {
                                setSelectedResult(r);
                                setView('result');
                              }
                            }}
                            className="text-[11px] text-primary hover:text-primary-dark dark:text-emerald-400 font-bold hover:underline shrink-0"
                          >
                            • ফলাফল দেখুন
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {/* Share Button (Only for Live Exam) */}
                        <button
                          type="button"
                          onClick={(e) => handleShareLiveExam(exam, e)}
                          title="লাইভ পরীক্ষা শেয়ার করুন বা লিংক কপি করুন"
                          className="inline-flex items-center justify-center p-2 rounded-xl text-slate-600 hover:text-primary dark:text-slate-300 dark:hover:text-emerald-400 bg-white hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-sm transition-all duration-200 active:scale-95"
                          aria-label="শেয়ার করুন"
                        >
                          <Share2 className="h-4 w-4" />
                        </button>
                        {isExamSubmitted(exam.id) ? (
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
                            onClick={() => handleStartExam(exam)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:shadow-primary/30 transform hover:-translate-y-0.5 transition-all duration-200"
                          >
                            অংশ নিন
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Dedicated Upcoming Exams Sidebar */}
          <div className="lg:col-span-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-sm sticky top-24 space-y-4">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <span className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-amber-500 animate-pulse" />
                  <span>আসন্ন পরীক্ষা সমূহ (Upcoming)</span>
                </span>
                <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/70 px-2 py-0.5 rounded-full border border-amber-200/80 dark:border-amber-800/80">
                  শিডিউল লাইভ
                </span>
              </h3>

              {/* Unified Upcoming Exams List */}
              {isLoadingExams ? (
                <div className="space-y-4">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="p-4 bg-amber-50/60 dark:bg-slate-800/60 border border-amber-200/70 dark:border-amber-500/20 rounded-2xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <Skeleton className="h-5 w-20 rounded-md" />
                        <Skeleton className="h-5 w-16 rounded-md" />
                      </div>
                      <Skeleton className="h-5 w-4/5" />
                      <Skeleton className="h-3.5 w-3/5" />
                      <Skeleton className="h-9 w-full rounded-xl" />
                    </div>
                  ))}
                </div>
              ) : (() => {
                const upcomingList = unifiedUpcomingExams;

                if (upcomingList.length === 0) {
                  return (
                    <div className="text-center py-12 text-slate-500 dark:text-slate-400 space-y-2">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        খুব শীঘ্রই নতুন পরীক্ষা যুক্ত হবে, আমাদের সাথে থাকুন।
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {upcomingList.map((item, idx) => (
                      <div
                        key={`upcoming-item-${item.id}-${idx}`}
                        id={`live-exam-${item.id}`}
                        data-exam-id={item.id}
                        className={`p-4 rounded-2xl space-y-3 relative overflow-hidden transition-all duration-300 scroll-mt-28 ${
                          highlightedExamId === item.id
                            ? 'bg-amber-100/90 dark:bg-slate-800 border-2 border-amber-500 ring-4 ring-amber-400 ring-offset-2 shadow-xl scale-[1.02] z-10'
                            : 'bg-amber-50/80 dark:bg-slate-800/80 border border-amber-200/90 dark:border-amber-500/30 hover:border-amber-500/50 hover:shadow-md'
                        }`}
                      >
                        {highlightedExamId === item.id && (
                          <div className="bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 text-white text-xs font-bold px-3 py-1.5 -mt-4 -mx-4 mb-2 flex items-center justify-between shadow-sm animate-pulse">
                            <span className="flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>শেয়ারকৃত নির্দিষ্ট আসন্ন পরীক্ষা</span>
                            </span>
                            <span className="text-[10px] bg-white/25 px-2 py-0.5 rounded uppercase font-bold">
                              আসন্ন
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="text-[10px] font-extrabold text-amber-900 dark:text-amber-300 bg-amber-100/90 dark:bg-amber-950/80 px-2 py-0.5 rounded-lg border border-amber-300/80 dark:border-amber-800">
                            {item.subject || 'BCS'}
                          </span>
                          <div className="flex items-center gap-1">
                            {item.isPremium && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-md dark:bg-amber-950/70 dark:text-amber-300">
                                <Lock className="h-2.5 w-2.5" />
                                Premium
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-100/90 border border-amber-300/90 px-2 py-0.5 rounded-md dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                              আসন্ন লাইভ
                            </span>
                          </div>
                        </div>

                        <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-snug">
                          {item.title}
                        </h4>

                        {item.description && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
                            {item.description}
                          </p>
                        )}

                        {/* প্রশ্ন সংখ্যা দেখানো যাবে না: user explicitly requested to hide question count from upcoming exams */}

                        {/* Real-time countdown timer that triggers when exam is in 'upcoming' status, showing hours/minutes until start */}
                        {(() => {
                          const rawStart = (item.startTime && item.startTime.trim() !== 'নির্ধারিত নেই') ? item.startTime.trim() : '';
                          const creationDate = ((item as any).dateCreated || '').trim();
                          const createdAt = ((item as any).createdAt || '').trim();

                          // Scheduled live time MUST be an explicit schedule with a specific time or distinct future timestamp set by admin.
                          const hasExplicitSchedule = !!(rawStart &&
                            !(creationDate && (rawStart === creationDate || rawStart.startsWith(creationDate))) &&
                            !(createdAt && rawStart.startsWith(createdAt.substring(0, 10))) &&
                            (rawStart.includes('T') || rawStart.includes(':')));

                          const scheduleCandidate = hasExplicitSchedule
                            ? rawStart
                            : (rawStart && (rawStart.includes('T') || rawStart.includes(':')) ? rawStart : item.startTime);

                          const formattedDate = scheduleCandidate ? formatBanglaDateTime(scheduleCandidate) : undefined;

                          return (
                            <UpcomingExamCountdown
                              startTime={scheduleCandidate || item.startTime}
                              examDate={item.examDate}
                              formattedDateDisplay={formattedDate}
                            />
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      </section>

      {/* 3.5. Archived Exams Section */}
      <section id="archived-exams" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="h-6 w-6 text-primary" />
                আর্কাইভকৃত পরীক্ষা সমূহ (Archive Exams)
              </h2>
              <span className="px-2.5 py-0.5 bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 text-xs font-bold rounded-full">
                {toBengaliDigits(archiveExams.length)} টি পরীক্ষা
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">পূর্বে হয়ে যাওয়া পরীক্ষাগুলোর প্রশ্ন ও সমাধান দেখে নিজেকে ঝালিয়ে নিন।</p>
          </div>
        </div>

        {archiveExams.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-12 text-center">
            <FileText className="h-10 w-10 text-slate-400 mx-auto mb-3 animate-pulse" />
            <p className="text-slate-600 dark:text-slate-400 text-sm">বর্তমানে কোনো আর্কাইভকৃত পরীক্ষা পাওয়া যায়নি।</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {archiveExams.map((exam) => (
              <div
                key={exam.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden hover:shadow-xl hover:border-primary/40 dark:hover:border-primary/40 transition-all duration-300 flex flex-col justify-between"
              >
                {/* Exam Status Badge & Subject */}
                <div className="p-6 pb-4 space-y-3 flex-grow">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-md capitalize">
                      {exam.subject}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                      আর্কাইভ (Archive)
                    </span>
                  </div>

                  <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                    {exam.title}
                  </h3>

                  {/* Metadata Row */}
                  <div className="grid grid-cols-3 gap-2 pt-2 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex flex-col">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                        {exam.questions && exam.questions.length > 0 ? exam.questions.length : (exam.totalQuestions ?? 0)}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400 font-medium">MCQ প্রশ্ন</span>
                    </div>
                    <div className="flex flex-col border-l border-slate-200/80 dark:border-slate-800 pl-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                        {exam.durationMinutes} মিনিট
                      </span>
                      <span className="text-slate-600 dark:text-slate-400 font-medium">সময়</span>
                    </div>
                    <div className="flex flex-col border-l border-slate-200/80 dark:border-slate-800 pl-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                        {exam.totalMarks ?? (exam.questions && exam.questions.length > 0 ? exam.questions.length : (exam.totalQuestions ?? 0))}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400 font-medium">মার্কস</span>
                    </div>
                  </div>
                </div>

                {/* Exam Action Footer */}
                <div className="p-6 pt-3 pb-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex items-center justify-between">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                    আর্কাইভ হয়েছে: {exam.archiveTime ? new Date(exam.archiveTime).toLocaleDateString('bn-BD') : exam.dateCreated}
                  </span>
                  <button
                    onClick={() => handleStartExam(exam)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold shadow-sm transition-all duration-200"
                  >
                    রিভিউ এক্সাম
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3.5. Ministry & Department Question Bank Section (Below Archive Exam) */}
      <section id="ministry-banks-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-6 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
          <div className="space-y-2 flex-1">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary/10 text-primary dark:text-emerald-300 text-xs font-bold rounded-lg mb-2 border border-primary/20">
                <BookOpen className="h-4 w-4 text-primary" />
                <span>মন্ত্রণালয় ও অধিদপ্তর বিশেষ প্রস্তুতি</span>
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                <span>মন্ত্রণালয় ও দপ্তরভিত্তিক প্রশ্ন ব্যাংকসমূহ</span>
                <span className="px-2.5 py-0.5 bg-primary/10 text-primary dark:text-emerald-300 border border-primary/20 text-xs font-bold rounded-full">
                  {publishedMinistryBanks.length} টি প্রশ্ন ব্যাংক
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                এডমিন প্যানেলে প্রকাশিত বিভিন্ন মন্ত্রণালয়ের বিষয়ভিত্তিক নিয়োগ পরীক্ষার প্রশ্ন, বিকল্প উত্তর, সঠিক উত্তর ও বিশদ সমাধান থেকে পছন্দ অনুযায়ী অনুশীলন বা পরীক্ষা দিন।
              </p>
            </div>
          </div>

          {/* Search Bar for Ministry Question Banks */}
          <div className="w-full md:w-80 lg:w-96 shrink-0">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={ministrySearchQuery}
                onChange={(e) => setMinistrySearchQuery(e.target.value)}
                placeholder="মন্ত্রণালয়, দপ্তর বা পরীক্ষার নাম দিয়ে খুঁজুন..."
                aria-label="মন্ত্রণালয় বা পরীক্ষার নাম দিয়ে প্রশ্ন ব্যাংক খুঁজুন"
                className="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-primary dark:focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-2xs transition-all outline-none"
              />
              {ministrySearchQuery && (
                <button
                  type="button"
                  onClick={() => setMinistrySearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
                  title="মুছে ফেলুন"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Ministry Filter Tabs */}
        {existingMinistryFilters.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            <button
              onClick={() => setSelectedMinistryFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer ${
                selectedMinistryFilter === 'ALL'
                  ? 'bg-primary text-white shadow-md shadow-primary/20'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
              }`}
            >
              সকল মন্ত্রণালয় ({toBengaliDigits(publishedMinistryBanks.length)})
            </button>
            {existingMinistryFilters.map((minName, idx) => {
              const count = publishedMinistryBanks.filter(
                b => getMinistryComparisonKey(b.ministryName) === getMinistryComparisonKey(minName)
              ).length;
              const isSelected =
                selectedMinistryFilter !== 'ALL' &&
                getMinistryComparisonKey(selectedMinistryFilter) === getMinistryComparisonKey(minName);
              return (
                <button
                  key={idx}
                  onClick={() => setSelectedMinistryFilter(minName)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-primary text-white shadow-md shadow-primary/20'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  🏢 {minName} ({toBengaliDigits(count)})
                </button>
              );
            })}
          </div>
        )}

        {/* Active Ministry Banner when a specific ministry is selected */}
        {selectedMinistryFilter !== 'ALL' && filteredMinistryBanks.length > 0 && (
          <div className="p-4 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="px-3 py-1 bg-emerald-600 text-white text-xs font-extrabold rounded-xl shadow-xs">
                🏢 {selectedMinistryFilter}
              </span>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                এই মন্ত্রণালয়ের অধীনে মোট {toBengaliDigits(filteredMinistryBanks.length)} টি প্রশ্ন ব্যাংক পাওয়া গেছে
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMinistryFilter('ALL')}
              className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              ← সকল মন্ত্রণালয় একসাথে দেখুন
            </button>
          </div>
        )}

        {/* Grid of Published Question Banks (Each question bank is its own separate card) */}
        {filteredMinistryBanks.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
            <Search className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              কোনো প্রশ্ন ব্যাংক পাওয়া যায়নি
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              "{ministrySearchQuery}" বা নির্বাচিত ফিল্টারের সাথে মিলে এমন কোনো মন্ত্রণালয় বা দপ্তরের প্রশ্ন ব্যাংক খুঁজে পাওয়া যায়নি।
            </p>
            {(ministrySearchQuery || selectedMinistryFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setMinistrySearchQuery('');
                  setSelectedMinistryFilter('ALL');
                }}
                className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary dark:text-emerald-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                সকল প্রশ্ন ব্যাংক দেখুন
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMinistryBanks.map((bank) => (
              <div
                key={bank.id}
                className="group bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-primary/50 dark:hover:border-primary/50 rounded-2xl p-5 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between space-y-4 relative overflow-hidden"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMinistryFilter(normalizeMinistryName(bank.ministryName))}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-200/80 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300 font-extrabold text-xs rounded-xl transition-colors cursor-pointer text-left truncate max-w-[55%] sm:max-w-[65%]"
                      title="এই মন্ত্রণালয়ের সকল প্রশ্ন ব্যাংক দেখুন"
                    >
                      <span className="truncate">🏢 {bank.ministryName}</span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {toBengaliDigits(bank.questions?.length || bank.totalQuestions || 0)} টি প্রশ্ন
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleShareMinistryBank(bank, e)}
                        title="প্রশ্ন ব্যাংক শেয়ার করুন বা লিংক কপি করুন"
                        aria-label="শেয়ার করুন"
                        className="inline-flex items-center justify-center p-1.5 rounded-xl text-slate-500 hover:text-primary dark:text-slate-400 dark:hover:text-emerald-400 bg-slate-50 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-200/80 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600 transition-all cursor-pointer active:scale-95 shadow-2xs"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug group-hover:text-primary transition-colors">
                    {bank.title}
                  </h4>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
                    {bank.examHeldDate && (
                      <>
                        <span className="flex items-center gap-1 text-primary dark:text-primary-light font-bold">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>অনুষ্ঠিত: {bank.examHeldDate}</span>
                        </span>
                        <span>•</span>
                      </>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                      <span>{toBengaliDigits(bank.durationMinutes || 10)} মিনিট</span>
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-slate-700 dark:text-slate-300">ব্যাখ্যাসহ সমাধান</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                  <button
                    onClick={() => {
                      setActiveMinistryBank(bank);
                      setMbPracticeTab('qa');
                      setMbUserAnswers({});
                    }}
                    className="w-full py-2.5 px-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition-all flex items-center justify-center gap-1 cursor-pointer"
                    title="প্রশ্ন ও বিশদ সমাধান অনুশীলন করুন"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>অনুশীলন</span>
                  </button>

                  <button
                    onClick={() => handleStartMinistryExam(bank)}
                    className="w-full py-2.5 px-2 bg-primary hover:bg-primary-dark text-white font-extrabold text-xs rounded-xl shadow-md shadow-primary/20 transition-all flex items-center justify-center gap-1 cursor-pointer"
                    title="টাইমারসহ পরীক্ষা দিন"
                  >
                    <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                    <span>পরীক্ষা দিন</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPdfBankToDownload(bank)}
                    className="w-full py-2.5 px-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-black text-xs rounded-xl border border-emerald-300 dark:border-emerald-800 transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer group"
                    title="প্রশ্ন ব্যাংক PDF ডাউনলোড করুন"
                  >
                    <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Statistics Panel (Students, Exams, Questions) */}
      <section className="bg-slate-900 text-white dark:bg-slate-950 transition-colors duration-300 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
            
            {/* Stat Item 1 */}
            <div className="space-y-3 p-6 bg-slate-800/40 rounded-2xl border border-slate-800">
              <div className="inline-flex p-3 rounded-2xl bg-primary/20 text-primary">
                <Users className="h-8 w-8" />
              </div>
              <p className="text-4xl font-extrabold text-white">
                {INITIAL_STATS.studentsCount.toLocaleString()}+
              </p>
              <h4 className="text-base font-semibold text-slate-300">নিবন্ধিত শিক্ষার্থী</h4>
              <p className="text-xs text-slate-500">প্রতিদিন শত শত শিক্ষার্থী আমাদের সাথে যুক্ত হচ্ছে।</p>
            </div>

            {/* Stat Item 2 */}
            <div className="space-y-3 p-6 bg-slate-800/40 rounded-2xl border border-slate-800">
              <div className="inline-flex p-3 rounded-2xl bg-emerald-500/20 text-emerald-400">
                <FileText className="h-8 w-8" />
              </div>
              <p className="text-4xl font-extrabold text-white">
                {INITIAL_STATS.examsTakenCount.toLocaleString()}+
              </p>
              <h4 className="text-base font-semibold text-slate-300">সম্পন্নকৃত পরীক্ষা</h4>
              <p className="text-xs text-slate-500">শিক্ষার্থীরা এ পর্যন্ত সফলতার সাথে পরীক্ষা দিয়েছেন।</p>
            </div>

            {/* Stat Item 3 */}
            <div className="space-y-3 p-6 bg-slate-800/40 rounded-2xl border border-slate-800">
              <div className="inline-flex p-3 rounded-2xl bg-amber-500/20 text-amber-400">
                <HelpCircle className="h-8 w-8" />
              </div>
              <p className="text-4xl font-extrabold text-white">
                {INITIAL_STATS.questionsSolvedCount.toLocaleString()}+
              </p>
              <h4 className="text-base font-semibold text-slate-300">সমাধানকৃত প্রশ্ন</h4>
              <p className="text-xs text-slate-500">আমাদের রিচ কোয়েশ্চেন ব্যাংকের অন্তর্ভুক্ত প্রশ্নাবলী।</p>
            </div>

          </div>
        </div>
      </section>

      {/* Premium Membership & Pricing Section */}
      <section id="premium-pricing" data-section="packages" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
        <div className="bg-gradient-to-br from-amber-500/10 via-amber-600/5 to-transparent dark:from-amber-950/20 dark:via-transparent dark:to-transparent rounded-3xl border border-amber-500/20 p-6 sm:p-10 relative overflow-hidden shadow-sm space-y-8">
          
          {/* Background Ambient Glow */}
          <div className="absolute -top-12 -right-12 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
          
          {/* Section Heading */}
          <div className="text-center max-w-2xl mx-auto space-y-3 relative z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 text-xs font-bold rounded-lg border border-amber-500/20">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <span>মেধা প্রিমিয়াম মেম্বারশিপ প্যাকেজ (Medha Premium Membership)</span>
            </div>
            
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
              আপনার প্রয়োজন অনুযায়ী সেরা প্যাকেজ বেছে নিন
            </h2>
            
            <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed">
              সকল প্রিমিয়াম ও স্পেশাল কুইজ/মডেল টেস্ট আনলক করুন, প্রশ্ন বিশ্লেষণ ও সমাধান দেখে প্রস্তুতিকে করুন শতভাগ নিখুঁত!
            </p>
          </div>

          {/* 3 Package Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10 items-stretch">
            {PREMIUM_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-2xl p-6 transition-all duration-300 flex flex-col justify-between relative shadow-md hover:shadow-xl ${
                  plan.id === '6_months'
                    ? 'bg-gradient-to-b from-amber-500/10 via-white to-white dark:from-amber-500/15 dark:via-slate-900 dark:to-slate-900 border-2 border-amber-500/80 dark:border-amber-500/60 shadow-amber-500/10 hover:border-amber-500'
                    : plan.id === '30_days'
                    ? 'bg-gradient-to-b from-emerald-500/10 via-white to-white dark:from-emerald-500/15 dark:via-slate-900 dark:to-slate-900 border-2 border-emerald-500/80 dark:border-emerald-500/60 shadow-emerald-500/10 hover:border-emerald-500'
                    : 'bg-white dark:bg-slate-900 border-2 border-slate-200/90 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700'
                }`}
              >
                {plan.badge && (
                  <div
                    className={`absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 font-extrabold text-[11px] rounded-full shadow-md uppercase tracking-wider z-10 flex items-center gap-1 text-white ${
                      plan.id === '6_months'
                        ? 'bg-gradient-to-r from-amber-500 to-orange-600 shadow-amber-500/30 ring-2 ring-white dark:ring-slate-900'
                        : plan.id === '30_days'
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/30 ring-2 ring-white dark:ring-slate-900'
                        : 'bg-gradient-to-r from-slate-600 to-slate-700'
                    }`}
                  >
                    <span>{plan.badge}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div className="pt-1">
                    <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-100 flex items-center justify-between">
                      <span>{plan.title}</span>
                    </h3>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{plan.duration}</span>
                  </div>

                  <div className="py-3.5 border-y border-slate-200/80 dark:border-slate-800 flex flex-col justify-center min-h-[96px]">
                    {plan.originalPriceFormatted ? (
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-500 line-through decoration-rose-500 decoration-2">
                          {plan.originalPriceFormatted}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 text-[10px] font-extrabold border border-rose-200/80 dark:border-rose-900/60 shadow-2xs">
                          বিশেষ ছাড়
                        </span>
                      </div>
                    ) : (
                      <div className="h-5 mb-1" aria-hidden="true" />
                    )}
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-black text-amber-600 dark:text-amber-400 tracking-tight">{plan.priceFormatted}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">/ {plan.duration}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-1">{plan.description}</p>
                  </div>

                  <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 font-medium">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6">
                  {user?.isPremium ? (
                    <div className="py-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-bold text-center border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center gap-1.5">
                      <ShieldCheck className="h-4 w-4" /> সক্রিয় মেম্বারশিপ
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setSelectedPlan(plan);
                        if (!user) {
                          setView('login');
                        } else {
                          setBlockedExam(null);
                          setShowPaymentModal(true);
                        }
                      }}
                      className={`w-full py-3 rounded-xl font-extrabold text-xs transition-all shadow-md active:scale-98 ${
                        plan.id === '6_months'
                          ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white shadow-amber-500/25 ring-1 ring-amber-400/40'
                          : plan.id === '30_days'
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-emerald-500/25 ring-1 ring-emerald-400/40'
                          : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white border border-slate-700'
                      }`}
                    >
                      {user ? 'প্যাকেজটি সাবস্ক্রাইব করুন' : 'লগইন করে সাবস্ক্রাইব করুন'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600 dark:text-slate-400 font-bold pt-2">
            <span>🔒 বিকাশ / নগদ / রকেট / উপায় ম্যানুয়াল পেমেন্ট</span>
            <span>•</span>
            <span>⚡ এডমিন ভেরিফিকেশন ও প্রিমিয়াম অ্যাক্টিভেশন</span>
            <span>•</span>
            <span>📞 ২৪/৭ কাস্টমার সাপোর্ট</span>
          </div>

        </div>
      </section>

      {/* 5. Top Students Leaderboard & Student Reviews (Side by Side Grid for Desktop) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
        
        {/* Top Students Leaderboard */}
        <div className="lg:col-span-6 space-y-6">
          <Leaderboard
            results={results}
            exams={exams}
            currentUser={user}
            limit={10}
            title="মেধাবী শিক্ষার্থী লিডারবোর্ড"
            showTabs={true}
            initialTab="overall"
          />
        </div>

        {/* Student Reviews */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Star className="h-6 w-6 text-amber-500 fill-current" />
              আমাদের শিক্ষার্থীদের মতামত
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">শিক্ষার্থীরা আমাদের প্ল্যাটফর্ম সম্পর্কে যা বলছেন।</p>
          </div>

          <div className="space-y-4">
            {MOCK_REVIEWS.map((review) => (
              <div
                key={review.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={review.avatar}
                      alt={review.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 leading-tight">
                        {review.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{review.role}</p>
                    </div>
                  </div>
                  
                  {/* Stars */}
                  <div className="flex items-center gap-0.5 text-amber-500">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span className="text-xs font-bold ml-1 text-slate-800 dark:text-slate-200">{review.rating}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed italic">
                  "{review.text}"
                </p>
              </div>
            ))}
          </div>
        </div>

      </section>
      
      {/* 6. Frequently Asked Questions (FAQ Section) */}
      <FaqSection isStandAlone={false} setView={setView} />

      {/* Manual Mobile Banking Payment Modal */}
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

      {/* Subject Q&A & Practice Modal */}
      {practiceSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden h-[95vh] sm:h-[92vh] flex flex-col">
            
            {/* Top Compact Header - Reduced blank space for maximum question visibility */}
            <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 bg-gradient-to-r from-primary/10 via-emerald-500/5 to-transparent border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="p-1.5 sm:p-2 bg-primary text-white rounded-xl shadow-xs shrink-0">
                  <BookMarked className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {practiceSubject}
                  </h3>
                  <span className="text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/20 shrink-0">
                    মোট {activePracticeQuestions.length}টি প্রশ্ন
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleStartCustomExam(selectedExamCount)}
                  disabled={activePracticeQuestions.length === 0}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50"
                  title="নির্বাচিত প্রশ্নের সংখ্যা অনুযায়ী মডেল টেস্ট শুরু করুন"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{Math.min(selectedExamCount, activePracticeQuestions.length || selectedExamCount)}টি প্রশ্নে পরীক্ষা শুরু করুন</span>
                </button>
                <button
                  onClick={() => setPracticeSubject(null)}
                  className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="বন্ধ করুন"
                >
                  <X className="h-4 w-4 sm:h-5 sm:w-5" />
                </button>
              </div>
            </div>

            {/* Action & Filter Toolbar */}
            <div className="px-3.5 py-2 sm:px-5 sm:py-2.5 bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0">
              {/* Left: Mode Tabs */}
              <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shrink-0">
                <button
                  onClick={() => setPracticeTab('qa')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    practiceTab === 'qa'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>প্রশ্ন ও উত্তর (ব্যাখ্যা)</span>
                </button>
                <button
                  onClick={() => setPracticeTab('interactive')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    practiceTab === 'interactive'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>অনুশীলন / কুইজ</span>
                </button>
              </div>

              {/* Right: Question Count Selector & Inline Search */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-between md:justify-end flex-1">
                {/* Specific Question Count Selection for Exam */}
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    পরীক্ষার প্রশ্ন সংখ্যা:
                  </span>
                  <div className="flex items-center gap-1">
                    {[5, 10, 15, 20].filter(c => c <= Math.max(5, activePracticeQuestions.length)).map(count => (
                      <button
                        key={count}
                        onClick={() => setSelectedExamCount(count)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all ${
                          selectedExamCount === count
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {count}টি
                      </button>
                    ))}
                    {activePracticeQuestions.length > 0 && (
                      <button
                        onClick={() => setSelectedExamCount(activePracticeQuestions.length)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all ${
                          selectedExamCount === activePracticeQuestions.length
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        সবগুলো ({activePracticeQuestions.length})
                      </button>
                    )}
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
                      onClick={() => setPracticeSearch('')}
                      className="absolute right-2 top-1.5 text-xs text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Mobile Button to Start Exam */}
                <button
                  onClick={() => handleStartCustomExam(selectedExamCount)}
                  disabled={activePracticeQuestions.length === 0}
                  className="sm:hidden flex items-center justify-center gap-1.5 w-full py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl text-xs font-bold shadow-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{Math.min(selectedExamCount, activePracticeQuestions.length || selectedExamCount)}টি প্রশ্নে পরীক্ষা শুরু করুন</span>
                </button>
              </div>
            </div>

            {/* Interactive Mode Score Tracking Ribbon */}
            {practiceTab === 'interactive' && (
              <div className="px-3.5 py-1.5 sm:px-5 bg-emerald-50/70 dark:bg-emerald-950/20 border-b border-emerald-100 dark:border-emerald-900/30 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                <div className="flex items-center gap-3">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> সঠিক: {
                      Object.entries(interactiveAnswers).filter(([qId, ansIdx]) => {
                        const it = activePracticeQuestions.find(i => i.question.id === qId);
                        return it && it.question.correctAnswer === ansIdx;
                      }).length
                    }
                  </span>
                  <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                    <X className="h-3.5 w-3.5" /> ভুল: {
                      Object.entries(interactiveAnswers).filter(([qId, ansIdx]) => {
                        const it = activePracticeQuestions.find(i => i.question.id === qId);
                        return it && it.question.correctAnswer !== ansIdx;
                      }).length
                    }
                  </span>
                  <span className="text-slate-400 font-medium">
                    উত্তর দেওয়া হয়েছে: {Object.keys(interactiveAnswers).length}/{activePracticeQuestions.length}
                  </span>
                </div>
                {Object.keys(interactiveAnswers).length > 0 && (
                  <button
                    onClick={() => setInteractiveAnswers({})}
                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>উত্তর রিসেট করুন</span>
                  </button>
                )}
              </div>
            )}

            {/* Questions Content List (Scrollable - Expanded screen area for Questions & Answers) */}
            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 sm:space-y-6 flex-1">
              {activePracticeQuestions.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <FileText className="h-10 w-10 mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">এই বিষয়ে বর্তমানে কোনো প্রশ্ন যুক্ত নেই।</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">ডাটাবেজে নতুন পরীক্ষা বা প্রশ্ন যুক্ত হলে এখানে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।</p>
                </div>
              ) : (
                activePracticeQuestions.map((item, idx) => {
                  const q = item.question;
                  const selectedOpt = interactiveAnswers[q.id];
                  const optionLabels = ['ক', 'খ', 'গ', 'ঘ'];

                  return (
                    <div
                      key={`${q.id}-${idx}`}
                      className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-5 hover:border-primary/40 shadow-sm transition-all"
                    >
                      {/* Question Top Metadata */}
                      <div className="flex items-center justify-between text-xs font-bold text-slate-400 border-b border-slate-200/60 dark:border-slate-800 pb-3">
                        <span className="text-primary bg-primary/10 px-2.5 py-1 rounded-lg">
                          প্রশ্ন নং {idx + 1}
                        </span>
                        <span className="text-slate-500 font-medium">
                          উৎস: {item.examTitle}
                        </span>
                      </div>

                      {/* Question Title */}
                      <h4 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-relaxed sm:leading-loose pt-1">
                        {shouldRenderMath(q.text, q.subject || practiceSubject) ? (
                          <MathRichText text={q.text} inline />
                        ) : (
                          q.text
                        )}
                      </h4>

                      {/* Options Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-2">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctAnswer;
                          const isSelectedByUser = selectedOpt === optIdx;
                          const optHasMath = shouldRenderMath(opt, q.subject || practiceSubject);

                          if (practiceTab === 'qa') {
                            // Standard Q&A mode: Always highlight correct answer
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
                                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isCorrect ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                                  }`}>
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
                          } else {
                            // Interactive Practice Mode
                            let btnStyle = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-primary/50';
                            
                            if (selectedOpt !== undefined) {
                              if (isCorrect) {
                                btnStyle = 'bg-emerald-500/15 border-emerald-500 text-emerald-950 dark:text-emerald-200 font-bold';
                              } else if (isSelectedByUser && !isCorrect) {
                                btnStyle = 'bg-rose-500/15 border-rose-500 text-rose-950 dark:text-rose-200 font-bold';
                              }
                            }

                            return (
                              <button
                                key={optIdx}
                                onClick={() => {
                                  if (selectedOpt === undefined) {
                                    setInteractiveAnswers(prev => ({ ...prev, [q.id]: optIdx }));
                                  }
                                }}
                                className={`p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm text-left transition-all flex items-center justify-between min-h-[48px] ${btnStyle}`}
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
                          }
                        })}
                      </div>

                      {/* Explanation Box */}
                      {q.explanation && (practiceTab === 'qa' || selectedOpt !== undefined) && (
                        <div className="p-4 sm:p-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-2 mt-3 animate-fade-in">
                          <p className="font-bold flex items-center gap-1.5 text-xs sm:text-sm text-amber-700 dark:text-amber-400">
                            <Sparkles className="h-4 w-4" />
                            <span>উত্তর বিশ্লেষণ & ব্যাখ্যা:</span>
                          </p>
                          {shouldRenderMath(q.explanation, q.subject || practiceSubject) ? (
                            <MathRichText
                              text={q.explanation}
                              className="leading-relaxed sm:leading-loose text-slate-800 dark:text-amber-100/90"
                            />
                          ) : (
                            <p className="leading-relaxed sm:leading-loose text-slate-800 dark:text-amber-100/90 whitespace-pre-line">{q.explanation}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Bottom Footer */}
            <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold hidden sm:inline">
                {practiceSubject} বিষয়ে মোট {activePracticeQuestions.length}টি প্রশ্ন সংরক্ষিত আছে
              </span>
              
              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  onClick={() => {
                    const targetSub = practiceSubject;
                    setPracticeSubject(null);
                    setSelectedSubject(targetSub);
                    const el = document.getElementById('featured-exams');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="flex-1 sm:flex-none px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <span>সকল লাইভ পরীক্ষা</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <button
                  onClick={() => handleStartCustomExam(selectedExamCount)}
                  disabled={activePracticeQuestions.length === 0}
                  className="flex-1 sm:flex-none px-4 sm:px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{Math.min(selectedExamCount, activePracticeQuestions.length || selectedExamCount)}টি প্রশ্নে পরীক্ষা দিন</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 8. Ministry Question Bank Interactive Practice Modal */}
      {activeMinistryBank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-up">
            
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-primary/20 text-primary-light border border-primary/30 text-[11px] font-extrabold rounded-md">
                    🏢 {activeMinistryBank.ministryName}
                  </span>
                  <span className="text-xs text-slate-400 font-semibold">
                    {activeMinistryBank.questions.length} টি প্রশ্ন
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold leading-snug">
                  {activeMinistryBank.title}
                </h3>
              </div>

              <button
                onClick={() => setActiveMinistryBank(null)}
                className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-xl transition-all"
                title="বন্ধ করুন"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Sub-Header Tabs */}
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setMbPracticeTab('qa')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                    mbPracticeTab === 'qa'
                      ? 'bg-primary text-white shadow-md'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  📖 উত্তর ও বিশদ সমাধান
                </button>
                <button
                  onClick={() => setMbPracticeTab('interactive')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                    mbPracticeTab === 'interactive'
                      ? 'bg-primary text-white shadow-md'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  ⚡ ইন্টারেক্টিভ সেলফ-টেস্ট
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPdfBankToDownload(activeMinistryBank)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-black shadow-2xs transition-all cursor-pointer"
                  title="এই প্রশ্ন ব্যাংকটি PDF আকারে ডাউনলোড করুন"
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>PDF ডাউনলোড</span>
                </button>

                <button
                  onClick={() => {
                    const bankToStart = activeMinistryBank;
                    setActiveMinistryBank(null);
                    handleStartMinistryExam(bankToStart);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition-all"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>⏱️ পরীক্ষা মোডে সুইচ করুন</span>
                </button>
              </div>
            </div>

            {/* Questions Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-grow">
              {activeMinistryBank.questions.map((q, qIdx) => {
                const selectedOpt = mbUserAnswers[q.id];
                const optionLabels = ['ক', 'খ', 'গ', 'ঘ'];

                return (
                  <div
                    key={q.id || qIdx}
                    className="p-5 bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-relaxed">
                        <span className="text-primary mr-1 bg-primary/10 px-2 py-0.5 rounded-lg text-xs font-extrabold">
                          প্রশ্ন {qIdx + 1}
                        </span>{' '}
                        {shouldRenderMath(q.text, q.subject) ? (
                          <MathRichText text={q.text} inline />
                        ) : (
                          q.text
                        )}
                      </h4>
                      {q.subject && (
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded-md shrink-0">
                          {q.subject}
                        </span>
                      )}
                    </div>

                    {/* Options Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctAnswer;
                        const isSelectedByUser = selectedOpt === optIdx;
                        const optHasMath = shouldRenderMath(opt, q.subject);

                        if (mbPracticeTab === 'qa') {
                          // Standard QA View
                          return (
                            <div
                              key={optIdx}
                              className={`p-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between ${
                                isCorrect
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold shadow-sm'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                  isCorrect ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                }`}>
                                  {optionLabels[optIdx]}
                                </span>
                                <span>{optHasMath ? <MathRichText text={opt} inline /> : opt}</span>
                              </div>
                              {isCorrect && (
                                <span className="text-[10px] bg-emerald-500 text-white px-2 py-0.5 rounded font-extrabold">
                                  সঠিক উত্তর
                                </span>
                              )}
                            </div>
                          );
                        } else {
                          // Interactive practice mode
                          let btnStyle = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-primary/50';

                          if (selectedOpt !== undefined) {
                            if (isCorrect) {
                              btnStyle = 'bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold';
                            } else if (isSelectedByUser && !isCorrect) {
                              btnStyle = 'bg-rose-500/15 border-rose-500 text-rose-900 dark:text-rose-200 font-bold';
                            }
                          }

                          return (
                            <button
                              key={optIdx}
                              onClick={() => {
                                if (selectedOpt === undefined) {
                                  setMbUserAnswers(prev => ({ ...prev, [q.id]: optIdx }));
                                }
                              }}
                              className={`p-3 rounded-xl border text-xs sm:text-sm text-left transition-all flex items-center justify-between ${btnStyle}`}
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center text-[10px] font-bold">
                                  {optionLabels[optIdx]}
                                </span>
                                <span>{optHasMath ? <MathRichText text={opt} inline /> : opt}</span>
                              </div>
                              {selectedOpt !== undefined && isCorrect && (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                              )}
                              {selectedOpt !== undefined && isSelectedByUser && !isCorrect && (
                                <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                              )}
                            </button>
                          );
                        }
                      })}
                    </div>

                    {/* Explanation Box */}
                    {q.explanation && (mbPracticeTab === 'qa' || selectedOpt !== undefined) && (
                      <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-1.5 animate-fade-in">
                        <p className="font-bold flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                          <Sparkles className="h-4 w-4" />
                          <span>বিশদ সমাধান ও ব্যাখ্যা:</span>
                        </p>
                        {shouldRenderMath(q.explanation, q.subject) ? (
                          <MathRichText
                            text={q.explanation}
                            className="leading-relaxed text-slate-800 dark:text-amber-100/90"
                          />
                        ) : (
                          <p className="leading-relaxed text-slate-800 dark:text-amber-100/90 whitespace-pre-line">{q.explanation}</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Modal Bottom Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                মোট {activeMinistryBank.questions.length} টি প্রশ্ন অনুশীলনের জন্য প্রস্তুত
              </span>
              <button
                onClick={() => {
                  const bankToStart = activeMinistryBank;
                  setActiveMinistryBank(null);
                  handleStartMinistryExam(bankToStart);
                }}
                className="px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-extrabold shadow-md transition-all flex items-center justify-center gap-2"
              >
                <span>⏱️ রিয়েল-টাইম পরীক্ষা দিন</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 8. Live Exam Share Modal */}
      {sharingExam && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setSharingExam(null)}
        >
          <div 
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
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
                onClick={() => setSharingExam(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="বন্ধ করুন"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Exam Details Card */}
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

            {/* Social Share Buttons */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                সোশ্যাল মিডিয়ায় সরাসরি শেয়ার
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {/* WhatsApp */}
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`🔥 মেধা জব পোর্টালে লাইভ পরীক্ষা "${sharingExam.title}" চলছে! অংশ নিন:\n${getExamShareUrl(sharingExam)}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">💬</span>
                  <span>হোয়াটসঅ্যাপ</span>
                </a>

                {/* Facebook */}
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getExamShareUrl(sharingExam))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-blue-50/80 hover:bg-blue-100/80 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">📘</span>
                  <span>ফেসবুক</span>
                </a>

                {/* Telegram */}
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

            {/* Copy Link Section */}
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
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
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

            {/* Footer Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSharingExam(null)}
                className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8.5. Ministry Bank Share Modal */}
      {sharingMinistryBank && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setSharingMinistryBank(null)}
        >
          <div 
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-primary dark:text-emerald-400 rounded-2xl border border-emerald-100 dark:border-emerald-900/50">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100">
                    প্রশ্ন ব্যাংক শেয়ার করুন
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    বন্ধুদের সাথে প্রশ্ন ব্যাংকটি শেয়ার করুন
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSharingMinistryBank(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="বন্ধ করুন"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Bank Details Card */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
                  🏢 {sharingMinistryBank.ministryName}
                </span>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-full dark:bg-emerald-950/70 dark:text-emerald-300">
                  {toBengaliDigits(sharingMinistryBank.questions?.length || sharingMinistryBank.totalQuestions || 0)} টি প্রশ্ন
                </span>
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {sharingMinistryBank.title}
              </h4>
            </div>

            {/* Social Share Buttons */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                সোশ্যাল মিডিয়ায় সরাসরি শেয়ার
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {/* WhatsApp */}
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`🔥 মেধা জব পোর্টালে ${sharingMinistryBank.ministryName}-এর "${sharingMinistryBank.title}" প্রশ্ন ব্যাংকটি পরীক্ষা ও অনুশীলনের জন্য দেখুন:\n${getBankShareUrl(sharingMinistryBank)}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">💬</span>
                  <span>হোয়াটসঅ্যাপ</span>
                </a>

                {/* Facebook */}
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getBankShareUrl(sharingMinistryBank))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-blue-50/80 hover:bg-blue-100/80 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">📘</span>
                  <span>ফেসবুক</span>
                </a>

                {/* Telegram */}
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(getBankShareUrl(sharingMinistryBank))}&text=${encodeURIComponent(`🔥 মেধা জব পোর্টালে ${sharingMinistryBank.ministryName}-এর "${sharingMinistryBank.title}" প্রশ্ন ব্যাংকটি দেখুন!`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center p-3 rounded-2xl bg-sky-50/80 hover:bg-sky-100/80 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 border border-sky-200/80 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 font-bold text-xs transition-all active:scale-95"
                >
                  <span className="text-base mb-1">✈️</span>
                  <span>টেলিগ্রাম</span>
                </a>
              </div>
            </div>

            {/* Copy Link Section */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                প্রশ্ন ব্যাংকের লিংক কপি করুন
              </span>
              <div className="flex items-center gap-2 p-1.5 pl-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80">
                <span className="text-xs text-slate-700 dark:text-slate-300 truncate flex-1 font-mono select-all">
                  {getBankShareUrl(sharingMinistryBank)}
                </span>
                <button
                  type="button"
                  onClick={() => copyShareLink(getBankShareUrl(sharingMinistryBank))}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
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

            {/* Footer Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSharingMinistryBank(null)}
                className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Question Bank PDF Download Modal */}
      <QuestionBankPdfModal
        bank={pdfBankToDownload}
        isOpen={!!pdfBankToDownload}
        onClose={() => setPdfBankToDownload(null)}
      />
    </div>
  );
}
