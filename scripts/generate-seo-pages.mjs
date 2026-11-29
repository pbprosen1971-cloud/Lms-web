/**
 * Post-build script to generate:
 * 1. Dedicated pre-rendered SEO static HTML files under dist/_seo/<slug>.html
 *    (avoids dist/<slug>/index.html directories that trigger Netlify 301 trailing-slash loops!)
 * 2. Dynamic dist/sitemap.xml containing all public routes + published Firestore /article/<slug> URLs
 */

import fs from 'fs';
import path from 'path';

const distDir = path.resolve(process.cwd(), 'dist');
const seoOutDir = path.join(distDir, '_seo');
const templatePath = path.join(distDir, 'index.html');
const BASE_URL = 'https://medhaexam.site';

if (!fs.existsSync(templatePath)) {
  console.warn('⚠️  dist/index.html not found. Run vite build first.');
  process.exit(0);
}

const template = fs.readFileSync(templatePath, 'utf-8');

function getFirebasePublicConfig() {
  let fileCfg = {};
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    }
  } catch {
    // ignore file read error
  }
  return {
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || fileCfg.projectId || 'medha-exam',
    apiKey: process.env.VITE_FIREBASE_API_KEY || fileCfg.apiKey || 'AIzaSyA605aHyfXbYo2j667FyNte__41yrAPSgw',
    databaseId: process.env.VITE_FIREBASE_DATABASE_ID || fileCfg.firestoreDatabaseId || '(default)',
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripRichContent(content) {
  return String(content || '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[(?:left|center|right|justify)\]|\[\/(?:left|center|right|justify)\]/gi, ' ')
    .replace(/[#>*_`~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchCollectionDocs(collectionName, pageSize = 50) {
  const { projectId, apiKey, databaseId } = getFirebasePublicConfig();
  const keyParam = apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${encodeURIComponent(collectionName)}?pageSize=${pageSize}${keyParam}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.documents) ? data.documents : [];
  } catch {
    return [];
  }
}

async function fetchPublishedJobCourses() {
  const { projectId, apiKey, databaseId } = getFirebasePublicConfig();
  const keyParam = apiKey ? `?key=${encodeURIComponent(apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents:runQuery${keyParam}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'jobExamCourses' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'published' },
            },
          },
          limit: 200,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    const today = new Date().toISOString().slice(0, 10);
    const seenSlugs = new Set();
    const courses = [];
    for (const row of rows) {
      const d = row?.document;
      if (!d || !d.fields) continue;
      const f = d.fields;
      const status = f.status?.stringValue || 'draft';
      if (status !== 'published') continue;
      const parts = (d.name || '').split('/');
      const docId = parts[parts.length - 1] || '';
      const slug = (f.slug?.stringValue || docId).trim();
      const title = (f.title?.stringValue || '').trim();
      if (!slug || !title || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);

      const fee = Number(f.fee?.integerValue ?? f.fee?.doubleValue ?? f.fee?.stringValue ?? 0) || 0;
      const totalExamsCount =
        Number(f.totalExamsCount?.integerValue ?? f.totalExamsCount?.doubleValue ?? f.totalExamsCount?.stringValue ?? 0) || 0;
      const rawBanner = (f.bannerUrl?.stringValue || '').trim();
      const bannerUrl = rawBanner.startsWith('http://res.cloudinary.com/')
        ? rawBanner.replace(/^http:\/\//i, 'https://')
        : /^https?:\/\//i.test(rawBanner)
        ? rawBanner
        : rawBanner.startsWith('/')
        ? `${BASE_URL}${rawBanner}`
        : '';

      const targetPosts = Array.isArray(f.targetPosts?.arrayValue?.values)
        ? f.targetPosts.arrayValue.values.map((v) => String(v?.stringValue || '').trim()).filter(Boolean)
        : [];

      const marksDistribution = Array.isArray(f.marksDistribution?.arrayValue?.values)
        ? f.marksDistribution.arrayValue.values
            .map((v) => {
              const mf = v?.mapValue?.fields || {};
              return {
                subject: String(mf.subject?.stringValue || '').trim(),
                marks: String(mf.marks?.stringValue ?? mf.marks?.integerValue ?? mf.marks?.doubleValue ?? '').trim(),
                syllabusTopics: String(mf.syllabusTopics?.stringValue || '').trim(),
              };
            })
            .filter((m) => m.subject)
        : [];

      const dateRaw = f.updatedAt?.stringValue || f.createdAt?.stringValue || '';
      const lastmod = /^\d{4}-\d{2}-\d{2}/.test(dateRaw) ? dateRaw.slice(0, 10) : today;

      courses.push({
        id: docId,
        slug,
        title,
        description: stripRichContent(f.description?.stringValue || ''),
        fee,
        totalExamsCount,
        bannerUrl,
        targetPosts,
        marksDistribution,
        lastmod,
      });
    }
    return courses;
  } catch {
    return [];
  }
}

async function fetchPublicSeoData() {
  try {
    const [examDocs, bankDocs, resultDocs, matDocsLower, matDocsUpper, articleDocsLower, articleDocsUpper, jobCourses] = await Promise.all([
      fetchCollectionDocs('Exam', 30),
      fetchCollectionDocs('ministryQuestionBanks', 30),
      fetchCollectionDocs('jobresult', 30),
      fetchCollectionDocs('studyMaterials', 30),
      fetchCollectionDocs('StudyMaterials', 30),
      fetchCollectionDocs('articles', 100),
      fetchCollectionDocs('Articles', 100),
      fetchPublishedJobCourses(),
    ]);

    const exams = examDocs
      .map((d) => {
        const f = d.fields || {};
        return {
          title: f.title?.stringValue || '',
          category: f.category?.stringValue || f.subject?.stringValue || '',
          status: f.status?.stringValue || '',
        };
      })
      .filter((e) => e.title);

    const questionBanks = bankDocs
      .map((d) => {
        const f = d.fields || {};
        return {
          title: f.title?.stringValue || f.examName?.stringValue || '',
          ministry: f.ministryName?.stringValue || f.category?.stringValue || '',
        };
      })
      .filter((b) => b.title);

    const jobResults = resultDocs
      .map((d) => {
        const f = d.fields || {};
        return {
          title: f.examTitle?.stringValue || '',
          date: f.examDate?.stringValue || '',
          status: f.status?.stringValue || 'published',
        };
      })
      .filter((r) => r.title && r.status === 'published');

    const rawMatDocs = matDocsLower.length > 0 ? matDocsLower : matDocsUpper;
    const studyMaterials = rawMatDocs
      .map((d) => {
        const f = d.fields || {};
        return {
          title: f.title?.stringValue || '',
          category: f.category?.stringValue || f.subject?.stringValue || '',
        };
      })
      .filter((m) => m.title);

    const seenSlugs = new Set();
    const articles = [];
    const today = new Date().toISOString().slice(0, 10);
    for (const d of [...articleDocsLower, ...articleDocsUpper]) {
      const f = d.fields || {};
      const status = f.status?.stringValue || 'published';
      if (status !== 'published') continue;
      const parts = (d.name || '').split('/');
      const docId = parts[parts.length - 1] || '';
      const slug = (f.slug?.stringValue || docId).trim();
      const title = (f.title?.stringValue || '').trim();
      if (!slug || !title || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);
      const rawDesc = f.shortDescription?.stringValue || stripRichContent(f.content?.stringValue || '');
      const dateRaw = f.updatedAt?.stringValue || f.publishedAt?.stringValue || f.createdAt?.stringValue || '';
      const lastmod = /^\d{4}-\d{2}-\d{2}/.test(dateRaw) ? dateRaw.slice(0, 10) : today;
      articles.push({
        slug,
        title,
        description: rawDesc.slice(0, 160),
        category: f.category?.stringValue || 'প্রস্তুতি গাইডলাইন',
        lastmod,
      });
    }

    console.log(
      `📦 Firestore SEO snapshot loaded: ${exams.length} exams, ${questionBanks.length} banks, ${jobResults.length} results, ${studyMaterials.length} materials, ${articles.length} published articles, ${jobCourses.length} published job courses`
    );

    return { exams, questionBanks, jobResults, studyMaterials, articles, jobCourses };
  } catch (err) {
    console.warn('⚠️  Firestore pre-render fetch skipped (offline fallback active):', err?.message || err);
    return { exams: [], questionBanks: [], jobResults: [], studyMaterials: [], articles: [], jobCourses: [] };
  }
}

function buildPageDefinitions(liveData) {
  const liveExamItemsHtml =
    liveData.exams.length > 0
      ? `<ul>${liveData.exams
          .slice(0, 15)
          .map((e) => `<li><strong>${escapeHtml(e.title)}</strong>${e.category ? ` — ${escapeHtml(e.category)}` : ''}</li>`)
          .join('')}</ul>`
      : `<ul>
          <li><strong>৪৭তম বিসিএস প্রিলিমিনারি স্পেশাল মডেল টেস্ট (২০০ নম্বর)</strong> — বাংলা, ইংরেজি, গণিত, সাধারণ জ্ঞান ও বিজ্ঞান</li>
          <li><strong>সমন্বিত সরকারি ব্যাংক সিনিয়র অফিসার লাইভ এক্সাম</strong> — ব্যাংকিং ও বিশ্লেষণাত্মক প্রস্তুতি</li>
          <li><strong>প্রাথমিক সহকারী শিক্ষক নিয়োগ মডেল টেস্ট</strong> — ৮০ নম্বরের চূড়ান্ত প্রস্তুতি</li>
          <li><strong>NTRCA শিক্ষক নিবন্ধন প্রিলিমিনারি মডেল টেস্ট</strong> — স্কুল ও কলেজ পর্যায়</li>
          <li><strong>বিভিন্ন মন্ত্রণালয় ও অধিদপ্তরের অফিস সহকারী নিয়োগ টেস্ট</strong> — পূর্ণাঙ্গ সিলেবাস</li>
        </ul>`;

  const bankItemsHtml =
    liveData.questionBanks.length > 0
      ? `<ul>${liveData.questionBanks
          .slice(0, 20)
          .map((b) => `<li><strong>${escapeHtml(b.title)}</strong>${b.ministry ? ` (${escapeHtml(b.ministry)})` : ''}</li>`)
          .join('')}</ul>`
      : `<ul>
          <li><strong>বিসিএস প্রিলিমিনারি বিগত প্রশ্নব্যাংক (১০ম – ৪৬তম)</strong> — ব্যাখ্যাসহ সম্পূর্ণ সমাধান</li>
          <li><strong>জনপ্রশাসন মন্ত্রণালয় ও সরকারি কর্ম কমিশন (PSC) নন-ক্যাডার প্রশ্ন সমাধান</strong></li>
          <li><strong>অর্থ মন্ত্রণালয়, অডিট ও ট্যাক্সেশন নিয়োগ প্রশ্নব্যাংক</strong></li>
          <li><strong>প্রাথমিক শিক্ষা অধিদপ্তর সহকারী শিক্ষক নিয়োগ বিগত প্রশ্ন</strong></li>
          <li><strong>বাংলাদেশ ব্যাংক ও সমন্বিত ৯ ব্যাংক নিয়োগ পরীক্ষার প্রশ্ন সমাধান</strong></li>
        </ul>`;

  const resultItemsHtml =
    liveData.jobResults.length > 0
      ? `<ul>${liveData.jobResults
          .slice(0, 20)
          .map((r) => `<li><strong>${escapeHtml(r.title)}</strong>${r.date ? ` (তারিখ: ${escapeHtml(r.date)})` : ''}</li>`)
          .join('')}</ul>`
      : `<ul>
          <li><strong>বিসিএস প্রিলিমিনারি ও লিখিত পরীক্ষার প্রকাশিত ফলাফল</strong></li>
          <li><strong>প্রাথমিক সহকারী শিক্ষক নিয়োগ লিখিত ও চূড়ান্ত ফলাফল</strong></li>
          <li><strong>সমন্বিত সরকারি ব্যাংক নিয়োগ পরীক্ষার ফলাফল ও রোল যাচাই</strong></li>
          <li><strong>NTRCA নিবন্ধন পরীক্ষা ও বিভিন্ন মন্ত্রণালয়ের চাকরির রেজাল্ট</strong></li>
        </ul>`;

  const materialItemsHtml =
    liveData.studyMaterials.length > 0
      ? `<ul>${liveData.studyMaterials
          .slice(0, 20)
          .map((m) => `<li><strong>${escapeHtml(m.title)}</strong>${m.category ? ` — ${escapeHtml(m.category)}` : ''}</li>`)
          .join('')}</ul>`
      : `<ul>
          <li><strong>বাংলা ভাষা ও সাহিত্য পূর্ণাঙ্গ লেকচার শিট PDF</strong></li>
          <li><strong>English Grammar & Literature Shortcut Handnotes</strong></li>
          <li><strong>সাধারণ গণিত ও মানসিক দক্ষতা সূত্রাবলি শিট</strong></li>
          <li><strong>বাংলাদেশ ও আন্তর্জাতিক বিষয়াবলী সাম্প্রতিক ডাইজেস্ট</strong></li>
          <li><strong>সাধারণ বিজ্ঞান ও কম্পিউটার তথ্যপ্রযুক্তি নোটস</strong></li>
        </ul>`;

  const articleItemsHtml =
    liveData.articles.length > 0
      ? `<ul style="list-style: none; padding: 0;">${liveData.articles
          .slice(0, 40)
          .map(
            (a) =>
              `<li style="margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #f1f5f9;">
                <a href="${BASE_URL}/article/${encodeURIComponent(a.slug)}" style="font-size: 16px; font-weight: 700; color: #047857; text-decoration: underline;">${escapeHtml(a.title)}</a>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px;">বিভাগ: ${escapeHtml(a.category)}</div>
                ${a.description ? `<p style="margin: 4px 0 0 0; font-size: 14px; color: #475569;">${escapeHtml(a.description)}</p>` : ''}
              </li>`
          )
          .join('')}</ul>`
      : `<ul>
          <li><strong>বিসিএস প্রিলিমিনারি পরীক্ষার পূর্ণাঙ্গ বুকলিস্ট ও পড়ার রুটিন</strong></li>
          <li><strong>সরকারি ব্যাংক ও আর্থিক প্রতিষ্ঠানে চাকরির প্রস্তুতির কৌশল</strong></li>
          <li><strong>প্রাথমিক সহকারী শিক্ষক নিয়োগ পরীক্ষার জন্য সেরা প্রস্তুতি গাইডলাইন</strong></li>
          <li><strong>চাকরির পরীক্ষায় নেগেটিভ মার্কিং কমানোর কার্যকর উপায়</strong></li>
        </ul>`;

  const courseItemsHtml =
    liveData.jobCourses && liveData.jobCourses.length > 0
      ? `<ul style="list-style: none; padding: 0;">${liveData.jobCourses
          .slice(0, 50)
          .map((c) => {
            const marksSummary = (c.marksDistribution || [])
              .map((m) => `${m.subject}: ${m.marks}`)
              .join(' | ');
            return `<li style="margin-bottom: 16px; padding-bottom: 14px; border-bottom: 1px solid #f1f5f9;">
              <a href="${BASE_URL}/job-exam-batch/${encodeURIComponent(c.slug)}" style="font-size: 17px; font-weight: 700; color: #047857; text-decoration: underline;">${escapeHtml(c.title)}</a>
              <div style="font-size: 13px; color: #475569; margin-top: 4px;">কোর্স ফি: ৳${escapeHtml(c.fee)} · মোট ${escapeHtml(c.totalExamsCount)}টি অনলাইন MCQ পরীক্ষা${c.targetPosts?.length ? ` · লক্ষ্য পদ: ${escapeHtml(c.targetPosts.join(', '))}` : ''}</div>
              ${marksSummary ? `<div style="font-size: 12px; color: #64748b; margin-top: 3px;">মান বন্টন: ${escapeHtml(marksSummary)}</div>` : ''}
              ${c.description ? `<p style="margin: 6px 0 0 0; font-size: 14px; color: #334155;">${escapeHtml(c.description.slice(0, 220))}</p>` : ''}
            </li>`;
          })
          .join('')}</ul>`
      : `<ul>
          <li><strong>বিসিএস প্রিলিমিনারি স্পেশাল পেইড এক্সাম ব্যাচ</strong> — ২০০ নম্বরের পূর্ণাঙ্গ সিলেবাস ও মান বন্টন অনুযায়ী মডেল টেস্ট</li>
          <li><strong>সমন্বিত সরকারি ব্যাংক সিনিয়র অফিসার ও অফিসার এক্সাম ব্যাচ</strong> — গণিত ও ইংরেজির বিস্তারিত ব্যাখ্যাসহ সমাধান</li>
          <li><strong>প্রাথমিক সহকারী শিক্ষক নিয়োগ চূড়ান্ত মডেল টেস্ট ব্যাচ</strong> — ৮০ নম্বরের বিষয়ভিত্তিক প্রস্তুতি</li>
          <li><strong>বিভিন্ন মন্ত্রণালয় ও অধিদপ্তরের ১১–২০তম গ্রেড জব এক্সাম ব্যাচ</strong> — মান বন্টন ও সিলেবাসসহ পূর্ণাঙ্গ অনুশীলন</li>
        </ul>`;

  return [
    {
      slug: 'live-exam',
      path: '/live-exam',
      title: 'লাইভ মডেল টেস্ট ও মেধা তালিকা — Medha Exam',
      description: 'বিসিএস ও নিয়োগ পরীক্ষার রিয়েল-টাইম লাইভ মডেল টেস্টে অংশ নিয়ে তাৎক্ষণিক রেজাল্ট এবং জাতীয় মেরিট পজিশন জানুন।',
      keywords: 'লাইভ পরীক্ষা, লাইভ মডেল টেস্ট, বিসিএস লাইভ এক্সাম, সরকারি চাকরি লাইভ পরীক্ষা, Medha Exam live',
      heading: 'অনলাইন লাইভ মডেল টেস্ট ও জাতীয় মেধা যাচাই',
      schemaType: 'CollectionPage',
      sectionsHtml: `
        <section>
          <h2>চলমান ও আসন্ন লাইভ পরীক্ষা</h2>
          <p>মেধা এক্সামে প্রকৃত পরীক্ষার পরিবেশে সময়সীমা অনুযায়ী রিয়েল-টাইম MCQ মডেল টেস্টে অংশ নিতে পারবেন। পরীক্ষা জমা দেওয়ার সাথে সাথেই পাবেন নির্ভুল স্কোর, নেগেটিভ মার্কিং হিসাব, বিস্তারিত ব্যাখ্যা এবং সারাদেশের পরীক্ষার্থীদের মধ্যে আপনার মেধাতালিকা অবস্থান।</p>
          ${liveExamItemsHtml}
        </section>
        <section>
          <h2>লাইভ পরীক্ষার মূল সুবিধাসমূহ</h2>
          <ul>
            <li>নির্ধারিত টাইমার ও অটো-সাবমিট নিরাপত্তা ব্যবস্থা।</li>
            <li>প্রতিটি প্রশ্নের সঠিক উত্তর ও বিস্তারিত রেফারেন্সসহ রিভিউ।</li>
            <li>ভুল উত্তরগুলো আলাদা করে প্র্যাকটিস করার সুবিধা।</li>
            <li>দৈনিক, সাপ্তাহিক ও মাসিক স্পেশাল মডেল টেস্ট।</li>
          </ul>
        </section>`,
    },
    {
      slug: 'job-exam-batch',
      path: '/job-exam-batch',
      title: 'Job Exam Batch — সরকারি চাকরির পেইড এক্সাম কোর্স | Medha Exam',
      description: 'বিসিএস, সরকারি ব্যাংক, প্রাথমিক শিক্ষক ও মন্ত্রণালয় নিয়োগ পরীক্ষার সিলেবাস ও মান বন্টন অনুযায়ী সাজানো পেইড মডেল টেস্ট ব্যাচ ও কোর্সসমূহ দেখুন Medha Exam-এ।',
      keywords: 'Job Exam Batch, সরকারি চাকরি পেইড কোর্স, বিসিএস মডেল টেস্ট ব্যাচ, জব এক্সাম ব্যাচ, মান বন্টন ও সিলেবাস, Medha Exam',
      heading: 'Job Exam Batch — সরকারি চাকরির পেইড মডেল টেস্ট ও প্রস্তুতি ব্যাচ',
      schemaType: 'CollectionPage',
      jobCourses: liveData.jobCourses || [],
      sectionsHtml: `
        <section>
          <h2>চলমান Job Exam Batch কোর্সসমূহ</h2>
          <p>মেধা এক্সাম Job Exam Batch-এ বিসিএস, সরকারি ব্যাংক, প্রাথমিক সহকারী শিক্ষক এবং বিভিন্ন মন্ত্রণালয়ের নিয়োগ পরীক্ষার সিলেবাস ও মান বন্টন অনুযায়ী সাজানো পেইড মডেল টেস্ট কোর্সগুলোতে অংশগ্রহণ করে আপনার চূড়ান্ত প্রস্তুতি যাচাই করুন।</p>
          ${courseItemsHtml}
        </section>
        <section>
          <h2>পেইড এক্সাম ব্যাচের মূল বৈশিষ্ট্য</h2>
          <ul>
            <li>প্রতিটি কোর্সে পূর্ণাঙ্গ বিষয়ভিত্তিক মান বন্টন ও সিলেবাস দেখার সুবিধা।</li>
            <li>গণিতসহ সকল বিষয়ের ব্যাখ্যায় স্পষ্ট সূত্র, ভগ্নাংশ ও শর্টকাট সমাধান।</li>
            <li>নির্ধারিত সময় ও নেগেটিভ মার্কিংসহ তাৎক্ষণিক স্কোরকার্ড এবং ব্যাচ মেধা তালিকা।</li>
          </ul>
        </section>`,
    },
    {
      slug: 'job-questionbank',
      path: '/job-questionbank',
      title: 'মন্ত্রণালয়ভিত্তিক বিগত প্রশ্ন সমাধান — Medha Exam',
      description: 'সরকারি বিভিন্ন মন্ত্রণালয় ও অধিদপ্তরের বিগত নিয়োগ পরীক্ষার প্রশ্নব্যাংক এবং ব্যাখ্যাসহ নির্ভুল সমাধান অনুশীলন করুন।',
      keywords: 'প্রশ্নব্যাংক, মন্ত্রণালয় প্রশ্ন ব্যাংক, সরকারি চাকরি প্রশ্ন সমাধান, বিগত সালের প্রশ্ন, Job Question Bank',
      heading: 'মন্ত্রণালয় ও সরকারি চাকরি পরীক্ষার বিগত প্রশ্নব্যাংক',
      schemaType: 'CollectionPage',
      sectionsHtml: `
        <section>
          <h2>বিগত বছরের প্রশ্ন ও ব্যাখ্যাসহ সমাধান</h2>
          <p>যেকোনো সরকারি চাকরি বা বিসিএস পরীক্ষায় ভালো করার অন্যতম প্রধান শর্ত হলো বিগত বছরের প্রশ্ন বিশ্লেষণ ও নিয়মিত সমাধান করা। মেধা এক্সাম প্রশ্নব্যাংকে মন্ত্রণালয়, অধিদপ্তর, পিএসসি ও ব্যাংক পরীক্ষার প্রশ্নের নির্ভুল সমাধান সাজানো রয়েছে।</p>
          ${bankItemsHtml}
        </section>
        <section>
          <h2>প্রশ্নব্যাংক ব্যবহারের উপকারিতা</h2>
          <p>প্রশ্নব্যাংক থেকে অনুশীলন করলে পরীক্ষার প্রশ্নের ধরন, পুনরাবৃত্তিমূলক টপিক এবং সময় ব্যবস্থাপনা সম্পর্কে পরিষ্কার ধারণা পাওয়া যায়। শিক্ষার্থীরা সরাসরি অনলাইন টেস্ট আকারে কিংবা স্টাডি মোডে প্রতিটি প্রশ্নের ব্যাখ্যা পড়তে পারেন।</p>
        </section>`,
    },
    {
      slug: 'all-job-result',
      path: '/all-job-result',
      title: 'সরকারি চাকরি পরীক্ষার ফলাফল — Medha Exam',
      description: 'সকল সরকারি ও ব্যাংক নিয়োগ পরীক্ষার সর্বশেষ ফলাফল রোল নম্বর দিয়ে সহজে ও দ্রুত সার্চ করে দেখুন।',
      keywords: 'চাকরি পরীক্ষার ফলাফল, সরকারি চাকরির রেজাল্ট, রোল নম্বর দিয়ে রেজাল্ট যাচাই, job exam result bangladesh',
      heading: 'সরকারি চাকরি পরীক্ষার ফলাফল ও রোল নম্বর যাচাই',
      schemaType: 'CollectionPage',
      sectionsHtml: `
        <section>
          <h2>প্রকাশিত সরকারি নিয়োগ পরীক্ষার ফলাফল</h2>
          <p>মেধা এক্সাম রেজাল্ট পোর্টালে সরকারি মন্ত্রণালয়, অধিদপ্তর, স্বায়ত্তশাসিত প্রতিষ্ঠান, বিসিএস, প্রাথমিক শিক্ষক নিয়োগ ও ব্যাংকের প্রকাশিত ফলাফল নিয়মিত যুক্ত করা হয়। দীর্ঘ PDF ফাইলে রোল খুঁজতে সময় নষ্ট না করে সরাসরি আপনার রোল নম্বর লিখে সার্চ করুন।</p>
          ${resultItemsHtml}
        </section>
        <section>
          <h2>কীভাবে রোল নম্বর দিয়ে রেজাল্ট চেক করবেন?</h2>
          <ol>
            <li>তালিকা থেকে আপনার কাঙ্ক্ষিত নিয়োগ পরীক্ষার নাম নির্বাচন করুন।</li>
            <li>সার্চ বক্সে ইংরেজি বা বাংলা সংখ্যায় আপনার প্রবেশপত্রের রোল নম্বর লিখুন।</li>
            <li>'ফলাফল দেখুন' বাটনে ক্লিক করে মুহূর্তেই উত্তীর্ণ হয়েছেন কিনা নিশ্চিত হন।</li>
          </ol>
        </section>`,
    },
    {
      slug: 'study-materials',
      path: '/study-materials',
      title: 'বিসিএস লেকচার শিট ও স্টাডি ম্যাটেরিয়ালস — Medha Exam',
      description: 'বিসিএস ও সরকারি চাকরির প্রস্তুতিমূলক বিষয়ভিত্তিক লেকচার শিট, হ্যান্ডনোট এবং পিডিএফ সহজে ডাউনলোড করুন।',
      keywords: 'স্টাডি ম্যাটেরিয়ালস, বিসিএস লেকচার শিট, চাকরি প্রস্তুতি পিডিএফ, ব্যাংক প্রস্তুতি নোট',
      heading: 'বিসিএস ও সরকারি চাকরি প্রস্তুতি স্টাডি ম্যাটেরিয়ালস ও PDF',
      schemaType: 'CollectionPage',
      sectionsHtml: `
        <section>
          <h2>বিষয়ভিত্তিক লেকচার শিট ও হ্যান্ডনোট সংগ্রহ</h2>
          <p>বাংলা সাহিত্য ও ব্যাকরণ, ইংরেজি গ্রামার ও লিটারেচার, গণিত, মানসিক দক্ষতা, বাংলাদেশ ও আন্তর্জাতিক বিষয়াবলী এবং সাধারণ বিজ্ঞানসহ সকল গুরুত্বপূর্ণ বিষয়ের সুবিন্যস্ত লেকচার শিট ও প্রিন্টেবল পিডিএফ রিসোর্স এখানে সংরক্ষিত রয়েছে।</p>
          ${materialItemsHtml}
        </section>
        <section>
          <h2>সেরা প্রস্তুতির জন্য বিষয়ভিত্তিক নির্দেশনা</h2>
          <p>প্রতিটি লেকচার শিট হালনাগাদ তথ্য ও সিলেবাস অনুযায়ী সাজানো, যাতে প্রিলিমিনারি এবং লিখিত উভয় পর্যায়ের পরীক্ষার্থীরা দ্রুত রিভিশন দিতে পারেন।</p>
        </section>`,
    },
    {
      slug: 'articles',
      path: '/articles',
      title: 'আর্টিকেল ও গাইডলাইন — বিসিএস ও সরকারি চাকরির প্রস্তুতি | Medha Exam',
      description: 'বিসিএস, ব্যাংক ও সরকারি চাকরি পরীক্ষার সফল প্রস্তুতি, বিষয়ভিত্তিক শর্টকাট, পড়ার রুটিন ও ক্যারিয়ার গাইডলাইন বিষয়ক দরকারি আর্টিকেল পড়ুন।',
      keywords: 'আর্টিকেল, বিসিএস প্রস্তুতি টিপস, সরকারি চাকরি গাইডলাইন, বিসিএস বুক লিস্ট, পড়ার নিয়মাবলী',
      heading: 'চাকরি প্রস্তুতি ও ক্যারিয়ার গাইডলাইন আর্টিকেল',
      schemaType: 'CollectionPage',
      articles: liveData.articles || [],
      sectionsHtml: `
        <section>
          <h2>সর্বশেষ প্রকাশিত আর্টিকেল ও প্রস্তুতি টিপস</h2>
          <p>মেধা এক্সামের আর্টিকেল বিভাগে অভিজ্ঞ বিসিএস ক্যাডার ও বিষয়ভিত্তিক প্রশিক্ষকদের পরামর্শ, বুকলিস্ট, সাম্প্রতিক সাধারণ জ্ঞান বিশ্লেষণ এবং স্মার্ট স্টাডি প্ল্যান নিয়মিত প্রকাশিত হয়।</p>
          ${articleItemsHtml}
        </section>`,
    },
    {
      slug: 'age-calculator',
      path: '/age-calculator',
      title: 'চাকরির বয়স ক্যালকুলেটর ও হিসাব — Medha Exam',
      description: 'সরকারি চাকরির নিয়োগ সার্কুলার অনুযায়ী আপনার বয়স কত বছর, মাস ও দিন তা নিমেষেই নির্ভুলভাবে গণনা করুন।',
      keywords: 'চাকরির বয়স ক্যালকুলেটর, সরকারি চাকরির বয়স গণনা, BCS age calculator, job age calculator bangladesh',
      heading: 'সরকারি চাকরির বিজ্ঞপ্তি অনুযায়ী অনলাইন বয়স ক্যালকুলেটর',
      schemaType: 'WebApplication',
      sectionsHtml: `
        <section>
          <h2>সঠিক চাকরির বয়স হিসাব করার নিয়ম</h2>
          <p>বাংলাদেশের সকল সরকারি, আধা-সরকারি ও ব্যাংক নিয়োগ বিজ্ঞপ্তিতে আবেদনকারীর বয়স নির্ণয়ের জন্য একটি নির্দিষ্ট রেফারেন্স তারিখ উল্লেখ থাকে। মেধা এক্সামের চাকরির বয়স ক্যালকুলেটর ব্যবহার করে জন্মতারিখ ও সার্কুলারের নির্ধারিত তারিখ ইনপুট দিয়ে কয়েক সেকেন্ডেই আপনার বয়স (বছর, মাস ও দিন) হিসাব করতে পারবেন।</p>
          <ul>
            <li>সাধারণ প্রার্থী (বয়সসীমা ৩০ বা ৩২ বছর) ও কোটাধারী প্রার্থীদের যোগ্যতা যাচাই।</li>
            <li>লিপ ইয়ার (অধিবর্ষ) ও প্রতি মাসের সঠিক দিন সংখ্যা অনুযায়ী শতভাগ নির্ভুল গণনা।</li>
            <li>বিজ্ঞপ্তিতে উল্লিখিত আসন্ন আবেদন শুরুর ও শেষের তারিখের তুলনা।</li>
          </ul>
        </section>`,
    },
    {
      slug: 'faq',
      path: '/faq',
      title: 'সাধারণ জিজ্ঞাসা ও FAQ — Medha Exam',
      description: 'মেধা এক্সামে লাইভ পরীক্ষা দেওয়া, রেজাল্ট যাচাই ও একাউন্ট ব্যবহার সম্পর্কিত প্রয়োজনীয় তথ্যাবলী জানুন।',
      keywords: 'মেধা এক্সাম এফএকিউ, Medha Exam FAQ, পরীক্ষা নিয়মাবলী, রেজাল্ট দেখার নিয়ম, হেল্প সেন্টার',
      heading: 'সাধারণ জিজ্ঞাসা ও মেধা এক্সাম ব্যবহার নির্দেশিকা (FAQ)',
      schemaType: 'FAQPage',
      sectionsHtml: `
        <section>
          <h2>মেধা এক্সামে কীভাবে লাইভ মডেল টেস্ট বা পরীক্ষা দেব?</h2>
          <p>মেধা এক্সাম পোর্টালে লগইন করে 'লাইভ এক্সাম' সেকশনে যান। সেখানে নির্ধারিত সময়ে শুরু হওয়া পরীক্ষায় ক্লিক করে সময়সীমার মধ্যে পরীক্ষা সম্পন্ন করে সাবমিট করুন। ফ্রি ও প্রিমিয়াম উভয় ব্যাচের পরীক্ষার্থীরাই সহজেই অংশ নিতে পারেন।</p>
        </section>
        <section>
          <h2>পরীক্ষার রেজাল্ট ও মেধা তালিকা কখন দেখতে পারব?</h2>
          <p>পরীক্ষা সাবমিট করার সাথে সাথেই তাৎক্ষণিক স্কোর, সঠিক-ভুল উত্তর এবং বিস্তারিত ব্যাখ্যা দেখতে পাবেন। পরীক্ষার সময় শেষ হলে পূর্ণাঙ্গ জাতীয় মেধা তালিকা (Merit List) প্রকাশিত হয়।</p>
        </section>
        <section>
          <h2>মেধা এক্সামে কোন কোন চাকরির পরীক্ষার প্রস্তুতি নেওয়া যায়?</h2>
          <p>বিসিএস প্রিলিমিনারি (BCS), সমন্বিত সরকারি ব্যাংক নিয়োগ, প্রাথমিক সহকারী শিক্ষক নিয়োগ, NTRCA শিক্ষক নিবন্ধন এবং বিভিন্ন মন্ত্রণালয় ও অধিদপ্তরের ১১-২০তম গ্রেডের চাকরির প্রস্তুতি নেওয়া যায়।</p>
        </section>
        <section>
          <h2>অ্যাকাউন্টে সমস্যা বা পেমেন্ট সংক্রান্ত সহায়তা কোথায় পাব?</h2>
          <p>যেকোনো কারিগরি সহায়তা, প্রোফাইল আপডেট বা পেমেন্ট ভেরিফিকেশনের জন্য আমাদের <a href="${BASE_URL}/contact-us">যোগাযোগ পেজ</a>-এ দেওয়া ইমেইল বা হেল্পলাইনে যোগাযোগ করতে পারেন।</p>
        </section>`,
    },
    {
      slug: 'about-us',
      path: '/about-us',
      title: 'আমাদের সম্পর্কে (About Us) — Medha Exam',
      description: 'মেধা এক্সাম প্ল্যাটফর্মের লক্ষ্য, উদ্দেশ্য এবং বিসিএস ও সরকারি চাকরি প্রার্থীদের প্রস্তুতি সহায়িকা সম্পর্কে জানুন।',
      keywords: 'About Us, আমাদের সম্পর্কে, মেধা এক্সাম পরিচিতি, Medha Exam Bangladesh',
      heading: 'আমাদের সম্পর্কে — মেধা এক্সাম (Medha Exam)',
      schemaType: 'AboutPage',
      sectionsHtml: `
        <section>
          <h2>আমাদের লক্ষ্য ও উদ্দেশ্য</h2>
          <p>মেধা এক্সাম (Medha Exam) বাংলাদেশের সরকারি চাকরি ও প্রতিযোগিতামূলক পরীক্ষার প্রার্থীদের জন্য একটি নির্ভরযোগ্য অনলাইন মূল্যায়ন ও প্রস্তুতি প্ল্যাটফর্ম। দেশের প্রত্যন্ত অঞ্চলের শিক্ষার্থীরাও যেন ঘরে বসে মানসম্মত মডেল টেস্ট, বিগত প্রশ্ন সমাধান এবং আধুনিক পারফরম্যান্স বিশ্লেষণের মাধ্যমে নিজেদের যোগ্য করে গড়ে তুলতে পারেন—এই লক্ষ্য নিয়েই আমাদের যাত্রা।</p>
        </section>
        <section>
          <h2>আমরা যা প্রদান করি</h2>
          <ul>
            <li>সিলেবাসভিত্তিক নিয়মিত লাইভ ও আর্কাইভ মডেল টেস্ট।</li>
            <li>মন্ত্রণালয় ও পিএসসি বিগত পরীক্ষার ব্যাখ্যাসহ প্রশ্নব্যাংক।</li>
            <li>ব্যাখ্যাসহ উত্তর রিভিউ এবং ব্যক্তিগত ভুল প্রশ্নের সংগ্রহশালা।</li>
            <li>দ্রুত রোল নম্বর সার্চ ভিত্তিক সরকারি চাকরির ফলাফল ও বয়স ক্যালকুলেটর।</li>
          </ul>
        </section>`,
    },
    {
      slug: 'contact-us',
      path: '/contact-us',
      title: 'যোগাযোগ (Contact Us) — Medha Exam',
      description: 'মেধা এক্সামের সাথে যোগাযোগ, হেল্পলাইন নম্বর, ইমেইল এবং অফিসিয়াল সোশ্যাল মিডিয়া সাপোর্ট চ্যানেল।',
      keywords: 'Contact Us, যোগাযোগ, হেল্পলাইন, কাস্টমার সাপোর্ট, Medha Exam support',
      heading: 'যোগাযোগ করুন — মেধা এক্সাম সাপোর্ট ও হেল্পডেস্ক',
      schemaType: 'ContactPage',
      sectionsHtml: `
        <section>
          <h2>গ্রাহক সেবা ও কারিগরি সহায়তা</h2>
          <p>মেধা এক্সাম প্ল্যাটফর্মের পরীক্ষা, প্রশ্ন সংক্রান্ত মতামত, স্টাডি ম্যাটেরিয়ালস, অ্যাকাউন্ট পুনরুদ্ধার কিংবা প্রাতিষ্ঠানিক যেকোনো তথ্যের জন্য আমাদের সাপোর্ট টিমের সাথে যোগাযোগ করতে পারেন।</p>
          <ul>
            <li><strong>অফিসিয়াল ওয়েবসাইট:</strong> https://medhaexam.site</li>
            <li><strong>সাপোর্ট সেকশন:</strong> প্রশ্ন ও উত্তর জানতে দেখুন <a href="${BASE_URL}/faq">সাধারণ জিজ্ঞাসা (FAQ)</a>।</li>
            <li><strong>গোপনীয়তা ও নীতিমালা:</strong> <a href="${BASE_URL}/privacy-policy">গোপনীয়তা নীতিমালা</a> এবং <a href="${BASE_URL}/terms-and-conditions">ব্যবহারের শর্তাবলী</a>।</li>
          </ul>
        </section>`,
    },
    {
      slug: 'terms-and-conditions',
      path: '/terms-and-conditions',
      title: 'ব্যবহারের শর্তাবলী ও নিয়ম — Medha Exam',
      description: 'মেধা এক্সাম প্ল্যাটফর্মের ব্যবহারবিধি, পরীক্ষার নীতিমালা এবং সেবাসমূহ গ্রহণের আইনি শর্তাবলী বিস্তারিত জানুন।',
      keywords: 'Terms and conditions, ব্যবহারের শর্তাবলী, মেধা এক্সাম নিয়মাবলী',
      heading: 'মেধা এক্সাম ব্যবহারের নিয়মাবলী ও শর্তাবলী',
      schemaType: 'WebPage',
      sectionsHtml: `
        <section>
          <h2>প্ল্যাটফর্ম ব্যবহারের সাধারণ শর্তাবলী</h2>
          <p>মেধা এক্সাম ওয়েবসাইট ও অনলাইন পরীক্ষাসেবা ব্যবহারের মাধ্যমে আপনি প্ল্যাটফর্মের নির্ধারিত নীতিমালা মেনে চলতে সম্মত হন। এই প্ল্যাটফর্মে প্রদত্ত সকল প্রশ্ন, ব্যাখ্যা, লেকচার শিট ও আর্টিকেল শুধুমাত্র শিক্ষার্থীদের ব্যক্তিগত পড়াশোনা ও পরীক্ষার প্রস্তুতির জন্য সংরক্ষিত।</p>
        </section>
        <section>
          <h2>পরীক্ষার শৃঙ্খলা ও অ্যাকাউন্ট নীতিমালা</h2>
          <ul>
            <li>অ্যাকাউন্টের লগইন তথ্য নিরাপদ রাখা ব্যবহারকারীর ব্যক্তিগত দায়িত্ব।</li>
            <li>মেধা এক্সামের প্রশ্নব্যাংক বা স্টাডি ম্যাটেরিয়ালস অনুমতি ছাড়া বাণিজ্যিকভাবে পুনঃপ্রকাশ বা বিতরণ নিষিদ্ধ।</li>
            <li>লাইভ পরীক্ষায় কোনো অসদুপায় বা স্বয়ংক্রিয় বট ব্যবহার করলে সংশ্লিষ্ট অ্যাকাউন্ট স্থগিত করা হতে পারে।</li>
          </ul>
        </section>`,
    },
    {
      slug: 'privacy-policy',
      path: '/privacy-policy',
      title: 'গোপনীয়তা নীতিমালা ও সুরক্ষা — Medha Exam',
      description: 'মেধা এক্সামে শিক্ষার্থীদের ব্যক্তিগত তথ্য ও অ্যাকাউন্টের তথ্যের গোপনীয়তা এবং সুরক্ষা নীতিমালা জানুন।',
      keywords: 'Privacy policy, গোপনীয়তা নীতিমালা, মেধা এক্সাম ডেটা পলিসি',
      heading: 'মেধা এক্সাম গোপনীয়তা নীতিমালা ও ব্যবহারকারী তথ্য সুরক্ষা',
      schemaType: 'WebPage',
      sectionsHtml: `
        <section>
          <h2>ব্যক্তিগত তথ্য সংগ্রহ ও ব্যবহারের উদ্দেশ্য</h2>
          <p>মেধা এক্সাম ব্যবহারকারীদের তথ্যের পূর্ণ গোপনীয়তা রক্ষায় প্রতিশ্রুতিবদ্ধ। অ্যাকাউন্ট তৈরি ও মডেল টেস্টের ফলাফল সংরক্ষণের জন্য আপনার নাম, ইমেইল, মোবাইল নম্বর ও শিক্ষাপ্রতিষ্ঠান সম্পর্কিত মৌলিক তথ্য নিরাপদে সংরক্ষণ করা হয়।</p>
        </section>
        <section>
          <h2>ডেটা নিরাপত্তা ও আপনার অধিকার</h2>
          <ul>
            <li>আমরা কখনোই ব্যবহারকারীদের ব্যক্তিগত তথ্য তৃতীয় পক্ষের কাছে বিক্রি বা অননুমোদিত বিজ্ঞাপনে ব্যবহার করি না।</li>
            <li>সকল ডেটা এনক্রিপ্টেড ফায়ারবেস (Firebase) এবং HTTPS নিরাপত্তার মাধ্যমে পরিচালিত হয়।</li>
            <li>ব্যবহারকারীরা যেকোনো সময় প্রোফাইল তথ্য হালনাগাদ অথবা অ্যাকাউন্ট মুছে ফেলার অনুরোধ করতে পারবেন।</li>
          </ul>
        </section>`,
    },
  ];
}

function buildJsonLd(page) {
  const canonicalUrl = `${BASE_URL}${page.path}`;
  if (page.schemaType === 'FAQPage') {
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      'name': page.title,
      'url': canonicalUrl,
      'inLanguage': 'bn',
      'mainEntity': [
        {
          '@type': 'Question',
          'name': 'মেধা এক্সামে কীভাবে লাইভ মডেল টেস্ট বা পরীক্ষা দেব?',
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': 'মেধা এক্সাম পোর্টালে লগইন করে লাইভ এক্সাম সেকশনে যান। সেখানে নির্ধারিত সময়ে শুরু হওয়া পরীক্ষায় ক্লিক করে সময়সীমার মধ্যে পরীক্ষা সম্পন্ন করে সাবমিট করুন।',
          },
        },
        {
          '@type': 'Question',
          'name': 'পরীক্ষার রেজাল্ট ও মেধা তালিকা কখন দেখতে পারব?',
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': 'পরীক্ষা সাবমিট করার সাথে সাথেই তাৎক্ষণিক স্কোর ও ব্যাখ্যা দেখতে পাবেন এবং সময় শেষে জাতীয় মেধা তালিকা প্রকাশিত হয়।',
          },
        },
        {
          '@type': 'Question',
          'name': 'মেধা এক্সামে কোন কোন চাকরির পরীক্ষার প্রস্তুতি নেওয়া যায়?',
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': 'বিসিএস, সরকারি ব্যাংক, প্রাথমিক শিক্ষক নিয়োগ, NTRCA নিবন্ধন এবং বিভিন্ন মন্ত্রণালয়ের পরীক্ষার প্রস্তুতি নেওয়া যায়।',
          },
        },
      ],
    };
  }

  const baseBreadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      {
        '@type': 'ListItem',
        'position': 1,
        'name': 'হোম',
        'item': `${BASE_URL}/`,
      },
      {
        '@type': 'ListItem',
        'position': 2,
        'name': page.heading || page.title,
        'item': canonicalUrl,
      },
    ],
  };

  if (page.slug === 'job-exam-batch' && Array.isArray(page.jobCourses) && page.jobCourses.length > 0) {
    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      'name': page.title,
      'description': page.description,
      'url': canonicalUrl,
      'inLanguage': 'bn',
      'isPartOf': {
        '@type': 'WebSite',
        'name': 'Medha Exam',
        'url': `${BASE_URL}/`,
      },
      'mainEntity': {
        '@type': 'ItemList',
        'numberOfItems': page.jobCourses.length,
        'itemListElement': page.jobCourses.slice(0, 50).map((c, idx) => {
          const courseUrl = `${BASE_URL}/job-exam-batch/${encodeURIComponent(c.slug)}`;
          return {
            '@type': 'ListItem',
            'position': idx + 1,
            'item': {
              '@type': 'Course',
              'name': c.title,
              'url': courseUrl,
              'description': c.description || c.title,
              ...(c.bannerUrl ? { image: c.bannerUrl } : {}),
              'provider': {
                '@type': 'EducationalOrganization',
                'name': 'Medha Exam',
                'url': `${BASE_URL}/`,
              },
              'offers': {
                '@type': 'Offer',
                'price': String(c.fee || 0),
                'priceCurrency': 'BDT',
                'availability': 'https://schema.org/InStock',
                'url': courseUrl,
              },
            },
          };
        }),
      },
      'breadcrumb': baseBreadcrumb,
    };
  }

  if (page.slug === 'articles' && Array.isArray(page.articles) && page.articles.length > 0) {
    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      'name': page.title,
      'description': page.description,
      'url': canonicalUrl,
      'inLanguage': 'bn',
      'isPartOf': {
        '@type': 'WebSite',
        'name': 'Medha Exam',
        'url': `${BASE_URL}/`,
      },
      'mainEntity': {
        '@type': 'ItemList',
        'numberOfItems': page.articles.length,
        'itemListElement': page.articles.slice(0, 40).map((a, idx) => ({
          '@type': 'ListItem',
          'position': idx + 1,
          'item': {
            '@type': 'BlogPosting',
            'headline': a.title,
            'url': `${BASE_URL}/article/${encodeURIComponent(a.slug)}`,
            'inLanguage': 'bn',
          },
        })),
      },
      'breadcrumb': baseBreadcrumb,
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': page.schemaType || 'WebPage',
    'name': page.title,
    'description': page.description,
    'url': canonicalUrl,
    'inLanguage': 'bn',
    'isPartOf': {
      '@type': 'WebSite',
      'name': 'Medha Exam',
      'url': `${BASE_URL}/`,
    },
    'breadcrumb': baseBreadcrumb,
  };
}

function generateHtmlForPage(page) {
  let html = template;
  const canonicalUrl = `${BASE_URL}${page.path}`;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`);

  html = html.replace(
    /<meta\s+name=["']description["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(page.description)}" />`
  );

  if (page.keywords && /<meta\s+name=["']keywords["']/i.test(html)) {
    html = html.replace(
      /<meta\s+name=["']keywords["']\s+content=["'][^"']*["']\s*\/?>/i,
      `<meta name="keywords" content="${escapeHtml(page.keywords)}" />`
    );
  }

  html = html.replace(
    /<link\s+rel=["']canonical["']\s+href=["'][^"']*["']\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
  );

  html = html.replace(
    /<meta\s+property=["']og:title["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(page.title)}" />`
  );
  html = html.replace(
    /<meta\s+property=["']og:description["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(page.description)}" />`
  );
  html = html.replace(
    /<meta\s+property=["']og:url["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
  );

  html = html.replace(
    /<meta\s+name=["']twitter:title["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`
  );
  html = html.replace(
    /<meta\s+name=["']twitter:description["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`
  );

  // Replace homepage JSON-LD cleanly with page-specific JSON-LD
  const pageSchema = buildJsonLd(page);
  const schemaScript = `<script type="application/ld+json">\n    ${JSON.stringify(pageSchema, null, 2)}\n    </script>`;
  if (/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i, schemaScript);
  } else {
    html = html.replace('</head>', `    ${schemaScript}\n  </head>`);
  }

  const crawlerHtml = `
      <main id="seo-crawler-content" style="max-width: 960px; margin: 0 auto; padding: 32px 20px; font-family: 'Noto Sans Bengali', system-ui, sans-serif; color: #1e293b; line-height: 1.75;">
        <article>
          <header style="border-bottom: 1px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 22px;">
            <h1 style="font-size: 28px; font-weight: 800; color: #047857; margin: 0 0 10px 0;">${escapeHtml(page.heading || page.title)}</h1>
            <p style="font-size: 16px; color: #334155; margin: 0;">${escapeHtml(page.description)}</p>
          </header>
          <div style="font-size: 15px; color: #334155;">
            ${page.sectionsHtml}
          </div>
          <nav aria-label="প্রধান নেভিগেশন লিংকসমূহ" style="margin-top: 32px; padding-top: 18px; border-top: 1px solid #e2e8f0;">
            <p style="font-size: 13px; font-weight: bold; color: #64748b; margin-bottom: 10px;">মেধা এক্সাম গুরুত্বপূর্ণ লিঙ্কসমূহ:</p>
            <ul style="display: flex; flex-wrap: wrap; gap: 12px; list-style: none; padding: 0; margin: 0; font-size: 13px;">
              <li><a href="https://medhaexam.site/" style="color: #059669; text-decoration: underline;">হোম পেজ</a></li>
              <li><a href="https://medhaexam.site/live-exam" style="color: #059669; text-decoration: underline;">লাইভ এক্সাম</a></li>
              <li><a href="https://medhaexam.site/job-exam-batch" style="color: #059669; text-decoration: underline;">Job Exam Batch</a></li>
              <li><a href="https://medhaexam.site/job-questionbank" style="color: #059669; text-decoration: underline;">প্রশ্নব্যাংক</a></li>
              <li><a href="https://medhaexam.site/all-job-result" style="color: #059669; text-decoration: underline;">চাকরি পরীক্ষার ফলাফল</a></li>
              <li><a href="https://medhaexam.site/study-materials" style="color: #059669; text-decoration: underline;">স্টাডি ম্যাটেরিয়ালস</a></li>
              <li><a href="https://medhaexam.site/articles" style="color: #059669; text-decoration: underline;">আর্টিকেল</a></li>
              <li><a href="https://medhaexam.site/age-calculator" style="color: #059669; text-decoration: underline;">বয়স ক্যালকুলেটর</a></li>
              <li><a href="https://medhaexam.site/faq" style="color: #059669; text-decoration: underline;">এফএকিউ</a></li>
              <li><a href="https://medhaexam.site/about-us" style="color: #059669; text-decoration: underline;">আমাদের সম্পর্কে</a></li>
              <li><a href="https://medhaexam.site/contact-us" style="color: #059669; text-decoration: underline;">যোগাযোগ</a></li>
              <li><a href="https://medhaexam.site/terms-and-conditions" style="color: #059669; text-decoration: underline;">ব্যবহারের শর্তাবলী</a></li>
              <li><a href="https://medhaexam.site/privacy-policy" style="color: #059669; text-decoration: underline;">গোপনীয়তা নীতিমালা</a></li>
            </ul>
          </nav>
        </article>
      </main>`;

  html = html.replace(
    /<main id="seo-crawler-content"[^>]*>[\s\S]*?<\/main>/i,
    crawlerHtml
  );

  return html;
}

function generateSitemapXml(pages, articles, jobCourses = []) {
  const today = new Date().toISOString().slice(0, 10);
  const staticUrls = [
    { loc: `${BASE_URL}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    ...pages.map((p) => ({
      loc: `${BASE_URL}${p.path}`,
      lastmod: today,
      changefreq:
        p.path === '/terms-and-conditions' ||
        p.path === '/privacy-policy' ||
        p.path === '/about-us' ||
        p.path === '/contact-us' ||
        p.path === '/faq' ||
        p.path === '/age-calculator'
          ? 'monthly'
          : 'daily',
      priority:
        p.path === '/live-exam' ||
        p.path === '/job-exam-batch' ||
        p.path === '/job-questionbank' ||
        p.path === '/all-job-result' ||
        p.path === '/articles'
          ? '0.9'
          : p.path === '/study-materials' || p.path === '/age-calculator'
          ? '0.8'
          : p.path === '/faq'
          ? '0.7'
          : '0.6',
    })),
  ];

  const courseUrls = (jobCourses || []).map((c) => ({
    loc: `${BASE_URL}/job-exam-batch/${encodeURIComponent(c.slug)}`,
    lastmod: c.lastmod || today,
    changefreq: 'daily',
    priority: '0.85',
    imageUrl: c.bannerUrl && /^https:\/\//i.test(c.bannerUrl) ? c.bannerUrl : '',
    imageTitle: c.title,
  }));

  const articleUrls = (articles || []).map((a) => ({
    loc: `${BASE_URL}/article/${encodeURIComponent(a.slug)}`,
    lastmod: a.lastmod || today,
    changefreq: 'weekly',
    priority: '0.8',
  }));

  const allUrls = [...staticUrls, ...courseUrls, ...articleUrls];
  const entries = allUrls
    .map((u) => {
      const imageXml = u.imageUrl
        ? `\n    <image:image>\n      <image:loc>${escapeXml(u.imageUrl)}</image:loc>${
            u.imageTitle ? `\n      <image:title>${escapeXml(u.imageTitle)}</image:title>` : ''
          }\n    </image:image>`
        : '';
      return `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <changefreq>${escapeXml(u.changefreq)}</changefreq>
    <priority>${escapeXml(u.priority)}</priority>${imageXml}
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries}
</urlset>
`;
}

function generateLlmsFullTxt(liveData) {
  const publicLlmsPath = path.resolve(process.cwd(), 'public', 'llms.txt');
  const baseLlms = fs.existsSync(publicLlmsPath)
    ? fs.readFileSync(publicLlmsPath, 'utf-8').trim()
    : '# Medha Exam (মেধা এক্সাম)\n> https://medhaexam.site/';

  const coursesSection =
    liveData.jobCourses && liveData.jobCourses.length > 0
      ? liveData.jobCourses
          .map((c) => {
            const url = `${BASE_URL}/job-exam-batch/${encodeURIComponent(c.slug)}`;
            const marks = (c.marksDistribution || [])
              .map((m) => `${m.subject} (${m.marks})${m.syllabusTopics ? `: ${m.syllabusTopics}` : ''}`)
              .join('; ');
            return [
              `### ${c.title}`,
              `- **URL**: ${url}`,
              `- **Course Fee**: ৳${c.fee} BDT`,
              `- **Total MCQ Exams**: ${c.totalExamsCount}`,
              ...(c.targetPosts?.length ? [`- **Target Posts**: ${c.targetPosts.join(', ')}`] : []),
              ...(marks ? [`- **Marks Distribution & Syllabus**: ${marks}`] : []),
              ...(c.description ? [`- **Summary**: ${c.description.slice(0, 300)}`] : []),
            ].join('\n');
          })
          .join('\n\n')
      : `- Browse active paid model test batches at ${BASE_URL}/job-exam-batch`;

  const articlesSection =
    liveData.articles && liveData.articles.length > 0
      ? liveData.articles
          .slice(0, 50)
          .map(
            (a) =>
              `- [${a.title}](${BASE_URL}/article/${encodeURIComponent(a.slug)}) — ${a.category}${
                a.description ? `: ${a.description}` : ''
              }`
          )
          .join('\n')
      : `- Read verified BCS & job preparation guides at ${BASE_URL}/articles`;

  return `${baseLlms}

---

## Live Published Job Exam Batch Courses
${coursesSection}

## Published Preparation Articles & Guidelines
${articlesSection}
`;
}

async function run() {
  const liveData = await fetchPublicSeoData();
  const pages = buildPageDefinitions(liveData);

  // Remove any legacy root-level route folders so Netlify never serves 301 directory redirects
  for (const page of pages) {
    const legacyDir = path.join(distDir, page.slug);
    if (fs.existsSync(legacyDir) && fs.statSync(legacyDir).isDirectory()) {
      fs.rmSync(legacyDir, { recursive: true, force: true });
    }
  }

  if (!fs.existsSync(seoOutDir)) {
    fs.mkdirSync(seoOutDir, { recursive: true });
  }

  for (const page of pages) {
    const destHtmlPath = path.join(seoOutDir, `${page.slug}.html`);
    const customizedHtml = generateHtmlForPage(page);
    fs.writeFileSync(destHtmlPath, customizedHtml, 'utf-8');
    console.log(`✅ Generated SEO page: _seo/${page.slug}.html -> canonical ${BASE_URL}${page.path}`);
  }

  const sitemapXml = generateSitemapXml(pages, liveData.articles, liveData.jobCourses);
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf-8');
  console.log(
    `✅ Generated dist/sitemap.xml (${1 + pages.length} static routes + ${liveData.jobCourses.length} job courses + ${liveData.articles.length} articles)`
  );

  const llmsFullTxt = generateLlmsFullTxt(liveData);
  fs.writeFileSync(path.join(distDir, 'llms-full.txt'), llmsFullTxt, 'utf-8');
  console.log('✅ Generated dist/llms-full.txt for AI search engines');

  console.log('🎉 All SEO static pages, sitemap & AI search index generated cleanly with zero directory redirect loops!');
}

run().catch((err) => {
  console.error('❌ Error in generate-seo-pages:', err);
  process.exit(1);
});
