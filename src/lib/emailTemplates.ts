/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EmailConfig, EmailEventKey, EmailTemplate } from '../types';

export interface EmailVariableDefinition {
  key: string;
  token: string;
  labelBn: string;
  descriptionBn: string;
  sampleValue: string;
  fallbackValue?: string;
  critical?: boolean;
}

export const EMAIL_VARIABLES: EmailVariableDefinition[] = [
  {
    key: 'userName',
    token: '{{userName}}',
    labelBn: 'ইউজারের নাম',
    descriptionBn: 'সংশ্লিষ্ট শিক্ষার্থীর পূর্ণ নাম।',
    sampleValue: 'রাফি আহমেদ',
    fallbackValue: 'সম্মানিত শিক্ষার্থী',
  },
  {
    key: 'userEmail',
    token: '{{userEmail}}',
    labelBn: 'ইউজারের ইমেইল',
    descriptionBn: 'যে ইমেইল ঠিকানায় বার্তাটি পাঠানো হচ্ছে।',
    sampleValue: 'student@example.com',
    critical: true,
  },
  {
    key: 'serviceName',
    token: '{{serviceName}}',
    labelBn: 'সার্ভিস বা কোর্সের নাম',
    descriptionBn: 'কেনা প্রিমিয়াম প্যাকেজ বা Job Exam Batch কোর্সের নাম।',
    sampleValue: '৪৭তম বিসিএস প্রিলিমিনারি মডেল টেস্ট ব্যাচ',
    critical: true,
  },
  {
    key: 'amount',
    token: '{{amount}}',
    labelBn: 'পেমেন্টের পরিমাণ',
    descriptionBn: 'অনুমোদিত টাকার পরিমাণ (যেমন: ৳ ৫০০)।',
    sampleValue: '৳ ৫০০',
    critical: true,
  },
  {
    key: 'transactionId',
    token: '{{transactionId}}',
    labelBn: 'ট্রানজেকশন আইডি (TrxID)',
    descriptionBn: 'মোবাইল ব্যাংকিং বা পেমেন্ট গেটওয়ের রেফারেন্স আইডি।',
    sampleValue: 'TXN9K2P4L8',
    critical: true,
  },
  {
    key: 'paymentDate',
    token: '{{paymentDate}}',
    labelBn: 'পেমেন্টের তারিখ',
    descriptionBn: 'পেমেন্ট অনুমোদন বা প্রক্রিয়াকরণের তারিখ ও সময়।',
    sampleValue: '২১ ডিসেম্বর, ২০২৬',
    critical: true,
  },
  {
    key: 'websiteName',
    token: '{{websiteName}}',
    labelBn: 'ওয়েবসাইটের নাম',
    descriptionBn: 'আপনার প্ল্যাটফর্মের নাম (ডিফল্ট: Medha Exam)।',
    sampleValue: 'Medha Exam',
    fallbackValue: 'Medha Exam',
  },
  {
    key: 'websiteUrl',
    token: '{{websiteUrl}}',
    labelBn: 'ওয়েবসাইটের লিংক',
    descriptionBn: 'ওয়েবসাইটের প্রধান ঠিকানা (https:// সহ)।',
    sampleValue: 'https://medhaexam.site',
    fallbackValue: 'https://medhaexam.site',
  },
  {
    key: 'adminNote',
    token: '{{adminNote}}',
    labelBn: 'অ্যাডমিন মন্তব্য',
    descriptionBn: 'বাতিল বা অনুমোদনের সময় অ্যাডমিনের লেখা ঐচ্ছিক বার্তা।',
    sampleValue: 'আপনার ট্রানজেকশন সফলভাবে যাচাই করা হয়েছে।',
    fallbackValue: '',
  },
];

export interface EmailEventTypeMeta {
  key: EmailEventKey;
  label: string;
  labelBn: string;
  descriptionBn: string;
  colorClass: string;
}

export const EMAIL_EVENT_TYPES: EmailEventTypeMeta[] = [
  {
    key: 'payment_approved',
    label: 'Payment Successful',
    labelBn: 'পেমেন্ট সফল (অনুমোদিত)',
    descriptionBn: 'পেমেন্ট রিকোয়েস্ট Approved হলে স্বয়ংক্রিয়ভাবে পাঠানো হয়।',
    colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    key: 'payment_rejected',
    label: 'Payment Rejected',
    labelBn: 'পেমেন্ট বাতিল',
    descriptionBn: 'পেমেন্ট রিকোয়েস্ট বা কোর্স পেমেন্ট Rejected হলে পাঠানো হয়।',
    colorClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
  {
    key: 'course_purchase_confirmed',
    label: 'Course Purchase Confirmation',
    labelBn: 'কোর্স ক্রয় নিশ্চিতকরণ',
    descriptionBn: 'Job Exam Batch কোর্স পেমেন্ট Approved হলে পাঠানো হয়।',
    colorClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  {
    key: 'premium_activated',
    label: 'Premium Service Activated',
    labelBn: 'প্রিমিয়াম সার্ভিস সক্রিয়',
    descriptionBn: 'প্রিমিয়াম মেম্বারশিপ সক্রিয় হওয়ার পর পাঠানো হয়।',
    colorClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  {
    key: 'important_announcement',
    label: 'Important Announcement',
    labelBn: 'গুরুত্বপূর্ণ ঘোষণা',
    descriptionBn: 'জরুরি নোটিশ, রুটিন বা বিশেষ ঘোষণা পাঠানোর জন্য।',
    colorClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  },
  {
    key: 'custom',
    label: 'Custom Template',
    labelBn: 'কাস্টম টেমপ্লেট',
    descriptionBn: 'ভবিষ্যতে অ্যাডমিন কর্তৃক নির্ধারিত নিজস্ব ইভেন্ট বা ঘোষণার জন্য।',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
];

export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  enabled: true,
  senderName: 'Medha Exam',
  senderEmail: 'noreply@medhaexam.site',
  replyToEmail: 'support@medhaexam.site',
  websiteName: 'Medha Exam',
  websiteUrl: 'https://medhaexam.site',
};

export function getEventMeta(eventKey: string): EmailEventTypeMeta {
  return (
    EMAIL_EVENT_TYPES.find((t) => t.key === eventKey) || {
      key: 'custom',
      label: eventKey || 'Custom',
      labelBn: eventKey || 'কাস্টম টেমপ্লেট',
      descriptionBn: 'কাস্টম ইমেইল ইভেন্ট।',
      colorClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    }
  );
}

export function buildSampleVariables(config?: Partial<EmailConfig>): Record<string, string> {
  const vars: Record<string, string> = {};
  EMAIL_VARIABLES.forEach((v) => {
    vars[v.key] = v.sampleValue;
  });
  if (config?.websiteName) vars.websiteName = config.websiteName;
  if (config?.websiteUrl) vars.websiteUrl = config.websiteUrl;
  return vars;
}

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHttpUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return 'https://medhaexam.site';
}

export interface RenderedEmailResult {
  subject: string;
  html: string;
  text: string;
  missingVariables: string[];
  unknownVariables: string[];
}

const KNOWN_VAR_SET = new Set(EMAIL_VARIABLES.map((v) => v.key));

export function extractTemplateVariables(content: string): string[] {
  const found = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content || '')) !== null) {
    if (match[1]) found.add(match[1]);
  }
  return Array.from(found);
}

export function wrapEmailLayout(innerHtml: string, websiteName: string, websiteUrl: string): string {
  const safeName = escapeHtml(websiteName || 'Medha Exam');
  const safeUrl = sanitizeHttpUrl(websiteUrl || 'https://medhaexam.site');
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
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d1fae5;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#059669 0%,#0284c7 100%);padding:22px 28px;text-align:center;">
              <div style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:0.2px;">${safeName}</div>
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

export function stripHtmlToText(html: string): string {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function renderEmailTemplate(
  template: Pick<EmailTemplate, 'subject' | 'bodyHtml' | 'bodyText'>,
  variables: Record<string, string | number | null | undefined>,
  options?: { strictEmptyFallback?: string; includeLayout?: boolean }
): RenderedEmailResult {
  const missingSet = new Set<string>();
  const unknownSet = new Set<string>();
  const fallbackEmpty = options?.strictEmptyFallback ?? 'প্রযোজ্য নয়';

  const resolveVar = (rawKey: string, forHtml: boolean): string => {
    const key = rawKey.trim();
    if (!KNOWN_VAR_SET.has(key)) {
      unknownSet.add(key);
    }

    const def = EMAIL_VARIABLES.find((v) => v.key === key);
    const rawVal = variables[key];
    const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : '';

    if (strVal.length > 0) {
      if (key === 'websiteUrl') {
        const safeUrl = sanitizeHttpUrl(strVal);
        return forHtml ? escapeHtml(safeUrl) : safeUrl;
      }
      return forHtml ? escapeHtml(strVal) : strVal;
    }

    if (def?.fallbackValue !== undefined && def.fallbackValue !== '') {
      return forHtml ? escapeHtml(def.fallbackValue) : def.fallbackValue;
    }

    if (key === 'adminNote') {
      return '';
    }

    missingSet.add(key);
    return forHtml ? escapeHtml(fallbackEmpty) : fallbackEmpty;
  };

  const replaceTokens = (source: string, forHtml: boolean): string =>
    String(source || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) =>
      resolveVar(key, forHtml)
    );

  const renderedSubject = replaceTokens(template.subject || '', false)
    .replace(/\s{2,}/g, ' ')
    .trim();

  const rawBodyHtml = template.bodyHtml || '';
  const bodyHasHtmlDoc = /<html[\s>]/i.test(rawBodyHtml);
  const replacedBodyHtml = replaceTokens(rawBodyHtml, true);

  const websiteName = String(variables.websiteName || DEFAULT_EMAIL_CONFIG.websiteName).trim();
  const websiteUrl = sanitizeHttpUrl(String(variables.websiteUrl || DEFAULT_EMAIL_CONFIG.websiteUrl));

  const finalHtml =
    options?.includeLayout === false || bodyHasHtmlDoc
      ? replacedBodyHtml
      : wrapEmailLayout(replacedBodyHtml, websiteName, websiteUrl);

  const finalText = template.bodyText?.trim()
    ? replaceTokens(template.bodyText, false)
    : stripHtmlToText(replacedBodyHtml);

  return {
    subject: renderedSubject,
    html: finalHtml,
    text: finalText,
    missingVariables: Array.from(missingSet),
    unknownVariables: Array.from(unknownSet),
  };
}

export function getDefaultEmailTemplates(updatedBy: string = 'system'): EmailTemplate[] {
  const now = new Date().toISOString();
  const baseVars = EMAIL_VARIABLES.map((v) => v.key);

  return [
    {
      id: 'tpl_payment_approved',
      name: 'Payment Successful',
      eventKey: 'payment_approved',
      description: 'ম্যানুয়াল বা অটোমেটিক পেমেন্ট Approved হওয়ার পর শিক্ষার্থীকে নিশ্চিতকরণ ইমেইল।',
      isActive: true,
      isDefault: true,
      subject: 'পেমেন্ট সফল হয়েছে — {{serviceName}} | {{websiteName}}',
      bodyHtml: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">অভিনন্দন, {{userName}}! আপনার পেমেন্ট সফলভাবে অনুমোদিত হয়েছে</h2>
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
      availableVariables: baseVars,
      createdAt: now,
      updatedAt: now,
      updatedBy,
    },
    {
      id: 'tpl_payment_rejected',
      name: 'Payment Rejected',
      eventKey: 'payment_rejected',
      description: 'কোনো পেমেন্ট রিকোয়েস্ট বাতিল (Rejected) করা হলে শিক্ষার্থীকে তথ্য জানানোর ইমেইল।',
      isActive: true,
      isDefault: true,
      subject: 'পেমেন্ট যাচাইকরণ আপডেট — {{serviceName}} | {{websiteName}}',
      bodyHtml: `<h2 style="margin:0 0 12px 0;color:#be123c;font-size:20px;">পেমেন্টটি অনুমোদন করা সম্ভব হয়নি</h2>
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
      availableVariables: baseVars,
      createdAt: now,
      updatedAt: now,
      updatedBy,
    },
    {
      id: 'tpl_course_purchase_confirmed',
      name: 'Course Purchase Confirmation',
      eventKey: 'course_purchase_confirmed',
      description: 'Job Exam Batch কোর্সের পেমেন্ট Approved হলে কোর্স অ্যাক্সেস কনফার্মেশন ইমেইল।',
      isActive: true,
      isDefault: true,
      subject: 'কোর্স ভর্তি নিশ্চিত হয়েছে: {{serviceName}} | {{websiteName}}',
      bodyHtml: `<h2 style="margin:0 0 12px 0;color:#0284c7;font-size:20px;">স্বাগতম! আপনার কোর্স ভর্তি নিশ্চিত হয়েছে</h2>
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
      availableVariables: baseVars,
      createdAt: now,
      updatedAt: now,
      updatedBy,
    },
    {
      id: 'tpl_premium_activated',
      name: 'Premium Service Activated',
      eventKey: 'premium_activated',
      description: 'শিক্ষার্থীর অ্যাকাউন্টে প্রিমিয়াম মেম্বারশিপ সক্রিয় হলে শুভেচ্ছা ও তথ্য ইমেইল।',
      isActive: true,
      isDefault: true,
      subject: 'আপনার প্রিমিয়াম মেম্বারশিপ সক্রিয় হয়েছে | {{websiteName}}',
      bodyHtml: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">প্রিমিয়াম মেম্বারশিপ সক্রিয় হয়েছে!</h2>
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
      availableVariables: baseVars,
      createdAt: now,
      updatedAt: now,
      updatedBy,
    },
    {
      id: 'tpl_important_announcement',
      name: 'Important Announcement',
      eventKey: 'important_announcement',
      description: 'গুরুত্বপূর্ণ নোটিশ, পরীক্ষার রুটিন বা বিশেষ ঘোষণা পাঠানোর জন্য রেডি টেমপ্লেট।',
      isActive: true,
      isDefault: true,
      subject: 'গুরুত্বপূর্ণ ঘোষণা — {{websiteName}}',
      bodyHtml: `<h2 style="margin:0 0 12px 0;color:#0284c7;font-size:20px;">গুরুত্বপূর্ণ ঘোষণা</h2>
<p style="margin:0 0 14px 0;">প্রিয় <strong>{{userName}}</strong>,</p>
<p style="margin:0 0 16px 0;">{{websiteName}}-এর পক্ষ থেকে আপনার জন্য একটি গুরুত্বপূর্ণ আপডেট রয়েছে। অনুগ্রহ করে নিচের তথ্যটি মনোযোগ সহকারে পড়ুন:</p>
<div style="background-color:#f8fafc;border-left:4px solid #059669;padding:14px 16px;border-radius:8px;margin:0 0 20px 0;font-size:14px;color:#334155;">
  {{adminNote}}
</div>
<p style="margin:0 0 18px 0;">বিস্তারিত জানতে নিচের বাটনে ক্লিক করে ওয়েবসাইটে ভিজিট করুন।</p>
<div style="text-align:center;margin:22px 0;">
  <a href="{{websiteUrl}}" style="display:inline-block;background-color:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:10px;font-size:15px;">বিস্তারিত দেখুন</a>
</div>`,
      availableVariables: baseVars,
      createdAt: now,
      updatedAt: now,
      updatedBy,
    },
  ];
}
