import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ExamResult, JobExamAttempt, JobExamQuestionWithKey } from '../types';
import { OFFICIAL_MEDHA_LOGO_SVG } from '../lib/officialLogoSvg';
import { safeTimestampToString, toBengaliDigits } from '../lib/dateUtils';
import { resolvePdfLogoAssets } from '../lib/pdfLogoHelper';
import {
  NOTO_SANS_BENGALI_REGULAR_BASE64,
  NOTO_SANS_BENGALI_BOLD_BASE64,
} from '../lib/bengaliFontData';

export interface PdfReportOptions {
  siteName?: string;
  examTitleFilter?: string;
  generatedBy?: string;
  logoUrl?: string;
}

export interface JobExamAttemptsPdfOptions {
  siteName?: string;
  courseTitleFilter?: string;
  examTitleFilter?: string;
  attemptTypeLabel?: string;
  generatedBy?: string;
  courseTitlesById?: Record<string, string>;
  questionsByExamId?: Record<string, JobExamQuestionWithKey[]>;
}

/**
 * Format number nicely
 */
function formatNumber(num: number): string {
  return Number.isInteger(num) ? num.toString() : num.toFixed(1);
}

/**
 * Generate and download a clean, simple Bengali Merit List (মেধা তালিকা) PDF for Exam Result Sheet.
 * Matches the simple layout of Exam Course Merit List PDFs:
 * - Centered text-only header (no logo, no dark banner) with large bold green exam title
 * - Border-only Top 3 rank holder boxes (no clipping)
 * - Soft row highlights for ranks 1, 2, 3
 * - Omits email/Gmail and date columns for privacy and simplicity
 * - Uses embedded Noto Sans Bengali font inside an isolated iframe with Canvas 2D HarfBuzz fallback
 */
export async function generateStudentResultsPdfReport(
  results: ExamResult[],
  options: PdfReportOptions = {}
): Promise<boolean> {
  if (!results || results.length === 0) {
    alert('ডাউনলোড করার জন্য কোনো ফলাফল পাওয়া যায়নি।');
    return false;
  }

  const {
    siteName = 'মেধা এক্সাম',
    examTitleFilter = 'সকল পরীক্ষা',
  } = options;

  const safeSiteName = sanitizeNoEmail(siteName, 'মেধা এক্সাম');
  const cleanTitle = sanitizeNoEmail(
    examTitleFilter && examTitleFilter !== 'All Exams' ? examTitleFilter : 'সকল পরীক্ষা',
    'সকল পরীক্ষা'
  );

  // Sort strictly: Highest score first -> Fewer wrong answers -> More correct answers -> Faster time -> Earlier submit
  const sortedResults = [...results].sort((a, b) => {
    const totalA = a.totalMarks > 0 ? a.totalMarks : (a.totalQuestions > 0 ? a.totalQuestions : 1);
    const totalB = b.totalMarks > 0 ? b.totalMarks : (b.totalQuestions > 0 ? b.totalQuestions : 1);
    const scoreA = Number(a.score) || 0;
    const scoreB = Number(b.score) || 0;
    const isSameScale = totalA === totalB;

    if (isSameScale) {
      if (scoreB !== scoreA) return scoreB - scoreA;
    } else {
      const pctA = scoreA / totalA;
      const pctB = scoreB / totalB;
      if (Math.abs(pctB - pctA) > 0.0001) return pctB - pctA;
      if (scoreB !== scoreA) return scoreB - scoreA;
    }

    const wrongA = Number(a.wrongAnswers ?? 0);
    const wrongB = Number(b.wrongAnswers ?? 0);
    if (wrongA !== wrongB) return wrongA - wrongB;

    const correctA = Number(a.correctAnswers ?? 0);
    const correctB = Number(b.correctAnswers ?? 0);
    if (correctB !== correctA) return correctB - correctA;

    const timeA = Number(a.timeSpentSeconds ?? Number.MAX_SAFE_INTEGER);
    const timeB = Number(b.timeSpentSeconds ?? Number.MAX_SAFE_INTEGER);
    if (timeA !== timeB) return timeA - timeB;

    return getAttemptTimestampMs(a.submittedAt) - getAttemptTimestampMs(b.submittedAt);
  });

  const totalResults = sortedResults.length;
  const percentages = sortedResults.map((r) => {
    const total = r.totalMarks > 0 ? r.totalMarks : (r.totalQuestions > 0 ? r.totalQuestions : 1);
    return Math.round(((Number(r.score) || 0) / total) * 100);
  });
  const passingCount = percentages.filter((p) => p >= 40).length;
  const passRate = totalResults > 0 ? Math.round((passingCount / totalResults) * 100) : 0;

  const genDateStr = new Date().toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const safeDate = new Date().toISOString().split('T')[0];
  const scopeSlug =
    cleanTitle !== 'সকল পরীক্ষা'
      ? cleanTitle.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '_').substring(0, 28)
      : 'All_Exams';
  const fileName = `Medha_Result_Sheet_${scopeSlug || 'Exam'}_${safeDate}.pdf`;

  const uniqueExamTitles = new Set(
    sortedResults.map((r) => sanitizeNoEmail(r.examTitle, '').trim().toLowerCase()).filter(Boolean)
  );
  const hideExamColumn = cleanTitle !== 'সকল পরীক্ষা' || uniqueExamTitles.size === 1;
  const headerTitle =
    cleanTitle !== 'সকল পরীক্ষা'
      ? cleanTitle
      : uniqueExamTitles.size === 1
      ? sanitizeNoEmail(sortedResults[0]?.examTitle, 'সকল পরীক্ষা')
      : 'সকল পরীক্ষা';

  const preparedRows: MeritRowData[] = sortedResults.map((r, index) => {
    const studentName = sanitizeNoEmail(
      typeof r.studentName === 'string' ? r.studentName : String(r.studentName || ''),
      'শিক্ষার্থী'
    );
    const examTitle = sanitizeNoEmail(
      typeof r.examTitle === 'string' ? r.examTitle : String(r.examTitle || ''),
      'মডেল টেস্ট'
    );
    const scoreNum = Number(r.score) || 0;
    const totalNum = r.totalMarks > 0 ? r.totalMarks : (r.totalQuestions > 0 ? r.totalQuestions : 1);
    const correctNum = Number(r.correctAnswers ?? 0);
    const wrongNum = Number(r.wrongAnswers ?? 0);
    const unansweredNum =
      typeof r.unansweredQuestions === 'number' && r.unansweredQuestions >= 0
        ? r.unansweredQuestions
        : Number(r.skippedAnswers ?? 0);

    return {
      rankNumber: index + 1,
      meritPos: toBengaliDigits(index + 1),
      studentName,
      examTitle,
      courseSubline: '',
      correct: toBengaliDigits(correctNum),
      wrong: toBengaliDigits(wrongNum),
      unanswered: toBengaliDigits(unansweredNum),
      negMark: '০',
      finalScore: toBengaliDigits(formatScoreValue(scoreNum)),
      totalPossible: toBengaliDigits(formatScoreValue(totalNum)),
      percentageText: formatPercentageBn(scoreNum, totalNum),
      subjectScores: {},
      subjectSummaryLine: '',
    };
  });

  // Dynamic column widths (sum = 754px)
  const rankColWidth = hideExamColumn ? 62 : 54;
  const nameColWidth = hideExamColumn ? 260 : 190;
  const examColWidth = hideExamColumn ? 0 : 216;
  const breakdownColWidth = hideExamColumn ? 164 : 118;
  const pctColWidth = hideExamColumn ? 114 : 74;
  const scoreColWidth = hideExamColumn ? 154 : 102;

  const rowHtmlList = preparedRows.map((r, index) => {
    const topStyle = getTopRankStyle(r.rankNumber);
    const rowBg = topStyle ? topStyle.bg : index % 2 === 1 ? '#f8fafc' : '#ffffff';
    const leftAccent = topStyle ? `border-left:3.5px solid ${topStyle.accent};` : '';
    const rankColor = topStyle ? topStyle.rankColor : '#0f172a';
    const scoreColor = topStyle ? topStyle.rankColor : '#047857';

    const examCellHtml = hideExamColumn
      ? ''
      : `<td style="padding:7px 8px;vertical-align:middle;line-height:1.35;width:${examColWidth}px;border-right:1px solid #e2e8f0;color:#1e293b;font-weight:600;font-size:10px;">
          ${escapeHtml(r.examTitle)}
        </td>`;

    return `
      <tr class="attempt-row" style="background:${rowBg};border-bottom:1px solid #cbd5e1;font-size:10.5px;">
        <td style="padding:7px 4px;text-align:center;font-weight:800;color:${rankColor};vertical-align:middle;width:${rankColWidth}px;border-right:1px solid #e2e8f0;${leftAccent}">${r.meritPos}</td>
        <td style="padding:7px 8px;font-weight:700;color:#0f172a;vertical-align:middle;line-height:1.35;width:${nameColWidth}px;border-right:1px solid #e2e8f0;font-size:10.5px;">
          ${escapeHtml(r.studentName)}
        </td>
        ${examCellHtml}
        <td style="padding:7px 4px;text-align:center;white-space:nowrap;vertical-align:middle;font-weight:600;width:${breakdownColWidth}px;border-right:1px solid #e2e8f0;font-size:10.5px;">
          <span style="color:#059669;">${r.correct}</span>
          <span style="color:#94a3b8;margin:0 2px;">/</span>
          <span style="color:#dc2626;">${r.wrong}</span>
          <span style="color:#94a3b8;margin:0 2px;">/</span>
          <span style="color:#64748b;">${r.unanswered}</span>
        </td>
        <td style="padding:7px 4px;text-align:center;font-weight:700;color:#334155;white-space:nowrap;vertical-align:middle;width:${pctColWidth}px;border-right:1px solid #e2e8f0;">${r.percentageText}</td>
        <td style="padding:7px 10px;text-align:right;font-weight:800;color:${scoreColor};white-space:nowrap;vertical-align:middle;width:${scoreColWidth}px;font-size:10.5px;">${r.finalScore} / ${r.totalPossible}</td>
      </tr>
    `;
  });

  const examHeadHtml = hideExamColumn
    ? ''
    : `<th style="padding:8px 8px;width:${examColWidth}px;border-right:1px solid #cbd5e1;">পরীক্ষা</th>`;

  const tableHeadHtml = `
    <thead>
      <tr style="background:#f1f5f9;color:#0f172a;font-size:10px;font-weight:800;border-top:1.5px solid #334155;border-bottom:1.5px solid #334155;text-align:left;">
        <th style="padding:9px 4px;text-align:center;width:${rankColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">মেধাক্রম</th>
        <th style="padding:9px 8px;width:${nameColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">শিক্ষার্থী</th>
        ${examHeadHtml}
        <th style="padding:9px 4px;text-align:center;width:${breakdownColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">সঠিক / ভুল / বাকি</th>
        <th style="padding:9px 4px;text-align:center;width:${pctColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">শতকরা</th>
        <th style="padding:9px 10px;text-align:right;width:${scoreColWidth}px;vertical-align:middle;">প্রাপ্ত নম্বর</th>
      </tr>
    </thead>
  `;

  const topThreeCardsHtml = (() => {
    const topThree = preparedRows.slice(0, 3);
    if (topThree.length === 0) return '';
    const cards = topThree
      .map((item, idx) => {
        const style = getTopRankStyle(idx + 1) || getTopRankStyle(1)!;
        return `
          <td style="width:33.33%;vertical-align:middle;text-align:center;background:#ffffff;border:1.25px solid ${style.accent};border-radius:6px;padding:10px 8px;">
            <div style="font-size:10px;font-weight:700;color:${style.rankColor};line-height:1.4;margin-bottom:3px;">
              ${style.rankLabel}
            </div>
            <div style="font-size:11.5px;font-weight:800;color:#0f172a;line-height:1.45;word-break:break-word;margin-bottom:4px;">
              ${escapeHtml(item.studentName)}
            </div>
            <div style="font-size:10.5px;font-weight:700;color:#334155;line-height:1.4;">
              ${item.finalScore} / ${item.totalPossible} &nbsp;(${item.percentageText})
            </div>
          </td>
        `;
      })
      .join('');
    const fillerCount = Math.max(0, 3 - topThree.length);
    const fillers = Array.from({ length: fillerCount })
      .map(() => `<td style="width:33.33%;"></td>`)
      .join('');
    return `
      <div style="padding:10px 12px 4px 12px;">
        <div style="font-size:10.5px;font-weight:800;color:#334155;margin-bottom:6px;padding-left:8px;line-height:1.3;">
          শীর্ষ ৩ স্থান অধিকারী
        </div>
        <table style="width:100%;border-collapse:separate;border-spacing:8px 0;table-layout:fixed;">
          <tr>${cards}${fillers}</tr>
        </table>
      </div>
    `;
  })();

  const headerMetaParts = [
    `মোট পরীক্ষার্থী: <strong style="color:#0f172a;">${toBengaliDigits(totalResults)} জন</strong>`,
    `পাস হার (≥৪০%): <strong style="color:#0f172a;">${toBengaliDigits(passRate)}%</strong>`,
    `তারিখ: <strong style="color:#0f172a;">${escapeHtml(genDateStr)}</strong>`,
  ].join('&nbsp;&nbsp;•&nbsp;&nbsp;');

  const simpleHeaderHtml = `
    <div style="padding:16px 20px 10px 20px;border-bottom:1.2px solid #cbd5e1;background:#ffffff;text-align:center;">
      <div style="font-size:11.5px;font-weight:700;color:#475569;line-height:1.3;margin-bottom:4px;">
        ${escapeHtml(safeSiteName)}
      </div>
      <div style="font-size:20px;font-weight:800;color:#047857;line-height:1.35;margin-bottom:4px;text-align:center;">
        ${escapeHtml(headerTitle)}
      </div>
      <div style="font-size:12px;font-weight:700;color:#0f172a;line-height:1.35;margin-bottom:5px;">
        মেধা তালিকা (Merit List)
      </div>
      <div style="font-size:9.5px;color:#475569;line-height:1.4;">
        ${headerMetaParts}
      </div>
    </div>
  `;

  const compactContinuationHeaderHtml = `
    <table style="width:100%;border-collapse:collapse;border-bottom:1px solid #cbd5e1;background:#ffffff;">
      <tr>
        <td style="padding:12px 20px 6px 20px;font-size:11px;font-weight:800;color:#0f172a;text-align:left;">
          ${escapeHtml(safeSiteName)} — মেধা তালিকা
        </td>
        <td style="padding:12px 20px 6px 20px;font-size:9.5px;color:#475569;font-weight:600;text-align:right;">
          ${escapeHtml(headerTitle)}
        </td>
      </tr>
    </table>
  `;

  const buildFooterHtml = (pageNum: number, totalPages: number) => `
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #cbd5e1;background:#ffffff;font-size:9.5px;color:#64748b;">
      <tr>
        <td style="padding:8px 20px;text-align:left;">
          ${escapeHtml(safeSiteName)} • মেধা তালিকা (সর্বোচ্চ নম্বর ও কম ভুলের ক্রমানুসারে)
        </td>
        <td style="padding:8px 20px;text-align:right;font-weight:700;color:#334155;">
          পৃষ্ঠা ${toBengaliDigits(pageNum)} / ${toBengaliDigits(totalPages)}
        </td>
      </tr>
    </table>
  `;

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
      throw new Error('আইফ্রেম ডকুমেন্ট পাওয়া যায়নি');
    }

    const embeddedFontCss = buildEmbeddedBengaliFontCss();
    iframeDoc.open();
    iframeDoc.write(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <style>
    ${embeddedFontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background-color: #ffffff;
      color: #0f172a;
      font-family: 'MedhaNotoBengali', 'Noto Sans Bengali', 'Hind Siliguri', Arial, sans-serif;
      text-rendering: normal;
      font-feature-settings: normal;
      word-spacing: normal;
      letter-spacing: normal;
      line-height: 1.42;
      -webkit-font-smoothing: antialiased;
    }
  </style>
</head>
<body>
  <div id="result-pages-root" style="width:794px;background:#ffffff;"></div>
</body>
</html>`);
    iframeDoc.close();

    await waitWithTimeout(iframeDoc.fonts?.ready, 3000);
    await waitWithTimeout(document.fonts?.ready, 1500);
    await new Promise((r) => setTimeout(r, 200));

    const pagesRoot = iframeDoc.getElementById('result-pages-root') as HTMLElement | null;
    if (!pagesRoot) {
      throw new Error('PDF পেজ রুট তৈরি করা যায়নি');
    }

    const measureHost = iframeDoc.createElement('div');
    measureHost.style.width = '794px';
    measureHost.style.backgroundColor = '#ffffff';
    measureHost.innerHTML = `
      <div id="measure-top">${simpleHeaderHtml}${topThreeCardsHtml}</div>
      <div id="measure-cont">${compactContinuationHeaderHtml}</div>
      <div style="padding:8px 20px;">
        <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
          ${tableHeadHtml}
          <tbody>${rowHtmlList.join('')}</tbody>
        </table>
      </div>
      <div id="measure-footer">${buildFooterHtml(1, 1)}</div>
    `;
    pagesRoot.appendChild(measureHost);

    const a4PageHeightPx = 1123;
    const topHeight = Math.ceil(
      (measureHost.querySelector('#measure-top') as HTMLElement)?.getBoundingClientRect().height || 130
    );
    const contHeight = Math.ceil(
      (measureHost.querySelector('#measure-cont') as HTMLElement)?.getBoundingClientRect().height || 38
    );
    const theadHeight = Math.ceil(
      (measureHost.querySelector('thead') as HTMLElement)?.getBoundingClientRect().height || 34
    );
    const footerHeight = Math.ceil(
      (measureHost.querySelector('#measure-footer') as HTMLElement)?.getBoundingClientRect().height || 34
    );

    const rowEls = Array.from(measureHost.querySelectorAll('tr.attempt-row')) as HTMLElement[];
    const rowHeights = rowEls.map((el) => Math.ceil(el.getBoundingClientRect().height) || 36);

    const firstPageMaxRowsHeight = Math.max(
      260,
      a4PageHeightPx - topHeight - theadHeight - footerHeight - 28
    );
    const nextPageMaxRowsHeight = Math.max(
      360,
      a4PageHeightPx - contHeight - theadHeight - footerHeight - 28
    );

    const pages: string[][] = [];
    let currentPageRows: string[] = [];
    let currentUsedHeight = 0;
    let currentLimit = firstPageMaxRowsHeight;

    for (let i = 0; i < rowHtmlList.length; i++) {
      const h = rowHeights[i] || 36;
      if (currentPageRows.length > 0 && currentUsedHeight + h > currentLimit) {
        pages.push(currentPageRows);
        currentPageRows = [rowHtmlList[i]];
        currentUsedHeight = h;
        currentLimit = nextPageMaxRowsHeight;
      } else {
        currentPageRows.push(rowHtmlList[i]);
        currentUsedHeight += h;
      }
    }
    if (currentPageRows.length > 0) {
      pages.push(currentPageRows);
    }

    measureHost.remove();

    const pageElements: HTMLElement[] = [];
    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const isFirst = pIdx === 0;
      const pageEl = iframeDoc.createElement('div');
      pageEl.style.width = '794px';
      pageEl.style.height = `${a4PageHeightPx}px`;
      pageEl.style.minHeight = `${a4PageHeightPx}px`;
      pageEl.style.maxHeight = `${a4PageHeightPx}px`;
      pageEl.style.backgroundColor = '#ffffff';
      pageEl.style.position = 'relative';
      pageEl.style.overflow = 'hidden';
      pageEl.style.fontFamily = "'MedhaNotoBengali', 'Noto Sans Bengali', 'Hind Siliguri', Arial, sans-serif";
      pageEl.innerHTML = `
        <div>
          ${isFirst ? `${simpleHeaderHtml}${topThreeCardsHtml}` : compactContinuationHeaderHtml}
          <div style="padding:8px 20px 10px 20px;">
            <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #cbd5e1;">
              ${tableHeadHtml}
              <tbody>${pages[pIdx].join('')}</tbody>
            </table>
          </div>
        </div>
        <div style="position:absolute;left:0;right:0;bottom:0;">
          ${buildFooterHtml(pIdx + 1, pages.length)}
        </div>
      `;
      pagesRoot.appendChild(pageEl);
      pageElements.push(pageEl);
    }

    iframe.style.height = `${pages.length * 1140 + 100}px`;
    await new Promise((r) => setTimeout(r, 120));

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    for (let pIdx = 0; pIdx < pageElements.length; pIdx++) {
      const canvas = await html2canvas(pageElements[pIdx], {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        width: 794,
        height: a4PageHeightPx,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });

      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error('ক্যানভাস খালি রেন্ডার হয়েছে');
      }

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      if (pIdx > 0) pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
    }

    savePdfSafely(pdf, fileName);
    return true;
  } catch (htmlErr) {
    console.warn('Primary HTML Result Sheet PDF failed, falling back to native Canvas 2D HarfBuzz renderer:', htmlErr);
    try {
      await buildCanvasMeritListPdf({
        siteName: safeSiteName,
        courseTitleFilter: headerTitle,
        examTitleFilter: 'সকল পরীক্ষা',
        filterSubtitle: headerTitle,
        totalAttempts: totalResults,
        passRate,
        genDateStr,
        rows: preparedRows,
        subjectColumns: [],
        showSubjectColumnsInTable: false,
        hideExamColumn,
        fileName,
        fourthColMode: 'percent',
      });
      return true;
    } catch (canvasErr) {
      console.error('Both HTML and Canvas 2D Result Sheet PDF generators failed:', canvasErr);
      throw canvasErr instanceof Error ? canvasErr : new Error('PDF তৈরি করা সম্ভব হয়নি।');
    }
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

/**
 * Strip any email / Gmail addresses from a display string so no email ever appears in the PDF.
 */
function sanitizeNoEmail(value?: string | null, fallback = ''): string {
  const raw = (value || '').trim();
  if (!raw) return fallback;
  const stripped = raw
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || fallback;
}

/**
 * Format Job Exam score cleanly (keeps decimals like 12.25 or whole numbers cleanly)
 */
function formatScoreValue(num: number): string {
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

const SAFE_MEDHA_LOGO_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none" width="26" height="26" style="width:26px;height:26px;display:block;">
  <rect width="512" height="512" rx="115" fill="#00a854"/>
  <path d="M 112 118 C 112 105 125 96 138 103 L 260 220 L 230 250 L 112 135 Z" fill="#1d4ed8"/>
  <path d="M 100 335 L 100 125 C 100 102 124 92 142 108 L 335 305" stroke="#ffffff" stroke-width="42" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M 230 220 L 340 115" stroke="#ffffff" stroke-width="42" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M 345 125 L 345 285" stroke="#ffffff" stroke-width="42" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="368" cy="368" r="66" fill="#ffffff"/>
  <circle cx="368" cy="368" r="54" fill="#2563eb"/>
  <path d="M 336 368 L 358 390 L 404 336" stroke="#ffffff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>
`.trim();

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

async function waitWithTimeout(promise: Promise<unknown> | undefined, timeoutMs: number): Promise<void> {
  if (!promise) return;
  await Promise.race([
    promise.catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

function getAttemptTimestampMs(attemptDate: unknown): number {
  const iso = safeTimestampToString(attemptDate, '');
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

interface SubjectColumnDef {
  key: string;
  label: string;
  maxMarks: number; // 0 when mixed across exams with varying max marks
  maxMarksLabel: string;
}

interface MeritRowData {
  rankNumber: number;
  meritPos: string;
  studentName: string;
  examTitle: string;
  courseSubline: string;
  correct: string;
  wrong: string;
  unanswered: string;
  negMark: string;
  finalScore: string;
  totalPossible: string;
  percentageText: string;
  subjectScores: Record<string, string>;
  subjectSummaryLine: string;
}

function getTopRankStyle(rankNumber: number): {
  bg: string;
  cardBg: string;
  accent: string;
  rankColor: string;
  badgeBg: string;
  medalFill: string;
  medalRibbon: string;
  rankLabel: string;
} | null {
  if (rankNumber === 1) {
    return {
      bg: '#fef9c3',
      cardBg: '#fefce8',
      accent: '#d97706',
      rankColor: '#92400e',
      badgeBg: '#1e293b',
      medalFill: '#f59e0b',
      medalRibbon: '#38bdf8',
      rankLabel: '১ম স্থান',
    };
  }
  if (rankNumber === 2) {
    return {
      bg: '#e0f2fe',
      cardBg: '#f0f9ff',
      accent: '#0284c7',
      rankColor: '#075985',
      badgeBg: '#0f172a',
      medalFill: '#94a3b8',
      medalRibbon: '#0284c7',
      rankLabel: '২য় স্থান',
    };
  }
  if (rankNumber === 3) {
    return {
      bg: '#ffedd5',
      cardBg: '#fff7ed',
      accent: '#ea580c',
      rankColor: '#9a3412',
      badgeBg: '#1e293b',
      medalFill: '#d97706',
      medalRibbon: '#ea580c',
      rankLabel: '৩য় স্থান',
    };
  }
  return null;
}

function formatPercentageBn(score: number, totalPossible: number): string {
  if (totalPossible <= 0) return '০%';
  const pct = Math.max(0, Math.round(((score / totalPossible) * 100) * 10) / 10);
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
  return `${toBengaliDigits(text)}%`;
}

function getMedalSvgHtml(rankNumber: number, size = 15): string {
  const style = getTopRankStyle(rankNumber);
  if (!style) return '';
  const digit = toBengaliDigits(rankNumber);
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="display:inline-block;vertical-align:middle;flex-shrink:0;">
    <path d="M7 2L10.5 9H13.5L17 2H13.8L12 6.2L10.2 2H7Z" fill="${style.medalRibbon}"/>
    <circle cx="12" cy="14.5" r="7" fill="${style.medalFill}" stroke="#ffffff" stroke-width="1.2"/>
    <text x="12" y="17.8" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="MedhaNotoBengali, sans-serif">${digit}</text>
  </svg>`;
}

function drawCanvasMedal(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  rankNumber: number,
  fontStack: string
): void {
  const style = getTopRankStyle(rankNumber);
  if (!style) return;
  ctx.save();
  // Ribbon
  ctx.fillStyle = style.medalRibbon;
  ctx.beginPath();
  ctx.moveTo(centerX - 5, centerY - 8);
  ctx.lineTo(centerX - 1.5, centerY - 2.5);
  ctx.lineTo(centerX + 1.5, centerY - 2.5);
  ctx.lineTo(centerX + 5, centerY - 8);
  ctx.lineTo(centerX + 2.2, centerY - 8);
  ctx.lineTo(centerX, centerY - 4.4);
  ctx.lineTo(centerX - 2.2, centerY - 8);
  ctx.closePath();
  ctx.fill();
  // Disc
  ctx.fillStyle = style.medalFill;
  ctx.beginPath();
  ctx.arc(centerX, centerY + 1.8, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Digit
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 8px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(toBengaliDigits(rankNumber), centerX, centerY + 2.2);
  ctx.restore();
}

function computeSubjectColumnsAndScores(
  sortedAttempts: JobExamAttempt[],
  questionsByExamId: Record<string, JobExamQuestionWithKey[]>
): {
  subjectColumns: SubjectColumnDef[];
  attemptSubjectScores: Map<string, Record<string, string>>;
  attemptSubjectSummary: Map<string, string>;
} {
  const subjectOrder: string[] = [];
  const subjectSeen = new Set<string>();
  const subjectMaxByExam = new Map<string, Map<string, number>>();
  const examCount = new Set(sortedAttempts.map((a) => a.examId).filter(Boolean)).size;

  for (const examId of Object.keys(questionsByExamId)) {
    const qList = questionsByExamId[examId];
    if (!Array.isArray(qList) || qList.length === 0) continue;
    const perSubjCount = new Map<string, number>();
    for (const q of qList) {
      const subj = sanitizeNoEmail(q.subject, '').trim() || 'সাধারণ';
      if (!subjectSeen.has(subj)) {
        subjectSeen.add(subj);
        subjectOrder.push(subj);
      }
      perSubjCount.set(subj, (perSubjCount.get(subj) || 0) + 1);
    }
    subjectMaxByExam.set(examId, perSubjCount);
  }

  // Filter subjectOrder to only subjects that appear in the sorted attempts' exams
  const activeExamIds = new Set(sortedAttempts.map((a) => a.examId).filter(Boolean));
  const activeSubjects = subjectOrder.filter((subj) => {
    for (const eid of activeExamIds) {
      if ((subjectMaxByExam.get(eid)?.get(subj) || 0) > 0) return true;
    }
    return false;
  });

  const subjectColumns: SubjectColumnDef[] = activeSubjects.map((subj) => {
    let commonMax = 0;
    let firstSet = false;
    let mixed = false;
    for (const a of sortedAttempts) {
      const count = subjectMaxByExam.get(a.examId)?.get(subj) || 0;
      if (count <= 0) continue;
      const marksPerQ = Number(a.marksPerQuestion) > 0 ? Number(a.marksPerQuestion) : 1;
      const maxVal = Number((count * marksPerQ).toFixed(2));
      if (!firstSet) {
        commonMax = maxVal;
        firstSet = true;
      } else if (Math.abs(commonMax - maxVal) > 0.01) {
        mixed = true;
      }
    }
    const maxMarks = !mixed && examCount === 1 ? commonMax : !mixed ? commonMax : 0;
    return {
      key: subj,
      label: subj,
      maxMarks,
      maxMarksLabel: maxMarks > 0 ? `(${toBengaliDigits(formatScoreValue(maxMarks))})` : '',
    };
  });

  const attemptSubjectScores = new Map<string, Record<string, string>>();
  const attemptSubjectSummary = new Map<string, string>();

  for (const a of sortedAttempts) {
    const qList = questionsByExamId[a.examId];
    const scoreMap: Record<string, string> = {};
    if (!Array.isArray(qList) || qList.length === 0) {
      attemptSubjectScores.set(a.id, scoreMap);
      attemptSubjectSummary.set(a.id, '');
      continue;
    }
    const marksPerQ = Number(a.marksPerQuestion) > 0 ? Number(a.marksPerQuestion) : 1;
    const negPerWrong = Number(a.negativeMarkPerWrong) >= 0 ? Number(a.negativeMarkPerWrong) : 0;
    const rawTotals = new Map<string, number>();
    const present = new Set<string>();

    for (const q of qList) {
      const subj = sanitizeNoEmail(q.subject, '').trim() || 'সাধারণ';
      present.add(subj);
      if (!rawTotals.has(subj)) rawTotals.set(subj, 0);
      const selected = a.userAnswers ? a.userAnswers[q.id] : undefined;
      if (typeof selected === 'number' && selected >= 0) {
        if (selected === q.correctAnswer) {
          rawTotals.set(subj, (rawTotals.get(subj) || 0) + marksPerQ);
        } else {
          rawTotals.set(subj, (rawTotals.get(subj) || 0) - negPerWrong);
        }
      }
    }

    const summaryParts: string[] = [];
    for (const col of subjectColumns) {
      if (present.has(col.key)) {
        const val = Math.round((rawTotals.get(col.key) || 0) * 100) / 100;
        const formatted = toBengaliDigits(formatScoreValue(val));
        scoreMap[col.key] = formatted;
        summaryParts.push(`${col.label}: ${formatted}`);
      } else {
        scoreMap[col.key] = '—';
      }
    }

    attemptSubjectScores.set(a.id, scoreMap);
    attemptSubjectSummary.set(a.id, summaryParts.join(' • '));
  }

  return { subjectColumns, attemptSubjectScores, attemptSubjectSummary };
}

function drawCanvasRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function buildEmbeddedBengaliFontCss(): string {
  const rules: string[] = [];
  if (NOTO_SANS_BENGALI_REGULAR_BASE64) {
    rules.push(`@font-face {
      font-family: 'MedhaNotoBengali';
      src: url('data:font/ttf;base64,${NOTO_SANS_BENGALI_REGULAR_BASE64}') format('truetype');
      font-weight: 400 500;
      font-style: normal;
      font-display: block;
    }`);
  }
  if (NOTO_SANS_BENGALI_BOLD_BASE64) {
    rules.push(`@font-face {
      font-family: 'MedhaNotoBengali';
      src: url('data:font/ttf;base64,${NOTO_SANS_BENGALI_BOLD_BASE64}') format('truetype');
      font-weight: 600 800;
      font-style: normal;
      font-display: block;
    }`);
  }
  return rules.join('\n');
}

async function ensureEmbeddedBengaliFontLoaded(): Promise<string> {
  if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
    try {
      const existingFamilies = new Set(
        Array.from(document.fonts)
          .filter((f) => f.status === 'loaded')
          .map((f) => f.family.replace(/['"]/g, ''))
      );
      if (!existingFamilies.has('MedhaNotoBengali')) {
        const loads: Promise<unknown>[] = [];
        if (NOTO_SANS_BENGALI_REGULAR_BASE64) {
          const regularFace = new FontFace(
            'MedhaNotoBengali',
            `url(data:font/ttf;base64,${NOTO_SANS_BENGALI_REGULAR_BASE64})`,
            { weight: '400', style: 'normal' }
          );
          loads.push(
            regularFace.load().then((loaded) => {
              document.fonts.add(loaded);
            })
          );
        }
        if (NOTO_SANS_BENGALI_BOLD_BASE64) {
          const boldFace = new FontFace(
            'MedhaNotoBengali',
            `url(data:font/ttf;base64,${NOTO_SANS_BENGALI_BOLD_BASE64})`,
            { weight: '700', style: 'normal' }
          );
          loads.push(
            boldFace.load().then((loaded) => {
              document.fonts.add(loaded);
            })
          );
        }
        await waitWithTimeout(Promise.all(loads), 3000);
      }
      return "'MedhaNotoBengali', 'Noto Sans Bengali', 'Hind Siliguri', sans-serif";
    } catch (fontErr) {
      console.warn('FontFace preload fallback:', fontErr);
    }
  }
  return "'Noto Sans Bengali', 'Hind Siliguri', Arial, sans-serif";
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break exceptionally long tokens safely
        let chunk = '';
        for (const ch of Array.from(word)) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Pure HTML5 Canvas 2D fallback using the browser's native HarfBuzz shaper.
 * Guarantees 100% crisp, unbroken Bengali conjuncts and vowel marks even when
 * html2canvas fails (e.g., cross-origin/mobile/iframe restrictions).
 */
async function buildCanvasMeritListPdf(params: {
  siteName: string;
  courseTitleFilter: string;
  examTitleFilter: string;
  filterSubtitle: string;
  totalAttempts: number;
  passRate: number;
  genDateStr: string;
  rows: MeritRowData[];
  subjectColumns: SubjectColumnDef[];
  showSubjectColumnsInTable: boolean;
  hideExamColumn: boolean;
  fileName: string;
  fourthColMode?: 'neg' | 'percent';
}): Promise<void> {
  const {
    siteName,
    courseTitleFilter,
    examTitleFilter,
    filterSubtitle,
    totalAttempts,
    passRate,
    genDateStr,
    rows,
    subjectColumns,
    showSubjectColumnsInTable,
    hideExamColumn,
    fileName,
    fourthColMode = 'neg',
  } = params;

  const fontStack = await ensureEmbeddedBengaliFontLoaded();
  await waitWithTimeout(document.fonts?.ready, 1500);

  const PAGE_W = 794;
  const PAGE_H = 1123;
  const SCALE = 2;
  const PAD_X = 20;
  const TABLE_W = PAGE_W - PAD_X * 2; // 754px

  // Dynamic column geometry matching HTML layout
  const topThreeRows = rows.slice(0, 3);
  const hasTopCards = topThreeRows.length > 0;
  const subjCount = showSubjectColumnsInTable ? subjectColumns.length : 0;

  let colWidths: number[] = [];
  let colHeaders: Array<{ text: string; sub?: string; kind: 'rank' | 'name' | 'exam' | 'subject' | 'breakdown' | 'neg' | 'percent' | 'score'; key?: string }> = [];

  if (showSubjectColumnsInTable && subjCount > 0) {
    const rankW = 46;
    const examW = hideExamColumn ? 0 : 122;
    const breakdownW = hideExamColumn ? 92 : 78;
    const negW = 54;
    const scoreW = 76;
    const nameW = hideExamColumn ? (subjCount >= 5 ? 162 : 186) : 138;
    const remainingForSubj = TABLE_W - rankW - nameW - examW - breakdownW - negW - scoreW;
    const baseSubjW = Math.floor(remainingForSubj / subjCount);
    const extraPx = remainingForSubj - baseSubjW * subjCount;

    colWidths.push(rankW);
    colHeaders.push({ text: 'মেধাক্রম', kind: 'rank' });

    colWidths.push(nameW);
    colHeaders.push({ text: 'শিক্ষার্থী', kind: 'name' });

    if (!hideExamColumn) {
      colWidths.push(examW);
      colHeaders.push({ text: 'পরীক্ষা', kind: 'exam' });
    }

    subjectColumns.forEach((sc, idx) => {
      colWidths.push(baseSubjW + (idx < extraPx ? 1 : 0));
      colHeaders.push({ text: sc.label, sub: sc.maxMarksLabel, kind: 'subject', key: sc.key });
    });

    colWidths.push(breakdownW);
    colHeaders.push({ text: 'সঠিক/ভুল/বাকি', kind: 'breakdown' });

    colWidths.push(negW);
    colHeaders.push({ text: fourthColMode === 'percent' ? 'শতকরা' : 'নেগেটিভ', kind: fourthColMode === 'percent' ? 'percent' : 'neg' });

    colWidths.push(scoreW);
    colHeaders.push({ text: 'প্রাপ্ত নম্বর', kind: 'score' });
  } else if (fourthColMode === 'percent' && hideExamColumn) {
    colWidths = [62, 260, 164, 114, 154];
    colHeaders = [
      { text: 'মেধাক্রম', kind: 'rank' },
      { text: 'শিক্ষার্থী', kind: 'name' },
      { text: 'সঠিক / ভুল / বাকি', kind: 'breakdown' },
      { text: 'শতকরা', kind: 'percent' },
      { text: 'প্রাপ্ত নম্বর', kind: 'score' },
    ];
  } else if (fourthColMode === 'percent') {
    colWidths = [54, 190, 216, 118, 74, 102];
    colHeaders = [
      { text: 'মেধাক্রম', kind: 'rank' },
      { text: 'শিক্ষার্থী', kind: 'name' },
      { text: 'পরীক্ষা', kind: 'exam' },
      { text: 'সঠিক / ভুল / বাকি', kind: 'breakdown' },
      { text: 'শতকরা', kind: 'percent' },
      { text: 'প্রাপ্ত নম্বর', kind: 'score' },
    ];
  } else {
    colWidths = [62, 196, 218, 112, 72, 94];
    colHeaders = [
      { text: 'মেধাক্রম', kind: 'rank' },
      { text: 'শিক্ষার্থী', kind: 'name' },
      { text: 'পরীক্ষা', kind: 'exam' },
      { text: 'সঠিক / ভুল / বাকি', kind: 'breakdown' },
      { text: 'নেগেটিভ', kind: 'neg' },
      { text: 'প্রাপ্ত নম্বর', kind: 'score' },
    ];
  }

  const COL_X: number[] = [];
  let cursorX = PAD_X;
  for (const w of colWidths) {
    COL_X.push(cursorX);
    cursorX += w;
  }

  const nameColIdx = colHeaders.findIndex((h) => h.kind === 'name');
  const examColIdx = colHeaders.findIndex((h) => h.kind === 'exam');

  // Pre-measure all rows so multi-page breaks never clip a row
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 100;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Canvas 2D কনটেক্সট পাওয়া যায়নি।');

  interface MeasuredRow {
    row: MeritRowData;
    nameLines: string[];
    examLines: string[];
    courseLines: string[];
    summaryLines: string[];
    height: number;
  }

  const measuredRows: MeasuredRow[] = rows.map((row) => {
    mCtx.font = `700 10.5px ${fontStack}`;
    const nameLines = wrapCanvasText(mCtx, row.studentName, colWidths[nameColIdx] - 14);
    mCtx.font = `600 10px ${fontStack}`;
    const examLines =
      examColIdx >= 0 ? wrapCanvasText(mCtx, row.examTitle, colWidths[examColIdx] - 14) : [];
    mCtx.font = `400 8.5px ${fontStack}`;
    const courseLines =
      examColIdx >= 0 && row.courseSubline
        ? wrapCanvasText(mCtx, row.courseSubline, colWidths[examColIdx] - 14)
        : [];
    const summaryLines =
      examColIdx >= 0 && !showSubjectColumnsInTable && row.subjectSummaryLine
        ? wrapCanvasText(mCtx, row.subjectSummaryLine, colWidths[examColIdx] - 14)
        : [];

    const nameBlockH = Math.max(1, nameLines.length) * 14;
    const examBlockH =
      examLines.length * 13.5 +
      (courseLines.length > 0 ? courseLines.length * 11 + 2 : 0) +
      (summaryLines.length > 0 ? summaryLines.length * 11 + 2 : 0);
    const height = Math.max(30, Math.ceil(Math.max(nameBlockH, examBlockH) + 13));
    return { row, nameLines, examLines, courseLines, summaryLines, height };
  });

  // Paginate
  const HEADER_FIRST_H = 122;
  const TOP_CARDS_SECTION_H = hasTopCards ? 108 : 0;
  const HEADER_CONT_H = 44;
  const THEAD_H = showSubjectColumnsInTable ? 42 : 36;
  const FOOTER_H = 38;
  const TOP_GAP = 10;

  const firstMaxH =
    PAGE_H - HEADER_FIRST_H - TOP_CARDS_SECTION_H - TOP_GAP - THEAD_H - FOOTER_H - 14;
  const contMaxH = PAGE_H - HEADER_CONT_H - TOP_GAP - THEAD_H - FOOTER_H - 14;

  const pages: MeasuredRow[][] = [];
  let current: MeasuredRow[] = [];
  let usedH = 0;
  let limitH = firstMaxH;

  for (const mr of measuredRows) {
    if (current.length > 0 && usedH + mr.height > limitH) {
      pages.push(current);
      current = [mr];
      usedH = mr.height;
      limitH = contMaxH;
    } else {
      current.push(mr);
      usedH += mr.height;
    }
  }
  if (current.length > 0) pages.push(current);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageRows = pages[pIdx];
    const isFirst = pIdx === 0;

    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W * SCALE;
    canvas.height = PAGE_H * SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('PDF ক্যানভাস তৈরি করা যায়নি।');

    ctx.scale(SCALE, SCALE);
    ctx.textBaseline = 'middle';

    // White page background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    let y = 0;
    if (isFirst) {
      // Simple text-only centered header (no logo) with large green course title
      ctx.textAlign = 'center';
      ctx.fillStyle = '#475569';
      ctx.font = `700 11.5px ${fontStack}`;
      ctx.fillText(siteName, PAGE_W / 2, 24);

      // Highlighted large green Course Name
      ctx.fillStyle = '#047857';
      ctx.font = `800 20px ${fontStack}`;
      const courseLines = wrapCanvasText(ctx, courseTitleFilter, TABLE_W - 20);
      let cy = 51;
      for (const cl of courseLines.slice(0, 2)) {
        ctx.fillText(cl, PAGE_W / 2, cy);
        cy += 23;
      }

      // Merit List label
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 12px ${fontStack}`;
      const meritY = Math.max(76, cy + 1);
      ctx.fillText('মেধা তালিকা (Merit List)', PAGE_W / 2, meritY);

      // Summary stats line
      ctx.fillStyle = '#475569';
      ctx.font = `500 9.5px ${fontStack}`;
      const metaParts = [
        ...(examTitleFilter && examTitleFilter !== 'সকল পরীক্ষা'
          ? [`পরীক্ষা: ${examTitleFilter}`]
          : []),
        `মোট পরীক্ষার্থী: ${toBengaliDigits(totalAttempts)} জন`,
        `পাস হার (≥৪০%): ${toBengaliDigits(passRate)}%`,
        `তারিখ: ${genDateStr}`,
      ];
      ctx.fillText(metaParts.join('   •   '), PAGE_W / 2, meritY + 19);

      // Header bottom rule
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(PAD_X, HEADER_FIRST_H - 6);
      ctx.lineTo(PAGE_W - PAD_X, HEADER_FIRST_H - 6);
      ctx.stroke();

      y = HEADER_FIRST_H;

      // Simple border-only Top 3 Rank Holders (no filled cards, no clipping)
      if (hasTopCards) {
        ctx.fillStyle = '#334155';
        ctx.font = `800 10.5px ${fontStack}`;
        ctx.textAlign = 'left';
        ctx.fillText('শীর্ষ ৩ স্থান অধিকারী', PAD_X, y + 12);

        const cardGap = 10;
        const cardCount = topThreeRows.length;
        const cardW = (TABLE_W - cardGap * 2) / 3;
        const cardH = 74;
        const cardY = y + 24;

        for (let i = 0; i < cardCount; i++) {
          const item = topThreeRows[i];
          const style = getTopRankStyle(i + 1) || getTopRankStyle(1)!;
          const cx = PAD_X + i * (cardW + cardGap);

          drawCanvasRoundedRect(ctx, cx, cardY, cardW, cardH, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = style.accent;
          ctx.stroke();

          // Plain rank label
          ctx.fillStyle = style.rankColor;
          ctx.font = `700 9.5px ${fontStack}`;
          ctx.textAlign = 'center';
          ctx.fillText(style.rankLabel, cx + cardW / 2, cardY + 16);

          // Full student name (wraps cleanly up to 2 lines)
          ctx.fillStyle = '#0f172a';
          ctx.font = `800 11px ${fontStack}`;
          const nameLines = wrapCanvasText(ctx, item.studentName, cardW - 16).slice(0, 2);
          if (nameLines.length === 1) {
            ctx.fillText(nameLines[0], cx + cardW / 2, cardY + 37);
          } else {
            ctx.fillText(nameLines[0], cx + cardW / 2, cardY + 31);
            ctx.fillText(nameLines[1], cx + cardW / 2, cardY + 45);
          }

          // Plain score & percentage line
          ctx.fillStyle = '#334155';
          ctx.font = `700 10.5px ${fontStack}`;
          ctx.fillText(
            `${item.finalScore} / ${item.totalPossible}  (${item.percentageText})`,
            cx + cardW / 2,
            nameLines.length > 1 ? cardY + 61 : cardY + 56
          );
        }

        y += TOP_CARDS_SECTION_H;
      }

      y += TOP_GAP;
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 11px ${fontStack}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${siteName} — মেধা তালিকা`, PAD_X, 24);

      ctx.fillStyle = '#475569';
      ctx.font = `600 9.5px ${fontStack}`;
      ctx.textAlign = 'right';
      ctx.fillText(filterSubtitle.slice(0, 80), PAGE_W - PAD_X, 24);

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_X, HEADER_CONT_H - 6);
      ctx.lineTo(PAGE_W - PAD_X, HEADER_CONT_H - 6);
      ctx.stroke();

      y = HEADER_CONT_H + TOP_GAP;
    }

    const tableTopY = y;

    // Table header bar
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(PAD_X, y, TABLE_W, THEAD_H);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(PAD_X, y);
    ctx.lineTo(PAD_X + TABLE_W, y);
    ctx.moveTo(PAD_X, y + THEAD_H);
    ctx.lineTo(PAD_X + TABLE_W, y + THEAD_H);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    for (let c = 0; c < colHeaders.length; c++) {
      const h = colHeaders[c];
      const cx = COL_X[c];
      const cw = colWidths[c];
      if (h.kind === 'subject') {
        ctx.textAlign = 'center';
        ctx.font = `700 9px ${fontStack}`;
        const hLines = wrapCanvasText(ctx, h.text, cw - 6).slice(0, 2);
        if (h.sub) {
          ctx.fillText(hLines[0] || h.text, cx + cw / 2, y + THEAD_H / 2 - 6);
          ctx.fillStyle = '#475569';
          ctx.font = `600 8px ${fontStack}`;
          ctx.fillText(h.sub, cx + cw / 2, y + THEAD_H / 2 + 8);
          ctx.fillStyle = '#0f172a';
        } else if (hLines.length > 1) {
          ctx.fillText(hLines[0], cx + cw / 2, y + THEAD_H / 2 - 5);
          ctx.fillText(hLines[1], cx + cw / 2, y + THEAD_H / 2 + 7);
        } else {
          ctx.fillText(hLines[0] || h.text, cx + cw / 2, y + THEAD_H / 2 + 0.5);
        }
      } else if (h.kind === 'rank' || h.kind === 'breakdown' || h.kind === 'neg' || h.kind === 'percent') {
        ctx.textAlign = 'center';
        ctx.font = `700 ${showSubjectColumnsInTable ? '9' : '10.5'}px ${fontStack}`;
        ctx.fillText(h.text, cx + cw / 2, y + THEAD_H / 2 + 0.5);
      } else if (h.kind === 'score') {
        ctx.textAlign = 'right';
        ctx.font = `700 ${showSubjectColumnsInTable ? '9.5' : '10.5'}px ${fontStack}`;
        ctx.fillText(h.text, cx + cw - 8, y + THEAD_H / 2 + 0.5);
      } else {
        ctx.textAlign = 'left';
        ctx.font = `700 ${showSubjectColumnsInTable ? '10' : '10.5'}px ${fontStack}`;
        ctx.fillText(h.text, cx + 8, y + THEAD_H / 2 + 0.5);
      }
    }

    y += THEAD_H;

    // Rows
    for (let rIdx = 0; rIdx < pageRows.length; rIdx++) {
      const { row, nameLines, examLines, courseLines, summaryLines, height } = pageRows[rIdx];
      const topStyle = getTopRankStyle(row.rankNumber);
      const rowBg = topStyle ? topStyle.bg : rIdx % 2 === 1 ? '#f8fafc' : '#ffffff';

      ctx.fillStyle = rowBg;
      ctx.fillRect(PAD_X, y, TABLE_W, height);

      if (topStyle) {
        ctx.fillStyle = topStyle.accent;
        ctx.fillRect(PAD_X, y, 3.5, height);
      }

      // Bottom border
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(PAD_X, y + height);
      ctx.lineTo(PAD_X + TABLE_W, y + height);
      ctx.stroke();

      const midY = y + height / 2 + 0.5;

      for (let c = 0; c < colHeaders.length; c++) {
        const h = colHeaders[c];
        const cx = COL_X[c];
        const cw = colWidths[c];

        if (h.kind === 'rank') {
          ctx.fillStyle = topStyle ? topStyle.rankColor : '#0f172a';
          ctx.font = `800 11px ${fontStack}`;
          ctx.textAlign = 'center';
          ctx.fillText(row.meritPos, cx + cw / 2, midY);
        } else if (h.kind === 'name') {
          ctx.fillStyle = '#0f172a';
          ctx.font = `700 10.5px ${fontStack}`;
          ctx.textAlign = 'left';
          const nameTotalH = nameLines.length * 14;
          let ny = y + (height - nameTotalH) / 2 + 7;
          for (const ln of nameLines) {
            ctx.fillText(ln, cx + 8, ny);
            ny += 14;
          }
        } else if (h.kind === 'exam') {
          const examTotalH =
            examLines.length * 13.5 +
            (courseLines.length > 0 ? courseLines.length * 11 + 2 : 0) +
            (summaryLines.length > 0 ? summaryLines.length * 11 + 2 : 0);
          let ey = y + (height - examTotalH) / 2 + 7;
          ctx.fillStyle = '#1e293b';
          ctx.font = `600 10px ${fontStack}`;
          ctx.textAlign = 'left';
          for (const el of examLines) {
            ctx.fillText(el, cx + 8, ey);
            ey += 13.5;
          }
          if (courseLines.length > 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = `400 8.5px ${fontStack}`;
            ey += 1;
            for (const cl of courseLines) {
              ctx.fillText(cl, cx + 8, ey);
              ey += 11;
            }
          }
          if (summaryLines.length > 0) {
            ctx.fillStyle = '#047857';
            ctx.font = `600 8.5px ${fontStack}`;
            ey += 1;
            for (const sl of summaryLines) {
              ctx.fillText(sl, cx + 8, ey);
              ey += 11;
            }
          }
        } else if (h.kind === 'subject' && h.key) {
          const val = row.subjectScores[h.key] ?? '—';
          ctx.fillStyle = val === '—' ? '#94a3b8' : '#1e293b';
          ctx.font = `600 9.5px ${fontStack}`;
          ctx.textAlign = 'center';
          ctx.fillText(val, cx + cw / 2, midY);
        } else if (h.kind === 'breakdown') {
          ctx.font = `600 ${showSubjectColumnsInTable ? '9' : '10.5'}px ${fontStack}`;
          const cText = row.correct;
          const wText = row.wrong;
          const uText = row.unanswered;
          const sepText = '/';
          const pad = showSubjectColumnsInTable ? ' ' : '  ';
          const cW = ctx.measureText(cText).width;
          const wW = ctx.measureText(wText).width;
          const uW = ctx.measureText(uText).width;
          const sepW = ctx.measureText(pad + sepText + pad).width;
          let sx = cx + (cw - (cW + sepW + wW + sepW + uW)) / 2;
          ctx.textAlign = 'left';
          ctx.fillStyle = '#059669';
          ctx.fillText(cText, sx, midY);
          sx += cW;
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(pad + sepText + pad, sx, midY);
          sx += sepW;
          ctx.fillStyle = '#dc2626';
          ctx.fillText(wText, sx, midY);
          sx += wW;
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(pad + sepText + pad, sx, midY);
          sx += sepW;
          ctx.fillStyle = '#64748b';
          ctx.fillText(uText, sx, midY);
        } else if (h.kind === 'neg') {
          ctx.fillStyle = '#dc2626';
          ctx.font = `600 9.5px ${fontStack}`;
          ctx.textAlign = 'center';
          ctx.fillText(`-${row.negMark}`, cx + cw / 2, midY);
        } else if (h.kind === 'percent') {
          ctx.fillStyle = '#334155';
          ctx.font = `700 10px ${fontStack}`;
          ctx.textAlign = 'center';
          ctx.fillText(row.percentageText, cx + cw / 2, midY);
        } else if (h.kind === 'score') {
          ctx.fillStyle = topStyle ? topStyle.rankColor : '#047857';
          ctx.font = `800 ${showSubjectColumnsInTable ? '10' : '11'}px ${fontStack}`;
          ctx.textAlign = 'right';
          ctx.fillText(`${row.finalScore} / ${row.totalPossible}`, cx + cw - 8, midY);
        }
      }

      y += height;
    }

    // Outer table frame & vertical column borders
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(PAD_X, tableTopY, TABLE_W, y - tableTopY);
    for (let c = 1; c < COL_X.length; c++) {
      ctx.beginPath();
      ctx.moveTo(COL_X[c], tableTopY);
      ctx.lineTo(COL_X[c], y);
      ctx.stroke();
    }

    // Footer
    const footerY = PAGE_H - FOOTER_H;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_X, footerY);
    ctx.lineTo(PAGE_W - PAD_X, footerY);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = `400 9.5px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.fillText(
      `${siteName} • মেধা তালিকা (সর্বোচ্চ নম্বর ও কম ভুলের ক্রমানুসারে)`,
      PAD_X,
      footerY + 19
    );

    ctx.fillStyle = '#334155';
    ctx.font = `700 9.5px ${fontStack}`;
    ctx.textAlign = 'right';
    ctx.fillText(
      `পৃষ্ঠা ${toBengaliDigits(pIdx + 1)} / ${toBengaliDigits(pages.length)}`,
      PAGE_W - PAD_X,
      footerY + 19
    );

    if (pIdx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  }

  savePdfSafely(pdf, fileName);
}

/**
 * Generate and download a clean, simple Bengali Merit List (মেধা তালিকা) PDF for Job Exam Batch attempts.
 * - Sorts results from highest to lowest score; on tied scores, fewer wrong answers ranks higher.
 * - Uses a simple, formal print-friendly Merit List table inside an isolated Noto Sans Bengali iframe
 *   (matching examQuestionPdfService), with automatic pure-jsPDF Bengali vector fallback.
 * - Strictly omits all Gmail / email IDs from every section of the PDF.
 */
export async function generateJobExamAttemptsPdfReport(
  attempts: JobExamAttempt[],
  options: JobExamAttemptsPdfOptions = {}
): Promise<boolean> {
  if (!attempts || attempts.length === 0) {
    return false;
  }

  const {
    siteName = 'মেধা এক্সাম',
    courseTitleFilter = 'সকল কোর্স',
    examTitleFilter = 'সকল পরীক্ষা',
    attemptTypeLabel = '',
    courseTitlesById = {},
    questionsByExamId = {},
  } = options;

  const safeSiteName = sanitizeNoEmail(siteName, 'মেধা এক্সাম');
  const filterSubtitle = [
    `কোর্স: ${courseTitleFilter}`,
    `পরীক্ষা: ${examTitleFilter}`,
    ...(attemptTypeLabel ? [`ধরন: ${attemptTypeLabel}`] : []),
  ].join(' • ');

  // Sort strictly: Highest finalScore first -> Fewer wrongAnswers -> More correctAnswers -> Faster time
  const sortedAttempts = [...attempts].sort((a, b) => {
    const scoreA = Number(a.finalScore) || 0;
    const scoreB = Number(b.finalScore) || 0;
    if (scoreB !== scoreA) {
      return scoreB - scoreA;
    }

    const wrongA = Number(a.wrongAnswers ?? 0);
    const wrongB = Number(b.wrongAnswers ?? 0);
    if (wrongA !== wrongB) {
      return wrongA - wrongB;
    }

    const correctA = Number(a.correctAnswers ?? 0);
    const correctB = Number(b.correctAnswers ?? 0);
    if (correctB !== correctA) {
      return correctB - correctA;
    }

    const timeA = Number(a.timeSpentSeconds ?? Number.MAX_SAFE_INTEGER);
    const timeB = Number(b.timeSpentSeconds ?? Number.MAX_SAFE_INTEGER);
    if (timeA !== timeB) {
      return timeA - timeB;
    }

    return getAttemptTimestampMs(a.attemptDate) - getAttemptTimestampMs(b.attemptDate);
  });

  const totalAttempts = sortedAttempts.length;
  const percentages = sortedAttempts.map((a) => {
    const totalMarks = a.totalPossibleMarks > 0 ? a.totalPossibleMarks : 1;
    return Math.round(((Number(a.finalScore) || 0) / totalMarks) * 100);
  });
  const passingCount = percentages.filter((p) => p >= 40).length;
  const passRate = totalAttempts > 0 ? Math.round((passingCount / totalAttempts) * 100) : 0;

  const genDateStr = new Date().toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const safeDate = new Date().toISOString().split('T')[0];
  const scopeName =
    examTitleFilter !== 'সকল পরীক্ষা'
      ? examTitleFilter
      : courseTitleFilter !== 'সকল কোর্স'
      ? courseTitleFilter
      : 'All_Courses';
  const safeScope = scopeName.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '_').substring(0, 28);
  const fileName = `Medha_Merit_List_${safeScope || 'Course'}_${safeDate}.pdf`;

  const { subjectColumns, attemptSubjectScores, attemptSubjectSummary } =
    computeSubjectColumnsAndScores(sortedAttempts, questionsByExamId);
  const uniqueExamCount = new Set(sortedAttempts.map((a) => a.examId).filter(Boolean)).size;
  const showSubjectColumnsInTable = subjectColumns.length >= 1 && subjectColumns.length <= 6;
  const hideExamColumn = showSubjectColumnsInTable && uniqueExamCount === 1;

  const preparedRows: MeritRowData[] = sortedAttempts.map((a, index) => {
    const studentName = sanitizeNoEmail(
      typeof a.studentName === 'string' ? a.studentName : String(a.studentName || ''),
      'শিক্ষার্থী'
    );
    const examTitle = sanitizeNoEmail(
      typeof a.examTitle === 'string' ? a.examTitle : String(a.examTitle || ''),
      'মডেল টেস্ট'
    );
    const courseTitle =
      a.courseId && courseTitlesById[a.courseId]
        ? sanitizeNoEmail(String(courseTitlesById[a.courseId]), '')
        : '';
    // Only show course name subline when viewing "সকল কোর্স"; never show (প্রথমবার) / attempt label
    const courseSubline =
      courseTitle && courseTitleFilter === 'সকল কোর্স' ? courseTitle : '';

    const finalScoreNum = Number(a.finalScore) || 0;
    const totalPossibleNum = Number(a.totalPossibleMarks) || 0;

    return {
      rankNumber: index + 1,
      meritPos: toBengaliDigits(index + 1),
      studentName,
      examTitle,
      courseSubline,
      correct: toBengaliDigits(a.correctAnswers ?? 0),
      wrong: toBengaliDigits(a.wrongAnswers ?? 0),
      unanswered: toBengaliDigits(a.unansweredQuestions ?? 0),
      negMark: toBengaliDigits(formatScoreValue(Number(a.negativeMarks) || 0)),
      finalScore: toBengaliDigits(formatScoreValue(finalScoreNum)),
      totalPossible: toBengaliDigits(formatScoreValue(totalPossibleNum)),
      percentageText: formatPercentageBn(finalScoreNum, totalPossibleNum),
      subjectScores: attemptSubjectScores.get(a.id) || {},
      subjectSummaryLine: attemptSubjectSummary.get(a.id) || '',
    };
  });

  const { headerLogoDataUrl } = await resolvePdfLogoAssets().catch(() => ({
    headerLogoDataUrl: '',
  }));
  const inlineLogoHtml = headerLogoDataUrl
    ? `<img src="${headerLogoDataUrl}" alt="Logo" style="width:26px;height:26px;object-fit:contain;border-radius:5px;display:block;" />`
    : SAFE_MEDHA_LOGO_SVG;

  // Dynamic column widths (sum = 754px)
  const TABLE_W_PX = 754;
  let subjColWidth = 0;
  let nameColWidth = 196;
  let examColWidth = 218;
  let rankColWidth = 62;
  let breakdownColWidth = 112;
  let negColWidth = 72;
  let scoreColWidth = 94;

  if (showSubjectColumnsInTable) {
    rankColWidth = 46;
    examColWidth = hideExamColumn ? 0 : 122;
    breakdownColWidth = hideExamColumn ? 92 : 78;
    negColWidth = 54;
    scoreColWidth = 76;
    nameColWidth = hideExamColumn ? (subjectColumns.length >= 5 ? 162 : 186) : 138;
    subjColWidth = Math.floor(
      (TABLE_W_PX - rankColWidth - nameColWidth - examColWidth - breakdownColWidth - negColWidth - scoreColWidth) /
        subjectColumns.length
    );
  }

  const rowHtmlList = preparedRows.map((r, index) => {
    const topStyle = getTopRankStyle(r.rankNumber);
    const rowBg = topStyle ? topStyle.bg : index % 2 === 1 ? '#f8fafc' : '#ffffff';
    const leftAccent = topStyle ? `border-left:3.5px solid ${topStyle.accent};` : '';
    const rankColor = topStyle ? topStyle.rankColor : '#0f172a';
    const scoreColor = topStyle ? topStyle.rankColor : '#047857';

    const examCellHtml = hideExamColumn
      ? ''
      : `<td style="padding:7px 8px;vertical-align:middle;line-height:1.35;width:${examColWidth}px;border-right:1px solid #e2e8f0;">
          <div style="font-weight:600;color:#1e293b;font-size:10px;">${escapeHtml(r.examTitle)}</div>
          ${
            r.courseSubline
              ? `<div style="font-size:8.5px;color:#64748b;margin-top:1px;">${escapeHtml(r.courseSubline)}</div>`
              : ''
          }
          ${
            !showSubjectColumnsInTable && r.subjectSummaryLine
              ? `<div style="font-size:8.5px;color:#047857;font-weight:600;margin-top:2px;">${escapeHtml(r.subjectSummaryLine)}</div>`
              : ''
          }
        </td>`;

    const subjectCellsHtml = showSubjectColumnsInTable
      ? subjectColumns
          .map((sc) => {
            const val = r.subjectScores[sc.key] ?? '—';
            const color = val === '—' ? '#94a3b8' : '#1e293b';
            return `<td style="padding:7px 4px;text-align:center;font-weight:600;font-size:9.5px;color:${color};white-space:nowrap;vertical-align:middle;width:${subjColWidth}px;border-right:1px solid #e2e8f0;">${escapeHtml(val)}</td>`;
          })
          .join('')
      : '';

    return `
      <tr class="attempt-row" style="background:${rowBg};border-bottom:1px solid #cbd5e1;font-size:${showSubjectColumnsInTable ? '9.5' : '10.5'}px;">
        <td style="padding:7px 4px;text-align:center;font-weight:800;color:${rankColor};vertical-align:middle;width:${rankColWidth}px;border-right:1px solid #e2e8f0;${leftAccent}">${r.meritPos}</td>
        <td style="padding:7px 8px;font-weight:700;color:#0f172a;vertical-align:middle;line-height:1.35;width:${nameColWidth}px;border-right:1px solid #e2e8f0;font-size:10.5px;">
          ${escapeHtml(r.studentName)}
        </td>
        ${examCellHtml}
        ${subjectCellsHtml}
        <td style="padding:7px 4px;text-align:center;white-space:nowrap;vertical-align:middle;font-weight:600;width:${breakdownColWidth}px;border-right:1px solid #e2e8f0;font-size:${showSubjectColumnsInTable ? '9' : '10.5'}px;">
          <span style="color:#059669;">${r.correct}</span>
          <span style="color:#94a3b8;margin:0 1px;">/</span>
          <span style="color:#dc2626;">${r.wrong}</span>
          <span style="color:#94a3b8;margin:0 1px;">/</span>
          <span style="color:#64748b;">${r.unanswered}</span>
        </td>
        <td style="padding:7px 4px;text-align:center;font-weight:600;color:#dc2626;white-space:nowrap;vertical-align:middle;width:${negColWidth}px;border-right:1px solid #e2e8f0;">-${r.negMark}</td>
        <td style="padding:7px 8px;text-align:right;font-weight:800;color:${scoreColor};white-space:nowrap;vertical-align:middle;width:${scoreColWidth}px;font-size:${showSubjectColumnsInTable ? '10' : '10.5'}px;">${r.finalScore} / ${r.totalPossible}</td>
      </tr>
    `;
  });

  const examHeadHtml = hideExamColumn
    ? ''
    : `<th style="padding:8px 8px;width:${examColWidth}px;border-right:1px solid #cbd5e1;">পরীক্ষা</th>`;

  const subjectHeadHtml = showSubjectColumnsInTable
    ? subjectColumns
        .map(
          (sc) => `<th style="padding:8px 4px;text-align:center;width:${subjColWidth}px;border-right:1px solid #cbd5e1;line-height:1.4;font-size:9px;vertical-align:middle;">
            <div>${escapeHtml(sc.label)}</div>
            ${sc.maxMarksLabel ? `<div style="font-size:8px;color:#475569;font-weight:600;margin-top:2px;">${escapeHtml(sc.maxMarksLabel)}</div>` : ''}
          </th>`
        )
        .join('')
    : '';

  const tableHeadHtml = `
    <thead>
      <tr style="background:#f1f5f9;color:#0f172a;font-size:${showSubjectColumnsInTable ? '9' : '10'}px;font-weight:800;border-top:1.5px solid #334155;border-bottom:1.5px solid #334155;text-align:left;">
        <th style="padding:9px 4px;text-align:center;width:${rankColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">মেধাক্রম</th>
        <th style="padding:9px 8px;width:${nameColWidth}px;border-right:1px solid #cbd5e1;font-size:10px;vertical-align:middle;">শিক্ষার্থী</th>
        ${examHeadHtml}
        ${subjectHeadHtml}
        <th style="padding:9px 4px;text-align:center;width:${breakdownColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">সঠিক/ভুল/বাকি</th>
        <th style="padding:9px 4px;text-align:center;width:${negColWidth}px;border-right:1px solid #cbd5e1;vertical-align:middle;">নেগেটিভ</th>
        <th style="padding:9px 8px;text-align:right;width:${scoreColWidth}px;font-size:9.5px;vertical-align:middle;">প্রাপ্ত নম্বর</th>
      </tr>
    </thead>
  `;

  const topThreeCardsHtml = (() => {
    const topThree = preparedRows.slice(0, 3);
    if (topThree.length === 0) return '';
    const cards = topThree
      .map((item, idx) => {
        const rank = idx + 1;
        const style = getTopRankStyle(rank) || getTopRankStyle(1)!;
        return `
          <td style="width:33.33%;vertical-align:middle;text-align:center;background:#ffffff;border:1.25px solid ${style.accent};border-radius:6px;padding:10px 8px;">
            <div style="font-size:10px;font-weight:700;color:${style.rankColor};line-height:1.4;margin-bottom:3px;">
              ${style.rankLabel}
            </div>
            <div style="font-size:11.5px;font-weight:800;color:#0f172a;line-height:1.45;word-break:break-word;margin-bottom:4px;">
              ${escapeHtml(item.studentName)}
            </div>
            <div style="font-size:10.5px;font-weight:700;color:#334155;line-height:1.4;">
              ${item.finalScore} / ${item.totalPossible} &nbsp;(${item.percentageText})
            </div>
          </td>
        `;
      })
      .join('');
    const fillerCount = Math.max(0, 3 - topThree.length);
    const fillers = Array.from({ length: fillerCount })
      .map(() => `<td style="width:33.33%;"></td>`)
      .join('');
    return `
      <div style="padding:10px 12px 4px 12px;">
        <div style="font-size:10.5px;font-weight:800;color:#334155;margin-bottom:6px;padding-left:8px;line-height:1.3;">
          শীর্ষ ৩ স্থান অধিকারী
        </div>
        <table style="width:100%;border-collapse:separate;border-spacing:8px 0;table-layout:fixed;">
          <tr>${cards}${fillers}</tr>
        </table>
      </div>
    `;
  })();

  const headerMetaParts = [
    ...(examTitleFilter && examTitleFilter !== 'সকল পরীক্ষা'
      ? [`পরীক্ষা: <strong style="color:#0f172a;">${escapeHtml(examTitleFilter)}</strong>`]
      : []),
    `মোট পরীক্ষার্থী: <strong style="color:#0f172a;">${toBengaliDigits(totalAttempts)} জন</strong>`,
    `পাস হার (≥৪০%): <strong style="color:#0f172a;">${toBengaliDigits(passRate)}%</strong>`,
    `তারিখ: <strong style="color:#0f172a;">${escapeHtml(genDateStr)}</strong>`,
  ].join('&nbsp;&nbsp;•&nbsp;&nbsp;');

  const buildSimpleHeaderHtml = (_withLogo: boolean) => `
    <div style="padding:16px 20px 10px 20px;border-bottom:1.2px solid #cbd5e1;background:#ffffff;text-align:center;">
      <div style="font-size:11.5px;font-weight:700;color:#475569;line-height:1.3;margin-bottom:4px;">
        ${escapeHtml(safeSiteName)}
      </div>
      <div style="font-size:20px;font-weight:800;color:#047857;line-height:1.35;margin-bottom:4px;text-align:center;">
        ${escapeHtml(courseTitleFilter)}
      </div>
      <div style="font-size:12px;font-weight:700;color:#0f172a;line-height:1.35;margin-bottom:5px;">
        মেধা তালিকা (Merit List)
      </div>
      <div style="font-size:9.5px;color:#475569;line-height:1.4;">
        ${headerMetaParts}
      </div>
    </div>
  `;

  const compactContinuationHeaderHtml = `
    <table style="width:100%;border-collapse:collapse;border-bottom:1px solid #cbd5e1;background:#ffffff;">
      <tr>
        <td style="padding:12px 20px 6px 20px;font-size:11px;font-weight:800;color:#0f172a;text-align:left;">
          ${escapeHtml(safeSiteName)} — মেধা তালিকা
        </td>
        <td style="padding:12px 20px 6px 20px;font-size:9.5px;color:#475569;font-weight:600;text-align:right;">
          ${escapeHtml(filterSubtitle)}
        </td>
      </tr>
    </table>
  `;

  const buildFooterHtml = (pageNum: number, totalPages: number) => `
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #cbd5e1;background:#ffffff;font-size:9.5px;color:#64748b;">
      <tr>
        <td style="padding:8px 20px;text-align:left;">
          ${escapeHtml(safeSiteName)} • মেধা তালিকা (সর্বোচ্চ নম্বর ও কম ভুলের ক্রমানুসারে)
        </td>
        <td style="padding:8px 20px;text-align:right;font-weight:700;color:#334155;">
          পৃষ্ঠা ${toBengaliDigits(pageNum)} / ${toBengaliDigits(totalPages)}
        </td>
      </tr>
    </table>
  `;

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
      throw new Error('আইফ্রেম ডকুমেন্ট পাওয়া যায়নি');
    }

    const embeddedFontCss = buildEmbeddedBengaliFontCss();
    iframeDoc.open();
    iframeDoc.write(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <style>
    ${embeddedFontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background-color: #ffffff;
      color: #0f172a;
      font-family: 'MedhaNotoBengali', 'Noto Sans Bengali', 'Hind Siliguri', Arial, sans-serif;
      text-rendering: normal;
      font-feature-settings: normal;
      word-spacing: normal;
      letter-spacing: normal;
      line-height: 1.42;
      -webkit-font-smoothing: antialiased;
    }
  </style>
</head>
<body>
  <div id="merit-pages-root" style="width:794px;background:#ffffff;"></div>
</body>
</html>`);
    iframeDoc.close();

    await waitWithTimeout(iframeDoc.fonts?.ready, 3000);
    await waitWithTimeout(document.fonts?.ready, 1500);
    await new Promise((r) => setTimeout(r, 200));

    const pagesRoot = iframeDoc.getElementById('merit-pages-root') as HTMLElement | null;
    if (!pagesRoot) {
      throw new Error('PDF পেজ রুট তৈরি করা যায়নি');
    }

    // Build measurement container cleanly inside iframeDoc after document shell is ready
    const measureHost = iframeDoc.createElement('div');
    measureHost.style.width = '794px';
    measureHost.style.backgroundColor = '#ffffff';
    measureHost.innerHTML = `
      <div id="measure-top">${buildSimpleHeaderHtml(true)}${topThreeCardsHtml}</div>
      <div id="measure-cont">${compactContinuationHeaderHtml}</div>
      <div style="padding:8px 20px;">
        <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
          ${tableHeadHtml}
          <tbody>${rowHtmlList.join('')}</tbody>
        </table>
      </div>
      <div id="measure-footer">${buildFooterHtml(1, 1)}</div>
    `;
    pagesRoot.appendChild(measureHost);

    const a4PageHeightPx = 1123;
    const topHeight = Math.ceil(
      (measureHost.querySelector('#measure-top') as HTMLElement)?.getBoundingClientRect().height || 130
    );
    const contHeight = Math.ceil(
      (measureHost.querySelector('#measure-cont') as HTMLElement)?.getBoundingClientRect().height || 38
    );
    const theadHeight = Math.ceil(
      (measureHost.querySelector('thead') as HTMLElement)?.getBoundingClientRect().height || 34
    );
    const footerHeight = Math.ceil(
      (measureHost.querySelector('#measure-footer') as HTMLElement)?.getBoundingClientRect().height || 34
    );

    const rowEls = Array.from(measureHost.querySelectorAll('tr.attempt-row')) as HTMLElement[];
    const rowHeights = rowEls.map((el) => Math.ceil(el.getBoundingClientRect().height) || 36);

    const firstPageMaxRowsHeight = Math.max(
      260,
      a4PageHeightPx - topHeight - theadHeight - footerHeight - 28
    );
    const nextPageMaxRowsHeight = Math.max(
      360,
      a4PageHeightPx - contHeight - theadHeight - footerHeight - 28
    );

    const pages: string[][] = [];
    let currentPageRows: string[] = [];
    let currentUsedHeight = 0;
    let currentLimit = firstPageMaxRowsHeight;

    for (let i = 0; i < rowHtmlList.length; i++) {
      const h = rowHeights[i] || 36;
      if (currentPageRows.length > 0 && currentUsedHeight + h > currentLimit) {
        pages.push(currentPageRows);
        currentPageRows = [rowHtmlList[i]];
        currentUsedHeight = h;
        currentLimit = nextPageMaxRowsHeight;
      } else {
        currentPageRows.push(rowHtmlList[i]);
        currentUsedHeight += h;
      }
    }
    if (currentPageRows.length > 0) {
      pages.push(currentPageRows);
    }

    // Remove measurement DOM completely before mounting final pages
    measureHost.remove();

    const mountPages = (withLogo: boolean): HTMLElement[] => {
      pagesRoot.innerHTML = '';
      const els: HTMLElement[] = [];
      for (let pIdx = 0; pIdx < pages.length; pIdx++) {
        const isFirst = pIdx === 0;
        const pageEl = iframeDoc.createElement('div');
        pageEl.id = `merit-page-${pIdx}`;
        pageEl.style.width = '794px';
        pageEl.style.height = `${a4PageHeightPx}px`;
        pageEl.style.minHeight = `${a4PageHeightPx}px`;
        pageEl.style.maxHeight = `${a4PageHeightPx}px`;
        pageEl.style.backgroundColor = '#ffffff';
        pageEl.style.position = 'relative';
        pageEl.style.overflow = 'hidden';
        pageEl.style.fontFamily = "'MedhaNotoBengali', 'Noto Sans Bengali', 'Hind Siliguri', Arial, sans-serif";
        pageEl.innerHTML = `
          <div>
            ${isFirst ? `${buildSimpleHeaderHtml(withLogo)}${topThreeCardsHtml}` : compactContinuationHeaderHtml}
            <div style="padding:8px 20px 10px 20px;">
              <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #cbd5e1;">
                ${tableHeadHtml}
                <tbody>${pages[pIdx].join('')}</tbody>
              </table>
            </div>
          </div>
          <div style="position:absolute;left:0;right:0;bottom:0;">
            ${buildFooterHtml(pIdx + 1, pages.length)}
          </div>
        `;
        pagesRoot.appendChild(pageEl);
        els.push(pageEl);
      }
      return els;
    };

    let pageElements = mountPages(true);
    iframe.style.height = `${pages.length * 1140 + 100}px`;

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
    await new Promise((r) => setTimeout(r, 120));

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    for (let pIdx = 0; pIdx < pageElements.length; pIdx++) {
      let pageNode = pageElements[pIdx];
      let canvas = await html2canvas(pageNode, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        width: 794,
        height: a4PageHeightPx,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      });

      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error('ক্যানভাস খালি রেন্ডার হয়েছে');
      }

      let imgData = '';
      try {
        imgData = canvas.toDataURL('image/jpeg', 0.95);
      } catch {
        pageElements = mountPages(false);
        await new Promise((r) => setTimeout(r, 80));
        pageNode = pageElements[pIdx];
        canvas = await html2canvas(pageNode, {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: '#ffffff',
          width: 794,
          height: a4PageHeightPx,
          scrollX: 0,
          scrollY: 0,
          logging: false,
        });
        imgData = canvas.toDataURL('image/jpeg', 0.95);
      }

      if (pIdx > 0) {
        pdf.addPage();
      }
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
    }

    savePdfSafely(pdf, fileName);
    return true;
  } catch (htmlErr) {
    console.warn('Primary HTML Merit List PDF failed, falling back to native Canvas 2D HarfBuzz renderer:', htmlErr);
    try {
      await buildCanvasMeritListPdf({
        siteName: safeSiteName,
        courseTitleFilter,
        examTitleFilter,
        filterSubtitle,
        totalAttempts,
        passRate,
        genDateStr,
        rows: preparedRows,
        subjectColumns,
        showSubjectColumnsInTable,
        hideExamColumn,
        fileName,
      });
      return true;
    } catch (canvasErr) {
      console.error('Both HTML and Canvas 2D Merit List PDF generators failed:', canvasErr);
      throw canvasErr instanceof Error
        ? canvasErr
        : new Error('PDF তৈরি করা সম্ভব হয়নি।');
    }
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

/**
 * Basic HTML escaping helper to prevent script injection in generated report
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
