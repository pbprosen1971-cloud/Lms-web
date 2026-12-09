import React, { useState, useRef, useMemo } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Edit3,
  X,
  Check,
  Save,
  Loader2,
  FileCheck,
  HelpCircle,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import { Exam, Question, ExamQuestionDoc } from '../types';
import {
  CsvQuestionRow,
  CsvParseResult,
  processCsvData,
  revalidateAllRows,
  bulkSetSubject,
  downloadCsvQuestionTemplate,
} from '../services/csvQuestionService';
import { saveQuestionsBatchToExamContent } from '../services/firestoreService';
import { CANONICAL_HOME_SUBJECTS } from '../services/jobExamBatchService';
import { MathEditorField } from './MathEditorField';
import { isMathSubject, hasMathMarkup, MathRichText } from '../lib/mathText';

interface CsvQuestionImportProps {
  selectedExam: Exam;
  onQuestionsImported: (newQuestions: Question[]) => void;
  onClose?: () => void;
}

const getRowSubjectLabel = (row: CsvQuestionRow): string =>
  (row.subject || '').trim() || 'বিষয়বিহীন';

export const CsvQuestionImport: React.FC<CsvQuestionImportProps> = ({
  selectedExam,
  onQuestionsImported,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [parseResult, setParseResult] = useState<CsvParseResult | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<CsvQuestionRow>>({});
  const [customSubjectMode, setCustomSubjectMode] = useState<boolean>(false);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [bulkSubjectValue, setBulkSubjectValue] = useState<string>(selectedExam.subject || 'বাংলা সাহিত্য');
  const [importing, setImporting] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number } | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string>('');
  const [importErrorMsg, setImportErrorMsg] = useState<string>('');

  // Per-subject question counts for category filter
  const subjectStats = useMemo(() => {
    if (!parseResult) return [];
    const counts = new Map<string, number>();
    for (const row of parseResult.rows) {
      const label = getRowSubjectLabel(row);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([subject, count]) => ({
      subject,
      count,
      isMath: isMathSubject(subject),
    }));
  }, [parseResult]);

  // Filtered rows based on selected category filter
  const filteredRows = useMemo(() => {
    if (!parseResult) return [];
    if (subjectFilter === 'all') return parseResult.rows;
    if (subjectFilter === '__invalid__') {
      return parseResult.rows.filter((r) => !r.isValid);
    }
    return parseResult.rows.filter((r) => getRowSubjectLabel(r) === subjectFilter);
  }, [parseResult, subjectFilter]);

  // Handle file selection and parsing
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportSuccessMsg('');
    setImportErrorMsg('');
    setEditingRowId(null);
    setCustomSubjectMode(false);
    setSubjectFilter('all');

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const result = processCsvData(text, selectedExam.questions || [], selectedExam.subject);
        setParseResult(result);
        if (result.fileErrors.length > 0) {
          setImportErrorMsg(result.fileErrors[0]);
        }
      } catch (err: any) {
        console.error('CSV Parsing Error:', err);
        setImportErrorMsg('CSV ফাইলটি রিড করতে সমস্যা হয়েছে। দয়া করে UTF-8 ফরম্যাটে সংরক্ষিত CSV ফাইল ব্যবহার করুন।');
      }
    };
    reader.onerror = () => {
      setImportErrorMsg('ফাইলটি লোড করা সম্ভব হয়নি।');
    };
    reader.readAsText(file, 'utf-8');

    // Reset file input so user can re-upload same file if desired
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Delete a row from preview
  const handleDeleteRow = (rowId: string) => {
    if (!parseResult) return;
    const remaining = parseResult.rows.filter((r) => r.id !== rowId);
    const reval = revalidateAllRows(remaining, selectedExam.questions || []);
    setParseResult({
      ...parseResult,
      rows: reval.rows,
      totalCount: reval.rows.length,
      validCount: reval.validCount,
      invalidCount: reval.invalidCount,
    });
    if (editingRowId === rowId) {
      setEditingRowId(null);
      setCustomSubjectMode(false);
    }
  };

  // Start editing a row
  const handleStartEdit = (row: CsvQuestionRow) => {
    setEditingRowId(row.id);
    setEditForm({ ...row });
    const trimmed = (row.subject || '').trim();
    const isKnown = !trimmed || CANONICAL_HOME_SUBJECTS.includes(trimmed);
    setCustomSubjectMode(!isKnown);
  };

  // Save inline edit and revalidate
  const handleSaveEdit = () => {
    if (!parseResult || !editingRowId) return;

    const updatedRows = parseResult.rows.map((r) => {
      if (r.id === editingRowId) {
        return {
          ...r,
          subject: (editForm.subject || '').trim(),
          questionText: (editForm.questionText || '').trim(),
          optionA: (editForm.optionA || '').trim(),
          optionB: (editForm.optionB || '').trim(),
          optionC: (editForm.optionC || '').trim(),
          optionD: (editForm.optionD || '').trim(),
          correctAnswerRaw: (editForm.correctAnswerRaw || '').trim(),
          explanation: (editForm.explanation || '').trim(),
        };
      }
      return r;
    });

    const reval = revalidateAllRows(updatedRows, selectedExam.questions || []);
    setParseResult({
      ...parseResult,
      rows: reval.rows,
      totalCount: reval.rows.length,
      validCount: reval.validCount,
      invalidCount: reval.invalidCount,
    });
    setEditingRowId(null);
    setEditForm({});
    setCustomSubjectMode(false);
  };

  const handleCancelEdit = () => {
    setEditingRowId(null);
    setEditForm({});
    setCustomSubjectMode(false);
  };

  // Bulk apply subject to all or empty rows
  const handleApplyBulkSubject = (onlyEmpty = true) => {
    if (!parseResult || !bulkSubjectValue.trim()) return;
    const reval = bulkSetSubject(
      parseResult.rows,
      bulkSubjectValue.trim(),
      onlyEmpty,
      selectedExam.questions || []
    );
    setParseResult({
      ...parseResult,
      rows: reval.rows,
      totalCount: reval.rows.length,
      validCount: reval.validCount,
      invalidCount: reval.invalidCount,
    });
  };

  // Execute bulk import into existing Firestore structure
  const handleImportAll = async () => {
    if (!parseResult || parseResult.rows.length === 0) return;
    if (parseResult.invalidCount > 0) {
      alert('সবগুলো প্রশ্নের ত্রুটি সংশোধন না করা পর্যন্ত Import করা যাবে না।');
      return;
    }

    setImporting(true);
    setImportErrorMsg('');
    setImportSuccessMsg('');

    const currentQuestions = selectedExam.questions || [];
    let nextQuestionNumber = currentQuestions.length + 1;

    const newlyCreatedQuestions: Question[] = [];
    const totalToImport = parseResult.rows.length;
    setImportProgress({ current: 0, total: totalToImport });

    const itemsToSave: Array<{ q: Partial<ExamQuestionDoc>; questionNum: number }> = [];

    for (let i = 0; i < parseResult.rows.length; i++) {
      const row = parseResult.rows[i];
      const qNumber = nextQuestionNumber++;
      const questionId = `q-${selectedExam.id}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

      const resolvedSubject = (row.subject || selectedExam.subject || 'বাংলা সাহিত্য').trim();

      const questionDoc: ExamQuestionDoc = {
        questionId,
        question: row.questionText,
        questionText: row.questionText,
        optionA: row.optionA,
        optionB: row.optionB,
        optionC: row.optionC,
        optionD: row.optionD,
        correctAnswer: row.correctAnswerLetter,
        explanation: row.explanation,
        marks: 1,
        subject: resolvedSubject,
      };

      const legacyQuestion: Question = {
        id: questionId,
        text: row.questionText,
        options: [row.optionA, row.optionB, row.optionC, row.optionD],
        correctAnswer: row.correctAnswerIndex,
        subject: resolvedSubject,
        explanation: row.explanation || undefined,
        questionNumber: qNumber,
      };

      itemsToSave.push({ q: questionDoc, questionNum: qNumber });
      newlyCreatedQuestions.push(legacyQuestion);
    }

    try {
      await saveQuestionsBatchToExamContent(
        selectedExam.id,
        itemsToSave,
        (current, total) => {
          setImportProgress({ current, total });
        }
      );

      onQuestionsImported(newlyCreatedQuestions);

      setImportSuccessMsg(`✅ ${newlyCreatedQuestions.length}টি প্রশ্ন সফলভাবে Import হয়েছে এবং ফায়ারস্টোরে সংরক্ষিত হয়েছে!`);
      setParseResult(null);
      setSubjectFilter('all');
      setTimeout(() => {
        if (onClose) onClose();
      }, 3500);
    } catch (err: any) {
      console.error('Firestore Import Failed:', err);
      setImportErrorMsg(`❌ Import failed: ফায়ারস্টোরে প্রশ্ন সংরক্ষণ করতে সমস্যা হয়েছে (${err?.message || 'Unknown error'})`);
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  return (
    <div className="bg-slate-50/90 dark:bg-slate-950/70 border border-emerald-500/30 rounded-2xl p-3.5 sm:p-5 space-y-3.5 transition-all w-full min-w-0 max-w-full">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-2 bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5 break-words">
              <span>CSV দিয়ে প্রশ্ন Import (Bulk Question Import)</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
              নির্দিষ্ট ফরম্যাটের CSV ফাইল আপলোড করে একসাথে একাধিক প্রশ্ন পরীক্ষাটিতে যুক্ত করুন
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={downloadCsvQuestionTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
            title="নমুনা CSV ফাইল ডাউনলোড করুন"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>📥 CSV Template Download</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-extrabold shadow-sm transition-all cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>CSV Upload</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              title="বন্ধ করুন"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* CSV Column Format Helper Info */}
      {!parseResult && (
        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl text-xs space-y-1.5 text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
            <HelpCircle className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>CSV কলামের ক্রম ও ফরম্যাট নির্দেশিকা:</span>
          </div>
          <div className="text-[11px] font-mono bg-slate-50 dark:bg-slate-950 p-2 rounded-lg border border-slate-200/60 dark:border-slate-800 text-slate-700 dark:text-slate-300 break-words whitespace-normal">
            বিষয়/টপিক, প্রশ্ন বিবরণ, Option A, Option B, Option C, Option D, সঠিক উত্তর, ব্যাখ্যা
          </div>
          <p className="text-[11px] leading-relaxed">
            • সঠিক উত্তরের ঘরে <strong>A / B / C / D</strong> অথবা বাংলা <strong>ক / খ / গ / ঘ</strong> লিখুন।<br />
            • CSV ফাইলে প্রশ্ন আপলোড করার পর নিচে সম্পূর্ণ প্রিভিউ, বিষয় অনুযায়ী ফিল্টার ও প্রতিটি প্রশ্ন এডিট করার সুযোগ পাবেন।
          </p>
        </div>
      )}

      {/* Global Error Banner */}
      {importErrorMsg && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2 animate-fade-in">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1 font-medium break-words">{importErrorMsg}</div>
        </div>
      )}

      {/* Global Success Banner */}
      {importSuccessMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-bold animate-fade-in">
          <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
          <span className="break-words">{importSuccessMsg}</span>
        </div>
      )}

      {/* PREVIEW SECTION */}
      {parseResult && (
        <div className="space-y-3 animate-fade-in min-w-0">
          {/* Status summary banner */}
          <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col gap-2.5 shadow-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                মোট শনাক্তকৃত: <strong className="text-slate-900 dark:text-white">{parseResult.totalCount}টি</strong>
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-900/50">
                <Check className="h-3.5 w-3.5" />
                সঠিক: {parseResult.validCount}টি
              </span>
              {parseResult.invalidCount > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-900/50">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  ত্রুটিযুক্ত: {parseResult.invalidCount}টি
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-900/50">
                  <FileCheck className="h-3.5 w-3.5" />
                  সবগুলো প্রস্তুত
                </span>
              )}
            </div>

            {/* Import Action Buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleImportAll}
                disabled={parseResult.invalidCount > 0 || parseResult.totalCount === 0 || importing}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                title={
                  parseResult.invalidCount > 0
                    ? 'সবগুলো প্রশ্নের ত্রুটি সংশোধন না করা পর্যন্ত Import বাটন নিষ্ক্রিয় থাকবে'
                    : 'সবগুলো প্রশ্ন ফায়ারস্টোরে সেভ করুন'
                }
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      Import হচ্ছে... {importProgress ? `(${importProgress.current}/${importProgress.total})` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>সবগুলো Import করুন ({parseResult.validCount}টি)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setParseResult(null);
                  setSubjectFilter('all');
                }}
                disabled={importing}
                className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                বাতিল
              </button>
            </div>
          </div>

          {/* Subject Category Filter Bar with exact question counts */}
          <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                <Filter className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>বিষয় ক্যাটাগরি ফিল্টার</span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  (দেখানো হচ্ছে {filteredRows.length}/{parseResult.totalCount}টি)
                </span>
              </div>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="বিষয় ক্যাটাগরি ফিল্টার করুন"
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500 max-w-full"
              >
                <option value="all">সকল বিষয় ({parseResult.totalCount}টি)</option>
                {subjectStats.map((stat) => (
                  <option key={stat.subject} value={stat.subject}>
                    {stat.subject} ({stat.count}টি)
                  </option>
                ))}
                {parseResult.invalidCount > 0 && (
                  <option value="__invalid__">
                    শুধু ত্রুটিযুক্ত ({parseResult.invalidCount}টি)
                  </option>
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  subjectFilter === 'all'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                সকল বিষয় ({parseResult.totalCount}টি)
              </button>

              {subjectStats.map((stat) => {
                const active = subjectFilter === stat.subject;
                return (
                  <button
                    key={stat.subject}
                    type="button"
                    onClick={() => setSubjectFilter(active ? 'all' : stat.subject)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? stat.isMath
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : stat.isMath
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-950/60'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {stat.subject}: {stat.count}টি
                  </button>
                );
              })}

              {parseResult.invalidCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSubjectFilter(subjectFilter === '__invalid__' ? 'all' : '__invalid__')
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    subjectFilter === '__invalid__'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                  }`}
                >
                  ত্রুটিযুক্ত: {parseResult.invalidCount}টি
                </button>
              )}
            </div>
          </div>

          {/* Validation guidance warning if errors exist */}
          {parseResult.invalidCount > 0 && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="break-words min-w-0">
                <strong>মনোযোগ দিন:</strong> {parseResult.invalidCount}টি প্রশ্নে ভুল বা অসম্পূর্ণ তথ্য রয়েছে।
                প্রতিটি কার্ডের উপরের <strong>এডিট</strong> বাটনে ক্লিক করে ঠিক করুন অথবা অপ্রয়োজনীয় হলে <strong>মুছুন</strong>।
              </div>
            </div>
          )}

          {/* Quick Subject Auto-Fix Tool if any row is missing a subject */}
          {parseResult.rows.some((r) => !r.subject.trim()) && (
            <div className="p-3 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl space-y-2 text-xs animate-fade-in">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <span className="font-semibold text-amber-900 dark:text-amber-200">
                  কিছু প্রশ্নে বিষয়/টপিক খালি রয়েছে। এক ক্লিকে বিষয় নির্ধারণ করুন:
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={bulkSubjectValue}
                  onChange={(e) => setBulkSubjectValue(e.target.value)}
                  placeholder="যেমন: বাংলা সাহিত্য, ইংরেজি, গণিত..."
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg text-xs font-bold text-slate-800 dark:text-white min-w-0 flex-1"
                />
                <button
                  type="button"
                  onClick={() => handleApplyBulkSubject(true)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
                >
                  খালি ঘরগুলোতে দিন
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyBulkSubject(false)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                >
                  সবগুলোতে দিন
                </button>
              </div>
            </div>
          )}

          {/* PREVIEW LIST (Full visibility on PC & mobile, zero horizontal scroll/clipping) */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-xs">
            <div className="p-3 sm:p-4 space-y-3.5 min-w-0">
              {filteredRows.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2.5">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    নির্বাচিত ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubjectFilter('all')}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    সকল বিষয় দেখুন
                  </button>
                </div>
              ) : (
                filteredRows.map((row) => {
                  const isEditing = editingRowId === row.id;

                  if (isEditing) {
                    const editSubjectValue = editForm.subject ?? '';
                    const editIsMath = isMathSubject(editSubjectValue);
                    const trimmedEditSubject = editSubjectValue.trim();
                    const isCanonicalOrEmpty =
                      !trimmedEditSubject || CANONICAL_HOME_SUBJECTS.includes(trimmedEditSubject);

                    return (
                      <div
                        key={row.id}
                        className="p-3.5 rounded-2xl border-2 border-emerald-400 dark:border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3 min-w-0"
                      >
                        {/* Edit Header */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-200/80 dark:border-emerald-800/60">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold">
                              ক্রম #{row.serial}
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              এডিটিং চলছে
                            </span>
                            {editIsMath && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-extrabold">
                                গণিত ম্যাথ টুল সক্রিয়
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>সংরক্ষণ</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEdit}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>বাতিল</span>
                            </button>
                          </div>
                        </div>

                        {/* Subject & Correct Answer Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1 min-w-0">
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              বিষয় / ক্যাটাগরি
                            </label>
                            {!customSubjectMode && isCanonicalOrEmpty ? (
                              <select
                                value={trimmedEditSubject}
                                onChange={(e) => {
                                  if (e.target.value === '__custom__') {
                                    setCustomSubjectMode(true);
                                  } else {
                                    setEditForm({ ...editForm, subject: e.target.value });
                                  }
                                }}
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                              >
                                <option value="">বিষয় নির্বাচন করুন...</option>
                                {CANONICAL_HOME_SUBJECTS.map((subj) => (
                                  <option key={subj} value={subj}>
                                    {subj}
                                  </option>
                                ))}
                                <option value="__custom__">অন্য বিষয় লিখুন...</option>
                              </select>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editSubjectValue}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, subject: e.target.value })
                                  }
                                  className="w-full min-w-0 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                                  placeholder="বিষয়ের নাম লিখুন (যেমন: গণিত)"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomSubjectMode(false);
                                    if (!CANONICAL_HOME_SUBJECTS.includes((editForm.subject || '').trim())) {
                                      setEditForm({ ...editForm, subject: 'গণিত' });
                                    }
                                  }}
                                  className="px-2 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
                                  title="তালিকা থেকে নির্বাচন করুন"
                                >
                                  তালিকা
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="space-y-1 min-w-0">
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              সঠিক উত্তর (A/B/C/D বা ক/খ/গ/ঘ)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editForm.correctAnswerRaw ?? ''}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, correctAnswerRaw: e.target.value })
                                }
                                className="w-full min-w-0 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                                placeholder="A / B / C / D বা ক / খ / গ / ঘ"
                              />
                              {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                                const isPicked =
                                  (editForm.correctAnswerRaw || '').trim().toUpperCase() === letter;
                                return (
                                  <button
                                    key={letter}
                                    type="button"
                                    onClick={() =>
                                      setEditForm({ ...editForm, correctAnswerRaw: letter })
                                    }
                                    className={`px-2 py-1.5 rounded-lg text-[11px] font-extrabold border shrink-0 cursor-pointer ${
                                      isPicked
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    {letter}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Question Statement: Math Tools ONLY for Mathematics Category */}
                        {editIsMath ? (
                          <MathEditorField
                            mode="question"
                            compact
                            rows={2}
                            label="প্রশ্ন বিবরণ * (গণিত ম্যাথ টুল)"
                            value={editForm.questionText ?? ''}
                            onChange={(val) => setEditForm({ ...editForm, questionText: val })}
                            placeholder="গণিতের প্রশ্ন লিখুন (ভগ্নাংশ, মিশ্র, পাওয়ার, রুট ও চিহ্ন টুল ব্যবহার করুন)..."
                          />
                        ) : (
                          <div className="space-y-1">
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              প্রশ্ন বিবরণ *
                            </label>
                            <textarea
                              rows={2}
                              value={editForm.questionText ?? ''}
                              onChange={(e) =>
                                setEditForm({ ...editForm, questionText: e.target.value })
                              }
                              className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                              placeholder="প্রশ্ন বিবরণ লিখুন"
                            />
                          </div>
                        )}

                        {/* Options A - D */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                              Option A (ক)
                            </label>
                            <input
                              type="text"
                              value={editForm.optionA ?? ''}
                              onChange={(e) => setEditForm({ ...editForm, optionA: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs text-slate-900 dark:text-white"
                              placeholder="অপশন A"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                              Option B (খ)
                            </label>
                            <input
                              type="text"
                              value={editForm.optionB ?? ''}
                              onChange={(e) => setEditForm({ ...editForm, optionB: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs text-slate-900 dark:text-white"
                              placeholder="অপশন B"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                              Option C (গ)
                            </label>
                            <input
                              type="text"
                              value={editForm.optionC ?? ''}
                              onChange={(e) => setEditForm({ ...editForm, optionC: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs text-slate-900 dark:text-white"
                              placeholder="অপশন C"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400">
                              Option D (ঘ)
                            </label>
                            <input
                              type="text"
                              value={editForm.optionD ?? ''}
                              onChange={(e) => setEditForm({ ...editForm, optionD: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs text-slate-900 dark:text-white"
                              placeholder="অপশন D"
                            />
                          </div>
                        </div>

                        {/* Explanation: Math Tools ONLY for Mathematics Category */}
                        {editIsMath ? (
                          <MathEditorField
                            mode="explanation"
                            compact
                            rows={3}
                            label="ব্যাখ্যা / সমাধান (গণিত ম্যাথ টুল)"
                            value={editForm.explanation ?? ''}
                            onChange={(val) => setEditForm({ ...editForm, explanation: val })}
                            placeholder="ধাপে ধাপে সমাধান ও ব্যাখ্যা লিখুন (ভগ্নাংশ, সমীকরণ ব্লক ও ম্যাথ টুল ব্যবহার করুন)..."
                          />
                        ) : (
                          <div className="space-y-1">
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              ব্যাখ্যা / সমাধান
                            </label>
                            <textarea
                              rows={2}
                              value={editForm.explanation ?? ''}
                              onChange={(e) =>
                                setEditForm({ ...editForm, explanation: e.target.value })
                              }
                              className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-emerald-400 rounded-lg text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                              placeholder="ব্যাখ্যা লিখুন"
                            />
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            বাতিল
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEdit}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>সংরক্ষণ করুন</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  const rowIsMath = isMathSubject(row.subject);
                  const optionsList = [
                    { key: 'A', bn: 'ক', value: row.optionA },
                    { key: 'B', bn: 'খ', value: row.optionB },
                    { key: 'C', bn: 'গ', value: row.optionC },
                    { key: 'D', bn: 'ঘ', value: row.optionD },
                  ];

                  return (
                    <div
                      key={row.id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 transition-colors min-w-0 ${
                        row.isValid
                          ? 'bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700'
                          : 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/80'
                      }`}
                    >
                      {/* Top Meta Bar: Serial, Subject, Status, Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-extrabold">
                            #{row.serial}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold border break-words ${
                              rowIsMath
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {row.subject || 'বিষয়বিহীন'}
                          </span>

                          {row.isValid ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                              <Check className="h-3 w-3" /> সঠিক
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-100/70 dark:bg-rose-950/60 px-2 py-0.5 rounded-md border border-rose-300 dark:border-rose-800">
                              <X className="h-3 w-3" /> ত্রুটি
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
                            title="প্রশ্নটি এডিট করুন"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>এডিট</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer"
                            title="প্রশ্নটি মুছে ফেলুন"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>মুছুন</span>
                          </button>
                        </div>
                      </div>

                      {/* Question Text */}
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        {rowIsMath || hasMathMarkup(row.questionText) ? (
                          <MathRichText
                            text={row.questionText || '—'}
                            className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed break-words [overflow-wrap:anywhere]"
                          />
                        ) : (
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
                            {row.questionText || '—'}
                          </p>
                        )}
                      </div>

                      {/* Row Errors */}
                      {row.errors.length > 0 && (
                        <div className="p-2 rounded-lg bg-rose-100/70 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 space-y-0.5">
                          {row.errors.map((err, eIdx) => (
                            <p
                              key={eIdx}
                              className="text-[11px] text-rose-700 dark:text-rose-300 font-bold break-words [overflow-wrap:anywhere]"
                            >
                              • {err}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* 4 Options Grid (Full text visible, zero truncation) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                        {optionsList.map((opt, oIdx) => {
                          const isCorrect = row.correctAnswerIndex === oIdx;
                          const optHasMath = rowIsMath || hasMathMarkup(opt.value);
                          return (
                            <div
                              key={opt.key}
                              className={`p-2.5 rounded-xl border flex items-start gap-2 min-w-0 ${
                                isCorrect
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold'
                                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0 mt-0.5 ${
                                  isCorrect
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {opt.bn}
                              </span>
                              <span className="flex-1 min-w-0 break-words [overflow-wrap:anywhere] leading-relaxed">
                                {optHasMath ? (
                                  <MathRichText text={opt.value || '—'} inline />
                                ) : (
                                  opt.value || '—'
                                )}
                              </span>
                              {isCorrect && (
                                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Correct Answer Badge + Explanation */}
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span className="font-bold text-slate-500 dark:text-slate-400">
                            সঠিক উত্তর:
                          </span>
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-extrabold ${
                              row.correctAnswerIndex >= 0
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {row.correctAnswerLetter
                              ? `${row.correctAnswerLetter} (${row.correctAnswerRaw})`
                              : row.correctAnswerRaw || '—'}
                          </span>
                        </div>

                        {row.explanation && (
                          <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 min-w-0">
                            <span className="font-extrabold text-slate-900 dark:text-slate-100 block mb-0.5">
                              ব্যাখ্যা:
                            </span>
                            {rowIsMath || hasMathMarkup(row.explanation) ? (
                              <MathRichText
                                text={row.explanation}
                                className="leading-relaxed break-words [overflow-wrap:anywhere]"
                              />
                            ) : (
                              <p className="leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
                                {row.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CsvQuestionImport;

