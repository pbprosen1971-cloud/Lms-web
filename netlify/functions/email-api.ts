import crypto from "crypto";
import fs from "fs";
import path from "path";

interface HandlerResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

const EMAIL_ADMIN_ALLOWLIST = "pbprosen1971@gmail.com";

function getFirebasePublicConfig() {
  let fileCfg: Record<string, any> = {};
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
    apiKey: process.env.VITE_FIREBASE_API_KEY || fileCfg.apiKey || "",
    databaseId:
      process.env.VITE_FIREBASE_DATABASE_ID || fileCfg.firestoreDatabaseId || "(default)",
  };
}

function getCorsHeaders(event: any): Record<string, string> {
  const rawOrigin = String(event?.headers?.origin || event?.headers?.Origin || "").trim();
  let allowOrigin = "https://medhaexam.site";
  if (
    rawOrigin === "https://medhaexam.site" ||
    rawOrigin === "https://www.medhaexam.site" ||
    /^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.netlify\.app$/i.test(rawOrigin) ||
    /^http:\/\/localhost(:\d+)?$/i.test(rawOrigin)
  ) {
    allowOrigin = rawOrigin;
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json; charset=utf-8",
    Vary: "Origin",
  };
}

function jsonResponse(
  statusCode: number,
  payload: Record<string, any>,
  headers: Record<string, string>
): HandlerResponse {
  return {
    statusCode,
    headers,
    body: JSON.stringify(payload),
  };
}

async function verifyAdminForEmailApi(
  authHeader?: string
): Promise<{ uid: string; email: string; idToken: string } | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const idToken = authHeader.split(" ")[1];
  if (!idToken || idToken.length < 10) return null;
  try {
    const cfg = getFirebasePublicConfig();
    if (!cfg.apiKey) return null;
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) return null;
    const json: any = await resp.json();
    const userObj = Array.isArray(json?.users) ? json.users[0] : null;
    const email = String(userObj?.email || "").toLowerCase().trim();
    const emailVerified = Boolean(userObj?.emailVerified);
    if (!userObj?.localId || !emailVerified || email !== EMAIL_ADMIN_ALLOWLIST) {
      return null;
    }
    return { uid: String(userObj.localId), email, idToken };
  } catch {
    return null;
  }
}

function emailEscapeHtml(val: string): string {
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emailSafeUrl(raw: string): string {
  const trimmed = String(raw || "").trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "https://medhaexam.site";
}

function isValidEmailFormat(email: string): boolean {
  const trimmed = String(email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) && trimmed.length <= 254;
}

function emailStripHtml(html: string): string {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildEmailHtml(
  rawHtml: string,
  vars: Record<string, string>,
  websiteName: string,
  websiteUrl: string
): { html: string; text: string } {
  const fallbacks: Record<string, string> = {
    userName: "সম্মানিত শিক্ষার্থী",
    websiteName: websiteName || "Medha Exam",
    websiteUrl: emailSafeUrl(websiteUrl || "https://medhaexam.site"),
    adminNote: "",
  };
  const replaceTokens = (src: string, forHtml: boolean) =>
    String(src || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => {
      const key = String(k).trim();
      const raw = vars[key] !== undefined && vars[key] !== null ? String(vars[key]).trim() : "";
      const val =
        raw || (Object.prototype.hasOwnProperty.call(fallbacks, key) ? fallbacks[key] : "প্রযোজ্য নয়");
      if (key === "websiteUrl") {
        const safe = emailSafeUrl(val);
        return forHtml ? emailEscapeHtml(safe) : safe;
      }
      return forHtml ? emailEscapeHtml(val) : val;
    });

  const replacedBody = replaceTokens(rawHtml, true);
  const text = emailStripHtml(replacedBody);
  if (/<html[\s>]/i.test(rawHtml)) {
    return { html: replacedBody, text };
  }
  const safeName = emailEscapeHtml(websiteName || "Medha Exam");
  const safeUrl = emailSafeUrl(websiteUrl || "https://medhaexam.site");
  const html = `<!doctype html><html lang="bn"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>${safeName}</title><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet" /></head><body style="margin:0;padding:0;background-color:#f0fdf4;font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif;color:#0f172a;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f0fdf4;padding:24px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d1fae5;box-shadow:0 4px 16px rgba(15,23,42,0.06);"><tr><td style="background:linear-gradient(135deg,#059669 0%,#0284c7 100%);padding:22px 28px;text-align:center;"><div style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:0.2px;">${safeName}</div><div style="font-size:12px;color:#e0f2fe;margin-top:4px;">সরকারি চাকরি ও বিসিএস প্রস্তুতি পোর্টাল</div></td></tr><tr><td style="padding:28px 28px 22px 28px;font-size:15px;line-height:1.7;color:#1e293b;">${replacedBody}</td></tr><tr><td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;text-align:center;font-size:12px;color:#64748b;line-height:1.6;"><div><a href="${safeUrl}" style="color:#0284c7;text-decoration:none;font-weight:600;">${emailEscapeHtml(safeUrl)}</a></div><div style="margin-top:8px;color:#94a3b8;font-size:11px;">© ${new Date().getFullYear()} ${safeName}. সর্বস্বত্ব সংরক্ষিত।</div></td></tr></table></td></tr></table></body></html>`;
  return { html, text };
}

function toFirestoreFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (val === null) {
      fields[key] = { nullValue: null };
    } else if (typeof val === "boolean") {
      fields[key] = { booleanValue: val };
    } else if (typeof val === "number" && Number.isFinite(val)) {
      fields[key] = Number.isInteger(val)
        ? { integerValue: String(val) }
        : { doubleValue: val };
    } else if (typeof val === "string") {
      fields[key] = { stringValue: val };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map((item) => ({ stringValue: String(item) })),
        },
      };
    } else if (typeof val === "object") {
      fields[key] = { mapValue: { fields: toFirestoreFields(val) } };
    }
  }
  return fields;
}

function fromFirestoreFields(fields?: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (!fields) return out;
  for (const [key, v] of Object.entries(fields)) {
    if (!v || typeof v !== "object") continue;
    if ("stringValue" in v) out[key] = v.stringValue;
    else if ("booleanValue" in v) out[key] = v.booleanValue;
    else if ("integerValue" in v) out[key] = Number(v.integerValue);
    else if ("doubleValue" in v) out[key] = Number(v.doubleValue);
    else if ("mapValue" in v) out[key] = fromFirestoreFields(v.mapValue?.fields);
    else if ("arrayValue" in v) {
      out[key] = (v.arrayValue?.values || []).map(
        (item: any) => item?.stringValue ?? item?.integerValue ?? item?.doubleValue ?? ""
      );
    }
  }
  return out;
}

const EMAIL_CONFIG_CACHE_TTL_MS = 5 * 60 * 1000;
const EMAIL_CONFIG_429_BACKOFF_MS = 60 * 1000;
let cachedEmailConfigDoc: Record<string, any> | null = null;
let cachedEmailConfigAt = 0;
let emailConfigBackoffUntil = 0;
let emailConfigInFlight: Promise<Record<string, any> | null> | null = null;
const firestoreRestBackoffUntil = new Map<string, number>();

function normalizeEmailConfig(raw?: Record<string, any> | null) {
  const rawSenderEmail = String(
    raw?.senderEmail || process.env.RESEND_FROM_EMAIL || "noreply@medhaexam.site"
  ).trim();
  const rawReplyTo = String(raw?.replyToEmail || process.env.RESEND_REPLY_TO || "").trim();
  return {
    enabled: raw?.enabled !== false,
    senderName: String(raw?.senderName || process.env.RESEND_FROM_NAME || "Medha Exam")
      .trim()
      .slice(0, 120),
    senderEmail: isValidEmailFormat(rawSenderEmail)
      ? rawSenderEmail
      : String(process.env.RESEND_FROM_EMAIL || "noreply@medhaexam.site").trim(),
    replyToEmail: rawReplyTo && isValidEmailFormat(rawReplyTo) ? rawReplyTo : "",
    websiteName: String(raw?.websiteName || "Medha Exam").trim().slice(0, 120),
    websiteUrl: emailSafeUrl(String(raw?.websiteUrl || "https://medhaexam.site")),
  };
}

async function firestoreRestGetDoc(
  pathSeg: string,
  idToken: string
): Promise<Record<string, any> | null> {
  const now = Date.now();
  const backoffUntil = firestoreRestBackoffUntil.get(pathSeg) || 0;
  if (now < backoffUntil) {
    return null;
  }
  const { projectId, databaseId } = getFirebasePublicConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${pathSeg}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      if (resp.status === 429) {
        firestoreRestBackoffUntil.set(pathSeg, Date.now() + EMAIL_CONFIG_429_BACKOFF_MS);
      }
      if (resp.status !== 404) {
        console.warn(`Firestore REST GET failed (${resp.status}) for ${pathSeg}`);
      }
      return null;
    }
    firestoreRestBackoffUntil.delete(pathSeg);
    const json: any = await resp.json();
    return fromFirestoreFields(json.fields);
  } catch (err: any) {
    console.warn(`Firestore REST GET error for ${pathSeg}:`, err?.message || err);
    return null;
  }
}

async function firestoreRestSetDoc(
  pathSeg: string,
  data: Record<string, any>,
  idToken: string
): Promise<boolean> {
  const { projectId, databaseId } = getFirebasePublicConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${pathSeg}`;
  const resp = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
    signal: AbortSignal.timeout(5000),
  });
  return resp.ok;
}

async function firestoreRestDeleteDoc(pathSeg: string, idToken: string): Promise<boolean> {
  const { projectId, databaseId } = getFirebasePublicConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${pathSeg}`;
  try {
    const resp = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(5000),
    });
    return resp.ok || resp.status === 404;
  } catch (err: any) {
    console.warn(`Firestore REST DELETE error for ${pathSeg}:`, err?.message || err);
    return false;
  }
}

async function loadEmailConfig(idToken: string, snapshot?: unknown) {
  if (snapshot && typeof snapshot === "object") {
    const snapObj = snapshot as Record<string, any>;
    if (
      snapObj.senderEmail ||
      snapObj.senderName ||
      snapObj.websiteName ||
      snapObj.enabled !== undefined
    ) {
      const merged = { ...(cachedEmailConfigDoc || {}), ...snapObj };
      cachedEmailConfigDoc = merged;
      cachedEmailConfigAt = Date.now();
      return normalizeEmailConfig(merged);
    }
  }

  const now = Date.now();
  if (cachedEmailConfigDoc && now - cachedEmailConfigAt < EMAIL_CONFIG_CACHE_TTL_MS) {
    return normalizeEmailConfig(cachedEmailConfigDoc);
  }

  if (now < emailConfigBackoffUntil) {
    return normalizeEmailConfig(cachedEmailConfigDoc);
  }

  if (!emailConfigInFlight) {
    emailConfigInFlight = firestoreRestGetDoc("siteSettings/emailConfig", idToken)
      .then((cfgDoc) => {
        if (cfgDoc) {
          cachedEmailConfigDoc = cfgDoc;
          cachedEmailConfigAt = Date.now();
          emailConfigBackoffUntil = 0;
        } else if ((firestoreRestBackoffUntil.get("siteSettings/emailConfig") || 0) > Date.now()) {
          emailConfigBackoffUntil =
            firestoreRestBackoffUntil.get("siteSettings/emailConfig") ||
            Date.now() + EMAIL_CONFIG_429_BACKOFF_MS;
        }
        return cfgDoc;
      })
      .finally(() => {
        emailConfigInFlight = null;
      });
  }

  const cfgDoc = await emailConfigInFlight;
  return normalizeEmailConfig(cfgDoc || cachedEmailConfigDoc);
}

async function sendViaResendApi(params: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; id?: string; error?: string; notConfigured?: boolean }> {
  const apiKey = process.env.RESEND_API_KEY || "";
  if (!apiKey.trim()) {
    return {
      ok: false,
      notConfigured: true,
      error:
        "RESEND_API_KEY Netlify Environment Variables-এ সেট করা হয়নি। Site configuration → Environment variables-এ RESEND_API_KEY যোগ করে Redeploy করুন।",
    };
  }

  const payload: Record<string, any> = {
    from: params.from,
    to: [params.to],
    subject: params.subject,
    html: params.html,
    text: params.text,
  };
  if (params.replyTo && isValidEmailFormat(params.replyTo)) {
    payload.reply_to = params.replyTo;
  }

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      error: String(data?.message || data?.name || `Resend API error (${resp.status})`).slice(
        0,
        500
      ),
    };
  }
  return { ok: true, id: String(data?.id || "") };
}

function extractRouteAction(rawPath: string): string {
  const clean = String(rawPath || "").split("?")[0];
  const match = clean.match(/(?:\/\.netlify\/functions\/email-api|\/api\/email)\/?(.*)$/i);
  return (match?.[1] || "").replace(/^\/+|\/+$/g, "").toLowerCase();
}

export const handler = async (event: any): Promise<HandlerResponse> => {
  const headers = getCorsHeaders(event);
  const method = String(event?.httpMethod || "GET").toUpperCase();

  if (method === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }

  const action = extractRouteAction(event?.path || event?.rawUrl || "");
  const authHeader = event?.headers?.authorization || event?.headers?.Authorization;
  const adminUser = await verifyAdminForEmailApi(authHeader);

  if (!adminUser) {
    return jsonResponse(
      403,
      { success: false, configured: false, message: "অননুমোদিত অ্যাক্সেস। ভেরিফায়েড অ্যাডমিন লগইন প্রয়োজন।" },
      headers
    );
  }

  let body: Record<string, any> = {};
  if (event?.body) {
    try {
      const raw = event.isBase64Encoded
        ? Buffer.from(event.body, "base64").toString("utf-8")
        : event.body;
      body = JSON.parse(raw);
    } catch {
      return jsonResponse(400, { success: false, message: "অবৈধ JSON ডেটা।" }, headers);
    }
  }

  try {
    // 1. GET /api/email/status
    if (method === "GET" && action === "status") {
      const configured = Boolean((process.env.RESEND_API_KEY || "").trim());
      const fromEmail = String(process.env.RESEND_FROM_EMAIL || "noreply@medhaexam.site").trim();
      return jsonResponse(
        200,
        {
          configured,
          provider: "Resend",
          fromEmail,
          cloudFunctionsRecommended: false,
          message: configured
            ? "Resend API Key Netlify সার্ভারে সংযুক্ত আছে। Test Email বা ম্যানুয়াল/Bulk ইমেইল পাঠাতে পারেন।"
            : "Netlify-তে RESEND_API_KEY এখনো সেট করা হয়নি। Site configuration → Environment variables-এ RESEND_API_KEY যোগ করে নতুন Deploy দিন।",
        },
        headers
      );
    }

    // 2. POST /api/email/send-test
    if (method === "POST" && action === "send-test") {
      const toEmail = String(body.toEmail || "").trim();
      const template = body.template || {};
      const sampleVariables = (body.sampleVariables || {}) as Record<string, string>;

      if (!isValidEmailFormat(toEmail)) {
        return jsonResponse(
          400,
          { success: false, message: "সঠিক টেস্ট ইমেইল ঠিকানা প্রদান করুন।" },
          headers
        );
      }
      if (!template?.subject || !template?.bodyHtml) {
        return jsonResponse(
          400,
          { success: false, message: "ইমেইল Subject এবং Body উভয়ই আবশ্যক।" },
          headers
        );
      }

      const config = await loadEmailConfig(adminUser.idToken, body.emailConfigSnapshot);
      const mergedVars: Record<string, string> = {
        websiteName: config.websiteName,
        websiteUrl: config.websiteUrl,
        ...sampleVariables,
        userEmail: toEmail,
      };
      const renderedSubject = String(template.subject || "").replace(
        /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
        (_m, k) => String(mergedVars[k] || "প্রযোজ্য নয়")
      );
      const { html, text } = buildEmailHtml(
        String(template.bodyHtml || ""),
        mergedVars,
        config.websiteName,
        config.websiteUrl
      );

      const logId = `log_test_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const nowIso = new Date().toISOString();

      const result = await sendViaResendApi({
        from: `${config.senderName} <${config.senderEmail}>`,
        to: toEmail,
        replyTo: config.replyToEmail,
        subject: `[TEST] ${renderedSubject}`.slice(0, 300),
        html,
        text,
      });

      await firestoreRestSetDoc(
        `emailLogs/${encodeURIComponent(logId)}`,
        {
          id: logId,
          eventKey: String(template.eventKey || "test").slice(0, 80),
          idempotencyKey: `test__${logId}`.slice(0, 120),
          userName: String(mergedVars.userName || "Admin Preview").slice(0, 160),
          userEmail: toEmail.slice(0, 254),
          subject: `[TEST] ${renderedSubject}`.slice(0, 300),
          emailType: `${String(template.name || "Test Email")} (Test)`.slice(0, 160),
          templateId: String(template.id || "").slice(0, 128),
          templateName: String(template.name || "").slice(0, 160),
          referenceType: "test",
          referenceId: String(template.id || "preview").slice(0, 160),
          status: result.ok ? "sent" : "failed",
          providerMessageId: String(result.id || "").slice(0, 160),
          failureReason: String(result.error || "").slice(0, 1000),
          isManualResend: false,
          renderedHtml: html.slice(0, 60000),
          triggeredBy: adminUser.email.slice(0, 160),
          createdAt: nowIso,
          sentAt: result.ok ? nowIso : "",
        },
        adminUser.idToken
      ).catch(() => false);

      return jsonResponse(
        result.ok ? 200 : result.notConfigured ? 503 : 502,
        {
          success: result.ok,
          configured: !result.notConfigured,
          logId,
          messageId: result.id,
          message: result.ok
            ? `${toEmail} ঠিকানায় টেস্ট ইমেইল সফলভাবে পাঠানো হয়েছে।`
            : result.error || "টেস্ট ইমেইল পাঠানো যায়নি।",
        },
        headers
      );
    }

    // 3. POST /api/email/send-event (Payment Approved/Rejected with Idempotency)
    if (method === "POST" && action === "send-event") {
      const {
        eventKey,
        referenceType,
        referenceId,
        userId,
        userName,
        userEmail,
        variables = {},
        templateId,
        templateSnapshot,
        emailConfigSnapshot,
      } = body;

      const cleanEventKey = String(eventKey || "").trim();
      const cleanRefId = String(referenceId || "").trim();
      const cleanEmail = String(userEmail || "").trim();

      if (!cleanEventKey || !cleanRefId || !isValidEmailFormat(cleanEmail)) {
        return jsonResponse(
          400,
          { success: false, message: "সঠিক eventKey, referenceId এবং userEmail প্রয়োজন।" },
          headers
        );
      }

      const idempotencyKey = `${cleanEventKey}__${cleanRefId}`
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 120);
      const existingEvent = await firestoreRestGetDoc(
        `emailEvents/${encodeURIComponent(idempotencyKey)}`,
        adminUser.idToken
      );
      if (
        existingEvent &&
        (existingEvent.status === "sent" || existingEvent.status === "processing")
      ) {
        return jsonResponse(
          200,
          {
            success: true,
            duplicate: true,
            message: "এই ইভেন্টের জন্য ইতিমধ্যে কনফার্মেশন ইমেইল পাঠানো হয়েছে (Duplicate prevented)।",
          },
          headers
        );
      }

      const config = await loadEmailConfig(adminUser.idToken, emailConfigSnapshot);
      if (!config.enabled) {
        return jsonResponse(
          200,
          { success: false, message: "ইমেইল সিস্টেম সেটিংস থেকে সাময়িকভাবে বন্ধ রাখা হয়েছে।" },
          headers
        );
      }

      // Resolve exact template: prefer verified Admin templateSnapshot -> Firestore REST -> official full starter HTML
      let tplDoc: Record<string, any> | null = null;
      if (
        templateSnapshot &&
        typeof templateSnapshot === "object" &&
        (String(templateSnapshot.bodyHtml || "").trim() || templateSnapshot.isActive === false)
      ) {
        tplDoc = {
          id: String(templateSnapshot.id || templateId || ""),
          name: String(templateSnapshot.name || ""),
          subject: String(templateSnapshot.subject || ""),
          bodyHtml: String(templateSnapshot.bodyHtml || ""),
          isActive: templateSnapshot.isActive !== false,
        };
      }
      if (!tplDoc && templateId) {
        tplDoc = await firestoreRestGetDoc(
          `emailTemplates/${encodeURIComponent(String(templateId))}`,
          adminUser.idToken
        );
      }
      if (!tplDoc) {
        const defaultMap: Record<string, string> = {
          payment_approved: "tpl_payment_approved",
          payment_rejected: "tpl_payment_rejected",
          course_purchase_confirmed: "tpl_course_purchase_confirmed",
          premium_activated: "tpl_premium_activated",
          important_announcement: "tpl_important_announcement",
        };
        const defaultId = defaultMap[cleanEventKey];
        if (defaultId) {
          tplDoc = await firestoreRestGetDoc(`emailTemplates/${defaultId}`, adminUser.idToken);
        }
      }

      if (tplDoc && tplDoc.isActive === false) {
        return jsonResponse(
          200,
          { success: false, message: "সংশ্লিষ্ট Email Template বর্তমানে Inactive অবস্থায় রয়েছে।" },
          headers
        );
      }

      const fallbackSubjectMap: Record<string, string> = {
        payment_approved: "পেমেন্ট সফল হয়েছে — {{serviceName}} | {{websiteName}}",
        payment_rejected: "পেমেন্ট যাচাইকরণ আপডেট — {{serviceName}} | {{websiteName}}",
        course_purchase_confirmed: "কোর্স ভর্তি নিশ্চিত হয়েছে: {{serviceName}} | {{websiteName}}",
        premium_activated: "আপনার প্রিমিয়াম মেম্বারশিপ সক্রিয় হয়েছে | {{websiteName}}",
        important_announcement: "গুরুত্বপূর্ণ ঘোষণা — {{websiteName}}",
      };

      const fallbackBodyMap: Record<string, string> = {
        payment_approved: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">অভিনন্দন, {{userName}}! আপনার পেমেন্ট সফলভাবে অনুমোদিত হয়েছে</h2>
<p style="margin:0 0 16px 0;">প্রিয় <strong>{{userName}}</strong>, আপনার প্রদত্ত পেমেন্টটি আমাদের টিম সফলভাবে যাচাই ও অনুমোদন করেছে।</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;margin:0 0 20px 0;">
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>সার্ভিস:</strong> {{serviceName}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>পরিমাণ:</strong> {{amount}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>ট্রানজেকশন আইডি:</strong> {{transactionId}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>অনুমোদনের তারিখ:</strong> {{paymentDate}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>ইমেইল:</strong> {{userEmail}}</td></tr>
</table>
<p style="margin:0 0 18px 0;">আপনি এখন আপনার ড্যাশবোর্ডে প্রবেশ করে সকল প্রিমিয়াম বা কেনা সার্ভিস ব্যবহার করতে পারবেন।</p>
<div style="text-align:center;margin:22px 0;">
  <a href="{{websiteUrl}}" style="display:inline-block;background-color:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px;font-size:15px;">ড্যাশবোর্ডে যান</a>
</div>
<p style="margin:12px 0 0 0;color:#64748b;font-size:13px;">শুভেচ্ছান্তে,<br /><strong>{{websiteName}} টিম</strong></p>`,
        payment_rejected: `<h2 style="margin:0 0 12px 0;color:#be123c;font-size:20px;">পেমেন্টটি অনুমোদন করা সম্ভব হয়নি</h2>
<p style="margin:0 0 16px 0;">প্রিয় <strong>{{userName}}</strong>, দুঃখজনকভাবে আপনার জমা দেওয়া নিচের পেমেন্ট রিকোয়েস্টটি যাচাইকরণে অনুমোদিত হয়নি।</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#fff1f2;border:1px solid #fecdd3;border-radius:12px;padding:16px;margin:0 0 20px 0;">
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>সার্ভিস:</strong> {{serviceName}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>পরিমাণ:</strong> {{amount}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>ট্রানজেকশন আইডি:</strong> {{transactionId}}</td></tr>
  <tr><td style="padding:5px 0;color:#475569;font-size:14px;"><strong>তারিখ:</strong> {{paymentDate}}</td></tr>
  <tr><td style="padding:5px 0;color:#9f1239;font-size:14px;"><strong>মন্তব্য:</strong> {{adminNote}}</td></tr>
</table>
<p style="margin:0 0 18px 0;">আপনি যদি মনে করেন কোনো ভুল হয়েছে, তবে সঠিক ট্রানজেকশন আইডি ও প্রেরক নম্বরসহ আমাদের সাপোর্টে যোগাযোগ করুন অথবা পুনরায় সাবমিট করুন।</p>
<div style="text-align:center;margin:22px 0;">
  <a href="{{websiteUrl}}" style="display:inline-block;background-color:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px;font-size:15px;">ওয়েবসাইটে ফিরে যান</a>
</div>`,
        course_purchase_confirmed: `<h2 style="margin:0 0 12px 0;color:#0284c7;font-size:20px;">স্বাগতম! আপনার কোর্স ভর্তি নিশ্চিত হয়েছে</h2>
<p style="margin:0 0 16px 0;">প্রিয় <strong>{{userName}}</strong>, আপনার <strong>{{serviceName}}</strong> কোর্সের পেমেন্ট সফলভাবে অনুমোদিত হয়েছে এবং কোর্স অ্যাক্সেস চালু করা হয়েছে।</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:16px;margin:0 0 20px 0;">
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>কোর্সের নাম:</strong> {{serviceName}}</td></tr>
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>পরিশোধিত ফি:</strong> {{amount}}</td></tr>
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>ট্রানজেকশন আইডি:</strong> {{transactionId}}</td></tr>
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>ভর্তির তারিখ:</strong> {{paymentDate}}</td></tr>
</table>
<p style="margin:0 0 18px 0;">এখনই লগইন করে কোর্সের সকল মডেল টেস্ট ও সিলেবাস অনুযায়ী প্রস্তুতি শুরু করুন। আপনার সাফল্যের জন্য শুভকামনা!</p>
<div style="text-align:center;margin:22px 0;">
  <a href="{{websiteUrl}}/job-exam-batch" style="display:inline-block;background-color:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px;font-size:15px;">কোর্সে প্রবেশ করুন</a>
</div>`,
        premium_activated: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">প্রিমিয়াম মেম্বারশিপ সক্রিয় হয়েছে!</h2>
<p style="margin:0 0 16px 0;">প্রিয় <strong>{{userName}}</strong>, আপনার অ্যাকাউন্টে <strong>{{serviceName}}</strong> সফলভাবে চালু করা হয়েছে।</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:16px;margin:0 0 20px 0;">
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>প্যাকেজ:</strong> {{serviceName}}</td></tr>
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>পরিশোধিত মূল্য:</strong> {{amount}}</td></tr>
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>রেফারেন্স (TrxID):</strong> {{transactionId}}</td></tr>
  <tr><td style="padding:5px 0;color:#334155;font-size:14px;"><strong>সক্রিয়করণের তারিখ:</strong> {{paymentDate}}</td></tr>
</table>
<p style="margin:0 0 18px 0;">এখন থেকে আপনি সকল প্রিমিয়াম মডেল টেস্ট, প্রশ্নব্যাংক সমাধান ও স্টাডি ম্যাটেরিয়ালস আনলিমিটেড ব্যবহার করতে পারবেন।</p>
<div style="text-align:center;margin:22px 0;">
  <a href="{{websiteUrl}}" style="display:inline-block;background-color:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px;font-size:15px;">প্রস্তুতি শুরু করুন</a>
</div>`,
      };

      const subjectTpl = String(
        tplDoc?.subject || fallbackSubjectMap[cleanEventKey] || "Medha Exam আপডেট"
      );
      const bodyHtmlTpl = String(
        tplDoc?.bodyHtml ||
          fallbackBodyMap[cleanEventKey] ||
          `<h2 style="margin:0 0 12px 0;color:#059669;">প্রিয় {{userName}},</h2><p>{{serviceName}} সম্পর্কিত আপনার আপডেট নিশ্চিত করা হয়েছে।</p><p>পরিমাণ: {{amount}} | ট্রানজেকশন আইডি: {{transactionId}} | তারিখ: {{paymentDate}}</p>`
      );

      const mergedVars: Record<string, string> = {
        websiteName: config.websiteName,
        websiteUrl: config.websiteUrl,
        ...variables,
        userName: String(variables.userName || userName || "সম্মানিত শিক্ষার্থী"),
        userEmail: cleanEmail,
      };
      const renderedSubject = subjectTpl.replace(
        /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
        (_m, k) => String(mergedVars[k] || "প্রযোজ্য নয়")
      );
      const { html, text } = buildEmailHtml(
        bodyHtmlTpl,
        mergedVars,
        config.websiteName,
        config.websiteUrl
      );

      const nowIso = new Date().toISOString();
      const logId = `log_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

      await firestoreRestSetDoc(
        `emailEvents/${encodeURIComponent(idempotencyKey)}`,
        {
          id: idempotencyKey,
          eventKey: cleanEventKey.slice(0, 80),
          referenceType: String(referenceType || "payment_request").slice(0, 60),
          referenceId: cleanRefId.slice(0, 160),
          status: "processing",
          attempts: Number(existingEvent?.attempts || 0) + 1,
          createdAt: String(existingEvent?.createdAt || nowIso).slice(0, 64),
          updatedAt: nowIso,
        },
        adminUser.idToken
      ).catch(() => false);

      const result = await sendViaResendApi({
        from: `${config.senderName} <${config.senderEmail}>`,
        to: cleanEmail,
        replyTo: config.replyToEmail,
        subject: renderedSubject,
        html,
        text,
      });

      const finishedIso = new Date().toISOString();
      await Promise.all([
        firestoreRestSetDoc(
          `emailEvents/${encodeURIComponent(idempotencyKey)}`,
          {
            id: idempotencyKey,
            eventKey: cleanEventKey.slice(0, 80),
            referenceType: String(referenceType || "payment_request").slice(0, 60),
            referenceId: cleanRefId.slice(0, 160),
            status: result.ok ? "sent" : "failed",
            providerMessageId: String(result.id || "").slice(0, 160),
            lastError: String(result.error || "").slice(0, 1000),
            attempts: Number(existingEvent?.attempts || 0) + 1,
            createdAt: String(existingEvent?.createdAt || nowIso).slice(0, 64),
            updatedAt: finishedIso,
            sentAt: result.ok ? finishedIso : "",
          },
          adminUser.idToken
        ).catch(() => false),
        firestoreRestSetDoc(
          `emailLogs/${encodeURIComponent(logId)}`,
          {
            id: logId,
            eventKey: cleanEventKey.slice(0, 80),
            idempotencyKey,
            userId: String(userId || "").slice(0, 128),
            userName: String(userName || "সম্মানিত শিক্ষার্থী").slice(0, 160),
            userEmail: cleanEmail.slice(0, 254),
            subject: renderedSubject.slice(0, 300),
            emailType: String(tplDoc?.name || cleanEventKey).slice(0, 160),
            templateId: String(tplDoc?.id || "").slice(0, 128),
            templateName: String(tplDoc?.name || "").slice(0, 160),
            referenceType: String(referenceType || "payment_request").slice(0, 60),
            referenceId: cleanRefId.slice(0, 160),
            status: result.ok ? "sent" : "failed",
            providerMessageId: String(result.id || "").slice(0, 160),
            failureReason: String(result.error || "").slice(0, 1000),
            isManualResend: false,
            renderedHtml: html.slice(0, 60000),
            variablesSnapshot: mergedVars,
            triggeredBy: adminUser.email.slice(0, 160),
            createdAt: nowIso,
            sentAt: result.ok ? finishedIso : "",
          },
          adminUser.idToken
        ).catch(() => false),
      ]);

      return jsonResponse(
        result.ok ? 200 : result.notConfigured ? 503 : 502,
        {
          success: result.ok,
          configured: !result.notConfigured,
          logId,
          messageId: result.id,
          message: result.ok
            ? "ইমেইল সফলভাবে পাঠানো হয়েছে।"
            : result.error || "ইমেইল পাঠাতে সমস্যা হয়েছে।",
        },
        headers
      );
    }

    // 4. POST /api/email/resend
    if (method === "POST" && action === "resend") {
      const originalLogId = String(body.logId || "").trim();
      if (!originalLogId) {
        return jsonResponse(400, { success: false, message: "Email Log ID প্রয়োজন।" }, headers);
      }
      let original = await firestoreRestGetDoc(
        `emailLogs/${encodeURIComponent(originalLogId)}`,
        adminUser.idToken
      );
      if (!original && body.fallbackLog && typeof body.fallbackLog === "object") {
        const fb = body.fallbackLog as Record<string, any>;
        if (isValidEmailFormat(String(fb.userEmail || ""))) {
          original = {
            id: String(fb.id || originalLogId),
            eventKey: String(fb.eventKey || "custom"),
            userId: String(fb.userId || ""),
            userName: String(fb.userName || "সম্মানিত শিক্ষার্থী"),
            userEmail: String(fb.userEmail || "").trim(),
            subject: String(fb.subject || "Medha Exam আপডেট"),
            emailType: String(fb.emailType || fb.eventKey || "Manual Resend"),
            templateId: String(fb.templateId || ""),
            templateName: String(fb.templateName || ""),
            referenceType: String(fb.referenceType || "manual_resend"),
            referenceId: String(fb.referenceId || originalLogId),
            renderedHtml: String(fb.renderedHtml || ""),
          };
        }
      }
      if (!original) {
        return jsonResponse(
          404,
          { success: false, message: "সংশ্লিষ্ট Email Log খুঁজে পাওয়া যায়নি।" },
          headers
        );
      }

      const toEmail = String(original.userEmail || "").trim();
      if (!isValidEmailFormat(toEmail)) {
        return jsonResponse(400, { success: false, message: "লগে বৈধ ইমেইল ঠিকানা নেই।" }, headers);
      }

      const config = await loadEmailConfig(adminUser.idToken, body.emailConfigSnapshot);
      const html = String(original.renderedHtml || "");
      const subject = String(original.subject || "Medha Exam আপডেট");
      const text = emailStripHtml(html);
      const newLogId = `log_resend_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const resendKey = `manual_resend__${originalLogId}__${Date.now()}`.slice(0, 120);
      const nowIso = new Date().toISOString();

      const result = await sendViaResendApi({
        from: `${config.senderName} <${config.senderEmail}>`,
        to: toEmail,
        replyTo: config.replyToEmail,
        subject,
        html: html || `<p>${emailEscapeHtml(subject)}</p>`,
        text: text || subject,
      });

      await firestoreRestSetDoc(
        `emailLogs/${encodeURIComponent(newLogId)}`,
        {
          id: newLogId,
          eventKey: String(original.eventKey || "custom").slice(0, 80),
          idempotencyKey: resendKey,
          userId: String(original.userId || "").slice(0, 128),
          userName: String(original.userName || "সম্মানিত শিক্ষার্থী").slice(0, 160),
          userEmail: toEmail.slice(0, 254),
          subject: subject.slice(0, 300),
          emailType: String(original.emailType || original.eventKey || "Manual Resend").slice(0, 160),
          templateId: String(original.templateId || "").slice(0, 128),
          templateName: String(original.templateName || "").slice(0, 160),
          referenceType: "manual_resend",
          referenceId: String(original.referenceId || originalLogId).slice(0, 160),
          status: result.ok ? "sent" : "failed",
          providerMessageId: String(result.id || "").slice(0, 160),
          failureReason: String(result.error || "").slice(0, 1000),
          isManualResend: true,
          originalLogId: originalLogId.slice(0, 128),
          renderedHtml: html.slice(0, 60000),
          triggeredBy: adminUser.email.slice(0, 160),
          createdAt: nowIso,
          sentAt: result.ok ? nowIso : "",
        },
        adminUser.idToken
      ).catch(() => false);

      // Once resend succeeds, remove the original failed log so it no longer stays listed as failed
      if (result.ok) {
        await firestoreRestDeleteDoc(
          `emailLogs/${encodeURIComponent(originalLogId)}`,
          adminUser.idToken
        ).catch(() => false);
      }

      return jsonResponse(
        result.ok ? 200 : result.notConfigured ? 503 : 502,
        {
          success: result.ok,
          configured: !result.notConfigured,
          logId: newLogId,
          deletedOriginalLogId: result.ok ? originalLogId : "",
          messageId: result.id,
          message: result.ok
            ? "ইমেইলটি পুনরায় সফলভাবে পাঠানো হয়েছে এবং পূর্বের ব্যর্থ লগটি মুছে ফেলা হয়েছে।"
            : result.error || "ইমেইল পুনরায় পাঠাতে সমস্যা হয়েছে।",
        },
        headers
      );
    }

    // 5. POST /api/email/send-manual (Single or Bulk Personalized Email, max 100/batch)
    if (method === "POST" && action === "send-manual") {
      const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
      const subjectTpl = String(body.subject || "").trim().slice(0, 300);
      const bodyHtmlTpl = String(body.bodyHtml || "").trim().slice(0, 100000);
      const templateId = String(body.templateId || "").trim().slice(0, 128);
      const templateName = String(body.templateName || "").trim().slice(0, 160);
      const eventKey = String(body.eventKey || "custom").trim().slice(0, 80);
      const customVarsRaw =
        body.customVariables && typeof body.customVariables === "object"
          ? (body.customVariables as Record<string, any>)
          : {};

      if (!subjectTpl || !bodyHtmlTpl) {
        return jsonResponse(
          400,
          { success: false, message: "ইমেইল Subject এবং Body উভয়ই আবশ্যক।" },
          headers
        );
      }
      if (rawRecipients.length === 0) {
        return jsonResponse(
          400,
          { success: false, message: "অন্তত একজন প্রাপকের ইমেইল ঠিকানা নির্বাচন বা প্রদান করুন।" },
          headers
        );
      }

      const validRecipients: Array<{ email: string; name: string; userId: string }> = [];
      const seen = new Set<string>();
      let invalidCount = 0;

      for (const item of rawRecipients) {
        const email = String(typeof item === "string" ? item : item?.email || "")
          .trim()
          .toLowerCase();
        if (!isValidEmailFormat(email)) {
          invalidCount += 1;
          continue;
        }
        if (seen.has(email)) continue;
        seen.add(email);
        validRecipients.push({
          email,
          name: String((typeof item === "object" ? item?.name : "") || "সম্মানিত শিক্ষার্থী")
            .trim()
            .slice(0, 160),
          userId: String((typeof item === "object" ? item?.userId : "") || "")
            .trim()
            .slice(0, 128),
        });
      }

      if (validRecipients.length === 0) {
        return jsonResponse(
          400,
          {
            success: false,
            total: 0,
            sentCount: 0,
            failedCount: 0,
            invalidCount,
            results: [],
            message: "কোনো বৈধ ইমেইল ঠিকানা পাওয়া যায়নি।",
          },
          headers
        );
      }

      const MAX_BULK_RECIPIENTS = 100;
      if (validRecipients.length > MAX_BULK_RECIPIENTS) {
        return jsonResponse(
          400,
          {
            success: false,
            total: validRecipients.length,
            sentCount: 0,
            failedCount: 0,
            invalidCount,
            results: [],
            message: `এক ব্যাচে সর্বোচ্চ ${MAX_BULK_RECIPIENTS} জনকে ইমেইল পাঠানো যাবে (Resend Free সীমা: দিনে ১০০টি)।`,
          },
          headers
        );
      }

      if (!(process.env.RESEND_API_KEY || "").trim()) {
        return jsonResponse(
          503,
          {
            success: false,
            configured: false,
            total: validRecipients.length,
            sentCount: 0,
            failedCount: validRecipients.length,
            invalidCount,
            results: [],
            message:
              "Netlify-তে RESEND_API_KEY কনফিগার করা হয়নি। Site configuration → Environment variables-এ API Key সেট করে Redeploy করুন।",
          },
          headers
        );
      }

      const config = await loadEmailConfig(adminUser.idToken, body.emailConfigSnapshot);
      const baseVars: Record<string, string> = {};
      for (const [k, v] of Object.entries(customVarsRaw)) {
        if (v !== undefined && v !== null) baseVars[k] = String(v).slice(0, 500);
      }

      const isBulk = validRecipients.length > 1;
      const referenceType = isBulk ? "bulk_email" : "manual_compose";
      const batchId = `${isBulk ? "bulk" : "manual"}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const emailTypeLabel = templateName
        ? `${templateName}${isBulk ? " (Bulk)" : " (Manual)"}`
        : isBulk
          ? "Bulk Email"
          : "Manual Email";

      const results: Array<{
        email: string;
        name: string;
        success: boolean;
        messageId?: string;
        error?: string;
        logId?: string;
      }> = [];

      const CHUNK_SIZE = 5;
      for (let i = 0; i < validRecipients.length; i += CHUNK_SIZE) {
        const chunk = validRecipients.slice(i, i + CHUNK_SIZE);
        const chunkResults = await Promise.all(
          chunk.map(async (recipient, offset) => {
            const idx = i + offset;
            const nowIso = new Date().toISOString();
            const mergedVars: Record<string, string> = {
              websiteName: config.websiteName,
              websiteUrl: config.websiteUrl,
              ...baseVars,
              userName: recipient.name || "সম্মানিত শিক্ষার্থী",
              userEmail: recipient.email,
            };

            const renderedSubject = subjectTpl
              .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) =>
                String(mergedVars[k] || (k === "adminNote" ? "" : "প্রযোজ্য নয়"))
              )
              .slice(0, 300);

            const { html, text } = buildEmailHtml(
              bodyHtmlTpl,
              mergedVars,
              config.websiteName,
              config.websiteUrl
            );

            const sendRes = await sendViaResendApi({
              from: `${config.senderName} <${config.senderEmail}>`,
              to: recipient.email,
              replyTo: config.replyToEmail,
              subject: renderedSubject,
              html,
              text,
            });

            const logId = `log_m_${Date.now()}_${idx}_${crypto.randomBytes(2).toString("hex")}`;
            const sentIso = sendRes.ok ? new Date().toISOString() : "";

            await firestoreRestSetDoc(
              `emailLogs/${encodeURIComponent(logId)}`,
              {
                id: logId,
                eventKey,
                idempotencyKey: `${referenceType}__${batchId}__${idx}`.slice(0, 120),
                userId: recipient.userId,
                userName: recipient.name,
                userEmail: recipient.email.slice(0, 254),
                subject: renderedSubject,
                emailType: emailTypeLabel.slice(0, 160),
                templateId,
                templateName,
                referenceType,
                referenceId: batchId,
                status: sendRes.ok ? "sent" : "failed",
                providerMessageId: String(sendRes.id || "").slice(0, 160),
                failureReason: String(sendRes.error || "").slice(0, 1000),
                isManualResend: false,
                renderedHtml: html.slice(0, 60000),
                triggeredBy: adminUser.email.slice(0, 160),
                createdAt: nowIso,
                sentAt: sentIso,
              },
              adminUser.idToken
            ).catch(() => false);

            return {
              email: recipient.email,
              name: recipient.name,
              success: sendRes.ok,
              messageId: sendRes.id,
              error: sendRes.error,
              logId,
            };
          })
        );
        results.push(...chunkResults);
      }

      const sentCount = results.filter((r) => r.success).length;
      const failedCount = results.filter((r) => !r.success).length;
      const allOk = failedCount === 0 && sentCount > 0;

      return jsonResponse(
        sentCount > 0 ? 200 : 502,
        {
          success: sentCount > 0,
          configured: true,
          batchId,
          total: validRecipients.length,
          sentCount,
          failedCount,
          invalidCount,
          results,
          message: allOk
            ? `${sentCount} জন প্রাপকের কাছে ইমেইল সফলভাবে পাঠানো হয়েছে।`
            : sentCount > 0
              ? `${sentCount}টি সফল, ${failedCount}টি ব্যর্থ হয়েছে। ব্যর্থ ইমেইলগুলো Email Logs থেকে পুনরায় পাঠাতে পারবেন।`
              : `কোনো ইমেইল পাঠানো যায়নি (${failedCount}টি ব্যর্থ)। Email Logs-এ কারণ দেখুন।`,
        },
        headers
      );
    }

    return jsonResponse(404, { success: false, message: "অজানা Email API রুট।" }, headers);
  } catch (err: any) {
    console.error("Netlify email-api error:", err);
    return jsonResponse(
      500,
      { success: false, message: err?.message || "সার্ভার ইমেইল প্রক্রিয়াকরণে ত্রুটি হয়েছে।" },
      headers
    );
  }
};
