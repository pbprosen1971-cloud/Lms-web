/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Exam, ExamResult, PaymentPlan, Question, UserProfile } from '../types';
import { compareLiveExams } from '../services/firestoreService';
import { isScheduledLiveTimeReached } from './dateUtils';
import { matchesExamId, normalizeNumericExamId } from './examIdUtils';
import { detectQuestionSubject } from './subjectClassifier';

export interface DoptorConfig {
  name: string;
  viewKey: string;
  routePath: string;
  aliases: string[];
  subtitle: string;
  iconName: 'GraduationCap' | 'Briefcase' | 'Award' | 'FileCheck' | 'School' | 'Stethoscope';
  colorClass: string;
}

export const DOPTOR_CONFIGS: DoptorConfig[] = [
  {
    name: 'BCS',
    viewKey: 'doptor-bcs',
    routePath: '/bcs',
    aliases: ['/bcs'],
    subtitle: 'বিসিএস প্রিলিমিনারি স্পেশাল মডেল টেস্ট, লাইভ পরীক্ষা ও প্রশ্ন ব্যাংক',
    iconName: 'GraduationCap',
    colorClass: 'from-rose-500/10 to-rose-500/20 text-rose-600 dark:text-rose-400',
  },
  {
    name: 'Bank',
    viewKey: 'doptor-bank',
    routePath: '/bank',
    aliases: ['/bank', '/bank-job'],
    subtitle: 'সরকারি ও বেসরকারি ব্যাংক নিয়োগ পরীক্ষার লাইভ মডেল টেস্ট ও প্রশ্ন সমাধান',
    iconName: 'Briefcase',
    colorClass: 'from-indigo-500/10 to-indigo-500/20 text-indigo-600 dark:text-indigo-400',
  },
  {
    name: '11th - 20th Grade Job',
    viewKey: 'doptor-11th-20th-grade-job',
    routePath: '/11th-20th-grade-job',
    aliases: ['/11th-20th-grade-job', '/11th-20th-grade', '/11th-20th-grade-jobs'],
    subtitle: '১১তম-২০তম গ্রেড সরকারি চাকরি পরীক্ষার লাইভ মডেল টেস্ট ও প্রশ্ন অনুশীলন',
    iconName: 'Award',
    colorClass: 'from-orange-500/10 to-orange-500/20 text-orange-600 dark:text-orange-400',
  },
  {
    name: 'NTRCA - নিবন্ধন',
    viewKey: 'doptor-ntrca',
    routePath: '/ntrca',
    aliases: ['/ntrca', '/ntrca-nibondhon', '/ntrca-নিবন্ধন'],
    subtitle: 'বেসরকারি শিক্ষক নিবন্ধন (NTRCA) পরীক্ষার স্পেশাল লাইভ মডেল টেস্ট ও প্রশ্ন ব্যাংক',
    iconName: 'FileCheck',
    colorClass: 'from-sky-500/10 to-sky-500/20 text-sky-600 dark:text-sky-400',
  },
  {
    name: 'Primary',
    viewKey: 'doptor-primary',
    routePath: '/primary',
    aliases: ['/primary', '/primary-teacher'],
    subtitle: 'প্রাথমিক সহকারী শিক্ষক নিয়োগ পরীক্ষার লাইভ মডেল টেস্ট ও প্রশ্ন সমাধান',
    iconName: 'School',
    colorClass: 'from-teal-500/10 to-teal-500/20 text-teal-600 dark:text-teal-400',
  },
  {
    name: 'Nurse 10th Grade (BPSC)',
    viewKey: 'doptor-nurse-10th-grade-bpsc',
    routePath: '/nurse-10th-grade-bpsc',
    aliases: ['/nurse-10th-grade-bpsc', '/nurse-9th-10th-grade', '/nurse-grade-9-10', '/nurse', '/nursing'],
    subtitle: 'সিনিয়র স্টাফ নার্স ও মিডওয়াইফারি (১০ম গ্রেড - BPSC) পরীক্ষার লাইভ মডেল টেস্ট ও নার্সিং প্রশ্ন ব্যাংক',
    iconName: 'Stethoscope',
    colorClass: 'from-pink-500/10 to-pink-500/20 text-pink-600 dark:text-pink-400',
  },
];

export const DOPTOR_NAMES = DOPTOR_CONFIGS.map((d) => d.name);

export const DEFAULT_DOPTOR_PAYMENT_PLAN: PaymentPlan = {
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
    'স্টাডি ম্যাটেরিয়াল আনলক',
  ],
};

export function getDoptorByName(name: string): DoptorConfig | undefined {
  return DOPTOR_CONFIGS.find((d) => d.name === name);
}

export function getDoptorByView(view: string): DoptorConfig | undefined {
  return DOPTOR_CONFIGS.find((d) => d.viewKey === view);
}

export function getDoptorByPath(pathname: string): DoptorConfig | undefined {
  let clean = pathname.toLowerCase().replace(/\/$/, '') || '/';
  try {
    clean = decodeURIComponent(clean).toLowerCase();
  } catch {
    // keep clean
  }
  return DOPTOR_CONFIGS.find((d) => d.aliases.includes(clean));
}

export function doesExamBelongToDoptor(exam: Exam, doptorName: string): boolean {
  const examSub = (exam.subject || '').trim();
  const examTitle = (exam.title || '').trim();

  if (doptorName === 'Primary') {
    return (
      examSub === 'Primary' ||
      examSub === 'প্রাথমিক সহকারী শিক্ষক' ||
      (examSub === 'প্রাথমিক' && !examTitle.includes('গণিত') && !examTitle.includes('বাংলা'))
    );
  }
  if (doptorName === 'BCS') {
    return (
      examSub.toUpperCase().includes('BCS') ||
      examTitle.toUpperCase().includes('BCS') ||
      examSub.includes('বিসিএস') ||
      examTitle.includes('বিসিএস')
    );
  }
  if (doptorName === 'Bank') {
    return (
      examSub.toLowerCase().includes('bank') ||
      examTitle.toLowerCase().includes('bank') ||
      examSub.includes('ব্যাংক') ||
      examTitle.includes('ব্যাংক')
    );
  }
  if (doptorName === '11th - 20th Grade Job') {
    const isNurse =
      examSub.toLowerCase().includes('nurse') ||
      examSub.toLowerCase().includes('nursing') ||
      examSub.includes('নার্স') ||
      examSub.includes('মিডওয়াইফ') ||
      examSub.includes('মিডওয়াইফ') ||
      examTitle.toLowerCase().includes('nurse') ||
      examTitle.toLowerCase().includes('nursing') ||
      examTitle.includes('নার্স') ||
      examTitle.includes('মিডওয়াইফ') ||
      examTitle.includes('মিডওয়াইফ');
    if (isNurse) return false;
    return (
      examSub.toLowerCase().includes('11th') ||
      examSub.toLowerCase().includes('grade') ||
      examSub.includes('গ্রেড') ||
      examTitle.toLowerCase().includes('11th') ||
      examTitle.includes('গ্রেড')
    );
  }
  if (doptorName === 'Nurse 10th Grade (BPSC)') {
    return (
      examSub === 'Nurse 10th Grade (BPSC)' ||
      examSub === 'Nurse 9th & 10th Grade' ||
      examSub.toLowerCase().includes('nurse') ||
      examSub.toLowerCase().includes('nursing') ||
      examSub.includes('নার্স') ||
      examSub.includes('মিডওয়াইফ') ||
      examSub.includes('মিডওয়াইফ') ||
      examTitle.toLowerCase().includes('nurse') ||
      examTitle.toLowerCase().includes('nursing') ||
      examTitle.includes('নার্স') ||
      examTitle.includes('মিডওয়াইফ') ||
      examTitle.includes('মিডওয়াইফ')
    );
  }
  if (doptorName === 'NTRCA - নিবন্ধন') {
    return (
      examSub.toLowerCase().includes('ntrca') ||
      examSub.includes('নিবন্ধন') ||
      examTitle.toLowerCase().includes('ntrca') ||
      examTitle.includes('নিবন্ধন')
    );
  }
  return examSub === doptorName;
}

export function doesQuestionBelongToDoptor(q: Question, doptorName: string, exam?: Exam): boolean {
  let qSub = (q.subject || '').trim();
  if (!qSub || qSub === 'BCS' || qSub === 'Model Test' || qSub === 'বিসিএস') {
    if (exam && exam.subject && !DOPTOR_NAMES.includes(exam.subject)) {
      qSub = exam.subject;
    } else {
      qSub = detectQuestionSubject(q.text, q.options, q.explanation);
    }
  }

  if (qSub === doptorName) return true;

  if (doptorName === 'Primary') {
    return (
      qSub === 'Primary' ||
      qSub === 'প্রাথমিক সহকারী শিক্ষক' ||
      (exam ? exam.subject === 'Primary' || exam.subject === 'প্রাথমিক সহকারী শিক্ষক' : false)
    );
  }
  if (doptorName === 'BCS') {
    return (
      qSub === 'BCS' ||
      (exam ? exam.subject === 'BCS' || exam.title.toUpperCase().includes('BCS') || exam.title.includes('বিসিএস') : false)
    );
  }
  if (doptorName === 'Bank') {
    return (
      qSub === 'Bank' ||
      (exam ? exam.subject === 'Bank' || exam.title.toLowerCase().includes('bank') || exam.title.includes('ব্যাংক') : false)
    );
  }
  if (doptorName === '11th - 20th Grade Job') {
    const isNurse =
      exam
        ? exam.subject === 'Nurse 10th Grade (BPSC)' ||
          exam.subject === 'Nurse 9th & 10th Grade' ||
          exam.subject.toLowerCase().includes('nurse') ||
          exam.subject.toLowerCase().includes('nursing') ||
          exam.subject.includes('নার্স') ||
          exam.title.toLowerCase().includes('nurse') ||
          exam.title.toLowerCase().includes('nursing') ||
          exam.title.includes('নার্স')
        : false;
    if (isNurse) return false;
    return (
      qSub === '11th - 20th Grade Job' ||
      (exam
        ? exam.subject === '11th - 20th Grade Job' ||
          exam.title.toLowerCase().includes('11th') ||
          exam.title.includes('গ্রেড')
        : false)
    );
  }
  if (doptorName === 'Nurse 10th Grade (BPSC)') {
    return (
      qSub === 'Nurse 10th Grade (BPSC)' ||
      qSub === 'Nurse 9th & 10th Grade' ||
      qSub.toLowerCase().includes('nurse') ||
      qSub.toLowerCase().includes('nursing') ||
      qSub.includes('নার্স') ||
      (exam
        ? exam.subject === 'Nurse 10th Grade (BPSC)' ||
          exam.subject === 'Nurse 9th & 10th Grade' ||
          exam.subject.toLowerCase().includes('nurse') ||
          exam.subject.toLowerCase().includes('nursing') ||
          exam.subject.includes('নার্স') ||
          exam.title.toLowerCase().includes('nurse') ||
          exam.title.toLowerCase().includes('nursing') ||
          exam.title.includes('নার্স') ||
          exam.title.includes('মিডওয়াইফ') ||
          exam.title.includes('মিডওয়াইফ')
        : false)
    );
  }
  if (doptorName === 'NTRCA - নিবন্ধন') {
    return (
      qSub === 'NTRCA - নিবন্ধন' ||
      (exam
        ? exam.subject === 'NTRCA - নিবন্ধন' ||
          exam.title.toLowerCase().includes('ntrca') ||
          exam.title.includes('নিবন্ধন')
        : false)
    );
  }
  return false;
}

export function getQuestionsForDoptor(
  exams: Exam[],
  doptorName: string
): { question: Question; examTitle: string }[] {
  const result: { question: Question; examTitle: string }[] = [];

  exams.forEach((exam) => {
    if (exam.status === 'upcoming' && exam.isPublished === false) return;

    if (exam.questions && exam.questions.length > 0) {
      exam.questions.forEach((q) => {
        if (doesQuestionBelongToDoptor(q, doptorName, exam)) {
          if (!result.some((it) => (it.question.id && it.question.id === q.id) || it.question.text === q.text)) {
            result.push({
              question: q,
              examTitle: exam.title,
            });
          }
        }
      });
    }
  });

  return result;
}

export function getLiveExamsForDoptor(exams: Exam[], doptorName: string): Exam[] {
  const now = Date.now();
  const list = exams.filter((exam) => {
    if (!doesExamBelongToDoptor(exam, doptorName)) return false;
    if (exam.status === 'archive' || exam.status === 'archived') return false;

    const archStr = exam.archiveDateTime || exam.archiveTime || (exam as any).archiveDate;
    if (archStr && archStr.trim()) {
      const archDate = new Date(archStr);
      if (!isNaN(archDate.getTime()) && now >= archDate.getTime()) {
        return false;
      }
    }

    if (exam.status === 'upcoming') {
      return isScheduledLiveTimeReached(exam.startTime, (exam as any).examDateTime);
    }

    return exam.status === 'live';
  });

  return [...list].sort(compareLiveExams);
}

export function isExamSubmittedByUser(
  examId: string,
  results: ExamResult[],
  user: UserProfile | null
): boolean {
  if (!examId) return false;
  const currentUid = user?.id || user?.uid;
  const currentEmail = user?.email?.toLowerCase().trim();
  const numericExamId = normalizeNumericExamId(examId);

  if (Array.isArray(results) && (currentUid || currentEmail)) {
    const found = results.some((r) => {
      if (!matchesExamId(r.examId, examId)) return false;
      return (
        (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
        (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail)
      );
    });
    if (found) return true;
  }

  try {
    const savedResults = localStorage.getItem('exam_results_sheet');
    if (savedResults) {
      const parsed = JSON.parse(savedResults);
      if (Array.isArray(parsed)) {
        const found = parsed.some((r: any) => {
          if (!matchesExamId(r.examId, examId)) return false;
          return (
            (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
            (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail)
          );
        });
        if (found) return true;
      }
    }
  } catch {}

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
    } catch {}
  }

  try {
    const browserSubs = JSON.parse(localStorage.getItem('medha_submitted_exam_ids') || '[]');
    if (Array.isArray(browserSubs) && browserSubs.some((id: string) => matchesExamId(id, examId))) {
      return true;
    }
  } catch {}

  return false;
}

export function getUserResultForExam(
  examId: string,
  results: ExamResult[],
  user: UserProfile | null
): ExamResult | undefined {
  if (!examId) return undefined;
  const currentUid = user?.id || user?.uid;
  const currentEmail = user?.email?.toLowerCase().trim();

  if (Array.isArray(results)) {
    const found = results.find((r) => {
      if (!matchesExamId(r.examId, examId)) return false;
      return (
        (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
        (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail)
      );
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
          return (
            (currentUid && (r.userId === currentUid || r.studentId === currentUid)) ||
            (currentEmail && r.studentEmail?.toLowerCase().trim() === currentEmail)
          );
        });
        if (found) return found;
      }
    }
  } catch {}

  return undefined;
}
