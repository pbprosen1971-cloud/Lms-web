import fs from "fs";
import path from "path";

interface HandlerResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

interface JobCourseMeta {
  id: string;
  title: string;
  slug: string;
  fee: number;
  bannerUrl: string;
  description: string;
  totalExamsCount: number;
  targetPosts: string[];
  marksDistribution: Array<{ subject: string; marks: string; syllabusTopics?: string }>;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const BASE_SITE_URL = "https://medhaexam.site";
const DEFAULT_OG_IMAGE = `${BASE_SITE_URL}/og-image.png`;

function getFirebasePublicConfig() {
  let fileCfg: any = {};
  const candidates = [
    path.resolve(process.cwd(), "firebase-applet-config.json"),
    "/var/task/firebase-applet-config.json",
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        fileCfg = JSON.parse(fs.readFileSync(p, "utf-8"));
        break;
      }
    } catch {
      // continue
    }
  }
  return {
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || fileCfg.projectId || "medha-exam",
    apiKey: process.env.VITE_FIREBASE_API_KEY || fileCfg.apiKey || "AIzaSyA605aHyfXbYo2j667FyNte__41yrAPSgw",
    databaseId: process.env.VITE_FIREBASE_DATABASE_ID || fileCfg.firestoreDatabaseId || "(default)",
  };
}

function readNumField(field: any, fallback = 0): number {
  if (!field) return fallback;
  if (field.integerValue !== undefined) return Number(field.integerValue) || fallback;
  if (field.doubleValue !== undefined) return Number(field.doubleValue) || fallback;
  if (field.stringValue !== undefined) return Number(field.stringValue) || fallback;
  return fallback;
}

function readStringArrayField(field: any): string[] {
  const vals = field?.arrayValue?.values;
  if (!Array.isArray(vals)) return [];
  return vals.map((v: any) => String(v?.stringValue || "").trim()).filter(Boolean);
}

function decodeFirestoreCourseDoc(doc: any, fallbackSlug: string): JobCourseMeta | null {
  if (!doc || !doc.fields) return null;
  const f = doc.fields;
  const status = f.status?.stringValue || "draft";
  if (status !== "published") return null;

  const docNameParts = (doc.name || "").split("/");
  const docId = docNameParts[docNameParts.length - 1] || fallbackSlug;

  return {
    id: docId,
    title: f.title?.stringValue || "Job Exam Batch — Medha Exam",
    slug: f.slug?.stringValue || docId,
    fee: readNumField(f.fee, 0),
    bannerUrl: f.bannerUrl?.stringValue || "",
    description: f.description?.stringValue || "",
    totalExamsCount: readNumField(f.totalExamsCount, 0),
    targetPosts: readStringArrayField(f.targetPosts),
    marksDistribution: Array.isArray(f.marksDistribution?.arrayValue?.values)
      ? f.marksDistribution.arrayValue.values
          .map((v: any) => {
            const mf = v?.mapValue?.fields || {};
            return {
              subject: String(mf.subject?.stringValue || "").trim(),
              marks: String(mf.marks?.stringValue ?? mf.marks?.integerValue ?? mf.marks?.doubleValue ?? "").trim(),
              syllabusTopics: String(mf.syllabusTopics?.stringValue || "").trim(),
            };
          })
          .filter((m: { subject: string }) => Boolean(m.subject))
      : [],
    status,
    createdAt: f.createdAt?.stringValue || "",
    updatedAt: f.updatedAt?.stringValue || f.createdAt?.stringValue || "",
  };
}

async function fetchPublishedJobCourse(rawSlug: string): Promise<JobCourseMeta | null> {
  let cleanSlug = rawSlug;
  try {
    cleanSlug = decodeURIComponent(rawSlug);
  } catch {
    // keep rawSlug
  }
  cleanSlug = cleanSlug.trim().replace(/\/+$/, "");
  if (!cleanSlug) return null;

  const { projectId, apiKey, databaseId } = getFirebasePublicConfig();
  if (!projectId) return null;

  const keyQuery = apiKey ? `?key=${encodeURIComponent(apiKey)}` : "";
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;

  // 1. Direct lookup by document ID (satisfies Firestore allow get rule when status == 'published')
  try {
    const docRes = await fetch(
      `${baseDocUrl}/jobExamCourses/${encodeURIComponent(cleanSlug)}${keyQuery}`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (docRes.ok) {
      const docJson = await docRes.json();
      const decoded = decodeFirestoreCourseDoc(docJson, cleanSlug);
      if (decoded) return decoded;
    }
  } catch {
    // continue to query fallback
  }

  // 2. Single-field query on status == 'published' (matches Firestore allow list rule without requiring composite index)
  try {
    const queryRes = await fetch(`${baseDocUrl}:runQuery${keyQuery}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "jobExamCourses" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "status" },
              op: "EQUAL",
              value: { stringValue: "published" },
            },
          },
          limit: 200,
        },
      }),
      signal: AbortSignal.timeout(3500),
    });

    if (queryRes.ok) {
      const rows = await queryRes.json();
      if (Array.isArray(rows)) {
        const lowerTarget = cleanSlug.toLowerCase();
        for (const row of rows) {
          if (!row?.document) continue;
          const decoded = decodeFirestoreCourseDoc(row.document, cleanSlug);
          if (!decoded) continue;
          if (
            decoded.id === cleanSlug ||
            decoded.slug === cleanSlug ||
            decoded.slug.toLowerCase() === lowerTarget
          ) {
            return decoded;
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return null;
}

function escapeHtmlAttr(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function toBengaliDigits(num: number | string): string {
  const digits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(num).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function resolveCourseOgImageUrl(course: JobCourseMeta): {
  url: string;
  isDefault: boolean;
  mimeType: string | null;
} {
  const trimmed = (course.bannerUrl || "").trim();
  let foundUrl: string | null = null;

  if (trimmed && !trimmed.startsWith("data:")) {
    if (trimmed.startsWith("http://res.cloudinary.com/")) {
      foundUrl = trimmed.replace(/^http:\/\//i, "https://");
    } else if (trimmed.startsWith("/")) {
      foundUrl = `${BASE_SITE_URL}${trimmed}`;
    } else if (/^https?:\/\//i.test(trimmed)) {
      foundUrl = trimmed;
    }
  }

  if (!foundUrl) {
    return {
      url: DEFAULT_OG_IMAGE,
      isDefault: true,
      mimeType: "image/png",
    };
  }

  const cleanPath = foundUrl.split("?")[0].toLowerCase();
  let mimeType: string | null = null;
  if (cleanPath.endsWith(".png")) mimeType = "image/png";
  else if (cleanPath.endsWith(".jpg") || cleanPath.endsWith(".jpeg")) mimeType = "image/jpeg";
  else if (cleanPath.endsWith(".webp")) mimeType = "image/webp";
  else if (cleanPath.endsWith(".gif")) mimeType = "image/gif";

  return { url: foundUrl, isDefault: false, mimeType };
}

function loadDistIndexTemplate(): string {
  const candidates = [
    path.resolve(process.cwd(), "dist", "index.html"),
    path.resolve(process.cwd(), "index.html"),
    "/var/task/dist/index.html",
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return fs.readFileSync(p, "utf-8");
      }
    } catch {
      // continue
    }
  }
  return `<!doctype html>
<html lang="bn" dir="ltr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Job Exam Batch — Medha Exam</title>
  </head>
  <body>
    <div id="root">
      <main id="seo-crawler-content"></main>
    </div>
  </body>
</html>`;
}

function injectJobCourseHtml(templateHtml: string, course: JobCourseMeta): { html: string; canonicalUrl: string } {
  const shareSlug = course.slug || course.id;
  const encodedSlug = encodeURIComponent(shareSlug);
  const courseUrl = `${BASE_SITE_URL}/job-exam-batch/${encodedSlug}`;
  const pageTitle = `${course.title} — Medha Exam`;

  const cleanedDesc = (course.description || "").replace(/\s+/g, " ").trim();
  const feeSummary = `কোর্স ফি: ৳${toBengaliDigits(course.fee)} · মোট ${toBengaliDigits(course.totalExamsCount)}টি অনলাইন MCQ পরীক্ষা`;
  const description = cleanedDesc
    ? `${cleanedDesc.slice(0, 150)}${cleanedDesc.length > 150 ? "..." : ""} (${feeSummary})`
    : `${course.title} — ${feeSummary}। Medha Exam-এ আজই এনরোল করুন।`;

  const imageInfo = resolveCourseOgImageUrl(course);
  const secureImageUrl = imageInfo.url.replace(/^http:\/\//i, "https://");

  const escTitle = escapeHtmlAttr(pageTitle);
  const escPlainTitle = escapeHtmlAttr(course.title);
  const escDesc = escapeHtmlAttr(description);
  const escUrl = escapeHtmlAttr(courseUrl);
  const escImg = escapeHtmlAttr(imageInfo.url);
  const escSecureImg = escapeHtmlAttr(secureImageUrl);

  let out = templateHtml;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escTitle}</title>`);

  out = out
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/gi, "")
    .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, "")
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\s*/gi, "")
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>\s*/gi, "")
    .replace(/<meta\s+property=["']article:[^"']+["'][^>]*>\s*/gi, "")
    .replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, "");

  const escFullDesc = escapeHtmlAttr(cleanedDesc || description);
  const teachesList = course.marksDistribution
    .map((m) => (m.syllabusTopics ? `${m.subject} (${m.syllabusTopics})` : m.subject))
    .filter(Boolean);

  const schemaJson = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Course",
        "@id": `${courseUrl}#course`,
        "name": course.title,
        "description": cleanedDesc || description,
        "image": imageInfo.url,
        "url": courseUrl,
        ...(course.targetPosts.length > 0 ? { "about": course.targetPosts } : {}),
        ...(teachesList.length > 0 ? { "teaches": teachesList } : {}),
        ...(course.createdAt ? { "datePublished": course.createdAt } : {}),
        ...(course.updatedAt ? { "dateModified": course.updatedAt } : {}),
        "provider": {
          "@type": "EducationalOrganization",
          "name": "Medha Exam",
          "url": `${BASE_SITE_URL}/`,
          "sameAs": "https://www.facebook.com/medhaexam",
          "logo": `${BASE_SITE_URL}/icon-512.png`,
        },
        "hasCourseInstance": {
          "@type": "CourseInstance",
          "courseMode": "online",
          "inLanguage": "bn",
        },
        "offers": {
          "@type": "Offer",
          "price": String(course.fee || 0),
          "priceCurrency": "BDT",
          "availability": "https://schema.org/InStock",
          "url": courseUrl,
        },
        "inLanguage": "bn",
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "হোম", "item": `${BASE_SITE_URL}/` },
          { "@type": "ListItem", "position": 2, "name": "Job এক্সাম ব্যাচ", "item": `${BASE_SITE_URL}/job-exam-batch` },
          { "@type": "ListItem", "position": 3, "name": course.title, "item": courseUrl },
        ],
      },
    ],
  };

  const metaLines = [
    `    <meta name="description" content="${escDesc}" />`,
    `    <link rel="canonical" href="${escUrl}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="Medha Exam" />`,
    `    <meta property="og:title" content="${escTitle}" />`,
    `    <meta property="og:description" content="${escDesc}" />`,
    `    <meta property="og:url" content="${escUrl}" />`,
    `    <meta property="og:image" content="${escImg}" />`,
    `    <meta property="og:image:secure_url" content="${escSecureImg}" />`,
    ...(imageInfo.mimeType ? [`    <meta property="og:image:type" content="${escapeHtmlAttr(imageInfo.mimeType)}" />`] : []),
    ...(imageInfo.isDefault
      ? [`    <meta property="og:image:width" content="1200" />`, `    <meta property="og:image:height" content="630" />`]
      : [`    <meta property="og:image:width" content="1280" />`, `    <meta property="og:image:height" content="720" />`]),
    `    <meta property="og:image:alt" content="${escPlainTitle}" />`,
    `    <meta property="og:locale" content="bn_BD" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:site" content="@medhaexam" />`,
    `    <meta name="twitter:title" content="${escTitle}" />`,
    `    <meta name="twitter:description" content="${escDesc}" />`,
    `    <meta name="twitter:image" content="${escImg}" />`,
    `    <meta name="twitter:image:alt" content="${escPlainTitle}" />`,
    `    <script type="application/ld+json">\n    ${JSON.stringify(schemaJson, null, 2)}\n    </script>`,
  ].join("\n");

  out = out.replace(/<\/head>/i, `${metaLines}\n  </head>`);

  const targetPostsHtml =
    course.targetPosts.length > 0
      ? `<section style="margin-top: 18px;">
          <h2 style="font-size: 18px; font-weight: 700; color: #0f172a; margin-bottom: 8px;">কোন কোন পদের জন্য উপযোগী</h2>
          <p style="font-size: 15px; color: #334155;">${escapeHtmlAttr(course.targetPosts.join(" • "))}</p>
        </section>`
      : "";

  const syllabusHtml =
    course.marksDistribution.length > 0
      ? `<section style="margin-top: 20px;">
          <h2 style="font-size: 18px; font-weight: 700; color: #0f172a; margin-bottom: 10px;">মান বন্টন ও সিলেবাস</h2>
          <ul style="padding-left: 20px; color: #334155;">
            ${course.marksDistribution
              .map(
                (m) =>
                  `<li style="margin-bottom: 6px;"><strong>${escapeHtmlAttr(m.subject)}</strong> — নম্বর: ${escapeHtmlAttr(
                    m.marks
                  )}${m.syllabusTopics ? ` (সিলেবাস: ${escapeHtmlAttr(m.syllabusTopics)})` : ""}</li>`
              )
              .join("")}
          </ul>
        </section>`
      : "";

  const crawlerCourseHtml = `
      <main id="seo-crawler-content" style="max-width: 900px; margin: 0 auto; padding: 32px 20px; font-family: 'Noto Sans Bengali', system-ui, sans-serif; color: #1e293b; line-height: 1.8;">
        <article>
          <header style="margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px;">
            <p style="font-size: 13px; color: #059669; font-weight: 700; margin: 0 0 6px 0;">Job এক্সাম ব্যাচ · ${escapeHtmlAttr(feeSummary)}</p>
            <h1 style="font-size: 28px; font-weight: 800; color: #0f172a; margin: 0 0 10px 0;">${escPlainTitle}</h1>
          </header>
          ${!imageInfo.isDefault ? `<img src="${escImg}" alt="${escPlainTitle}" style="max-width: 100%; height: auto; border-radius: 12px; margin-bottom: 20px;" />` : ""}
          <p style="font-size: 16px; color: #334155;">${escFullDesc}</p>
          ${targetPostsHtml}
          ${syllabusHtml}
          <nav aria-label="কোর্স নেভিগেশন" style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 14px;">
            <a href="${BASE_SITE_URL}/job-exam-batch" style="color: #059669; text-decoration: underline; margin-right: 16px;">সকল Job এক্সাম ব্যাচ</a>
            <a href="${BASE_SITE_URL}/" style="color: #059669; text-decoration: underline;">হোম পেজ</a>
          </nav>
        </article>
      </main>`;

  if (/<main id="seo-crawler-content"[^>]*>[\s\S]*?<\/main>/i.test(out)) {
    out = out.replace(/<main id="seo-crawler-content"[^>]*>[\s\S]*?<\/main>/i, crawlerCourseHtml);
  }

  return { html: out, canonicalUrl: courseUrl };
}

export const handler = async (event: any): Promise<HandlerResponse> => {
  try {
    let rawPath = String(event?.path || "");
    if (!rawPath && event?.rawUrl) {
      try {
        rawPath = new URL(event.rawUrl).pathname;
      } catch {
        // ignore
      }
    }

    if (rawPath.startsWith("/job-exam-batch/") && rawPath.length > "/job-exam-batch/".length && rawPath.endsWith("/")) {
      const cleanRedirectTarget = `${BASE_SITE_URL}${rawPath.replace(/\/+$/, "")}`;
      return {
        statusCode: 301,
        headers: {
          Location: cleanRedirectTarget,
          "Cache-Control": "public, max-age=3600",
        },
        body: "",
      };
    }

    const slugPart = rawPath
      .replace(/^\/\.netlify\/functions\/job-course-seo\/?/, "")
      .replace(/^\/job-exam-batch\/?/, "")
      .replace(/\/+$/, "");

    const templateHtml = loadDistIndexTemplate();

    if (!slugPart) {
      return {
        statusCode: 301,
        headers: {
          Location: `${BASE_SITE_URL}/job-exam-batch`,
          "Cache-Control": "public, max-age=3600",
        },
        body: "",
      };
    }

    const course = await fetchPublishedJobCourse(slugPart);
    if (!course) {
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
        },
        body: templateHtml,
      };
    }

    const { html, canonicalUrl } = injectJobCourseHtml(templateHtml, course);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        Link: `<${canonicalUrl}>; rel="canonical"`,
        "Cache-Control": "public, max-age=60, s-maxage=120",
      },
      body: html,
    };
  } catch (err) {
    console.error("Error in Netlify job-course-seo function:", err);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
      body: loadDistIndexTemplate(),
    };
  }
};
