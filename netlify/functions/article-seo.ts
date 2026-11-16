import fs from "fs";
import path from "path";

interface HandlerResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

interface ArticleMeta {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  bannerImage: string;
  content: string;
  category: string;
  authorName: string;
  publishedAt: string;
  updatedAt: string;
  status: string;
}

const BASE_SITE_URL = "https://medhaexam.site";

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

function decodeFirestoreArticleDoc(doc: any, fallbackSlug: string): ArticleMeta | null {
  if (!doc || !doc.fields) return null;
  const f = doc.fields;
  const status = f.status?.stringValue || "published";
  if (status !== "published") return null;

  const docNameParts = (doc.name || "").split("/");
  const docId = docNameParts[docNameParts.length - 1] || fallbackSlug;

  const bannerVal =
    f.bannerImage?.stringValue ||
    f.coverImage?.stringValue ||
    f.thumbnail?.stringValue ||
    f.imageUrl?.stringValue ||
    "";

  return {
    id: docId,
    title: f.title?.stringValue || "আর্টিকেল — Medha Exam",
    slug: f.slug?.stringValue || docId,
    shortDescription: f.shortDescription?.stringValue || "",
    bannerImage: bannerVal,
    content: f.content?.stringValue || "",
    category: f.category?.stringValue || "",
    authorName: f.authorName?.stringValue || "মেধা এক্সাম টিম",
    publishedAt: f.publishedAt?.stringValue || f.createdAt?.stringValue || "",
    updatedAt: f.updatedAt?.stringValue || f.publishedAt?.stringValue || "",
    status,
  };
}

async function queryArticleCollectionBySlug(
  collectionId: string,
  slug: string,
  projectId: string,
  databaseId: string,
  apiKey: string
): Promise<ArticleMeta | null> {
  const keyQuery = apiKey ? `?key=${encodeURIComponent(apiKey)}` : "";
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;

  // 1. Query by 'slug' field
  try {
    const queryRes = await fetch(`${baseDocUrl}:runQuery${keyQuery}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath: "slug" },
              op: "EQUAL",
              value: { stringValue: slug },
            },
          },
          limit: 1,
        },
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (queryRes.ok) {
      const rows = await queryRes.json();
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (row?.document) {
            const decoded = decodeFirestoreArticleDoc(row.document, slug);
            if (decoded) return decoded;
          }
        }
      }
    }
  } catch {
    // continue to doc ID lookup
  }

  // 2. Fallback: lookup by document ID
  try {
    const docRes = await fetch(
      `${baseDocUrl}/${encodeURIComponent(collectionId)}/${encodeURIComponent(slug)}${keyQuery}`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (docRes.ok) {
      const docJson = await docRes.json();
      const decoded = decodeFirestoreArticleDoc(docJson, slug);
      if (decoded) return decoded;
    }
  } catch {
    // ignore
  }

  return null;
}

async function fetchPublishedArticle(rawSlug: string): Promise<ArticleMeta | null> {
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

  let article = await queryArticleCollectionBySlug("articles", cleanSlug, projectId, databaseId, apiKey);
  if (!article) {
    article = await queryArticleCollectionBySlug("Articles", cleanSlug, projectId, databaseId, apiKey);
  }
  return article;
}

function escapeHtmlAttr(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function resolveArticleOgImageUrl(article: ArticleMeta): {
  url: string;
  isDefault: boolean;
  mimeType: string | null;
} {
  const normalizeImg = (raw?: string): string | null => {
    const trimmed = (raw || "").trim();
    if (!trimmed || trimmed.startsWith("data:")) return null;
    if (trimmed.startsWith("http://res.cloudinary.com/")) {
      return trimmed.replace(/^http:\/\//i, "https://");
    }
    if (trimmed.startsWith("/")) {
      return `${BASE_SITE_URL}${trimmed}`;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return null;
  };

  let foundUrl = normalizeImg(article.bannerImage);

  if (!foundUrl && article.content) {
    const mdMatch = article.content.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/i);
    if (mdMatch?.[1]) foundUrl = normalizeImg(mdMatch[1]);
  }

  if (!foundUrl && article.content) {
    const htmlMatch = article.content.match(/<img[^>]+src=["'](https?:\/\/[^"']+|\/[^"']+)["']/i);
    if (htmlMatch?.[1]) foundUrl = normalizeImg(htmlMatch[1]);
  }

  if (!foundUrl) {
    return {
      url: `${BASE_SITE_URL}/article-fallback-og.png`,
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

function stripRichToReadableParagraphs(content: string): string[] {
  const raw = String(content || "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "\n")
    .replace(/<\/?(?:p|div|h1|h2|h3|h4|h5|h6|li|br|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[(?:left|center|right|justify)\]|\[\/(?:left|center|right|justify)\]/gi, " ")
    .replace(/[#>*_`~|-]+/g, " ");

  return raw
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0)
    .slice(0, 40);
}

function buildPlainExcerpt(shortDesc: string, content: string, fallbackTitle: string): string {
  const cleanedShort = (shortDesc || "").replace(/\s+/g, " ").trim();
  if (cleanedShort) return cleanedShort.slice(0, 220);
  const stripped = stripRichToReadableParagraphs(content).join(" ");
  if (stripped) return stripped.length > 160 ? `${stripped.slice(0, 157)}...` : stripped;
  return fallbackTitle;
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
    <title>আর্টিকেল — Medha Exam</title>
  </head>
  <body>
    <div id="root">
      <main id="seo-crawler-content"></main>
    </div>
  </body>
</html>`;
}

function injectArticleHtml(templateHtml: string, article: ArticleMeta): { html: string; canonicalUrl: string } {
  const encodedSlug = encodeURIComponent(article.slug);
  const articleUrl = `${BASE_SITE_URL}/article/${encodedSlug}`;
  const pageTitle = `${article.title} — Medha Exam`;
  const description = buildPlainExcerpt(article.shortDescription, article.content, article.title);
  const imageInfo = resolveArticleOgImageUrl(article);
  const secureImageUrl = imageInfo.url.replace(/^http:\/\//i, "https://");

  const escTitle = escapeHtmlAttr(pageTitle);
  const escPlainTitle = escapeHtmlAttr(article.title);
  const escDesc = escapeHtmlAttr(description);
  const escUrl = escapeHtmlAttr(articleUrl);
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

  const schemaJson = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${articleUrl}#article`,
        "mainEntityOfPage": {
          "@type": "WebPage",
          "@id": articleUrl,
        },
        "headline": article.title,
        "description": description,
        "image": imageInfo.url,
        ...(article.publishedAt ? { "datePublished": article.publishedAt } : {}),
        ...(article.updatedAt || article.publishedAt ? { "dateModified": article.updatedAt || article.publishedAt } : {}),
        "author": {
          "@type": "Person",
          "name": article.authorName || "মেধা এক্সাম টিম",
        },
        "publisher": {
          "@type": "Organization",
          "name": "Medha Exam",
          "logo": {
            "@type": "ImageObject",
            "url": `${BASE_SITE_URL}/icon-512.png`,
          },
        },
        "inLanguage": "bn",
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "হোম", "item": `${BASE_SITE_URL}/` },
          { "@type": "ListItem", "position": 2, "name": "আর্টিকেল", "item": `${BASE_SITE_URL}/articles` },
          { "@type": "ListItem", "position": 3, "name": article.title, "item": articleUrl },
        ],
      },
    ],
  };

  const metaLines = [
    `    <meta name="description" content="${escDesc}" />`,
    `    <link rel="canonical" href="${escUrl}" />`,
    `    <meta property="og:type" content="article" />`,
    `    <meta property="og:site_name" content="Medha Exam" />`,
    `    <meta property="og:title" content="${escTitle}" />`,
    `    <meta property="og:description" content="${escDesc}" />`,
    `    <meta property="og:url" content="${escUrl}" />`,
    `    <meta property="og:image" content="${escImg}" />`,
    `    <meta property="og:image:secure_url" content="${escSecureImg}" />`,
    ...(imageInfo.mimeType ? [`    <meta property="og:image:type" content="${escapeHtmlAttr(imageInfo.mimeType)}" />`] : []),
    ...(imageInfo.isDefault
      ? [`    <meta property="og:image:width" content="1200" />`, `    <meta property="og:image:height" content="630" />`]
      : []),
    `    <meta property="og:image:alt" content="${escPlainTitle}" />`,
    `    <meta property="og:locale" content="bn_BD" />`,
    ...(article.publishedAt ? [`    <meta property="article:published_time" content="${escapeHtmlAttr(article.publishedAt)}" />`] : []),
    ...(article.category ? [`    <meta property="article:section" content="${escapeHtmlAttr(article.category)}" />`] : []),
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:site" content="@medhaexam" />`,
    `    <meta name="twitter:title" content="${escTitle}" />`,
    `    <meta name="twitter:description" content="${escDesc}" />`,
    `    <meta name="twitter:image" content="${escImg}" />`,
    `    <meta name="twitter:image:alt" content="${escPlainTitle}" />`,
    `    <script type="application/ld+json">\n    ${JSON.stringify(schemaJson, null, 2)}\n    </script>`,
  ].join("\n");

  out = out.replace(/<\/head>/i, `${metaLines}\n  </head>`);

  const paragraphs = stripRichToReadableParagraphs(article.content);
  const bodyParagraphsHtml = paragraphs.length
    ? paragraphs.map((p) => `<p style="margin: 0 0 12px 0;">${escapeHtmlAttr(p)}</p>`).join("\n            ")
    : `<p>${escDesc}</p>`;

  const crawlerArticleHtml = `
      <main id="seo-crawler-content" style="max-width: 900px; margin: 0 auto; padding: 32px 20px; font-family: 'Noto Sans Bengali', system-ui, sans-serif; color: #1e293b; line-height: 1.8;">
        <article>
          <header style="margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px;">
            <p style="font-size: 13px; color: #059669; font-weight: 700; margin: 0 0 6px 0;">${escapeHtmlAttr(article.category || "প্রস্তুতি গাইডলাইন")}</p>
            <h1 style="font-size: 28px; font-weight: 800; color: #0f172a; margin: 0 0 10px 0;">${escPlainTitle}</h1>
            <p style="font-size: 13px; color: #64748b; margin: 0;">লেখক: ${escapeHtmlAttr(article.authorName)}${article.publishedAt ? ` • প্রকাশকাল: ${escapeHtmlAttr(article.publishedAt.slice(0, 10))}` : ""}</p>
          </header>
          ${!imageInfo.isDefault ? `<img src="${escImg}" alt="${escPlainTitle}" style="max-width: 100%; height: auto; border-radius: 12px; margin-bottom: 20px;" />` : ""}
          <div style="font-size: 16px; color: #334155;">
            ${bodyParagraphsHtml}
          </div>
          <nav aria-label="আর্টিকেল নেভিগেশন" style="margin-top: 28px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 14px;">
            <a href="${BASE_SITE_URL}/articles" style="color: #059669; text-decoration: underline; margin-right: 16px;">সকল আর্টিকেল দেখুন</a>
            <a href="${BASE_SITE_URL}/live-exam" style="color: #059669; text-decoration: underline; margin-right: 16px;">লাইভ মডেল টেস্ট</a>
            <a href="${BASE_SITE_URL}/" style="color: #059669; text-decoration: underline;">হোম পেজ</a>
          </nav>
        </article>
      </main>`;

  if (/<main id="seo-crawler-content"[^>]*>[\s\S]*?<\/main>/i.test(out)) {
    out = out.replace(/<main id="seo-crawler-content"[^>]*>[\s\S]*?<\/main>/i, crawlerArticleHtml);
  }

  return { html: out, canonicalUrl: articleUrl };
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

    // Consolidate trailing slash on /article/<slug>/ with a single 301
    if (rawPath.startsWith("/article/") && rawPath.length > "/article/".length && rawPath.endsWith("/")) {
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
      .replace(/^\/\.netlify\/functions\/article-seo\/?/, "")
      .replace(/^\/article\/?/, "")
      .replace(/\/+$/, "");

    const templateHtml = loadDistIndexTemplate();

    if (!slugPart) {
      return {
        statusCode: 301,
        headers: {
          Location: `${BASE_SITE_URL}/articles`,
          "Cache-Control": "public, max-age=3600",
        },
        body: "",
      };
    }

    const article = await fetchPublishedArticle(slugPart);
    if (!article) {
      const noindexHtml = templateHtml
        .replace(/<meta\s+name=["']robots["'][^>]*>/gi, '<meta name="robots" content="noindex, follow" />')
        .replace(/<meta\s+name=["']googlebot["'][^>]*>/gi, '<meta name="googlebot" content="noindex, follow" />');
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, follow",
          "Cache-Control": "public, max-age=60",
        },
        body: noindexHtml,
      };
    }

    const { html, canonicalUrl } = injectArticleHtml(templateHtml, article);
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
    console.error("Error in Netlify article-seo function:", err);
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
      body: loadDistIndexTemplate(),
    };
  }
};
