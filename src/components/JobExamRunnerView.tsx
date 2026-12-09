/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { scrollPageToTopInstant } from '../lib/scrollUtils';
import {
  Clock,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ArrowLeft,
  AlertTriangle,
  Award,
  BookOpen,
  ShieldAlert,
  Loader2,
  Send,
  RotateCcw,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  JobExamCourse,
  JobExamTest,
  JobExamQuestion,
  JobExamAttempt,
  JobExamAnswerKeyEntry,
  UserProfile,
} from '../types';
import {
  verifyJobCourseAccessOnServer,
  fetchJobExamQuestionsForStudent,
  submitAndGradeJobExamAttempt,
  fetchPostSubmitAnswerKeys,
} from '../services/jobExamBatchService';
import { toBengaliDigits } from '../lib/dateUtils';
import { shouldRenderMath, MathRichText } from '../lib/mathText';

interface JobExamRunnerViewProps {
  course: JobExamCourse;
  exam: JobExamTest;
  user: UserProfile;
  initialReviewAttempt?: JobExamAttempt | null;
  onBackToCourse: () => void;
}

const OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ'];

export default function JobExamRunnerView({
  course,
  exam,
  user,
  initialReviewAttempt = null,
  onBackToCourse,
}: JobExamRunnerViewProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [questions, setQuestions] = useState<JobExamQuestion[]>([]);
  const [userAnswers, setUserAnswers] = useState<Record<string, number>>({});
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(
    Math.max(1, Number(exam.durationMinutes || 30)) * 60
  );
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);

  // Completed / Review State
  const [completedAttempt, setCompletedAttempt] = useState<JobExamAttempt | null>(
    initialReviewAttempt
  );
  const [answersMap, setAnswersMap] = useState<Record<string, JobExamAnswerKeyEntry>>({});
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'wrong' | 'skipped'>('all');

  const startTimeRef = useRef<number>(Date.now());
  const submittedRef = useRef<boolean>(Boolean(initialReviewAttempt));

  const initExamSession = async (forceTakeNew = false) => {
    setLoading(true);
    setLoadError('');
    setAccessDenied(false);

    try {
      const hasAccess = await verifyJobCourseAccessOnServer(course.id);
      if (!hasAccess) {
        setAccessDenied(true);
        setLoading(false);
        return;
      }

      const qList = await fetchJobExamQuestionsForStudent(course.id, exam.id);
      setQuestions(qList);

      if (!forceTakeNew && initialReviewAttempt) {
        const keys = await fetchPostSubmitAnswerKeys(exam.id);
        setAnswersMap(keys);
        setCompletedAttempt(initialReviewAttempt);
        setUserAnswers(initialReviewAttempt.userAnswers || {});
        submittedRef.current = true;
      } else {
        setCompletedAttempt(null);
        setAnswersMap({});
        setUserAnswers({});
        setTimeLeftSeconds(Math.max(1, Number(exam.durationMinutes || 30)) * 60);
        startTimeRef.current = Date.now();
        submittedRef.current = false;
      }
    } catch (err: any) {
      console.error('Error loading Job Exam Runner:', err);
      setLoadError('পরীক্ষার প্রশ্নপত্র লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    scrollPageToTopInstant();
    initExamSession(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id, exam.id]);

  const isFirstAttemptModeRef = useRef(true);
  useEffect(() => {
    if (isFirstAttemptModeRef.current) {
      isFirstAttemptModeRef.current = false;
      return;
    }
    scrollPageToTopInstant();
  }, [Boolean(completedAttempt)]);

  // Countdown timer while actively taking exam
  useEffect(() => {
    if (loading || accessDenied || completedAttempt || submittedRef.current || questions.length === 0) {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!submittedRef.current) {
            handleFinalizeSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, accessDenied, completedAttempt, questions.length]);

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (completedAttempt || submitting) return;
    setUserAnswers((prev) => {
      if (prev[questionId] === optionIdx) {
        const next = { ...prev };
        delete next[questionId];
        return next;
      }
      return { ...prev, [questionId]: optionIdx };
    });
  };

  const handleFinalizeSubmit = async (autoTriggered = false) => {
    if (submittedRef.current || submitting) return;
    submittedRef.current = true;
    setSubmitting(true);
    setShowConfirmModal(false);

    try {
      const elapsedSeconds = Math.min(
        Number(exam.durationMinutes || 30) * 60,
        Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000))
      );

      const { attempt, answersMap: unlockedKeys } = await submitAndGradeJobExamAttempt({
        userId: user.uid || user.id,
        studentName: user.fullName || user.name || 'শিক্ষার্থী',
        studentEmail: user.email || '',
        courseId: course.id,
        exam,
        questions,
        userAnswers,
        timeSpentSeconds: autoTriggered
          ? Number(exam.durationMinutes || 30) * 60
          : elapsedSeconds,
      });

      setAnswersMap(unlockedKeys);
      setCompletedAttempt(attempt);
      scrollPageToTopInstant();
    } catch (err: any) {
      console.error('Submit Job Exam Attempt Error:', err);
      submittedRef.current = false;
      setLoadError(
        err?.message || 'উত্তরপত্র সাবমিট করতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় সাবমিট করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const answeredCount = useMemo(() => Object.keys(userAnswers).length, [userAnswers]);

  const subjectSummary = useMemo(() => {
    if (!completedAttempt) return [];
    const map: Record<string, { total: number; correct: number; wrong: number }> = {};
    for (const q of questions) {
      const subj = q.subject || 'সাধারণ';
      if (!map[subj]) map[subj] = { total: 0, correct: 0, wrong: 0 };
      map[subj].total++;
      const selected = completedAttempt.userAnswers?.[q.id];
      const key = answersMap[q.id];
      if (selected !== undefined) {
        if (key && selected === Number(key.correctAnswer)) {
          map[subj].correct++;
        } else {
          map[subj].wrong++;
        }
      }
    }
    return Object.entries(map).map(([subject, stats]) => ({
      subject,
      ...stats,
      accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
    }));
  }, [completedAttempt, questions, answersMap]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto" />
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
          পরীক্ষার প্রশ্নপত্র ও অ্যাক্সেস যাচাই করা হচ্ছে...
        </p>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-8 text-center space-y-4 shadow-lg">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            কোর্স অ্যাক্সেস অনুমোদিত নয়
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            এই পরীক্ষাটি শুধুমাত্র অনুমোদিত কোর্স ক্রেতাদের জন্য সংরক্ষিত। আপনার পেমেন্ট পেন্ডিং থাকলে অনুমোদনের পর পরীক্ষা শুরু করতে পারবেন।
          </p>
          <button
            type="button"
            onClick={onBackToCourse}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>কোর্স পেজে ফিরুন</span>
          </button>
        </div>
      </div>
    );
  }

  if (loadError && !completedAttempt) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-8 text-center space-y-4 shadow-lg">
          <AlertTriangle className="h-10 w-10 text-rose-600 mx-auto" />
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">সমস্যা হয়েছে</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => initExamSession(false)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold cursor-pointer"
            >
              আবার চেষ্টা করুন
            </button>
            <button
              type="button"
              onClick={onBackToCourse}
              className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
            >
              ফিরে যান
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // COMPLETED SCORECARD & SOLUTION VIEW
  // ==========================================
  if (completedAttempt) {
    const filteredQuestions = questions.filter((q) => {
      const selected = completedAttempt.userAnswers?.[q.id];
      const key = answersMap[q.id];
      const isCorrect = selected !== undefined && key && selected === Number(key.correctAnswer);
      const isWrong = selected !== undefined && (!key || selected !== Number(key.correctAnswer));
      if (reviewFilter === 'correct') return isCorrect;
      if (reviewFilter === 'wrong') return isWrong;
      if (reviewFilter === 'skipped') return selected === undefined;
      return true;
    });

    const pct =
      completedAttempt.totalPossibleMarks > 0
        ? Math.max(
            0,
            Math.round((completedAttempt.finalScore / completedAttempt.totalPossibleMarks) * 100)
          )
        : 0;

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToCourse}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>কোর্স পরীক্ষার তালিকায় ফিরুন</span>
          </button>

          <button
            type="button"
            onClick={() => initExamSession(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>পুনরায় অনুশীলন পরীক্ষা দিন</span>
          </button>
        </div>

        {/* Scorecard Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                <Award className="h-3.5 w-3.5" />
                {course.title}
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white pt-1">
                {completedAttempt.examTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                জমা দেওয়ার সময়:{' '}
                {new Date(completedAttempt.attemptDate).toLocaleString('bn-BD')}
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl px-6 py-4 text-center shrink-0">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                চূড়ান্ত প্রাপ্ত নম্বর (Final Score)
              </div>
              <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {toBengaliDigits(completedAttempt.finalScore)} /{' '}
                <span className="text-lg text-slate-500 dark:text-slate-400">
                  {toBengaliDigits(completedAttempt.totalPossibleMarks)}
                </span>
              </div>
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">
                সাফল্যের হার: {toBengaliDigits(pct)}%
              </div>
            </div>
          </div>

          {/* 6 KPI Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">মোট প্রশ্ন</div>
              <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
                {toBengaliDigits(completedAttempt.totalQuestions)}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">সঠিক উত্তর</div>
              <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-1">
                {toBengaliDigits(completedAttempt.correctAnswers)}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50">
              <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">ভুল উত্তর</div>
              <div className="text-xl font-black text-rose-700 dark:text-rose-300 tabular-nums mt-1">
                {toBengaliDigits(completedAttempt.wrongAnswers)}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">উত্তর দেননি</div>
              <div className="text-xl font-black text-slate-700 dark:text-slate-200 tabular-nums mt-1">
                {toBengaliDigits(completedAttempt.unansweredQuestions)}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">পজিটিভ মার্কস</div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                +{toBengaliDigits(completedAttempt.positiveMarks)}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">নেগেটিভ কাটা</div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-1">
                -{toBengaliDigits(completedAttempt.negativeMarks)}
              </div>
            </div>
          </div>

          {/* Subject-wise summary */}
          {subjectSummary.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                বিষয়ভিত্তিক পারফরম্যান্স
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {subjectSummary.map((s) => (
                  <div
                    key={s.subject}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {s.subject}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        সঠিক: {toBengaliDigits(s.correct)} / {toBengaliDigits(s.total)} • ভুল:{' '}
                        {toBengaliDigits(s.wrong)}
                      </p>
                    </div>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                      {toBengaliDigits(s.accuracy)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Review Questions & Explanations */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-emerald-600" />
              <span>ব্যাখ্যাসহ উত্তরপত্র রিভিউ</span>
            </h2>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `সবগুলো (${questions.length})` },
                  { id: 'correct', label: `সঠিক (${completedAttempt.correctAnswers})` },
                  { id: 'wrong', label: `ভুল (${completedAttempt.wrongAnswers})` },
                  { id: 'skipped', label: `ফাঁকা (${completedAttempt.unansweredQuestions})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    reviewFilter === tab.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {filteredQuestions.map((q) => {
              const selected = completedAttempt.userAnswers?.[q.id];
              const key = answersMap[q.id];
              const correctIdx = key ? Number(key.correctAnswer) : -1;
              const isCorrect = selected !== undefined && selected === correctIdx;
              const isSkipped = selected === undefined;

              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {q.subject}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                        {toBengaliDigits(q.questionNumber)}.{' '}
                        {shouldRenderMath(q.questionText, q.subject) ? (
                          <MathRichText text={q.questionText} inline />
                        ) : (
                          q.questionText
                        )}
                      </h3>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                        isSkipped
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          : isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isSkipped ? (
                        <>
                          <MinusCircle className="h-3.5 w-3.5" /> স্কিপড (০)
                        </>
                      ) : isCorrect ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> সঠিক (+{toBengaliDigits(exam.marksPerQuestion)})
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" /> ভুল (-{toBengaliDigits(exam.negativeMark)})
                        </>
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, idx) => {
                      const isRightOption = idx === correctIdx;
                      const isUserSelected = idx === selected;

                      let cls =
                        'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 text-slate-700 dark:text-slate-300';
                      if (isRightOption) {
                        cls =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-bold';
                      } else if (isUserSelected && !isRightOption) {
                        cls =
                          'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 font-bold';
                      }

                      return (
                        <div
                          key={idx}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 ${cls}`}
                        >
                          <span>
                            <strong className="mr-1.5">{OPTION_LABELS[idx]})</strong>
                            {shouldRenderMath(opt, q.subject) ? (
                              <MathRichText text={opt} inline />
                            ) : (
                              opt
                            )}
                          </span>
                          {isRightOption && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                          {isUserSelected && !isRightOption && (
                            <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {key?.explanation && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/40 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      <span className="font-extrabold text-emerald-700 dark:text-emerald-400 mr-1.5">
                        ব্যাখ্যা:
                      </span>
                      {shouldRenderMath(key.explanation, q.subject) ? (
                        <MathRichText
                          text={key.explanation}
                          className="mt-1.5 text-slate-900 dark:text-slate-100"
                        />
                      ) : (
                        key.explanation
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // ACTIVE EXAM TAKING INTERFACE
  // ==========================================
  const isLowTime = timeLeftSeconds <= 120;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Sticky Exam Top Bar */}
      <div className="sticky top-16 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span className="truncate">{course.title}</span>
          </div>
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
            {exam.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            <span>প্রশ্ন: {toBengaliDigits(questions.length)}টি</span>
            <span>•</span>
            <span>প্রতি সঠিক: +{toBengaliDigits(exam.marksPerQuestion)}</span>
            <span>•</span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              নেগেটিভ: -{toBengaliDigits(exam.negativeMark)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-3.5 py-2 rounded-xl border font-black text-sm sm:text-base flex items-center gap-2 tabular-nums ${
              isLowTime
                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 animate-pulse'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>{formatTimer(timeLeftSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            disabled={submitting || questions.length === 0}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>সাবমিট করুন</span>
          </button>
        </div>
      </div>

      {/* Main Content Layout: Questions List + Quick Palette */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          {questions.length === 0 ? (
            <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center text-sm text-slate-500">
              এই পরীক্ষায় এখনো কোনো প্রশ্ন যুক্ত করা হয়নি।
            </div>
          ) : (
            questions.map((q, idx) => {
              const selected = userAnswers[q.id];
              return (
                <div
                  key={q.id}
                  id={`job-q-${q.id}`}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5">
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900/50">
                        {q.subject}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                        {toBengaliDigits(idx + 1)}.{' '}
                        {shouldRenderMath(q.questionText, q.subject) ? (
                          <MathRichText text={q.questionText} inline />
                        ) : (
                          q.questionText
                        )}
                      </h3>
                    </div>
                    {selected !== undefined && (
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0 flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" /> উত্তরিত
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isPicked = selected === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectOption(q.id, optIdx)}
                          className={`text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium transition-all flex items-center gap-2.5 cursor-pointer ${
                            isPicked
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100 font-bold ring-2 ring-emerald-500/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                              isPicked
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600'
                            }`}
                          >
                            {OPTION_LABELS[optIdx]}
                          </span>
                          <span className="flex-1 leading-snug">
                            {shouldRenderMath(opt, q.subject) ? (
                              <MathRichText text={opt} inline />
                            ) : (
                              opt
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Side Progress & OMR Palette */}
        <div className="lg:col-span-4 lg:sticky lg:top-40 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              পরীক্ষার অগ্রগতি
            </h3>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
                <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {toBengaliDigits(answeredCount)}
                </div>
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  উত্তর দিয়েছেন
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-lg font-black text-slate-700 dark:text-slate-200 tabular-nums">
                  {toBengaliDigits(Math.max(0, questions.length - answeredCount))}
                </div>
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  বাকি রয়েছে
                </div>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5 max-h-60 overflow-y-auto pt-1">
              {questions.map((q, idx) => {
                const isDone = userAnswers[q.id] !== undefined;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(`job-q-${q.id}`);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className={`h-8 rounded-lg text-xs font-extrabold transition-colors cursor-pointer tabular-nums ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {toBengaliDigits(idx + 1)}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                disabled={submitting || questions.length === 0}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
              >
                পরীক্ষা সাবমিট করুন
              </button>
              <button
                type="button"
                onClick={onBackToCourse}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                পরে অংশগ্রহণ করুন (ফিরে যান)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Submit Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              পরীক্ষা সাবমিট করতে চান?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              আপনি মোট <strong>{toBengaliDigits(questions.length)}</strong>টি প্রশ্নের মধ্যে{' '}
              <strong className="text-emerald-600">{toBengaliDigits(answeredCount)}</strong>টি প্রশ্নের উত্তর দিয়েছেন
              {questions.length - answeredCount > 0 && (
                <span>
                  {' '}
                  এবং{' '}
                  <strong className="text-amber-600">
                    {toBengaliDigits(questions.length - answeredCount)}
                  </strong>
                  টি প্রশ্ন উত্তরবিহীন রয়েছে।
                </span>
              )}
              । সাবমিট করার পর তাৎক্ষণিক ফলাফল ও ব্যাখ্যা দেখতে পাবেন।
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={() => handleFinalizeSubmit(false)}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md cursor-pointer"
              >
                হ্যাঁ, সাবমিট করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
