/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { auth } from '../lib/firebase';
import { JobExamQuestionWithKey, JobExamTest } from '../types';
import { toBengaliDigits } from '../lib/dateUtils';
import { formatMathHtmlForPrint, hasMathMarkup } from '../lib/mathText';
import { resolvePdfLogoAssets } from '../lib/pdfLogoHelper';

const PRIMARY_ADMIN_EMAIL = 'pbprosen1971@gmail.com';

export type JobExamQuestionPdfMode = 'questions_only' | 'with_answers';

export interface JobExamQuestionPdfOptions {
  courseTitle?: string;
  exam: JobExamTest;
  questions: JobExamQuestionWithKey[];
  mode: JobExamQuestionPdfMode;
  filterLabel?: string;
  siteName?: string;
  onProgress?: (status: string) => void;
}

const BENGALI_OPTION_PREFIXES = ['(ক)', '(খ)', '(গ)', '(ঘ)'];

function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatPdfRichText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let str = String(raw).trim();
  if (!str) return '';

  if (hasMathMarkup(str)) {
    return formatMathHtmlForPrint(str);
  }

  str = escapeHtml(str);
  str = str.replace(/&lt;(\/?(sup|sub|b|strong|i|em|br))&gt;/gi, '<$1>');

  const supStyle =
    "font-size:0.72em;font-weight:800;vertical-align:baseline;position:relative;top:-0.42em;line-height:0;font-family:'Poppins','Segoe UI',Roboto,'Noto Sans Bengali',sans-serif;margin:0 1.5px;display:inline-block;";
  const subStyle =
    "font-size:0.72em;font-weight:800;vertical-align:baseline;position:relative;top:0.28em;line-height:0;font-family:'Poppins','Segoe UI',Roboto,'Noto Sans Bengali',sans-serif;margin:0 1.5px;display:inline-block;";

  str = str.replace(/<sup(?:\s+[^>]*)?>(.*?)<\/sup>/gi, `<sup style="${supStyle}">$1</sup>`);
  str = str.replace(/<sub(?:\s+[^>]*)?>(.*?)<\/sub>/gi, `<sub style="${subStyle}">$1</sub>`);

  const unicodeSupMap: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
    'ⁿ': 'n', 'ˣ': 'x', 'ʸ': 'y',
  };

  str = str.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣʸ]+/g, (match) => {
    const converted = match
      .split('')
      .map((ch) => unicodeSupMap[ch] || ch)
      .join('');
    return `<sup style="${supStyle}">${converted}</sup>`;
  });

  str = str.replace(/\^([0-9a-zA-Z\u0980-\u09FF+\-]+)/g, `<sup style="${supStyle}">$1</sup>`);
  str = str.replace(
    /\s*×\s*/g,
    ` <span style="font-weight:700;font-family:'Segoe UI',Arial,sans-serif;margin:0 1px;">×</span> `
  );
  str = str.replace(
    /\s*÷\s*/g,
    ` <span style="font-weight:700;font-family:'Segoe UI',Arial,sans-serif;margin:0 1px;">÷</span> `
  );
  return str.replace(/\n/g, '<br/>');
}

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
        // Ignore cross-origin stylesheets
      }
    });
  } catch {
    // Ignore
  }
  return rules.join('\n');
}

function buildCompactQuestionInnerHtml(
  q: JobExamQuestionWithKey,
  idx: number,
  mode: JobExamQuestionPdfMode
): string {
  const qNum = toBengaliDigits(idx + 1);
  const rawOptions = Array.isArray(q.options) ? q.options.slice(0, 4) : ['', '', '', ''];
  while (rawOptions.length < 4) rawOptions.push('');

  const hasValidKey = [0, 1, 2, 3].includes(Number(q.correctAnswer));
  const correctIdx = hasValidKey ? Number(q.correctAnswer) : -1;
  const twoPerRow = canUseTwoOptionRows(rawOptions);

  const renderOptionCell = (opt: string, optIdx: number): string => {
    const prefix = BENGALI_OPTION_PREFIXES[optIdx] || `(${optIdx + 1})`;
    const isCorrect = mode === 'with_answers' && optIdx === correctIdx;
    const formattedOpt = formatPdfRichText(opt);

    if (isCorrect) {
      // Category 2: ONLY the correct option text is rendered in crisp red (no green box)
      return `
        <div style="padding:2px 3px;color:#dc2626;font-weight:700;font-size:10px;line-height:1.44;box-sizing:border-box;word-break:break-word;">
          <span style="font-weight:800;color:#dc2626;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
        </div>
      `;
    }

    if (mode === 'questions_only') {
      // Category 1: Simple clean layout
      return `
        <div style="padding:2px 3px;color:#1e293b;font-weight:500;font-size:10px;line-height:1.42;box-sizing:border-box;word-break:break-word;">
          <span style="font-weight:700;color:#334155;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
        </div>
      `;
    }

    return `
      <div style="padding:2px 3px;color:#334155;font-weight:500;font-size:10px;line-height:1.44;box-sizing:border-box;word-break:break-word;">
        <span style="font-weight:700;color:#475569;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
      </div>
    `;
  };

  let optionsGridHtml = '';
  if (twoPerRow) {
    optionsGridHtml = `
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:3px;">
        <tr>
          <td style="width:50%;vertical-align:middle;padding:1.5px 4px 1.5px 0;">${renderOptionCell(rawOptions[0], 0)}</td>
          <td style="width:50%;vertical-align:middle;padding:1.5px 0 1.5px 4px;">${renderOptionCell(rawOptions[1], 1)}</td>
        </tr>
        <tr>
          <td style="width:50%;vertical-align:middle;padding:1.5px 4px 1.5px 0;">${renderOptionCell(rawOptions[2], 2)}</td>
          <td style="width:50%;vertical-align:middle;padding:1.5px 0 1.5px 4px;">${renderOptionCell(rawOptions[3], 3)}</td>
        </tr>
      </table>
    `;
  } else {
    optionsGridHtml = `
      <div style="margin-top:3px;">
        ${rawOptions
          .map((opt, oIdx) => `<div style="margin-bottom:2px;">${renderOptionCell(opt, oIdx)}</div>`)
          .join('')}
      </div>
    `;
  }

  const explanationText = typeof q.explanation === 'string' ? q.explanation.trim() : '';
  const explanationHtml =
    mode === 'with_answers' && explanationText
      ? `
        <div style="margin-top:4px;padding:3.5px 7px 5.5px 7px;background-color:#f8fafc;border:1px solid #e2e8f0;border-left:3px solid #0284c7;border-radius:3px;font-size:9.5px;color:#334155;line-height:1.48;word-break:break-word;box-sizing:border-box;">
          <span style="font-weight:800;color:#0369a1;">ব্যাখ্যা:</span>&nbsp;<span>${formatPdfRichText(explanationText)}</span>
        </div>
      `
      : '';

  return `
    <div style="font-size:10.75px;font-weight:700;color:#0f172a;line-height:1.44;word-break:break-word;">
      <span style="font-weight:800;color:${mode === 'with_answers' ? '#059669' : '#0f172a'};margin-right:4px;">${qNum}।</span><span>${formatPdfRichText(q.questionText)}</span>
    </div>
    ${optionsGridHtml}
    ${explanationHtml}
  `;
}

interface TwoColumnPageRef {
  pageEl: HTMLElement;
  leftCol: HTMLElement;
  rightCol: HTMLElement;
  fullCol: HTMLElement;
  columnsTable: HTMLElement;
  footerPageSpan: HTMLElement;
  maxColHeightPx: number;
}

/**
 * Generates and downloads a compact, admin-only 2-column A4 Bengali MCQ PDF for a Job Exam Batch test.
 * Uses an isolated sandbox iframe with Noto Sans Bengali typography, table-based alignment,
 * crisp red text for correct options (no green box), and live height packing.
 */
export async function downloadJobExamQuestionPdf(
  options: JobExamQuestionPdfOptions
): Promise<boolean> {
  const activeEmail = (auth.currentUser?.email || '').toLowerCase().trim();
  if (activeEmail !== PRIMARY_ADMIN_EMAIL || auth.currentUser?.emailVerified === false) {
    throw new Error('শুধুমাত্র অনুমোদিত এডমিন এই প্রশ্ন সেট PDF ডাউনলোড করতে পারবেন।');
  }

  const {
    courseTitle,
    exam,
    questions,
    mode,
    filterLabel,
    siteName = 'মেধা এক্সাম (Medha Exam)',
    onProgress,
  } = options;

  if (!questions || questions.length === 0) {
    throw new Error('ডাউনলোড করার মতো কোনো প্রশ্ন পাওয়া যায়নি।');
  }

  onProgress?.('লগো ও ফন্ট প্রস্তুত করা হচ্ছে...');
  const { watermarkDataUrl, headerLogoDataUrl } = await resolvePdfLogoAssets();
  const katexCss = collectKatexStyles();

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

  const totalQCount = questions.length;
  const durationMin = exam.durationMinutes || 30;
  const totalMarks = exam.totalMarks || Number((totalQCount * (exam.marksPerQuestion || 1)).toFixed(2));
  const isSimpleMode = mode === 'questions_only';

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

    const createTwoColumnPage = (pageNum: number): TwoColumnPageRef => {
      const pageEl = iframeDoc.createElement('div');
      pageEl.style.boxSizing = 'border-box';
      pageEl.style.width = '794px';
      pageEl.style.height = '1123px';
      pageEl.style.minHeight = '1123px';
      pageEl.style.maxHeight = '1123px';
      pageEl.style.backgroundColor = '#ffffff';
      pageEl.style.color = '#0f172a';
      pageEl.style.position = 'relative';
      pageEl.style.fontFamily = "'Noto Sans Bengali', 'Poppins', Arial, sans-serif";
      pageEl.style.padding = '20px 26px 18px 26px';
      pageEl.style.overflow = 'hidden';

      const headerEl = iframeDoc.createElement('div');
      headerEl.style.position = 'relative';
      headerEl.style.zIndex = '2';

      if (pageNum === 1) {
        const brandRowHtml = `
          <table style="margin:0 auto 3px auto;border-collapse:collapse;">
            <tr>
              ${
                headerLogoDataUrl
                  ? `<td style="vertical-align:middle;padding-right:6px;"><img src="${headerLogoDataUrl}" alt="Logo" style="width:17px;height:17px;border-radius:4px;display:block;" /></td>`
                  : ''
              }
              <td style="vertical-align:middle;font-size:11px;font-weight:700;color:${
                isSimpleMode ? '#334155' : '#059669'
              };line-height:1.3;">${escapeHtml(siteName)}${
                courseTitle ? ` • ${escapeHtml(courseTitle)}` : ''
              }</td>
            </tr>
          </table>
        `;

        if (isSimpleMode) {
          headerEl.innerHTML = `
            <div style="text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:7px;margin-bottom:8px;">
              ${brandRowHtml}
              <h1 style="font-size:16px;font-weight:700;color:#0f172a;margin:0 0 3px 0;line-height:1.35;">
                ${escapeHtml(exam.title)}
              </h1>
              <div style="font-size:10px;font-weight:600;color:#334155;line-height:1.45;text-align:center;">
                <span>মোট প্রশ্ন: <strong>${toBengaliDigits(totalQCount)} টি</strong></span>
                &nbsp;•&nbsp;
                <span>সময়: <strong>${toBengaliDigits(durationMin)} মিনিট</strong></span>
                &nbsp;•&nbsp;
                <span>পূর্ণমান: <strong>${toBengaliDigits(totalMarks)}</strong></span>
                ${
                  filterLabel && filterLabel !== 'সকল বিষয়'
                    ? `&nbsp;•&nbsp;<span>বিষয়: <strong>${escapeHtml(filterLabel)}</strong></span>`
                    : ''
                }
              </div>
            </div>
          `;
        } else {
          headerEl.innerHTML = `
            <div style="text-align:center;border-bottom:2px solid #059669;padding-bottom:7px;margin-bottom:8px;">
              ${brandRowHtml}
              <h1 style="font-size:16px;font-weight:700;color:#0f172a;margin:0 0 3px 0;line-height:1.35;">
                ${escapeHtml(exam.title)}
              </h1>
              <div style="font-size:10px;font-weight:600;color:#334155;line-height:1.45;text-align:center;">
                <span>মোট প্রশ্ন: <strong>${toBengaliDigits(totalQCount)} টি</strong></span>
                &nbsp;•&nbsp;
                <span>সময়: <strong>${toBengaliDigits(durationMin)} মিনিট</strong></span>
                ${
                  filterLabel && filterLabel !== 'সকল বিষয়'
                    ? `&nbsp;•&nbsp;<span>বিষয়: <strong>${escapeHtml(filterLabel)}</strong></span>`
                    : ''
                }
                &nbsp;•&nbsp;
                <span style="color:#dc2626;font-weight:700;">সঠিক উত্তর (লাল রঙ) ও ব্যাখ্যাসহ</span>
              </div>
            </div>
          `;
        }
      } else {
        headerEl.innerHTML = `
          <table style="width:100%;border-collapse:collapse;border-bottom:1px solid #cbd5e1;margin-bottom:7px;">
            <tr>
              <td style="padding-bottom:4px;font-size:9.5px;font-weight:700;color:#0f172a;text-align:left;">${escapeHtml(exam.title)}</td>
              <td style="padding-bottom:4px;font-size:9.5px;font-weight:700;color:${
                isSimpleMode ? '#334155' : '#dc2626'
              };text-align:right;">${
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
        <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;">
          <tr>
            <td style="padding-top:5px;font-size:9.5px;color:#475569;font-weight:700;text-align:left;">${escapeHtml(siteName)}</td>
            <td style="padding-top:5px;font-size:10px;color:#059669;font-weight:700;font-family:monospace,sans-serif;text-align:center;">medhaexam.site</td>
            <td class="pdf-page-num" style="padding-top:5px;font-size:9.5px;color:#334155;font-weight:700;text-align:right;">পৃষ্ঠা ${toBengaliDigits(pageNum)}</td>
          </tr>
        </table>
      `;

      // Centered Group Logo Watermark on EVERY page (Category 1 & 2)
      if (watermarkDataUrl) {
        const wmEl = iframeDoc.createElement('div');
        wmEl.style.position = 'absolute';
        wmEl.style.left = '0';
        wmEl.style.right = '0';
        wmEl.style.top = '0';
        wmEl.style.bottom = '0';
        wmEl.style.pointerEvents = 'none';
        wmEl.style.zIndex = '1';
        wmEl.innerHTML = `<img src="${watermarkDataUrl}" alt="Watermark" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:350px;height:350px;object-fit:contain;display:block;" />`;
        pageEl.appendChild(wmEl);
      }

      pageEl.appendChild(headerEl);
      pageEl.appendChild(bodyArea);
      pageEl.appendChild(footerEl);
      pagesRoot.appendChild(pageEl);

      // Measure exact live usable column height between header bottom and footer top
      const headerHeight = Math.ceil(headerEl.getBoundingClientRect().height);
      const footerHeight = Math.ceil(footerEl.getBoundingClientRect().height);
      const maxColHeightPx = Math.max(400, 1123 - 20 - 16 - headerHeight - footerHeight - 16);

      const footerPageSpan = footerEl.querySelector('.pdf-page-num') as HTMLElement;

      return {
        pageEl,
        leftCol,
        rightCol,
        fullCol,
        columnsTable,
        footerPageSpan,
        maxColHeightPx,
      };
    };

    const pages: TwoColumnPageRef[] = [];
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

    onProgress?.('প্রশ্ন সেট সাজানো হচ্ছে...');

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const qItemEl = iframeDoc.createElement('div');
      qItemEl.className = 'pdf-q-item';
      qItemEl.dataset.qIndex = String(i);
      qItemEl.style.boxSizing = 'border-box';
      qItemEl.style.paddingBottom = isSimpleMode ? '4.5px' : '5.5px';
      qItemEl.style.marginBottom = isSimpleMode ? '4.5px' : '5.5px';
      qItemEl.style.borderBottom = '1px dashed #e2e8f0';
      qItemEl.innerHTML = buildCompactQuestionInnerHtml(q, i, mode);

      let targetCol = getActiveCol();
      targetCol.appendChild(qItemEl);

      if (doesOverflow(targetCol, currentPage.maxColHeightPx)) {
        if (targetCol.children.length > 1) {
          targetCol.removeChild(qItemEl);
          advanceColumnOrPage();
          targetCol = getActiveCol();
          targetCol.appendChild(qItemEl);
        }

        // Edge case guard: if a single question + giant explanation is taller than a half-column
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

    // Strict integrity check: verify every single question index 0..n-1 is rendered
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

    // Remove bottom dashed divider from the last item of each column
    pages.forEach((p) => {
      [p.leftCol, p.rightCol, p.fullCol].forEach((col) => {
        const last = col.lastElementChild as HTMLElement | null;
        if (last) {
          last.style.borderBottom = 'none';
          last.style.marginBottom = '0';
        }
      });
    });

    // Wait for all embedded watermark/header logo <img> tags to finish decoding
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

    const totalPages = pages.length;
    pages.forEach((p, idx) => {
      p.footerPageSpan.innerText = `পৃষ্ঠা ${toBengaliDigits(idx + 1)} / ${toBengaliDigits(totalPages)}`;
    });

    iframe.style.height = `${totalPages * 1140 + 100}px`;
    await new Promise((r) => setTimeout(r, 80));

    onProgress?.(`মোট ${toBengaliDigits(totalPages)} পেজ PDF তৈরি হচ্ছে...`);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < totalPages; i++) {
      onProgress?.(`পেজ ${toBengaliDigits(i + 1)} / ${toBengaliDigits(totalPages)} রেন্ডার হচ্ছে...`);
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

      const imgData = canvas.toDataURL('image/png');
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
    }

    const safeTitle = (exam.title || 'Job_Exam_Questions')
      .replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42);
    const suffix = isSimpleMode ? 'Questions_Only' : 'With_Answers_Explanations';
    pdf.save(`MedhaExam_${safeTitle}_${suffix}.pdf`);

    onProgress?.('PDF ডাউনলোড সম্পন্ন হয়েছে!');
    return true;
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
