/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { MinistryQuestionBank, MinistryBankQuestion } from '../types';
import { toBengaliDigits } from '../lib/dateUtils';
import { formatMathHtmlForPrint, hasMathMarkup } from '../lib/mathText';
import { resolvePdfLogoAssets } from '../lib/pdfLogoHelper';

export type QuestionBankPdfMode = 'with_answers' | 'questions_only';

export interface QuestionBankPdfOptions {
  bank: MinistryQuestionBank;
  mode: QuestionBankPdfMode;
  siteName?: string;
}

const BENGALI_OPTION_PREFIXES = ['(ক)', '(খ)', '(গ)', '(ঘ)'];

// Clean filter-free Facebook circle logo SVG (100% html2canvas compatible)
const FACEBOOK_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="13" height="13" style="width:13px;height:13px;display:block;"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path d="M15.12 12.74l.42-2.74h-2.63V8.22c0-.75.37-1.48 1.55-1.48h1.2V4.41s-1.09-.19-2.13-.19c-2.17 0-3.59 1.32-3.59 3.7v2.08H7.53v2.74h2.41v6.63a9.6 9.6 0 002.97 0v-6.63h2.21z" fill="#ffffff"/></svg>`;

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

async function waitWithTimeout(promise: Promise<unknown> | undefined, timeoutMs: number): Promise<void> {
  if (!promise) return;
  await Promise.race([
    promise.catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

function savePdfSafely(pdf: jsPDF, fileName: string): void {
  try {
    pdf.save(fileName);
  } catch {
    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }, 30000);
  }
}

function buildCompactQuestionInnerHtml(
  q: MinistryBankQuestion,
  idx: number,
  mode: QuestionBankPdfMode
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
      // Matches other site PDFs: crisp bold red text for the correct option (no green box)
      return `
        <div style="padding:2px 3px;color:#dc2626;font-weight:700;font-size:10px;line-height:1.44;box-sizing:border-box;word-break:break-word;">
          <span style="font-weight:800;color:#dc2626;">${prefix}</span>&nbsp;<span>${formattedOpt}</span>
        </div>
      `;
    }

    if (mode === 'questions_only') {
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
      <span style="font-weight:800;color:${mode === 'with_answers' ? '#059669' : '#0f172a'};margin-right:4px;">${qNum}।</span><span>${formatPdfRichText(q.text)}</span>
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
 * Downloads Ministry Question Bank PDF matching the site's compact 2-column A4 format:
 * - Isolated sandbox iframe with Noto Sans Bengali font & table-based alignment
 * - Mode 'questions_only': clean question + 4 options
 * - Mode 'with_answers': crisp red text on correct option (no green box) + compact explanation box
 * - Centered group logo watermark on every page
 * - Clean footer with NO website link: Facebook logo + "Medha Exam - job Preparation"
 */
export async function downloadQuestionBankPdf({
  bank,
  mode,
  siteName = 'মেধা এক্সাম (Medha Exam)',
}: QuestionBankPdfOptions): Promise<boolean> {
  const questions = bank.questions || [];
  if (questions.length === 0) {
    throw new Error('ডাউনলোড করার মতো কোনো প্রশ্ন পাওয়া যায়নি।');
  }

  const totalQuestions = questions.length;
  const ministryName = bank.ministryName || 'বাংলাদেশ সরকারি মন্ত্রণালয় ও দপ্তর';
  const title = bank.title || 'নিয়োগ পরীক্ষা প্রশ্ন ব্যাংক';
  const examHeldDate = bank.examHeldDate || '';
  const durationMinutes = bank.durationMinutes || 10;
  const isSimpleMode = mode === 'questions_only';

  const { headerLogoDataUrl, watermarkDataUrl } = await resolvePdfLogoAssets().catch(() => ({
    headerLogoDataUrl: '',
    watermarkDataUrl: '',
  }));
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

  try {
    // Wait briefly if the browser hasn't finished attaching the initial about:blank document
    let iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      await new Promise((r) => setTimeout(r, 60));
      iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    }
    if (!iframeDoc) {
      throw new Error('PDF রেন্ডারিং ডকুমেন্ট প্রস্তুত করা সম্ভব হয়নি।');
    }

    iframeDoc.open();
    iframeDoc.write('<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8" /></head><body></body></html>');
    iframeDoc.close();

    // Re-read the active document reference after close() in case the browser swapped it
    const activeDoc = iframe.contentDocument || iframe.contentWindow?.document || iframeDoc;
    const head = activeDoc.head || activeDoc.getElementsByTagName('head')[0] || activeDoc.documentElement;
    const body = activeDoc.body || activeDoc.getElementsByTagName('body')[0];

    if (!body) {
      throw new Error('PDF বডি কন্টেইনার তৈরি করা সম্ভব হয়নি।');
    }

    // Load Google Fonts via DOM <link> so font stylesheets never interfere with body parsing
    const fontLink = activeDoc.createElement('link');
    fontLink.rel = 'stylesheet';
    fontLink.href =
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700;800&family=Poppins:wght@400;600;700&display=swap';
    const fontLoadPromise = new Promise<void>((resolve) => {
      fontLink.onload = () => resolve();
      fontLink.onerror = () => resolve();
    });
    head.appendChild(fontLink);

    // Inject base styles and KaTeX rules safely via textContent (never raw HTML interpolation)
    const styleEl = activeDoc.createElement('style');
    styleEl.textContent = `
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
    `;
    head.appendChild(styleEl);

    const pagesRoot = activeDoc.createElement('div');
    pagesRoot.id = 'pdf-pages-root';
    pagesRoot.style.width = '794px';
    pagesRoot.style.backgroundColor = '#ffffff';
    body.appendChild(pagesRoot);

    await waitWithTimeout(fontLoadPromise, 2500);
    await waitWithTimeout(activeDoc.fonts?.ready, 2500);
    await waitWithTimeout(document.fonts?.ready, 1500);
    await new Promise((r) => setTimeout(r, 320));

    // Reassign iframeDoc alias to activeDoc for all createElement calls below
    iframeDoc = activeDoc;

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
              };line-height:1.3;">${escapeHtml(siteName)}</td>
            </tr>
          </table>
        `;

        const metaParts = [
          ...(examHeldDate ? [`<span>অনুষ্ঠিত তারিখ: <strong>${escapeHtml(examHeldDate)}</strong></span>`] : []),
          `<span>মোট প্রশ্ন: <strong>${toBengaliDigits(totalQuestions)} টি</strong></span>`,
          `<span>সময়: <strong>${toBengaliDigits(durationMinutes)} মিনিট</strong></span>`,
          ...(!isSimpleMode
            ? [`<span style="color:#dc2626;font-weight:700;">সঠিক উত্তর (লাল রঙ) ও ব্যাখ্যাসহ</span>`]
            : []),
        ].join('&nbsp;•&nbsp;');

        headerEl.innerHTML = `
          <div style="text-align:center;border-bottom:${
            isSimpleMode ? '1.5px solid #0f172a' : '2px solid #059669'
          };padding-bottom:7px;margin-bottom:8px;">
            ${brandRowHtml}
            <div style="font-size:12px;font-weight:800;color:${
              isSimpleMode ? '#334155' : '#047857'
            };margin:0 0 1px 0;line-height:1.35;">
              ${escapeHtml(ministryName)}
            </div>
            <h1 style="font-size:16px;font-weight:700;color:#0f172a;margin:0 0 3px 0;line-height:1.35;">
              ${escapeHtml(title)}
            </h1>
            <div style="font-size:10px;font-weight:600;color:#334155;line-height:1.45;text-align:center;">
              ${metaParts}
            </div>
          </div>
        `;
      } else {
        headerEl.innerHTML = `
          <table style="width:100%;border-collapse:collapse;border-bottom:1px solid #cbd5e1;margin-bottom:7px;">
            <tr>
              <td style="padding-bottom:4px;font-size:9.5px;font-weight:700;color:#0f172a;text-align:left;">
                ${escapeHtml(ministryName)} — ${escapeHtml(title)}
              </td>
              <td style="padding-bottom:4px;font-size:9.5px;font-weight:700;color:${
                isSimpleMode ? '#334155' : '#dc2626'
              };text-align:right;white-space:nowrap;">
                ${isSimpleMode ? 'প্রশ্ন ও অপশন' : 'সঠিক উত্তর (লাল রঙ) ও ব্যাখ্যাসহ'}
              </td>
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

      // Footer on EVERY page: strictly NO site link — only Facebook logo + "Medha Exam - job Preparation"
      const footerEl = iframeDoc.createElement('div');
      footerEl.style.position = 'absolute';
      footerEl.style.left = '26px';
      footerEl.style.right = '26px';
      footerEl.style.bottom = '16px';
      footerEl.style.zIndex = '2';
      footerEl.innerHTML = `
        <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;">
          <tr>
            <td style="padding-top:5px;text-align:left;vertical-align:middle;">
              <table style="border-collapse:collapse;">
                <tr>
                  <td style="vertical-align:middle;padding-right:5px;">${FACEBOOK_LOGO_SVG}</td>
                  <td style="vertical-align:middle;font-size:10px;color:#1e293b;font-weight:700;font-family:'Poppins','Noto Sans Bengali',Arial,sans-serif;line-height:1;">
                    Medha Exam - job Preparation
                  </td>
                </tr>
              </table>
            </td>
            <td class="pdf-page-num" style="padding-top:5px;font-size:9.5px;color:#334155;font-weight:700;text-align:right;vertical-align:middle;">
              পৃষ্ঠা ${toBengaliDigits(pageNum)}
            </td>
          </tr>
        </table>
      `;

      // Centered Group Logo Watermark on EVERY page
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

      // Live-measure exact usable column height between header bottom and footer top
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

        // Edge case guard: single tall question + explanation moves to full width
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

    // Strict integrity verification: guarantee zero missing or dropped questions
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

    const imgs = Array.from(pagesRoot.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? img.decode?.().catch(() => undefined)
          : new Promise<void>((res) => {
              const timer = setTimeout(() => res(), 2000);
              img.onload = () => {
                clearTimeout(timer);
                res();
              };
              img.onerror = () => {
                clearTimeout(timer);
                res();
              };
            })
      )
    );

    const totalPages = pages.length;
    pages.forEach((p, idx) => {
      p.footerPageSpan.innerText = `পৃষ্ঠা ${toBengaliDigits(idx + 1)} / ${toBengaliDigits(totalPages)}`;
    });

    iframe.style.height = `${totalPages * 1140 + 100}px`;
    await new Promise((r) => setTimeout(r, 80));

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < totalPages; i++) {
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

    const cleanTitle = (bank.title || 'প্রশ্নব্যাংক')
      .replace(/[^\w\s\u0980-\u09FF-]/g, '')
      .trim()
      .replace(/\s+/g, '_');
    const cleanMinistry = (bank.ministryName || 'মন্ত্রণালয়')
      .replace(/[^\w\s\u0980-\u09FF-]/g, '')
      .trim()
      .replace(/\s+/g, '_');

    const suffix = isSimpleMode ? 'প্রশ্নপত্র_অনুশীলন' : 'উত্তর_ও_ব্যাখ্যাসহ';
    const fileName = `মেধা_${cleanMinistry}_${cleanTitle}_${suffix}.pdf`;

    savePdfSafely(pdf, fileName);
    return true;
  } catch (err) {
    console.error('Error generating Question Bank PDF:', err);
    throw err;
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
