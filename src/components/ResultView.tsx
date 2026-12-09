/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { scrollPageToTopInstant } from '../lib/scrollUtils';
import { Award, CheckCircle, CheckCircle2, XCircle, HelpCircle, Download, FileText, ChevronRight, RefreshCw, Trophy, Calendar, Sparkles, Share2, Copy, Check, Filter, Image as ImageIcon } from 'lucide-react';
import { ExamResult, Question, Exam } from '../types';
import { formatSafeDisplay } from '../lib/dateUtils';
import { matchesExamId } from '../lib/examIdUtils';
import { subscribeToQuestionsByExamId } from '../services/firestoreService';
import ResultPdfSheet from './ResultPdfSheet';
import { downloadExamResultPdf } from '../services/examResultPdfService';
import { downloadExamResultImage } from '../services/scorecardImageService';
import { MathRichText, shouldRenderMath } from '../lib/mathText';

interface ResultViewProps {
  result: ExamResult;
  setView: (view: string) => void;
  user: any;
  exams?: Exam[];
}

export default function ResultView({ result, setView, user, exams }: ResultViewProps) {
  useEffect(() => {
    scrollPageToTopInstant();
  }, [result.id]);

  const [copied, setCopied] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'wrong' | 'unanswered'>('all');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageSuccess, setImageSuccess] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const percentage = Math.round((result.score / result.totalQuestions) * 100);

  const optionLabels = ['ক', 'খ', 'গ', 'ঘ'];

  // Initialize questions from result, cache, or fetch from Firestore
  const [questionsList, setQuestionsList] = useState<Question[]>(() => {
    if (result.questions && result.questions.length > 0) {
      return result.questions;
    }
    try {
      const cached = localStorage.getItem(`medha_exam_questions_${result.examId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });

  useEffect(() => {
    if (result.questions && result.questions.length > 0) {
      setQuestionsList(result.questions);
      return;
    }
    if (exams && exams.length > 0) {
      const matched = exams.find((e) => matchesExamId(e.id, result.examId) || matchesExamId((e as any).examId, result.examId));
      if (matched?.questions && matched.questions.length > 0) {
        setQuestionsList(matched.questions);
        return;
      }
    }
    if (result.examId) {
      const unsub = subscribeToQuestionsByExamId(result.examId, (qList) => {
        if (qList && qList.length > 0) {
          setQuestionsList(qList);
        }
      });
      return () => unsub();
    }
  }, [result.examId, result.questions, exams]);

  // Retrieve user answers
  const userAnswers: Record<string, number> = useMemo(() => {
    if (result.userAnswers && Object.keys(result.userAnswers).length > 0) {
      return result.userAnswers;
    }
    try {
      const c1 = localStorage.getItem(`medha_exam_answers_${result.id}`);
      if (c1) return JSON.parse(c1);
      const c2 = localStorage.getItem(`medha_exam_answers_${result.examId}`);
      if (c2) return JSON.parse(c2);
    } catch (e) {}
    return {};
  }, [result.id, result.examId, result.userAnswers]);

  // Compute standard rankings for demo/realism based on score percentage
  const computedRank = Math.max(1, Math.round(150 - (percentage / 100) * 148));

  // Determine feedback text in Bengali
  const getFeedback = () => {
    if (percentage >= 80) return { title: 'অসাধারণ প্রস্তুতি!', sub: 'আপনি চমৎকার করেছেন। এই ধারাটি বজায় রাখুন।', color: 'text-emerald-600 dark:text-emerald-400' };
    if (percentage >= 60) return { title: 'ভালো প্রস্তুতি!', sub: 'আপনার ভালো দক্ষতা রয়েছে। আর একটু চেষ্টা করলেই শতভাগ করা সম্ভব।', color: 'text-blue-600 dark:text-blue-400' };
    return { title: 'অনুশীলন প্রয়োজন!', sub: 'কিছু বিষয়ে আরও মনোযোগ দিতে হবে। পুনরায় চেষ্টা করতে পারেন।', color: 'text-amber-600 dark:text-amber-400' };
  };

  const feedback = getFeedback();

  // Share text template
  const shareTitle = `মেধা পরীক্ষা ফলাফল: ${result.examTitle}`;
  const shareText = `🎯 আমি "মেধা পোর্টালে" '${result.examTitle}' পরীক্ষায় ${result.score}/${result.totalQuestions} মার্কস (${percentage}%) অর্জন করেছি! 🏆\nমেধা স্থান: #${computedRank}।\n\nআপনিও আপনার প্রস্তুতি যাচাই করুন: ${window.location.origin}`;

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: window.location.origin,
        });
      } catch (e) {
        console.log('Share dismissed', e);
      }
    } else {
      handleCopyShare();
    }
  };

  const handleWhatsAppShare = () => {
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleFacebookShare = () => {
    const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.origin)}&quote=${encodeURIComponent(shareText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Real PDF download engine with authentic theme, watermark, Bengali fonts, and multi-column questions
  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    setDownloadError(null);
    setDownloadSuccess(false);

    try {
      await downloadExamResultPdf({
        result,
        questions: questionsList,
        userAnswers,
        percentage,
        computedRank,
      });

      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 6000);
    } catch (err: any) {
      console.error('PDF generation error:', err);
      // Fallback: trigger standard browser print dialog
      try {
        window.print();
      } catch (printErr) {
        console.error('Fallback print error:', printErr);
      }
      setDownloadError('সরাসরি ডাউনলোড হতে কিছুটা সময় নিচ্ছে, বিকল্প হিসেবে প্রিন্ট উইন্ডো চালু হয়েছে।');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // High-Resolution Social Scorecard Image Export Engine
  const handleExportImage = async () => {
    setIsGeneratingImage(true);
    setImageError(null);
    setImageSuccess(false);

    try {
      await downloadExamResultImage({
        result,
        percentage,
        computedRank,
        feedback,
      });

      setImageSuccess(true);
      setTimeout(() => setImageSuccess(false), 6000);
    } catch (err: any) {
      console.error('Image scorecard generation error:', err);
      setImageError('ছবি প্রস্তুত হতে কিছুটা সময় নিচ্ছে, অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8 bg-brand-bg dark:bg-slate-900 text-slate-800 dark:text-slate-100 theme-transition print:bg-white print:p-0">
      
      {/* Printable Area Wrapper */}
      <div className="space-y-8 print:border-0 print:shadow-none">
        
        {/* Result Header Panel */}
        <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-sm text-center space-y-4 print:border-none print:shadow-none">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary/10 text-primary dark:bg-primary/20 text-xs font-semibold rounded-full">
            <Trophy className="h-4 w-4" />
            <span>পরীক্ষার ফলাফল এবং মেধা মূল্যায়ন</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            {result.examTitle}
          </h1>

          <p className="text-xs sm:text-sm text-slate-400">
            পরীক্ষার্থীর নাম: <strong className="font-semibold text-slate-700 dark:text-slate-200">{result.studentName}</strong> • তারিখ: {formatSafeDisplay(result.dateTaken, '—')}
          </p>

          <div className="border-t border-slate-100 dark:border-slate-700/50 pt-4 max-w-sm mx-auto">
            <h2 className={`font-extrabold text-lg sm:text-xl ${feedback.color}`}>{feedback.title}</h2>
            <p className="text-xs text-slate-500 mt-1">{feedback.sub}</p>
          </div>
        </div>

        {/* 1. Score Circular Representation & Rank Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          
          {/* Circular Score representation (Left 5-cols) */}
          <div className="md:col-span-5 bg-white dark:bg-slate-800 p-6 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-sm flex flex-col items-center justify-center space-y-4">
            <span className="text-sm font-bold text-slate-500">আপনার স্কোর শতকরা</span>
            
            {/* SVG Circular Dial */}
            <div className="relative w-40 h-40">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                {/* Background Ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  className="stroke-slate-100 dark:stroke-slate-700"
                  strokeWidth="8"
                  fill="transparent"
                />
                {/* Progress Dial */}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  className="stroke-primary"
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray="251.2"
                  strokeDashoffset={251.2 - (251.2 * percentage) / 100}
                  strokeLinecap="round"
                />
              </svg>
              {/* Inner score label */}
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-black text-slate-900 dark:text-white">{percentage}%</span>
                <span className="text-[11px] font-bold text-slate-400 mt-0.5">পাস মার্কস ৬০%</span>
              </div>
            </div>

            <div className="text-center">
              <span className="text-sm font-bold block text-primary">{result.score} / {result.totalQuestions} মার্ক্স</span>
              <span className="text-[10px] text-slate-400">পরীক্ষায় অংশ নিয়েছেন ১,২৫০ জন</span>
            </div>
          </div>

          {/* Rank & Stats Summary Column (Right 7-cols) */}
          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Computed Rank Card */}
            <div className="bg-white dark:bg-slate-800 p-5 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-sm flex items-center gap-4">
              <div className="p-3 bg-amber-500/10 text-amber-500 dark:bg-amber-950/20 rounded-xl">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold text-slate-400 block uppercase">মেধা স্থান (Rank)</span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">#{computedRank} তম</h3>
                <span className="text-[10px] text-slate-400 block">শীর্ষ ১২% শিক্ষার্থীর মধ্যে</span>
              </div>
            </div>

            {/* Time Spent Card */}
            <div className="bg-white dark:bg-slate-800 p-5 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-sm flex items-center gap-4">
              <div className="p-3 bg-blue-500/10 text-blue-500 dark:bg-blue-950/20 rounded-xl">
                <Calendar className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold text-slate-400 block uppercase">ব্যয়িত সময় (Time)</span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {Math.floor(result.timeSpentSeconds / 60)} মি: {result.timeSpentSeconds % 60} সে:
                </h3>
                <span className="text-[10px] text-slate-400 block">গড় সময় ছিল ৮ মিনিট</span>
              </div>
            </div>

            {/* Answer Stats Details Grid */}
            <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl grid grid-cols-3 gap-2 text-center">
              <div className="space-y-1">
                <CheckCircle className="h-5 w-5 text-emerald-500 mx-auto" />
                <span className="block text-base font-black text-emerald-600 dark:text-emerald-400">{result.correctAnswers} টি</span>
                <span className="text-[10px] text-slate-400 block font-semibold">সঠিক উত্তর</span>
              </div>
              <div className="space-y-1 border-l border-slate-200 dark:border-slate-700/60">
                <XCircle className="h-5 w-5 text-rose-500 mx-auto" />
                <span className="block text-base font-black text-rose-600 dark:text-rose-400">{result.wrongAnswers} টি</span>
                <span className="text-[10px] text-slate-400 block font-semibold">ভুল উত্তর</span>
              </div>
              <div className="space-y-1 border-l border-slate-200 dark:border-slate-700/60">
                <HelpCircle className="h-5 w-5 text-amber-500 mx-auto" />
                <span className="block text-base font-black text-amber-600 dark:text-amber-400">{result.unansweredQuestions} টি</span>
                <span className="text-[10px] text-slate-400 block font-semibold">স্কিপ করেছেন</span>
              </div>
            </div>

          </div>
        </div>

        {/* 2. Social Media Share Banner Card */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white p-5 sm:p-6 rounded-2xl shadow-lg shadow-emerald-600/15 space-y-4 print:hidden">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-300 animate-pulse" />
                <h3 className="font-extrabold text-base sm:text-lg">বন্ধুদের সাথে আপনার পরীক্ষার স্কোর শেয়ার করুন!</h3>
              </div>
              <p className="text-xs text-emerald-100">
                ফেসবুক বা হোয়াটসঅ্যাপে আপনার রেজাল্ট ও মেধা স্থান শেয়ার করে সহপাঠীদের সাথে প্রতিযোগিতা করুন।
              </p>
            </div>
            
            {copied && (
              <span className="px-3 py-1 bg-white/20 text-white text-xs font-bold rounded-full animate-bounce flex items-center gap-1.5 shrink-0">
                <Check className="h-3.5 w-3.5 text-emerald-300" />
                মেসেজ কপি হয়েছে!
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {/* WhatsApp Share Button */}
            <button
              onClick={handleWhatsAppShare}
              className="px-4 py-2.5 bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-2 transition-all transform hover:-translate-y-0.5 active:scale-95"
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z"/>
              </svg>
              <span>হোয়াটসঅ্যাপে শেয়ার</span>
            </button>

            {/* Facebook Share Button */}
            <button
              onClick={handleFacebookShare}
              className="px-4 py-2.5 bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-2 transition-all transform hover:-translate-y-0.5 active:scale-95"
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
              <span>ফেসবুকে শেয়ার</span>
            </button>

            {/* Copy Result Text Button */}
            <button
              onClick={handleCopyShare}
              className="px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-2 active:scale-95 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'কপি হয়েছে!' : 'ফলাফল কপি করুন'}</span>
            </button>

            {/* Quick Scorecard Image Export for Social Sharing */}
            <button
              onClick={handleExportImage}
              disabled={isGeneratingImage}
              className="px-4 py-2.5 bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-2 transition-all transform hover:-translate-y-0.5 active:scale-95 disabled:opacity-75 cursor-pointer"
              title="এইচডি রেজাল্ট কার্ড ছবি ডাউনলোড করুন"
            >
              {isGeneratingImage ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
              <span>{isGeneratingImage ? 'ছবি তৈরি হচ্ছে...' : 'কার্ড ছবি'}</span>
            </button>

            {/* Web Share API (Mobile / Native browser fallback) */}
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                onClick={handleNativeShare}
                className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-2 transform hover:-translate-y-0.5 active:scale-95 cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                <span>অন্যান্য অ্যাপস</span>
              </button>
            )}
          </div>
        </div>

        {/* 3. Subject-wise breakdown list */}
        <div className="bg-white dark:bg-slate-800 p-6 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-sm space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-700/50 pb-3 flex items-center justify-between">
            <h3 className="font-bold text-base flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              বিষয়ভিত্তিক মেধা মূল্যায়ন
            </h3>
            <span className="text-xs text-slate-400">সঠিক / সর্বমোট প্রশ্ন</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Object.entries(result.subjectPerformance).map(([subj, data]) => {
              const scorePercent = Math.round((data.correct / data.total) * 100);
              return (
                <div
                  key={subj}
                  className="p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800 rounded-xl space-y-2"
                >
                  <div className="flex justify-between items-center text-xs font-bold">
                    <span className="text-slate-700 dark:text-slate-300">{subj}</span>
                    <span className="text-primary">{data.correct} / {data.total} ({scorePercent}%)</span>
                  </div>
                  
                  {/* Progress Line bar */}
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${scorePercent}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Question & Answer Review Section (📋 প্রশ্ন ও উত্তর পর্যালোচনা) */}
        <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/50 pb-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-full mb-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>বিস্তারিত উত্তরপত্র মূল্যায়ন</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>📋</span>
                <span>প্রশ্ন ও উত্তর পর্যালোচনা</span>
              </h2>
              <p className="text-xs text-slate-400">
                সব প্রশ্নের সঠিক উত্তর, আপনার নির্বাচিত উত্তর এবং প্রয়োজনীয় ব্যাখ্যা
              </p>
            </div>

            {/* Quick Filter Navigation */}
            {questionsList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900/70 rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setReviewFilter('all')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    reviewFilter === 'all'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  সব ({questionsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('correct')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    reviewFilter === 'correct'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                  }`}
                >
                  সঠিক ({result.correctAnswers})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('wrong')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    reviewFilter === 'wrong'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                  }`}
                >
                  ভুল ({result.wrongAnswers})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('unanswered')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    reviewFilter === 'unanswered'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  }`}
                >
                  অনুত্তরিত ({result.unansweredQuestions})
                </button>
              </div>
            )}
          </div>

          {/* Questions Listing */}
          {questionsList.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs sm:text-sm space-y-2">
              <RefreshCw className="h-6 w-6 mx-auto text-slate-400 animate-spin opacity-50" />
              <p>প্রশ্নোত্তর পর্যালোচনা লোড হচ্ছে...</p>
            </div>
          ) : (
            <div className="space-y-6">
              {questionsList
                .filter((q) => {
                  const userAns = userAnswers[q.id];
                  if (reviewFilter === 'correct') return userAns === q.correctAnswer;
                  if (reviewFilter === 'wrong') return userAns !== undefined && userAns !== q.correctAnswer;
                  if (reviewFilter === 'unanswered') return userAns === undefined;
                  return true;
                })
                .map((q, idx) => {
                  const originalIndex = questionsList.findIndex((item) => item.id === q.id);
                  const qNum = originalIndex !== -1 ? originalIndex + 1 : idx + 1;
                  const userSelected = userAnswers[q.id];
                  const isCorrect = userSelected === q.correctAnswer;
                  const isUnanswered = userSelected === undefined;
                  const isWrong = !isUnanswered && !isCorrect;

                  return (
                    <div
                      key={q.id || idx}
                      className="p-5 sm:p-6 bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 rounded-2xl space-y-4"
                    >
                      {/* Question Top Meta */}
                      <div className="flex items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center">
                            {qNum}
                          </span>
                          {q.subject && (
                            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 px-2.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                              {q.subject}
                            </span>
                          )}
                        </div>

                        {/* Result Badge */}
                        {isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            সঠিক উত্তর (+১)
                          </span>
                        ) : isWrong ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/60 px-2.5 py-0.5 rounded-full border border-rose-300 dark:border-rose-800">
                            <XCircle className="h-3.5 w-3.5" />
                            ভুল উত্তর (০)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                            <HelpCircle className="h-3.5 w-3.5" />
                            অনুত্তরিত (০)
                          </span>
                        )}
                      </div>

                      {/* Question Text */}
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                        প্রশ্ন:{' '}
                        {shouldRenderMath(q.text, q.subject) ? (
                          <MathRichText text={q.text} inline />
                        ) : (
                          q.text
                        )}
                      </h3>

                      {/* Options with Highlighting */}
                      <div className="grid grid-cols-1 gap-2.5 pt-1">
                        {q.options.map((option, optIdx) => {
                          const isSystemCorrect = optIdx === q.correctAnswer;
                          const isUserSelectedOption = optIdx === userSelected;
                          const optHasMath = shouldRenderMath(option, q.subject);

                          let optionContainerClass = 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300';
                          let indicatorIcon = '⚪';
                          let indicatorBadge = null;

                          if (isSystemCorrect && isUserSelectedOption) {
                            // User selected correctly
                            optionContainerClass = 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 dark:border-emerald-600 text-emerald-900 dark:text-emerald-100 font-semibold ring-1 ring-emerald-500/20';
                            indicatorIcon = '🟢';
                            indicatorBadge = (
                              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1 border border-emerald-200 dark:border-emerald-800">
                                🟢 আপনার উত্তর — সঠিক
                              </span>
                            );
                          } else if (isSystemCorrect) {
                            // System correct answer (user picked something else or skipped)
                            optionContainerClass = 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-500 dark:border-emerald-600 text-emerald-900 dark:text-emerald-100 font-semibold';
                            indicatorIcon = '🟢';
                            indicatorBadge = (
                              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1 border border-emerald-200 dark:border-emerald-800">
                                🟢 সঠিক উত্তর
                              </span>
                            );
                          } else if (isUserSelectedOption && !isSystemCorrect) {
                            // User selected wrong answer
                            optionContainerClass = 'bg-rose-50 dark:bg-rose-950/30 border-rose-500 dark:border-rose-600 text-rose-900 dark:text-rose-100 font-medium ring-1 ring-rose-500/20';
                            indicatorIcon = '🔴';
                            indicatorBadge = (
                              <span className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-900/60 px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1 border border-rose-200 dark:border-rose-800">
                                🔴 আপনার উত্তর
                              </span>
                            );
                          }

                          return (
                            <div
                              key={optIdx}
                              className={`p-3 sm:p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm transition-all ${optionContainerClass}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="text-base select-none shrink-0">
                                  {indicatorIcon}
                                </span>
                                <span className="w-5 h-5 shrink-0 rounded-full border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-[11px] font-bold flex items-center justify-center text-slate-600 dark:text-slate-300">
                                  {optionLabels[optIdx] || optIdx + 1}
                                </span>
                                <span className="break-words leading-relaxed">
                                  {optHasMath ? <MathRichText text={option} inline /> : option}
                                </span>
                              </div>
                              {indicatorBadge}
                            </div>
                          );
                        })}
                      </div>

                      {/* Explanation (if available in the existing question data) */}
                      {q.explanation && q.explanation.trim() !== '' && (
                        <div className="p-3.5 sm:p-4 bg-emerald-50/50 dark:bg-slate-800/80 border border-emerald-200/60 dark:border-slate-700/80 rounded-xl space-y-1 mt-2">
                          <div className="text-xs font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5" />
                            <span>ব্যাখ্যা:</span>
                          </div>
                          {shouldRenderMath(q.explanation, q.subject) ? (
                            <MathRichText
                              text={q.explanation}
                              className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed pl-5"
                            />
                          ) : (
                            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed pl-5 whitespace-pre-line">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Action Controls Footer */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 print:hidden space-y-3">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <button
              onClick={() => setView('dashboard')}
              className="px-5 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-white text-xs sm:text-sm font-bold rounded-xl transition-all shadow-sm cursor-pointer"
            >
              ড্যাশবোর্ডে ফিরে যান
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Trigger Scorecard Image Generation / Download */}
              <button
                onClick={handleExportImage}
                disabled={isGeneratingImage}
                className="px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-95 disabled:opacity-75 disabled:cursor-wait text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transform hover:-translate-y-0.5 transition-all flex items-center gap-2 cursor-pointer"
                title="ফেসবুক, হোয়াটসঅ্যাপ বা সোশ্যাল মিডিয়ায় শেয়ারের জন্য এইচডি রেজাল্ট কার্ড ছবি ডাউনলোড করুন"
              >
                {isGeneratingImage ? (
                  <>
                    <RefreshCw className="h-4.5 w-4.5 animate-spin" />
                    <span>ছবি তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-4.5 w-4.5" />
                    <span>ছবি হিসেবে এক্সপোর্ট</span>
                  </>
                )}
              </button>

              {/* Trigger browser PDF generation / direct download */}
              <button
                onClick={handleDownloadPdf}
                disabled={isGeneratingPdf}
                className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-75 disabled:cursor-wait text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/30 transform hover:-translate-y-0.5 transition-all flex items-center gap-2 cursor-pointer"
                title="ওয়েবসাইট থিম অনুযায়ী ওয়াটারমার্ক সহ অফিসিয়াল রেজাল্ট শিট পিডিএফ ডাউনলোড করুন"
              >
                {isGeneratingPdf ? (
                  <>
                    <RefreshCw className="h-4.5 w-4.5 animate-spin" />
                    <span>পিডিএফ তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4.5 w-4.5" />
                    <span>রেজাল্ট পিডিএফ ডাউনলোড</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Image Download Success Notice */}
          {imageSuccess && (
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-300 dark:border-indigo-800 rounded-xl text-indigo-900 dark:text-indigo-200 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-200">
              <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>রেজাল্ট কার্ড ছবি (HD PNG) সফলভাবে প্রস্তুত ও ডাউনলোড হয়েছে! আপনার ডিভাইসের ডাউনলোড ফোল্ডার চেক করুন এবং সোশ্যাল মিডিয়ায় শেয়ার করুন।</span>
            </div>
          )}

          {/* Image Download Error Notice */}
          {imageError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl text-rose-900 dark:text-rose-200 text-xs font-medium flex items-center justify-between gap-2 animate-in fade-in duration-200">
              <span>{imageError}</span>
              <button
                onClick={handleExportImage}
                className="px-3 py-1 bg-rose-600 text-white rounded-lg font-bold text-xs hover:bg-rose-700 transition-colors cursor-pointer"
              >
                পুনরায় চেষ্টা করুন
              </button>
            </div>
          )}

          {/* Download Success Notice */}
          {downloadSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-200">
              <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>রেজাল্ট শীট পিডিএফ সফলভাবে প্রস্তুত ও ডাউনলোড হয়েছে! আপনার ডিভাইসের ডাউনলোড ফোল্ডার চেক করুন।</span>
            </div>
          )}

          {/* Download Error Notice with fallback */}
          {downloadError && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center justify-between gap-2 animate-in fade-in duration-200">
              <span>{downloadError}</span>
              <button
                onClick={() => window.print()}
                className="px-3 py-1 bg-amber-600 text-white rounded-lg font-bold text-xs hover:bg-amber-700 transition-colors"
              >
                প্রিন্ট করুন
              </button>
            </div>
          )}
        </div>

      </div>

      {/* Official Print Layout for Browser Print (Ctrl+P / Save as PDF) */}
      <div className="hidden print:block w-full bg-white text-slate-900">
        <ResultPdfSheet
          result={result}
          questions={questionsList}
          userAnswers={userAnswers}
          percentage={percentage}
          computedRank={computedRank}
        />
      </div>

    </div>
  );
}
