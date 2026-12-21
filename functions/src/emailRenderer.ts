/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-side email renderer with strict HTML escaping and safe fallback handling.
 */

export interface EmailTemplateDoc {
  id: string;
  name: string;
  eventKey: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  isActive: boolean;
}

export const FALLBACK_DEFAULTS: Record<string, string> = {
  userName: "সম্মানিত শিক্ষার্থী",
  websiteName: "Medha Exam",
  websiteUrl: "https://medhaexam.site",
  adminNote: "",
};

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeHttpUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return "https://medhaexam.site";
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = (email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) && trimmed.length <= 254;
}

export function stripHtmlToText(html: string): string {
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

export function wrapEmailLayout(
  innerHtml: string,
  websiteName: string,
  websiteUrl: string
): string {
  const safeName = escapeHtml(websiteName || "Medha Exam");
  const safeUrl = sanitizeHttpUrl(websiteUrl || "https://medhaexam.site");

  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName}</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet" />
</head>
<body style="margin:0;padding:0;background-color:#f0fdf4;font-family:'Hind Siliguri','Noto Sans Bengali',Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f0fdf4;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d1fae5;">
          <tr>
            <td style="background:linear-gradient(135deg,#059669 0%,#0284c7 100%);padding:22px 28px;text-align:center;">
              <div style="font-size:22px;font-weight:700;color:#ffffff;">${safeName}</div>
              <div style="font-size:12px;color:#e0f2fe;margin-top:4px;">সরকারি চাকরি ও বিসিএস প্রস্তুতি পোর্টাল</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 22px 28px;font-size:15px;line-height:1.7;color:#1e293b;">
              ${innerHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;text-align:center;font-size:12px;color:#64748b;line-height:1.6;">
              <div>এই ইমেইলটি স্বয়ংক্রিয়ভাবে <strong style="color:#0f172a;">${safeName}</strong> থেকে পাঠানো হয়েছে।</div>
              <div style="margin-top:4px;">
                <a href="${safeUrl}" style="color:#0284c7;text-decoration:none;font-weight:600;">${escapeHtml(safeUrl)}</a>
              </div>
              <div style="margin-top:8px;color:#94a3b8;font-size:11px;">© ${new Date().getFullYear()} ${safeName}. সর্বস্বত্ব সংরক্ষিত।</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderTemplate(
  template: Pick<EmailTemplateDoc, "subject" | "bodyHtml" | "bodyText">,
  variables: Record<string, string | number | null | undefined>
): { subject: string; html: string; text: string; missingVariables: string[] } {
  const missingSet = new Set<string>();

  const resolve = (rawKey: string, forHtml: boolean): string => {
    const key = rawKey.trim();
    const rawVal = variables[key];
    const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : "";

    if (strVal.length > 0) {
      if (key === "websiteUrl") {
        const safeUrl = sanitizeHttpUrl(strVal);
        return forHtml ? escapeHtml(safeUrl) : safeUrl;
      }
      return forHtml ? escapeHtml(strVal) : strVal;
    }

    if (Object.prototype.hasOwnProperty.call(FALLBACK_DEFAULTS, key)) {
      const fb = FALLBACK_DEFAULTS[key];
      return forHtml ? escapeHtml(fb) : fb;
    }

    missingSet.add(key);
    return forHtml ? escapeHtml("প্রযোজ্য নয়") : "প্রযোজ্য নয়";
  };

  const replaceTokens = (src: string, forHtml: boolean): string =>
    String(src || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) =>
      resolve(k, forHtml)
    );

  const subject = replaceTokens(template.subject, false).replace(/\s{2,}/g, " ").trim();
  const rawBody = template.bodyHtml || "";
  const replacedBody = replaceTokens(rawBody, true);
  const websiteName = String(variables.websiteName || FALLBACK_DEFAULTS.websiteName).trim();
  const websiteUrl = sanitizeHttpUrl(String(variables.websiteUrl || FALLBACK_DEFAULTS.websiteUrl));

  const html = /<html[\s>]/i.test(rawBody)
    ? replacedBody
    : wrapEmailLayout(replacedBody, websiteName, websiteUrl);

  const text = template.bodyText && template.bodyText.trim()
    ? replaceTokens(template.bodyText, false)
    : stripHtmlToText(replacedBody);

  return {
    subject,
    html,
    text,
    missingVariables: Array.from(missingSet),
  };
}

export function formatBengaliDate(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime())) return new Date().toISOString().split("T")[0];
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d);
  } catch {
    return d.toISOString().split("T")[0];
  }
}

export function getFallbackTemplate(eventKey: string): EmailTemplateDoc | null {
  switch (eventKey) {
    case "payment_approved":
      return {
        id: "tpl_payment_approved",
        name: "Payment Successful",
        eventKey: "payment_approved",
        isActive: true,
        subject: "পেমেন্ট সফল হয়েছে — {{serviceName}} | {{websiteName}}",
        bodyHtml: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">অভিনন্দন, {{userName}}!</h2>
<p style="margin:0 0 14px 0;">আপনার <strong>{{serviceName}}</strong> পেমেন্টটি সফলভাবে অনুমোদিত হয়েছে।</p>
<p style="margin:0 0 14px 0;">পরিমাণ: <strong>{{amount}}</strong> | TrxID: <strong>{{transactionId}}</strong> | তারিখ: <strong>{{paymentDate}}</strong></p>`,
      };
    case "course_purchase_confirmed":
      return {
        id: "tpl_course_purchase_confirmed",
        name: "Course Purchase Confirmation",
        eventKey: "course_purchase_confirmed",
        isActive: true,
        subject: "কোর্স ভর্তি নিশ্চিত হয়েছে: {{serviceName}} | {{websiteName}}",
        bodyHtml: `<h2 style="margin:0 0 12px 0;color:#0284c7;font-size:20px;">স্বাগতম, {{userName}}!</h2>
<p style="margin:0 0 14px 0;">আপনার <strong>{{serviceName}}</strong> কোর্সে ভর্তি নিশ্চিত হয়েছে এবং অ্যাক্সেস চালু করা হয়েছে।</p>
<p style="margin:0 0 14px 0;">পরিমাণ: <strong>{{amount}}</strong> | TrxID: <strong>{{transactionId}}</strong> | তারিখ: <strong>{{paymentDate}}</strong></p>`,
      };
    case "payment_rejected":
      return {
        id: "tpl_payment_rejected",
        name: "Payment Rejected",
        eventKey: "payment_rejected",
        isActive: true,
        subject: "পেমেন্ট যাচাইকরণ আপডেট — {{serviceName}} | {{websiteName}}",
        bodyHtml: `<h2 style="margin:0 0 12px 0;color:#be123c;font-size:20px;">পেমেন্টটি অনুমোদন করা সম্ভব হয়নি</h2>
<p style="margin:0 0 14px 0;">প্রিয় {{userName}}, আপনার <strong>{{serviceName}}</strong> (TrxID: {{transactionId}}) পেমেন্ট রিকোয়েস্টটি অনুমোদিত হয়নি।</p>
<p style="margin:0 0 14px 0;">মন্তব্য: {{adminNote}}</p>`,
      };
    case "premium_activated":
      return {
        id: "tpl_premium_activated",
        name: "Premium Service Activated",
        eventKey: "premium_activated",
        isActive: true,
        subject: "আপনার প্রিমিয়াম মেম্বারশিপ সক্রিয় হয়েছে | {{websiteName}}",
        bodyHtml: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">প্রিমিয়াম মেম্বারশিপ সক্রিয় হয়েছে!</h2>
<p style="margin:0 0 14px 0;">প্রিয় {{userName}}, আপনার <strong>{{serviceName}}</strong> সফলভাবে চালু করা হয়েছে।</p>`,
      };
    default:
      return null;
  }
}
