import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ExamResult, JobExamAttempt } from '../types';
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
}

/**
 * Format number nicely
 */
function formatNumber(num: number): string {
  return Number.isInteger(num) ? num.toString() : num.toFixed(1);
}

/**
 * Generate and download high-definition, flawless Bengali PDF report.
 * Uses robust HTML table and block layout with Google Fonts ('Hind Siliguri', 'Noto Sans Bengali')
 * and the official website vector logo, ensuring pristine Bengali rendering and perfect header branding.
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
    examTitleFilter = 'All Exams',
    generatedBy = 'Medha Exam Administration',
  } = options;

  // 1. Calculate KPI Metrics & Top Scorer
  const totalSubmissions = results.length;
  const uniqueStudents = new Set(
    results.map(r => (r.studentEmail || r.studentId || r.userId || r.studentName || '').toLowerCase())
  ).size;

  interface EnrichedResult {
    original: ExamResult;
    percentage: number;
    score: number;
    totalQ: number;
  }

  const enrichedResults: EnrichedResult[] = results.map(r => {
    const totalQ = r.totalQuestions > 0 ? r.totalQuestions : (r.totalMarks > 0 ? r.totalMarks : 1);
    const scoreVal = typeof r.score === 'number' ? r.score : 0;
    const percentage = Math.round((scoreVal / totalQ) * 100);
    return {
      original: r,
      percentage,
      score: scoreVal,
      totalQ,
    };
  });

  // Sort descending by percentage, then score, then student name
  enrichedResults.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    if (b.score !== a.score) return b.score - a.score;
    return (a.original.studentName || '').localeCompare(b.original.studentName || '');
  });

  const topPerformer = enrichedResults.length > 0 ? enrichedResults[0] : null;

  const validPercentages = enrichedResults.map(r => r.percentage);
  const avgPercentage = validPercentages.length > 0
    ? Math.round(validPercentages.reduce((a, b) => a + b, 0) / validPercentages.length)
    : 0;

  const highestScore = topPerformer ? topPerformer.score : 0;
  const highestTotalQ = topPerformer ? topPerformer.totalQ : 0;
  const highestPercentage = topPerformer ? topPerformer.percentage : 0;

  const passingCount = enrichedResults.filter(r => r.percentage >= 40).length;
  const passRate = totalSubmissions > 0 ? Math.round((passingCount / totalSubmissions) * 100) : 0;

  const genDateStr = new Date().toLocaleString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // 2. Build off-screen container with solid, non-collapsing table layout
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '800px';
  container.style.backgroundColor = '#ffffff';
  container.style.color = '#1e293b';
  container.style.fontFamily = "'Hind Siliguri', 'Noto Sans Bengali', 'SolaimanLipi', Kalpurush, sans-serif";
  container.style.boxSizing = 'border-box';
  container.style.zIndex = '-1000';
  container.style.lineHeight = '1.4';

  // Build rows HTML
  const rowsHtml = enrichedResults.map((item, index) => {
    const res = item.original;
    const rank = index + 1;
    const name = res.studentName || 'শিক্ষার্থী';
    const email = res.studentEmail || '—';
    const exam = res.examTitle || res.subject || 'মডেল টেস্ট';
    const score = `${formatNumber(item.score)} / ${item.totalQ}`;
    const pct = `${item.percentage}%`;
    const correct = typeof res.correctAnswers === 'number' ? res.correctAnswers : 0;
    const wrong = typeof res.wrongAnswers === 'number' ? res.wrongAnswers : 0;
    const skipped = typeof res.skippedAnswers === 'number' ? res.skippedAnswers : 0;
    const breakdown = `${correct}✓ | ${wrong}✗${skipped > 0 ? ` | ${skipped}` : ''}`;
    const date = res.dateTaken || res.submittedAt || '—';

    let rankBadge = `<span style="font-weight:700; color:#64748b; font-size:11px;">${rank}</span>`;
    if (rank === 1) {
      rankBadge = `<span style="background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; padding:2px 6px; border-radius:12px; font-weight:800; font-size:11px;">১</span>`;
    } else if (rank === 2) {
      rankBadge = `<span style="background:#eff6ff; color:#2563eb; border:1px solid #bfdbfe; padding:2px 6px; border-radius:12px; font-weight:800; font-size:11px;">২</span>`;
    } else if (rank === 3) {
      rankBadge = `<span style="background:#fffbeb; color:#d97706; border:1px solid #fde68a; padding:2px 6px; border-radius:12px; font-weight:800; font-size:11px;">৩</span>`;
    }

    const rowBg = index % 2 === 1 ? '#f8fafc' : '#ffffff';

    return `
      <tr style="background:${rowBg}; border-bottom:1px solid #e2e8f0; font-size:11px;">
        <td style="padding:8px 6px; text-align:center; vertical-align:middle;">${rankBadge}</td>
        <td style="padding:8px 8px; font-weight:700; color:#0f172a; vertical-align:middle; line-height:1.3;">${escapeHtml(name)}</td>
        <td style="padding:8px 8px; color:#475569; font-family:monospace, sans-serif; font-size:10.5px; vertical-align:middle; word-break:break-all;">${escapeHtml(email)}</td>
        <td style="padding:8px 8px; color:#1e293b; font-weight:500; vertical-align:middle; line-height:1.3;">${escapeHtml(exam)}</td>
        <td style="padding:8px 8px; text-align:center; font-weight:800; color:#059669; vertical-align:middle;">${score}</td>
        <td style="padding:8px 6px; text-align:center; font-weight:700; color:#0f172a; vertical-align:middle;">${pct}</td>
        <td style="padding:8px 6px; text-align:center; font-size:10px; color:#475569; white-space:nowrap; vertical-align:middle;">${breakdown}</td>
        <td style="padding:8px 8px; text-align:right; color:#64748b; font-size:10px; white-space:nowrap; vertical-align:middle;">${escapeHtml(date)}</td>
      </tr>
    `;
  }).join('');

  const { headerLogoDataUrl } = await resolvePdfLogoAssets();
  const inlineLogoSvg = headerLogoDataUrl
    ? `<img src="${headerLogoDataUrl}" alt="Logo" style="width:46px; height:46px; object-fit:contain; display:block;" />`
    : OFFICIAL_MEDHA_LOGO_SVG.replace(
        '<svg ',
        '<svg width="46" height="46" style="width:46px; height:46px; display:block;" '
      );

  container.innerHTML = `
    <div style="width:800px; padding:0; background:#ffffff; box-sizing:border-box;">
      
      <!-- 1. Header Banner with Official Website Logo in Left Corner -->
      <table style="width:100%; border-collapse:collapse; background:#0f172a; border-bottom:3px solid #10b981;">
        <tr>
          <td style="padding:14px 18px; vertical-align:middle;">
            <table style="border-collapse:collapse;">
              <tr>
                <!-- Official Website Vector Logo -->
                <td style="vertical-align:middle; width:48px; padding-right:12px;">
                  <div style="width:46px; height:46px; min-width:46px; max-width:46px; border-radius:10px; overflow:hidden; display:flex; align-items:center; justify-content:center; box-shadow:0 2px 8px rgba(0,0,0,0.35);">
                    ${inlineLogoSvg}
                  </div>
                </td>
                <!-- Brand Title & Official Report Badge & Exam Info -->
                <td style="vertical-align:middle;">
                  <table style="border-collapse:collapse;">
                    <tr>
                      <td style="vertical-align:middle; padding-right:8px; white-space:nowrap;">
                        <span style="font-size:18px; font-weight:800; color:#ffffff; letter-spacing:0.5px; line-height:1;">
                          ${escapeHtml(siteName.toUpperCase())}
                        </span>
                      </td>
                      <td style="vertical-align:middle;">
                        <span style="font-size:9.5px; background:#059669; color:#ffffff; padding:2.5px 8px; border-radius:4px; font-weight:800; letter-spacing:0.6px; border:1px solid #10b981; line-height:1; display:inline-block; vertical-align:middle; text-transform:uppercase; box-shadow:0 1px 3px rgba(0,0,0,0.2);">
                          OFFICIAL REPORT
                        </span>
                      </td>
                    </tr>
                  </table>
                  <div style="font-size:11.5px; color:#93c5fd; margin-top:4px; font-weight:500; line-height:1.3;">
                    ${escapeHtml(examTitleFilter !== 'All Exams' ? `পরীক্ষা / বিষয়: ${examTitleFilter}` : 'সকল পরীক্ষা ও মডেল টেস্ট ফলাফল বিবরণী')}
                  </div>
                </td>
              </tr>
            </table>
          </td>
          <!-- Header Right Meta -->
          <td style="padding:14px 18px; text-align:right; vertical-align:middle; width:220px;">
            <div style="font-size:10px; color:#94a3b8; line-height:1.2;">তৈরির তারিখ:</div>
            <div style="font-size:11px; color:#f1f5f9; font-weight:600; margin-top:2px; line-height:1.2;">${genDateStr}</div>
            <div style="font-size:9.5px; color:#64748b; margin-top:3px; line-height:1.2;">প্রস্তুতকারক: ${escapeHtml(generatedBy)}</div>
          </td>
        </tr>
      </table>

      <!-- 2. Spotlight & Performance Summary Cards (Table Layout) -->
      <div style="padding:14px 18px 10px 18px;">
        <table style="width:100%; border-collapse:separate; border-spacing:10px 0;">
          <tr>
            <!-- Left: Top Scorer Card -->
            <td style="width:50%; background:#f0fdf4; border:1px solid #bbf7d0; border-left:4px solid #10b981; border-radius:10px; padding:10px 14px; vertical-align:top;">
              <div style="font-size:9.5px; font-weight:800; color:#059669; text-transform:uppercase; letter-spacing:0.5px;">
                🏆 শীর্ষ স্থান অর্জনকারী (Top Scorer)
              </div>
              ${topPerformer ? `
                <div style="font-size:14px; font-weight:800; color:#0f172a; margin-top:4px; line-height:1.25;">
                  ${escapeHtml(topPerformer.original.studentName || 'শিক্ষার্থী')}
                </div>
                <div style="font-size:10px; color:#475569; margin-top:2px; font-family:monospace, sans-serif;">
                  ${escapeHtml(topPerformer.original.studentEmail || '')}
                </div>
                <div style="margin-top:6px;">
                  <span style="font-size:11.5px; font-weight:800; color:#047857; background:#dcfce7; padding:2px 8px; border-radius:6px; border:1px solid #86efac; display:inline-block;">
                    নম্বর: ${formatNumber(highestScore)} / ${highestTotalQ} (${highestPercentage}%)
                  </span>
                </div>
              ` : `
                <div style="font-size:11px; color:#64748b; margin-top:6px;">কোনো ফলাফল পাওয়া যায়নি</div>
              `}
            </td>

            <!-- Right: Performance Metrics Card -->
            <td style="width:50%; background:#f8fafc; border:1px solid #e2e8f0; border-left:4px solid #3b82f6; border-radius:10px; padding:10px 14px; vertical-align:top;">
              <div style="font-size:9.5px; font-weight:800; color:#2563eb; text-transform:uppercase; letter-spacing:0.5px;">
                📊 পরীক্ষার সামগ্রিক পরিসংখ্যান (Metrics)
              </div>
              <table style="width:100%; border-collapse:collapse; margin-top:6px; font-size:10.5px;">
                <tr>
                  <td style="padding:2px 0; color:#64748b; width:50%;">মোট পরীক্ষার্থী: <strong style="color:#0f172a;">${totalSubmissions} (${uniqueStudents} জন)</strong></td>
                  <td style="padding:2px 0; color:#64748b; width:50%;">গড় নম্বর: <strong style="color:#0f172a;">${avgPercentage}%</strong></td>
                </tr>
                <tr>
                  <td style="padding:2px 0; color:#64748b; width:50%;">পাস রেট (≥৪০%): <strong style="color:#0f172a;">${passRate}%</strong></td>
                  <td style="padding:2px 0; color:#64748b; width:50%;">সর্বোচ্চ স্কোর: <strong style="color:#059669;">${highestPercentage}%</strong></td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </div>

      <!-- 3. Results Data Table -->
      <div style="padding:4px 18px 16px 18px;">
        <table style="width:100%; border-collapse:collapse; border:1px solid #cbd5e1; border-radius:8px; overflow:hidden;">
          <thead>
            <tr style="background:#0f172a; color:#ffffff; font-size:11px; text-align:left;">
              <th style="padding:9px 6px; text-align:center; width:36px;">মেধা</th>
              <th style="padding:9px 8px; width:135px;">শিক্ষার্থীর নাম</th>
              <th style="padding:9px 8px; width:140px;">ইমেইল / আইডি</th>
              <th style="padding:9px 8px; width:165px;">পরীক্ষার নাম</th>
              <th style="padding:9px 8px; text-align:center; width:68px;">নম্বর</th>
              <th style="padding:9px 6px; text-align:center; width:45px;">শতকরা</th>
              <th style="padding:9px 6px; text-align:center; width:78px;">সঠিক / ভুল</th>
              <th style="padding:9px 8px; text-align:right; width:85px;">সাবমিটের সময়</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>

      <!-- 4. Footer Banner -->
      <table style="width:100%; border-collapse:collapse; border-top:1px solid #e2e8f0; background:#f8fafc; font-size:9.5px; color:#94a3b8;">
        <tr>
          <td style="padding:10px 18px; text-align:left;">
            Generated by <strong>${escapeHtml(generatedBy)}</strong> • Official Medha Exam Assessment Portal
          </td>
          <td style="padding:10px 18px; text-align:right;">
            www.medhaexam.com
          </td>
        </tr>
      </table>

    </div>
  `;

  document.body.appendChild(container);

  try {
    // Ensure document fonts and images are ready
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise(r => setTimeout(r, 250));

    // Render HTML to high-DPI Canvas using html2canvas
    const canvas = await html2canvas(container, {
      scale: 2.2, // Crisp resolution without memory bloat
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.95);

    // Calculate dimensions for A4 Portrait (210mm x 297mm)
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    // Map canvas height proportional to PDF width
    const imgProps = pdf.getImageProperties(imgData);
    const renderHeight = (imgProps.height * pdfWidth) / imgProps.width;

    let heightLeft = renderHeight;
    let position = 0;

    // First page
    pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, renderHeight);
    heightLeft -= pdfHeight;

    // Handle multi-page if table spans multiple pages
    while (heightLeft > 0) {
      position -= pdfHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, renderHeight);
      heightLeft -= pdfHeight;
    }

    // Save and download file
    const safeDate = new Date().toISOString().split('T')[0];
    const safeTitle = examTitleFilter.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '_').substring(0, 25);
    const fileName = `Medha_Exam_Report_${safeTitle || 'Exam'}_${safeDate}.pdf`;
    pdf.save(fileName);

    return true;
  } catch (err) {
    console.error('Failed to generate HTML-rendered PDF report:', err);
    alert('PDF তৈরিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    return false;
  } finally {
    // Clean up off-screen DOM element
    if (container.parentNode) {
      container.parentNode.removeChild(container);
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

interface MeritRowData {
  meritPos: string;
  studentName: string;
  examTitle: string;
  courseSubline: string;
  attemptTypeText: string;
  correct: string;
  wrong: string;
  unanswered: string;
  negMark: string;
  finalScore: string;
  totalPossible: string;
  dateLabel: string;
}

function buildVectorMeritListPdf(params: {
  siteName: string;
  filterSubtitle: string;
  totalAttempts: number;
  passRate: number;
  genDateStr: string;
  rows: MeritRowData[];
  fileName: string;
}): void {
  const { siteName, filterSubtitle, totalAttempts, passRate, genDateStr, rows, fileName } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  let fontFamily = 'helvetica';
  try {
    if (NOTO_SANS_BENGALI_REGULAR_BASE64) {
      doc.addFileToVFS('NotoSansBengali-Regular.ttf', NOTO_SANS_BENGALI_REGULAR_BASE64);
      doc.addFont('NotoSansBengali-Regular.ttf', 'NotoSansBengali', 'normal');
      fontFamily = 'NotoSansBengali';
    }
    if (NOTO_SANS_BENGALI_BOLD_BASE64) {
      doc.addFileToVFS('NotoSansBengali-Bold.ttf', NOTO_SANS_BENGALI_BOLD_BASE64);
      doc.addFont('NotoSansBengali-Bold.ttf', 'NotoSansBengali', 'bold');
    }
  } catch (fontErr) {
    console.warn('Could not register vector Bengali font:', fontErr);
  }

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(siteName, 105, 16, { align: 'center' });

  doc.setFontSize(13);
  doc.setTextColor(4, 120, 87);
  doc.text('মেধা তালিকা (Merit List)', 105, 23, { align: 'center' });

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(filterSubtitle, 105, 29, { align: 'center', maxWidth: 184 });

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `মোট পরীক্ষার্থী: ${toBengaliDigits(totalAttempts)} জন  •  পাস হার (≥৪০%): ${toBengaliDigits(passRate)}%  •  তারিখ: ${genDateStr}`,
    105,
    35,
    { align: 'center' }
  );

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.line(12, 38, 198, 38);

  autoTable(doc, {
    startY: 42,
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
    head: [
      [
        'মেধাক্রম',
        'শিক্ষার্থী',
        'পরীক্ষা',
        'সঠিক / ভুল / বাকি',
        'নেগেটিভ',
        'প্রাপ্ত নম্বর',
        'তারিখ',
      ],
    ],
    body: rows.map((r) => [
      r.meritPos,
      r.studentName,
      r.courseSubline ? `${r.examTitle}\n(${r.courseSubline})` : r.examTitle,
      `${r.correct} / ${r.wrong} / ${r.unanswered}`,
      `-${r.negMark}`,
      `${r.finalScore} / ${r.totalPossible}`,
      r.dateLabel,
    ]),
    theme: 'grid',
    styles: {
      font: fontFamily,
      fontSize: 8.5,
      textColor: [15, 23, 42],
      cellPadding: 2.2,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
      1: { cellWidth: 40, fontStyle: 'bold' },
      2: { cellWidth: 50 },
      3: { halign: 'center', cellWidth: 26 },
      4: { halign: 'center', cellWidth: 16, textColor: [220, 38, 38] },
      5: { halign: 'right', cellWidth: 20, fontStyle: 'bold', textColor: [4, 120, 87] },
      6: { halign: 'right', cellWidth: 18, fontSize: 7.8 },
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${siteName} • মেধা তালিকা (সর্বোচ্চ নম্বর ও কম ভুলের ক্রমানুসারে)`,
        12,
        289
      );
      doc.text(
        `পৃষ্ঠা ${toBengaliDigits(data.pageNumber)} / ${toBengaliDigits(pageCount)}`,
        198,
        289,
        { align: 'right' }
      );
    },
  });

  savePdfSafely(doc, fileName);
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

  const preparedRows: MeritRowData[] = sortedAttempts.map((a, index) => {
    const attemptIso = safeTimestampToString(a.attemptDate, '');
    const attemptMs = attemptIso ? new Date(attemptIso).getTime() : NaN;
    const dateLabel = Number.isFinite(attemptMs)
      ? new Date(attemptMs).toLocaleDateString('bn-BD', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '—';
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
    const attemptTypeText = a.isFirstAttempt === false ? 'পুনরায়' : 'প্রথমবার';
    const courseSubline =
      courseTitle && courseTitleFilter === 'সকল কোর্স'
        ? `${courseTitle} • ${attemptTypeText}`
        : attemptTypeText;

    return {
      meritPos: toBengaliDigits(index + 1),
      studentName,
      examTitle,
      courseSubline,
      attemptTypeText,
      correct: toBengaliDigits(a.correctAnswers ?? 0),
      wrong: toBengaliDigits(a.wrongAnswers ?? 0),
      unanswered: toBengaliDigits(a.unansweredQuestions ?? 0),
      negMark: toBengaliDigits(formatScoreValue(Number(a.negativeMarks) || 0)),
      finalScore: toBengaliDigits(formatScoreValue(Number(a.finalScore) || 0)),
      totalPossible: toBengaliDigits(formatScoreValue(Number(a.totalPossibleMarks) || 0)),
      dateLabel,
    };
  });

  const { headerLogoDataUrl } = await resolvePdfLogoAssets().catch(() => ({
    headerLogoDataUrl: '',
  }));
  const inlineLogoHtml = headerLogoDataUrl
    ? `<img src="${headerLogoDataUrl}" alt="Logo" style="width:26px;height:26px;object-fit:contain;border-radius:5px;display:block;" />`
    : SAFE_MEDHA_LOGO_SVG;

  const rowHtmlList = preparedRows.map((r, index) => {
    const rowBg = index % 2 === 1 ? '#f8fafc' : '#ffffff';
    return `
      <tr class="attempt-row" style="background:${rowBg};border-bottom:1px solid #e2e8f0;font-size:10.5px;">
        <td style="padding:7px 5px;text-align:center;font-weight:800;color:#0f172a;vertical-align:middle;width:54px;">${r.meritPos}</td>
        <td style="padding:7px 8px;font-weight:700;color:#0f172a;vertical-align:middle;line-height:1.35;width:160px;">
          ${escapeHtml(r.studentName)}
        </td>
        <td style="padding:7px 8px;vertical-align:middle;line-height:1.35;width:200px;">
          <div style="font-weight:600;color:#1e293b;">${escapeHtml(r.examTitle)}</div>
          <div style="font-size:9px;color:#64748b;margin-top:1px;">
            ${escapeHtml(r.courseSubline)}
          </div>
        </td>
        <td style="padding:7px 5px;text-align:center;white-space:nowrap;vertical-align:middle;font-weight:600;width:105px;">
          <span style="color:#059669;">${r.correct}</span>
          <span style="color:#cbd5e1;margin:0 2px;">/</span>
          <span style="color:#dc2626;">${r.wrong}</span>
          <span style="color:#cbd5e1;margin:0 2px;">/</span>
          <span style="color:#64748b;">${r.unanswered}</span>
        </td>
        <td style="padding:7px 5px;text-align:center;font-weight:600;color:#dc2626;white-space:nowrap;vertical-align:middle;width:68px;">-${r.negMark}</td>
        <td style="padding:7px 8px;text-align:right;font-weight:800;color:#047857;white-space:nowrap;vertical-align:middle;width:90px;">${r.finalScore} / ${r.totalPossible}</td>
        <td style="padding:7px 6px;text-align:right;color:#475569;white-space:nowrap;vertical-align:middle;font-size:9.5px;width:81px;">${escapeHtml(r.dateLabel)}</td>
      </tr>
    `;
  });

  const tableHeadHtml = `
    <thead>
      <tr style="background:#f1f5f9;color:#0f172a;font-size:10px;font-weight:800;border-top:1.5px solid #334155;border-bottom:1.5px solid #334155;text-align:left;">
        <th style="padding:8px 5px;text-align:center;width:54px;">মেধাক্রম</th>
        <th style="padding:8px 8px;width:160px;">শিক্ষার্থী</th>
        <th style="padding:8px 8px;width:200px;">পরীক্ষা</th>
        <th style="padding:8px 5px;text-align:center;width:105px;">সঠিক / ভুল / বাকি</th>
        <th style="padding:8px 5px;text-align:center;width:68px;">নেগেটিভ</th>
        <th style="padding:8px 8px;text-align:right;width:90px;">প্রাপ্ত নম্বর</th>
        <th style="padding:8px 6px;text-align:right;width:81px;">তারিখ</th>
      </tr>
    </thead>
  `;

  const buildSimpleHeaderHtml = (withLogo: boolean) => `
    <div style="padding:18px 20px 10px 20px;border-bottom:1.5px solid #0f172a;background:#ffffff;">
      <table style="margin:0 auto 4px auto;border-collapse:collapse;">
        <tr>
          ${withLogo ? `<td style="vertical-align:middle;padding-right:7px;">${inlineLogoHtml}</td>` : ''}
          <td style="vertical-align:middle;font-size:15px;font-weight:800;color:#0f172a;">${escapeHtml(safeSiteName)}</td>
        </tr>
      </table>
      <div style="text-align:center;font-size:15px;font-weight:800;color:#047857;margin-bottom:3px;">
        মেধা তালিকা (Merit List)
      </div>
      <div style="text-align:center;font-size:10.5px;color:#334155;font-weight:600;line-height:1.4;">
        ${escapeHtml(filterSubtitle)}
      </div>
      <div style="text-align:center;font-size:9.5px;color:#64748b;margin-top:4px;">
        মোট পরীক্ষার্থী: <strong style="color:#0f172a;">${toBengaliDigits(totalAttempts)} জন</strong>
        &nbsp;•&nbsp;
        পাস হার (≥৪০%): <strong style="color:#0f172a;">${toBengaliDigits(passRate)}%</strong>
        &nbsp;•&nbsp;
        প্রকাশের তারিখ: <strong style="color:#0f172a;">${escapeHtml(genDateStr)}</strong>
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
    * { box-sizing: border-box; margin: 0; padding: 0; }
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

    await waitWithTimeout(iframeDoc.fonts?.ready, 2500);
    await waitWithTimeout(document.fonts?.ready, 1500);
    await new Promise((r) => setTimeout(r, 320));

    const pagesRoot = iframeDoc.getElementById('merit-pages-root') as HTMLElement | null;
    if (!pagesRoot) {
      throw new Error('PDF পেজ রুট তৈরি করা যায়নি');
    }

    // Build measurement container cleanly inside iframeDoc after document shell is ready
    const measureHost = iframeDoc.createElement('div');
    measureHost.style.width = '794px';
    measureHost.style.backgroundColor = '#ffffff';
    measureHost.innerHTML = `
      <div id="measure-top">${buildSimpleHeaderHtml(true)}</div>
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
        pageEl.style.fontFamily = "'Noto Sans Bengali', 'Poppins', Arial, sans-serif";
        pageEl.innerHTML = `
          <div>
            ${isFirst ? buildSimpleHeaderHtml(withLogo) : compactContinuationHeaderHtml}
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
        allowTaint: true,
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
        // Retry cleanly without logo image if canvas was tainted by an external asset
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
    console.warn('Primary HTML Merit List PDF failed, falling back to vector jsPDF:', htmlErr);
    try {
      buildVectorMeritListPdf({
        siteName: safeSiteName,
        filterSubtitle,
        totalAttempts,
        passRate,
        genDateStr,
        rows: preparedRows,
        fileName,
      });
      return true;
    } catch (vectorErr) {
      console.error('Both primary and vector Merit List PDF generators failed:', vectorErr);
      throw vectorErr instanceof Error
        ? vectorErr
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
