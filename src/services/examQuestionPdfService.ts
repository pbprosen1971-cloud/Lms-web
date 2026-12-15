/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Exam, Question } from '../types';
import { toBengaliDigits } from '../lib/dateUtils';
import { formatMathHtmlForPrint, hasMathMarkup } from '../lib/mathText';
import { resolvePdfLogoAssets } from '../lib/pdfLogoHelper';

export type ExamPdfVersion = 'questions_only' | 'with_answers';

export interface ExamPdfOptions {
  siteName?: string;
  version: ExamPdfVersion;
  onProgress?: (status: string) => void;
}

/**
 * Escapes HTML characters to prevent rendering bugs and injection
 */
function escapeHtml(str: any): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * High-definition math & text formatter for exam question papers and answer sheets.
 * - Restores safe formatting tags
 * - Converts Unicode superscripts (⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁿ ˣ ʸ) into elevated bold math superscripts
 * - Converts caret power notation (e.g. x^2, 2^3, (a+b)^2, ২^২) into crisp <sup> elements
 * - Standardizes multiplication (×) and division (÷) operators with balanced math spacing
 * - Guarantees numbers, formulas, and symbols are sharp, clear, and never clipped or blurred
 */
function formatMathAndContent(raw: any): string {
  if (raw === null || raw === undefined) return '';
  let str = String(raw).trim();
  if (!str) return '';

  if (hasMathMarkup(str)) {
    return formatMathHtmlForPrint(str);
  }

  // 1. Escape HTML entities
  str = str.replace(/&/g, '&amp;')
           .replace(/</g, '&lt;')
           .replace(/>/g, '&gt;')
           .replace(/"/g, '&quot;')
           .replace(/'/g, '&#039;');

  // Restore safe inline tags
  str = str.replace(/&lt;(\/?(sup|sub|b|strong|i|em|br))&gt;/gi, '<$1>');

  // High-clarity superscript and subscript inline styles
  const supStyle = `font-size: 0.72em; font-weight: 800; vertical-align: baseline; position: relative; top: -0.42em; line-height: 0; font-family: 'Poppins', 'Segoe UI', Roboto, 'Noto Sans Bengali', sans-serif; margin-left: 1.5px; margin-right: 1.5px; display: inline-block;`;
  const subStyle = `font-size: 0.72em; font-weight: 800; vertical-align: baseline; position: relative; top: 0.28em; line-height: 0; font-family: 'Poppins', 'Segoe UI', Roboto, 'Noto Sans Bengali', sans-serif; margin-left: 1.5px; margin-right: 1.5px; display: inline-block;`;

  // 2. Normalize existing <sup> and <sub> tags
  str = str.replace(/<sup(?:\s+[^>]*)?>(.*?)<\/sup>/gi, `<sup style="${supStyle}">$1</sup>`);
  str = str.replace(/<sub(?:\s+[^>]*)?>(.*?)<\/sub>/gi, `<sub style="${subStyle}">$1</sub>`);

  // 3. Map Unicode superscript characters to styled superscripts
  const unicodeSupMap: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
    'ⁿ': 'n', 'ˣ': 'x', 'ʸ': 'y'
  };

  str = str.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣʸ]+/g, (match) => {
    const converted = match.split('').map(ch => unicodeSupMap[ch] || ch).join('');
    return `<sup style="${supStyle}">${converted}</sup>`;
  });

  // 4. Convert caret power notation (e.g. 2^3, x^2, (a+b)^2, ২^২)
  str = str.replace(/\^([0-9a-zA-Z\u0980-\u09FF\+\-]+)/g, `<sup style="${supStyle}">$1</sup>`);

  // 5. Enhance math multiplication '×' and division '÷' operators
  str = str.replace(/\s*×\s*/g, ` <span style="font-weight: 700; font-family: 'Segoe UI', Arial, sans-serif; margin: 0 1px;">×</span> `);
  str = str.replace(/\s*÷\s*/g, ` <span style="font-weight: 700; font-family: 'Segoe UI', Arial, sans-serif; margin: 0 1px;">÷</span> `);

  return str;
}


/**
 * Safely parses and resolves the correct answer index (0, 1, 2, or 3) from any database representation:
 * - Direct number index: 0, 1, 2, 3
 * - English letter: 'A', 'B', 'C', 'D' (or lowercase)
 * - Bengali letter: 'ক', 'খ', 'গ', 'ঘ'
 * - String numbers: '0', '1', '2', '3' or 1-based '1', '2', '3', '4'
 * - Matching option text: if the answer field holds the text of one of the options
 * - Intelligent explanation verification: if an answer is 0/'A', but the question explanation specifically names another option (খ, গ, ঘ)
 */
export function resolveCorrectAnswerIndex(qOrData: any, options: string[]): number {
  if (!qOrData) return 0;
  const raw = qOrData.correctAnswerIndex ?? qOrData.correctAnswer ?? qOrData.correctOption ?? qOrData.answer ?? qOrData.correct ?? qOrData.ans;

  let directIdx = -1;

  if (typeof raw === 'number' && !isNaN(raw) && raw >= 0 && raw < options.length) {
    directIdx = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const upper = trimmed.toUpperCase();

    // English letter match
    if (upper === 'A' || upper === '(A)' || upper === 'A.') directIdx = 0;
    else if (upper === 'B' || upper === '(B)' || upper === 'B.') directIdx = 1;
    else if (upper === 'C' || upper === '(C)' || upper === 'C.') directIdx = 2;
    else if (upper === 'D' || upper === '(D)' || upper === 'D.') directIdx = 3;
    // Bengali letter match
    else if (trimmed === 'ক' || trimmed === '(ক)' || trimmed === 'ক.') directIdx = 0;
    else if (trimmed === 'খ' || trimmed === '(খ)' || trimmed === 'খ.') directIdx = 1;
    else if (trimmed === 'গ' || trimmed === '(গ)' || trimmed === 'গ.') directIdx = 2;
    else if (trimmed === 'ঘ' || trimmed === '(ঘ)' || trimmed === 'ঘ.') directIdx = 3;
    // Bengali digits
    else if (trimmed === '১') directIdx = 0;
    else if (trimmed === '২') directIdx = 1;
    else if (trimmed === '৩') directIdx = 2;
    else if (trimmed === '৪') directIdx = 3;
    else {
      // Check if raw string is identical to one of the options
      for (let i = 0; i < options.length; i++) {
        if (options[i] && options[i].trim() && (options[i].trim().toLowerCase() === trimmed.toLowerCase() || options[i].trim() === trimmed)) {
          directIdx = i;
          break;
        }
      }

      if (directIdx === -1) {
        const parsed = parseInt(trimmed, 10);
        if (!isNaN(parsed)) {
          if (parsed >= 0 && parsed < options.length) directIdx = parsed;
          else if (parsed >= 1 && parsed <= options.length) directIdx = parsed - 1;
        }
      }
    }
  }

  // Explanation verification:
  // If directIdx was 0 (or unassigned -1), but explanation specifically mentions a different option (e.g. option 1, 2, or 3)
  const exp = typeof qOrData.explanation === 'string' ? qOrData.explanation.trim() : '';
  if (exp && options.length >= 2) {
    let expMatchedIdx = -1;
    let expMatchCount = 0;

    options.forEach((opt, idx) => {
      const cleanOpt = (opt || '').trim();
      if (cleanOpt.length >= 2) {
        // Look for exact word or phrase boundary in explanation
        if (exp.includes(cleanOpt)) {
          expMatchedIdx = idx;
          expMatchCount++;
        }
      }
    });

    // If explanation unequivocally identifies an option
    if (expMatchCount === 1 && expMatchedIdx !== -1) {
      if (directIdx <= 0 || directIdx === expMatchedIdx) {
        return expMatchedIdx;
      }
    }
  }

  return directIdx >= 0 && directIdx < options.length ? directIdx : 0;
}

/**
 * Maps a Firestore doc to Question type safely
 */
function mapDocToQuestion(docSnap: any): Question {
  const data = docSnap.data ? docSnap.data() : docSnap;
  const id = docSnap.id || data.id || `q-${Date.now()}`;

  const optA = data.optionA ?? data.options?.[0] ?? '';
  const optB = data.optionB ?? data.options?.[1] ?? '';
  const optC = data.optionC ?? data.options?.[2] ?? '';
  const optD = data.optionD ?? data.options?.[3] ?? '';

  const options = Array.isArray(data.options) && data.options.length >= 2
    ? data.options
    : [optA, optB, optC, optD].filter(Boolean).length >= 2
      ? [optA, optB, optC, optD]
      : Array.isArray(data.options) ? data.options : ['', '', '', ''];

  const correctAnswer = resolveCorrectAnswerIndex(data, options);

  return {
    id,
    text: data.text || data.questionText || data.question || '',
    options,
    correctAnswer,
    explanation: data.explanation || '',
    subject: data.subject || '',
    questionNumber: typeof data.questionNumber === 'number' ? data.questionNumber : undefined,
  };
}

/**
 * Fetches questions for an exam from Firestore if not already attached.
 * Checks /Exam/{examId}/questions, then /exam/{examId}/questions, then /questions.
 */
export async function fetchExamQuestions(exam: Exam): Promise<Question[]> {
  const normalizeList = (list: Question[]): Question[] => {
    return list.map(q => {
      const opts = Array.isArray(q.options) ? q.options : [];
      const resolved = resolveCorrectAnswerIndex(q, opts);
      return {
        ...q,
        correctAnswer: resolved,
      };
    }).sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0));
  };

  if (exam.questions && exam.questions.length > 0) {
    return normalizeList(exam.questions);
  }

  const examId = exam.id;
  if (!examId) return [];

  try {
    // 1. Check /Exam/{examId}/questions
    const subQSnap = await getDocs(collection(db, 'Exam', examId, 'questions'));
    if (!subQSnap.empty) {
      const list: Question[] = [];
      subQSnap.forEach(d => list.push(mapDocToQuestion(d)));
      return list.sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0));
    }

    // 2. Check /exam/{examId}/questions (lowercase fallback)
    const lowerSubQSnap = await getDocs(collection(db, 'exam', examId, 'questions'));
    if (!lowerSubQSnap.empty) {
      const list: Question[] = [];
      lowerSubQSnap.forEach(d => list.push(mapDocToQuestion(d)));
      return list.sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0));
    }

    // 3. Fallback: /questions collection with examId
    const legacyQ = query(collection(db, 'questions'), where('examId', '==', examId));
    const legacySnap = await getDocs(legacyQ);
    if (!legacySnap.empty) {
      const list: Question[] = [];
      legacySnap.forEach(d => list.push(mapDocToQuestion(d)));
      return list.sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0));
    }
  } catch (err) {
    console.warn(`Error fetching questions for exam ${examId}:`, err);
  }

  return [];
}

const BENGALI_OPTION_PREFIXES = ['(ক)', '(খ)', '(গ)', '(ঘ)', '(ঙ)', '(চ)'];

function canUseTwoOptionRows(options: string[]): boolean {
  if (options.length !== 4) return false;
  return options.every((opt) => {
    const clean = String(opt || '').trim();
    if (!clean) return true;
    if (hasMathMarkup(clean) || clean.includes('\n')) return false;
    return clean.length <= 15;
  });
}

function collectKatexStyles(): string {
  const rules: string[] = [];
  try {
    Array.from(document.styleSheets).forEach((sheet) => {
      try {
        const cssRules = sheet.cssRules;
        if (!cssRules) return;
        Array.from(cssRules).forEach((rule) => {
          if (rule.cssText && rule.cssText.includes('.katex')) {
            rules.push(rule.cssText);
          }
        });
      } catch {
        // Ignore cross-origin stylesheets (e.g., Google Fonts)
      }
    });
  } catch {
    // Ignore
  }
  return rules.join('\n');
}

/**
 * Creates compact HTML string for a single question item inside a 2-column A4 layout.
 * Uses table-based option alignment (zero flex/grid baseline shift in html2canvas).
 * - Version 1 ('questions_only'): Simple layout with only question + 4 options.
 * - Version 2 ('with_answers'): Highlights ONLY the correct option among the 4 options and includes explanation.
 */
function buildQuestionHtml(q: Question, idx: number, version: ExamPdfVersion): string {
  const qNum = toBengaliDigits(idx + 1);
  const validOptions = Array.isArray(q.options)
    ? q.options.filter((o) => o !== null && o !== undefined)
    : [];

  const correctIdx = resolveCorrectAnswerIndex(q, validOptions);
  const twoPerRow = canUseTwoOptionRows(validOptions);
  const isSimpleMode = version === 'questions_only';

  const renderSingleOption = (opt: string, optIdx: number): string => {
    const prefix = BENGALI_OPTION_PREFIXES[optIdx] || `(${optIdx + 1})`;
    const isCorrect = version === 'with_answers' && optIdx === correctIdx;
    const formattedOpt = formatMathAndContent(opt);

    if (isCorrect) {
      // Version 2: ONLY the correct option text is rendered in crisp red (no green box)
      return `
        <div style="padding: 2px 3px; color: #dc2626; font-weight: 700; font-size: 10px; line-height: 1.44; box-sizing: border-box; word-break: break-word;">
          <span style="font-weight: 800; color: #dc2626;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
        </div>
      `;
    }

    if (isSimpleMode) {
      // Version 1: Simple clean text layout
      return `
        <div style="padding: 2px 3px; color: #1e293b; font-weight: 500; font-size: 10px; line-height: 1.42; box-sizing: border-box; word-break: break-word;">
          <span style="font-weight: 700; color: #334155;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
        </div>
      `;
    }

    return `
      <div style="padding: 2px 3px; color: #334155; font-weight: 500; font-size: 10px; line-height: 1.44; box-sizing: border-box; word-break: break-word;">
        <span style="font-weight: 700; color: #475569;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
      </div>
    `;
  };

  let optionsGridHtml = '';
  if (twoPerRow) {
    optionsGridHtml = `
      <table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 3px;">
        <tr>
          <td style="width: 50%; vertical-align: middle; padding: 1.5px 4px 1.5px 0;">${renderSingleOption(validOptions[0], 0)}</td>
          <td style="width: 50%; vertical-align: middle; padding: 1.5px 0 1.5px 4px;">${renderSingleOption(validOptions[1], 1)}</td>
        </tr>
        <tr>
          <td style="width: 50%; vertical-align: middle; padding: 1.5px 4px 1.5px 0;">${renderSingleOption(validOptions[2], 2)}</td>
          <td style="width: 50%; vertical-align: middle; padding: 1.5px 0 1.5px 4px;">${renderSingleOption(validOptions[3], 3)}</td>
        </tr>
      </table>
    `;
  } else {
    optionsGridHtml = `
      <div style="margin-top: 3px;">
        ${validOptions
          .map(
            (opt, oIdx) =>
              `<div style="margin-bottom: 2px;">${renderSingleOption(opt, oIdx)}</div>`
          )
          .join('')}
      </div>
    `;
  }

  const explanationText = typeof q.explanation === 'string' ? q.explanation.trim() : '';
  const explanationHtml =
    version === 'with_answers' && explanationText
      ? `
        <div style="margin-top: 4px; padding: 3.5px 7px 5.5px 7px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 3px solid #0284c7; border-radius: 3px; font-size: 9.5px; color: #334155; line-height: 1.48; word-break: break-word; box-sizing: border-box;">
          <span style="font-weight: 800; color: #0369a1;">ব্যাখ্যা:</span>&nbsp;<span>${formatMathAndContent(explanationText)}</span>
        </div>
      `
      : '';

  return `
    <div style="font-size: 10.75px; font-weight: 700; color: #0f172a; line-height: 1.44; word-break: break-word;">
      <span style="font-weight: 800; color: ${version === 'with_answers' ? '#059669' : '#0f172a'}; margin-right: 4px;">${qNum}।</span><span>${formatMathAndContent(q.text)}</span>
    </div>
    ${optionsGridHtml}
    ${explanationHtml}
  `;
}

interface TwoColumnPageElements {
  pageEl: HTMLElement;
  leftCol: HTMLElement;
  rightCol: HTMLElement;
  fullCol: HTMLElement;
  columnsTable: HTMLElement;
  footerPageNumCell: HTMLElement;
  maxColHeightPx: number;
}

/**
 * Generates and downloads a compact 2-column A4 Bengali MCQ Exam Question PDF.
 * Renders inside an isolated sandbox iframe with Hind Siliguri font metrics and
 * live-measures each page's usable column height so zero questions/options clip or drop.
 */
export async function downloadExamQuestionPdf(
  exam: Exam,
  questions: Question[],
  options: ExamPdfOptions
): Promise<boolean> {
  if (!questions || questions.length === 0) {
    throw new Error('এই পরীক্ষায় ডাউনলোড করার মতো কোনো প্রশ্ন পাওয়া যায়নি।');
  }

  const {
    version,
    siteName = 'মেধা এক্সাম (Medha Exam)',
    onProgress,
  } = options;
  const isSimpleMode = version === 'questions_only';

  if (onProgress) onProgress('লগো ও ফন্ট প্রস্তুত করা হচ্ছে...');
  const { watermarkDataUrl: centerLogoWatermarkUrl, headerLogoDataUrl } =
    await resolvePdfLogoAssets();

  const durationMin = exam.durationMinutes || 30;
  const totalQCount = questions.length;
  const totalMarks = exam.totalMarks || totalQCount;
  const katexCss = collectKatexStyles();

  // Isolated sandbox iframe prevents Tailwind CSS preflight / dark mode from shifting Bengali baselines
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '0';
  iframe.style.top = '0';
  iframe.style.width = '820px';
  iframe.style.height = '1200px';
  iframe.style.zIndex = '-99999';
  iframe.style.opacity = '1';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = 'none';
  iframe.style.backgroundColor = '#ffffff';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('PDF রেন্ডারিং ডকুমেন্ট প্রস্তুত করা সম্ভব হয়নি।');
    }

    const utf8Bom = '\uFEFF';
    iframeDoc.open();
    iframeDoc.write(`${utf8Bom}<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700;800&family=Poppins:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      margin: 0;
      padding: 0;
      background-color: #ffffff;
      color: #0f172a;
      font-family: 'Noto Sans Bengali', 'Poppins', Arial, sans-serif;
      text-rendering: normal;
      font-feature-settings: normal;
      word-spacing: normal;
      letter-spacing: normal;
      -webkit-font-smoothing: antialiased;
    }
    ${katexCss}
  </style>
</head>
<body>
  <div id="pdf-pages-root"></div>
</body>
</html>`);
    iframeDoc.close();

    if (iframeDoc.fonts && iframeDoc.fonts.ready) {
      await iframeDoc.fonts.ready;
    }
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise((r) => setTimeout(r, 380));

    const pagesRoot = iframeDoc.getElementById('pdf-pages-root') as HTMLElement;
    if (!pagesRoot) {
      throw new Error('PDF পেজ কন্টেইনার তৈরি করা সম্ভব হয়নি।');
    }

    const createTwoColumnPage = (pageNumber: number): TwoColumnPageElements => {
      const pageEl = iframeDoc.createElement('div');
      pageEl.style.boxSizing = 'border-box';
      pageEl.style.width = '794px';
      pageEl.style.height = '1123px';
      pageEl.style.minHeight = '1123px';
      pageEl.style.maxHeight = '1123px';
      pageEl.style.backgroundColor = '#ffffff';
      pageEl.style.color = '#0f172a';
      pageEl.style.position = 'relative';
      pageEl.style.fontFamily =
        "'Noto Sans Bengali', 'Poppins', Arial, sans-serif";
      pageEl.style.padding = '20px 26px 18px 26px';
      pageEl.style.overflow = 'hidden';

      const headerEl = iframeDoc.createElement('div');
      headerEl.style.position = 'relative';
      headerEl.style.zIndex = '2';

      if (pageNumber === 1) {
        const brandRowHtml = `
          <table style="margin: 0 auto 3px auto; border-collapse: collapse;">
            <tr>
              ${
                headerLogoDataUrl
                  ? `<td style="vertical-align: middle; padding-right: 6px;"><img src="${headerLogoDataUrl}" alt="Logo" style="width: 17px; height: 17px; border-radius: 4px; display: block;" /></td>`
                  : ''
              }
              <td style="vertical-align: middle; font-size: 11px; font-weight: 700; color: ${
                isSimpleMode ? '#334155' : '#059669'
              }; line-height: 1.3;">${escapeHtml(siteName)}</td>
            </tr>
          </table>
        `;

        if (isSimpleMode) {
          headerEl.innerHTML = `
            <div style="text-align: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 7px; margin-bottom: 8px;">
              ${brandRowHtml}
              <h1 style="font-size: 16px; font-weight: 700; color: #0f172a; margin: 0 0 3px 0; line-height: 1.35;">
                ${escapeHtml(exam.title)}
              </h1>
              <div style="font-size: 10px; font-weight: 600; color: #334155; line-height: 1.45; text-align: center;">
                <span>মোট প্রশ্ন: <strong>${toBengaliDigits(totalQCount)} টি</strong></span>
                &nbsp;•&nbsp;
                <span>সময়: <strong>${toBengaliDigits(durationMin)} মিনিট</strong></span>
                &nbsp;•&nbsp;
                <span>পূর্ণমান: <strong>${toBengaliDigits(totalMarks)}</strong></span>
                ${exam.subject ? `&nbsp;•&nbsp;<span>বিষয়: <strong>${escapeHtml(exam.subject)}</strong></span>` : ''}
              </div>
            </div>
          `;
        } else {
          headerEl.innerHTML = `
            <div style="text-align: center; border-bottom: 2px solid #059669; padding-bottom: 7px; margin-bottom: 8px;">
              ${brandRowHtml}
              <h1 style="font-size: 16px; font-weight: 700; color: #0f172a; margin: 0 0 3px 0; line-height: 1.35;">
                ${escapeHtml(exam.title)}
              </h1>
              <div style="font-size: 10px; font-weight: 600; color: #334155; line-height: 1.45; text-align: center;">
                <span>মোট প্রশ্ন: <strong>${toBengaliDigits(totalQCount)} টি</strong></span>
                &nbsp;•&nbsp;
                <span>সময়: <strong>${toBengaliDigits(durationMin)} মিনিট</strong></span>
                ${exam.subject ? `&nbsp;•&nbsp;<span>বিষয়: <strong>${escapeHtml(exam.subject)}</strong></span>` : ''}
                &nbsp;•&nbsp;
                <span style="color: #dc2626; font-weight: 700;">সঠিক উত্তর (লাল রঙ) ও ব্যাখ্যাসহ</span>
              </div>
            </div>
          `;
        }
      } else {
        headerEl.innerHTML = `
          <table style="width: 100%; border-collapse: collapse; border-bottom: 1px solid #cbd5e1; margin-bottom: 7px;">
            <tr>
              <td style="padding-bottom: 4px; font-size: 9.5px; font-weight: 700; color: #0f172a; text-align: left;">${escapeHtml(exam.title)}</td>
              <td style="padding-bottom: 4px; font-size: 9.5px; font-weight: 700; color: ${
                isSimpleMode ? '#334155' : '#dc2626'
              }; text-align: right;">${
                isSimpleMode ? 'প্রশ্ন ও অপশন' : 'সঠিক উত্তর (লাল রঙ) ও ব্যাখ্যাসহ'
              }</td>
            </tr>
          </table>
        `;
      }

      const bodyArea = iframeDoc.createElement('div');
      bodyArea.style.position = 'relative';
      bodyArea.style.zIndex = '2';

      const columnsTable = iframeDoc.createElement('table');
      columnsTable.style.width = '100%';
      columnsTable.style.borderCollapse = 'collapse';
      columnsTable.style.tableLayout = 'fixed';

      const tr = iframeDoc.createElement('tr');

      const leftTd = iframeDoc.createElement('td');
      leftTd.style.width = '50%';
      leftTd.style.verticalAlign = 'top';
      leftTd.style.paddingRight = '10px';
      leftTd.style.borderRight = '1px solid #e2e8f0';

      const rightTd = iframeDoc.createElement('td');
      rightTd.style.width = '50%';
      rightTd.style.verticalAlign = 'top';
      rightTd.style.paddingLeft = '10px';

      const leftCol = iframeDoc.createElement('div');
      leftCol.style.width = '100%';

      const rightCol = iframeDoc.createElement('div');
      rightCol.style.width = '100%';

      leftTd.appendChild(leftCol);
      rightTd.appendChild(rightCol);
      tr.appendChild(leftTd);
      tr.appendChild(rightTd);
      columnsTable.appendChild(tr);

      const fullCol = iframeDoc.createElement('div');
      fullCol.style.display = 'none';
      fullCol.style.width = '100%';

      bodyArea.appendChild(columnsTable);
      bodyArea.appendChild(fullCol);

      const footerEl = iframeDoc.createElement('div');
      footerEl.style.position = 'absolute';
      footerEl.style.left = '26px';
      footerEl.style.right = '26px';
      footerEl.style.bottom = '16px';
      footerEl.style.zIndex = '2';
      footerEl.innerHTML = `
        <table style="width: 100%; border-collapse: collapse; border-top: 1px solid #e2e8f0;">
          <tr>
            <td style="padding-top: 5px; font-size: 9.5px; color: #475569; font-weight: 700; text-align: left;">${escapeHtml(siteName)}</td>
            <td style="padding-top: 5px; font-size: 10px; color: #059669; font-weight: 700; font-family: monospace, sans-serif; text-align: center;">medhaexam.site</td>
            <td class="page-num-cell" style="padding-top: 5px; font-size: 9.5px; color: #334155; font-weight: 700; text-align: right;">পৃষ্ঠা ${toBengaliDigits(pageNumber)}</td>
          </tr>
        </table>
      `;

      // Centered Group Logo Watermark on EVERY page
      if (centerLogoWatermarkUrl) {
        const wmEl = iframeDoc.createElement('div');
        wmEl.style.position = 'absolute';
        wmEl.style.left = '0';
        wmEl.style.right = '0';
        wmEl.style.top = '0';
        wmEl.style.bottom = '0';
        wmEl.style.pointerEvents = 'none';
        wmEl.style.zIndex = '1';
        wmEl.innerHTML = `<img src="${centerLogoWatermarkUrl}" alt="Watermark" style="position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 350px; height: 350px; object-fit: contain; display: block;" />`;
        pageEl.appendChild(wmEl);
      }

      pageEl.appendChild(headerEl);
      pageEl.appendChild(bodyArea);
      pageEl.appendChild(footerEl);
      pagesRoot.appendChild(pageEl);

      // Live-measure exact available vertical height between header bottom and footer top
      const headerHeight = Math.ceil(headerEl.getBoundingClientRect().height);
      const footerHeight = Math.ceil(footerEl.getBoundingClientRect().height);
      // 20px top padding + 16px footer bottom offset + 16px safety cushion above footer
      const maxColHeightPx = Math.max(400, 1123 - 20 - 16 - headerHeight - footerHeight - 16);

      const footerPageNumCell = footerEl.querySelector('.page-num-cell') as HTMLElement;

      return {
        pageEl,
        leftCol,
        rightCol,
        fullCol,
        columnsTable,
        footerPageNumCell,
        maxColHeightPx,
      };
    };

    const pages: TwoColumnPageElements[] = [];
    let currentPage = createTwoColumnPage(1);
    pages.push(currentPage);
    let activeSlot: 'left' | 'right' = 'left';

    const getActiveCol = () =>
      activeSlot === 'left' ? currentPage.leftCol : currentPage.rightCol;

    const advanceColumnOrPage = () => {
      if (activeSlot === 'left') {
        activeSlot = 'right';
      } else {
        currentPage = createTwoColumnPage(pages.length + 1);
        pages.push(currentPage);
        activeSlot = 'left';
      }
    };

    const doesOverflow = (col: HTMLElement, maxH: number): boolean => {
      const measuredH = Math.ceil(col.getBoundingClientRect().height);
      return measuredH > maxH;
    };

    if (onProgress) onProgress('প্রশ্নপত্র সাজানো হচ্ছে...');

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const qItemEl = iframeDoc.createElement('div');
      qItemEl.className = 'pdf-q-item';
      qItemEl.dataset.qIndex = String(i);
      qItemEl.style.boxSizing = 'border-box';
      qItemEl.style.paddingBottom = isSimpleMode ? '4.5px' : '5.5px';
      qItemEl.style.marginBottom = isSimpleMode ? '4.5px' : '5.5px';
      qItemEl.style.borderBottom = '1px dashed #e2e8f0';
      qItemEl.innerHTML = buildQuestionHtml(q, i, version);

      let targetCol = getActiveCol();
      targetCol.appendChild(qItemEl);

      if (doesOverflow(targetCol, currentPage.maxColHeightPx)) {
        if (targetCol.children.length > 1) {
          targetCol.removeChild(qItemEl);
          advanceColumnOrPage();
          targetCol = getActiveCol();
          targetCol.appendChild(qItemEl);
        }

        // Edge case guard: if a single question + giant explanation exceeds a half-column
        if (targetCol.children.length === 1 && doesOverflow(targetCol, currentPage.maxColHeightPx)) {
          targetCol.removeChild(qItemEl);
          if (
            currentPage.leftCol.children.length > 0 ||
            currentPage.rightCol.children.length > 0
          ) {
            currentPage = createTwoColumnPage(pages.length + 1);
            pages.push(currentPage);
          }
          currentPage.columnsTable.style.display = 'none';
          currentPage.fullCol.style.display = 'block';
          currentPage.fullCol.appendChild(qItemEl);

          if (i < questions.length - 1) {
            currentPage = createTwoColumnPage(pages.length + 1);
            pages.push(currentPage);
            activeSlot = 'left';
          }
        }
      }
    }

    // Strict integrity verification: guarantee 0 missing or dropped questions
    const renderedIndices = new Set<number>();
    pages.forEach((p) => {
      p.pageEl.querySelectorAll('.pdf-q-item').forEach((el) => {
        const idx = Number((el as HTMLElement).dataset.qIndex);
        if (!Number.isNaN(idx)) renderedIndices.add(idx);
      });
    });
    if (renderedIndices.size !== questions.length) {
      throw new Error(
        `প্রশ্ন রেন্ডারিং যাচাইকরণ ব্যর্থ হয়েছে (${renderedIndices.size}/${questions.length})। অনুগ্রহ করে পুনরায় চেষ্টা করুন।`
      );
    }

    // Remove bottom dashed divider from the last item of each column for neatness
    pages.forEach((p) => {
      [p.leftCol, p.rightCol, p.fullCol].forEach((col) => {
        const last = col.lastElementChild as HTMLElement | null;
        if (last) {
          last.style.borderBottom = 'none';
          last.style.marginBottom = '0';
        }
      });
    });

    // Wait for all embedded watermark/header logo images to decode cleanly inside iframe
    const imgs = Array.from(pagesRoot.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? img.decode?.().catch(() => undefined)
          : new Promise<void>((res) => {
              img.onload = () => res();
              img.onerror = () => res();
            })
      )
    );

    const totalPagesCount = pages.length;
    pages.forEach((p, idx) => {
      p.footerPageNumCell.innerText = `পৃষ্ঠা ${toBengaliDigits(idx + 1)} / ${toBengaliDigits(totalPagesCount)}`;
    });

    // Expand iframe height so html2canvas sees every page inside iframe viewport cleanly
    iframe.style.height = `${totalPagesCount * 1140 + 100}px`;
    await new Promise((r) => setTimeout(r, 80));

    if (onProgress) {
      onProgress(`মোট ${toBengaliDigits(totalPagesCount)} পেজ PDF তৈরি হচ্ছে...`);
    }

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < totalPagesCount; i++) {
      if (onProgress) {
        onProgress(
          `পেজ ${toBengaliDigits(i + 1)} / ${toBengaliDigits(totalPagesCount)} রেন্ডার হচ্ছে...`
        );
      }

      const canvas = await html2canvas(pages[i].pageEl, {
        scale: 2.1,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: 794,
        height: 1123,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });

      const pageImgData = canvas.toDataURL('image/png');
      if (i > 0) {
        pdf.addPage();
      }
      pdf.addImage(pageImgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
    }

    const cleanTitle = (exam.title || 'Exam')
      .replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .substring(0, 36);
    const suffix = isSimpleMode ? 'Question_Paper' : 'With_Answers_Solution';
    const fileName = `MedhaExam_${cleanTitle}_${suffix}.pdf`;

    pdf.save(fileName);
    if (onProgress) onProgress('ডাউনলোড সম্পন্ন হয়েছে!');
    return true;
  } catch (err) {
    console.error('Failed to generate exam question PDF:', err);
    throw err;
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
