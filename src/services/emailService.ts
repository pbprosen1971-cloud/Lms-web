/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  EmailConfig,
  EmailEventKey,
  EmailLog,
  EmailTemplate,
} from '../types';
import {
  DEFAULT_EMAIL_CONFIG,
  getDefaultEmailTemplates,
} from '../lib/emailTemplates';
import { safeTimestampToString } from '../lib/dateUtils';

export interface EmailServerStatus {
  configured: boolean;
  provider: string;
  fromEmail: string;
  cloudFunctionsRecommended: boolean;
  message: string;
}

export interface EmailApiResponse {
  success: boolean;
  configured?: boolean;
  duplicate?: boolean;
  messageId?: string;
  logId?: string;
  message: string;
  error?: string;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('ইমেইল অ্যাকশনের জন্য অ্যাডমিন লগইন প্রয়োজন।');
  }
  const idToken = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

// ==========================================
// 1. EMAIL TEMPLATES (Firestore: emailTemplates)
// ==========================================

export function subscribeEmailTemplates(
  callback: (templates: EmailTemplate[]) => void
): Unsubscribe {
  const q = query(collection(db, 'emailTemplates'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: EmailTemplate[] = [];
      snapshot.forEach((d) => {
        list.push({ ...(d.data() as EmailTemplate), id: d.id });
      });
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to emailTemplates:', err);
      callback([]);
    }
  );
}

export async function saveEmailTemplate(
  template: Omit<EmailTemplate, 'createdAt' | 'updatedAt'> & {
    createdAt?: string;
    updatedAt?: string;
  },
  adminIdentity: string
): Promise<EmailTemplate> {
  const nowIso = new Date().toISOString();
  const id = (template.id || `tpl_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const record: EmailTemplate = {
    id,
    name: String(template.name || '').trim().slice(0, 160),
    eventKey: String(template.eventKey || 'custom').trim().slice(0, 80),
    subject: String(template.subject || '').trim().slice(0, 300),
    bodyHtml: String(template.bodyHtml || '').slice(0, 100000),
    bodyText: String(template.bodyText || '').slice(0, 50000),
    description: String(template.description || '').trim().slice(0, 500),
    isActive: Boolean(template.isActive),
    isDefault: Boolean(template.isDefault),
    availableVariables: Array.isArray(template.availableVariables)
      ? template.availableVariables.slice(0, 20)
      : [],
    createdAt: template.createdAt || nowIso,
    updatedAt: nowIso,
    updatedBy: adminIdentity || 'Admin',
  };

  await setDoc(doc(db, 'emailTemplates', id), record, { merge: true });
  return record;
}

export async function toggleEmailTemplateActive(
  templateId: string,
  isActive: boolean,
  adminIdentity: string
): Promise<void> {
  await updateDoc(doc(db, 'emailTemplates', templateId), {
    isActive: Boolean(isActive),
    updatedAt: new Date().toISOString(),
    updatedBy: adminIdentity || 'Admin',
  });
}

export async function deleteEmailTemplate(templateId: string): Promise<void> {
  await deleteDoc(doc(db, 'emailTemplates', templateId));
}

export async function seedDefaultEmailTemplates(adminIdentity: string): Promise<number> {
  const defaults = getDefaultEmailTemplates(adminIdentity);
  let created = 0;
  for (const tpl of defaults) {
    const ref = doc(db, 'emailTemplates', tpl.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, tpl);
      created += 1;
    }
  }
  return created;
}

// ==========================================
// 2. EMAIL CONFIG (Firestore: siteSettings/emailConfig)
// ==========================================

const EMAIL_CONFIG_CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedEmailConfig: Partial<EmailConfig> | null = null;
let cachedEmailConfigAt = 0;

function getCachedEmailConfigSnapshot(): Partial<EmailConfig> | null {
  if (cachedEmailConfig && Date.now() - cachedEmailConfigAt < EMAIL_CONFIG_CLIENT_CACHE_TTL_MS) {
    return cachedEmailConfig;
  }
  return null;
}

export function subscribeEmailConfig(
  callback: (config: EmailConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'siteSettings', 'emailConfig'),
    (snap) => {
      if (snap.exists()) {
        const merged = { ...DEFAULT_EMAIL_CONFIG, ...(snap.data() as Partial<EmailConfig>) };
        cachedEmailConfig = merged;
        cachedEmailConfigAt = Date.now();
        callback(merged);
      } else {
        cachedEmailConfig = DEFAULT_EMAIL_CONFIG;
        cachedEmailConfigAt = Date.now();
        callback(DEFAULT_EMAIL_CONFIG);
      }
    },
    (err) => {
      console.warn('Error subscribing to emailConfig:', err);
      callback(DEFAULT_EMAIL_CONFIG);
    }
  );
}

export async function saveEmailConfig(
  config: EmailConfig,
  adminIdentity: string
): Promise<void> {
  const payload: EmailConfig = {
    enabled: Boolean(config.enabled),
    senderName: String(config.senderName || 'Medha Exam').trim().slice(0, 120),
    senderEmail: String(config.senderEmail || 'noreply@medhaexam.site').trim().slice(0, 160),
    replyToEmail: String(config.replyToEmail || '').trim().slice(0, 160),
    websiteName: String(config.websiteName || 'Medha Exam').trim().slice(0, 120),
    websiteUrl: String(config.websiteUrl || 'https://medhaexam.site').trim().slice(0, 300),
    updatedAt: new Date().toISOString(),
    updatedBy: adminIdentity || 'Admin',
  };
  await setDoc(doc(db, 'siteSettings', 'emailConfig'), payload, { merge: true });
  cachedEmailConfig = payload;
  cachedEmailConfigAt = Date.now();
}

// ==========================================
// 3. EMAIL LOGS (Firestore: emailLogs)
// ==========================================

export function subscribeEmailLogs(
  callback: (logs: EmailLog[]) => void,
  maxItems: number = 150
): Unsubscribe {
  const q = query(
    collection(db, 'emailLogs'),
    orderBy('createdAt', 'desc'),
    limit(Math.min(Math.max(maxItems, 20), 300))
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: EmailLog[] = [];
      snapshot.forEach((d) => {
        list.push({ ...(d.data() as EmailLog), id: d.id });
      });
      callback(list);
    },
    (err) => {
      console.warn('Error subscribing to emailLogs:', err);
      callback([]);
    }
  );
}

// ==========================================
// 4. SERVER-SIDE EMAIL API CALLS (No API Key in Frontend)
// ==========================================

export async function fetchEmailServerStatus(): Promise<EmailServerStatus> {
  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch('/api/email/status', {
      method: 'GET',
      headers,
    });
    if (!res.ok) {
      return {
        configured: false,
        provider: 'Resend',
        fromEmail: '',
        cloudFunctionsRecommended: false,
        message: 'সার্ভার স্ট্যাটাস যাচাই করা যায়নি। Netlify Environment Variables (RESEND_API_KEY) ও Deploy অবস্থা পরীক্ষা করুন।',
      };
    }
    return (await res.json()) as EmailServerStatus;
  } catch {
    return {
      configured: false,
      provider: 'Resend',
      fromEmail: '',
      cloudFunctionsRecommended: true,
      message: 'ইমেইল সার্ভার কনফিগারেশন যাচাই করা সম্ভব হয়নি।',
    };
  }
}

export async function sendAdminTestEmail(params: {
  toEmail: string;
  template: Pick<EmailTemplate, 'id' | 'name' | 'eventKey' | 'subject' | 'bodyHtml' | 'bodyText'>;
  sampleVariables: Record<string, string>;
  emailConfigSnapshot?: Partial<EmailConfig>;
}): Promise<EmailApiResponse> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/email/send-test', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...params,
      emailConfigSnapshot: params.emailConfigSnapshot || getCachedEmailConfigSnapshot(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as EmailApiResponse;
  if (!res.ok) {
    return {
      success: false,
      configured: data.configured,
      message: data.message || 'টেস্ট ইমেইল পাঠানো যায়নি।',
      error: data.error,
      logId: data.logId,
    };
  }
  return data;
}

export async function triggerAutomatedEmailEvent(params: {
  eventKey: EmailEventKey | string;
  referenceType: 'payment_request' | 'job_exam_purchase' | 'announcement';
  referenceId: string;
  userId?: string;
  userName: string;
  userEmail: string;
  variables: Record<string, string>;
  templateId?: string;
}): Promise<EmailApiResponse> {
  try {
    if (!params.userEmail || !params.userEmail.includes('@')) {
      return {
        success: false,
        message: 'ইউজারের সঠিক ইমেইল ঠিকানা পাওয়া যায়নি।',
      };
    }

    // Load exact live template from Firestore (matching templateId, default ID, or eventKey)
    let templateSnapshot: {
      id: string;
      name: string;
      subject: string;
      bodyHtml: string;
      isActive: boolean;
    } | null = null;

    try {
      const defaultIdMap: Record<string, string> = {
        payment_approved: 'tpl_payment_approved',
        payment_rejected: 'tpl_payment_rejected',
        course_purchase_confirmed: 'tpl_course_purchase_confirmed',
        premium_activated: 'tpl_premium_activated',
        important_announcement: 'tpl_important_announcement',
      };

      const candidateId = params.templateId || defaultIdMap[params.eventKey];
      if (candidateId) {
        const snap = await getDoc(doc(db, 'emailTemplates', candidateId));
        if (snap.exists()) {
          const data = snap.data() as EmailTemplate;
          templateSnapshot = {
            id: snap.id,
            name: String(data.name || ''),
            subject: String(data.subject || ''),
            bodyHtml: String(data.bodyHtml || ''),
            isActive: data.isActive !== false,
          };
        }
      }

      if (!templateSnapshot && params.eventKey) {
        const q = query(
          collection(db, 'emailTemplates'),
          where('eventKey', '==', params.eventKey),
          limit(10)
        );
        const querySnap = await getDocs(q);
        const matched: EmailTemplate[] = [];
        querySnap.forEach((d) => {
          matched.push({ ...(d.data() as EmailTemplate), id: d.id });
        });
        if (matched.length > 0) {
          matched.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          const chosen = matched.find((t) => t.isActive !== false) || matched[0];
          templateSnapshot = {
            id: chosen.id,
            name: String(chosen.name || ''),
            subject: String(chosen.subject || ''),
            bodyHtml: String(chosen.bodyHtml || ''),
            isActive: chosen.isActive !== false,
          };
        }
      }
    } catch (tplErr: any) {
      console.warn('Could not preload email template snapshot:', tplErr?.message || tplErr);
    }

    if (templateSnapshot && templateSnapshot.isActive === false) {
      return {
        success: false,
        message: 'সংশ্লিষ্ট Email Template বর্তমানে Inactive অবস্থায় রয়েছে।',
      };
    }

    // Reuse live cached emailConfig to avoid unnecessary Firestore reads (429 quota protection)
    let emailConfigSnapshot: Partial<EmailConfig> | null = getCachedEmailConfigSnapshot();
    if (!emailConfigSnapshot) {
      try {
        const cfgSnap = await getDoc(doc(db, 'siteSettings', 'emailConfig'));
        if (cfgSnap.exists()) {
          emailConfigSnapshot = cfgSnap.data() as Partial<EmailConfig>;
          cachedEmailConfig = emailConfigSnapshot;
          cachedEmailConfigAt = Date.now();
        }
      } catch {}
    }

    const headers = await getAdminAuthHeaders();
    const res = await fetch('/api/email/send-event', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params,
        templateId: templateSnapshot?.id || params.templateId || '',
        templateSnapshot,
        emailConfigSnapshot,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as EmailApiResponse;
    return {
      success: Boolean(res.ok && data.success),
      configured: data.configured,
      duplicate: data.duplicate,
      messageId: data.messageId,
      logId: data.logId,
      message: data.message || (res.ok ? 'ইমেইল প্রক্রিয়াকরণ সম্পন্ন।' : 'ইমেইল পাঠানো যায়নি।'),
      error: data.error,
    };
  } catch (err: any) {
    // Non-blocking: never throw so payment approval is never disrupted
    console.warn('Non-blocking email trigger warning:', err?.message || err);
    return {
      success: false,
      message: 'ইমেইল ট্রিগার করা যায়নি, তবে মূল পেমেন্ট অ্যাকশন সফল হয়েছে।',
      error: err?.message,
    };
  }
}

export async function deleteEmailLog(logId: string): Promise<void> {
  if (!logId) return;
  await deleteDoc(doc(db, 'emailLogs', logId));
}

export async function resendEmailFromLog(
  log: EmailLog,
  emailConfigSnapshot?: Partial<EmailConfig>
): Promise<EmailApiResponse> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/email/resend', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      logId: log.id,
      emailConfigSnapshot: emailConfigSnapshot || getCachedEmailConfigSnapshot(),
      fallbackLog: {
        id: log.id,
        eventKey: log.eventKey,
        userId: log.userId || '',
        userName: log.userName || 'সম্মানিত শিক্ষার্থী',
        userEmail: log.userEmail,
        subject: log.subject,
        emailType: log.emailType || log.eventKey || 'Manual Resend',
        templateId: log.templateId || '',
        templateName: log.templateName || '',
        referenceType: log.referenceType || 'manual_resend',
        referenceId: log.referenceId || log.id,
        renderedHtml: log.renderedHtml || '',
      },
    }),
  });
  const data = (await res.json().catch(() => ({}))) as EmailApiResponse;
  if (!res.ok) {
    return {
      success: false,
      configured: data.configured,
      message: data.message || 'ইমেইল পুনরায় পাঠানো যায়নি।',
      error: data.error,
    };
  }
  // Client-side guarantee: remove original failed log after successful resend
  if (data.success && log.status === 'failed' && log.id) {
    await deleteDoc(doc(db, 'emailLogs', log.id)).catch(() => {});
  }
  return data;
}

// ==========================================
// 5. MANUAL & BULK EMAIL SENDING
// ==========================================

export const EMAIL_USER_BATCH_SIZE = 50;

export interface RegisteredEmailUser {
  id: string;
  name: string;
  email: string;
  isPremium: boolean;
  createdAtIso: string;
  createdAtMs: number;
}

export interface ManualEmailRecipient {
  email: string;
  name?: string;
  userId?: string;
}

export interface ManualEmailSendResultItem {
  email: string;
  name: string;
  success: boolean;
  messageId?: string;
  error?: string;
  logId?: string;
}

export interface ManualEmailSendResponse {
  success: boolean;
  configured?: boolean;
  batchId?: string;
  total: number;
  sentCount: number;
  failedCount: number;
  invalidCount: number;
  results: ManualEmailSendResultItem[];
  message: string;
}

/**
 * Fetches registered users with valid emails (bounded for Firestore quota safety),
 * normalizes mixed registration date formats (ISO string / Firestore Timestamp / Date),
 * deduplicates by email (keeping earliest registration), and sorts strictly by
 * registration date ascending (oldest first) for 50-per-batch loading.
 */
export async function fetchRegisteredEmailUsers(maxUsers: number = 2000): Promise<RegisteredEmailUser[]> {
  const snap = await getDocs(query(collection(db, 'users'), limit(maxUsers)));
  const emailMap = new Map<string, RegisteredEmailUser>();

  snap.forEach((d) => {
    const data = d.data() as Record<string, any>;
    const email = String(data.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return;
    }

    const rawCreated = data.createdAt ?? data.joinedDate ?? data.registeredAt ?? '';
    const createdAtIso = safeTimestampToString(rawCreated, '');
    const parsedMs = createdAtIso ? new Date(createdAtIso).getTime() : NaN;
    const createdAtMs = Number.isFinite(parsedMs) ? parsedMs : Number.MAX_SAFE_INTEGER;

    const expiry = data.isPremiumExpiryDate || data.inPremiumExpiryDate;
    const isPremium = Boolean(
      data.isPremium && (!expiry || new Date(expiry).getTime() > Date.now())
    );

    const candidate: RegisteredEmailUser = {
      id: d.id,
      name: String(data.name || data.displayName || 'সম্মানিত শিক্ষার্থী').trim(),
      email,
      isPremium,
      createdAtIso,
      createdAtMs,
    };

    const existing = emailMap.get(email);
    if (!existing) {
      emailMap.set(email, candidate);
    } else if (
      candidate.createdAtMs < existing.createdAtMs ||
      (candidate.createdAtMs === existing.createdAtMs && candidate.id.localeCompare(existing.id) < 0)
    ) {
      emailMap.set(email, candidate);
    }
  });

  const users = Array.from(emailMap.values());
  users.sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.id.localeCompare(b.id);
  });
  return users;
}

export async function sendManualOrBulkEmail(params: {
  recipients: ManualEmailRecipient[];
  subject: string;
  bodyHtml: string;
  templateId?: string;
  templateName?: string;
  eventKey?: string;
  customVariables?: Record<string, string>;
  emailConfigSnapshot?: Partial<EmailConfig>;
}): Promise<ManualEmailSendResponse> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/email/send-manual', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...params,
      emailConfigSnapshot: params.emailConfigSnapshot || getCachedEmailConfigSnapshot(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ManualEmailSendResponse>;
  if (!res.ok) {
    return {
      success: false,
      configured: data.configured,
      batchId: data.batchId,
      total: data.total ?? params.recipients.length,
      sentCount: data.sentCount ?? 0,
      failedCount: data.failedCount ?? 0,
      invalidCount: data.invalidCount ?? 0,
      results: Array.isArray(data.results) ? data.results : [],
      message: data.message || 'ইমেইল পাঠানো যায়নি।',
    };
  }
  return {
    success: Boolean(data.success),
    configured: data.configured,
    batchId: data.batchId,
    total: data.total ?? params.recipients.length,
    sentCount: data.sentCount ?? 0,
    failedCount: data.failedCount ?? 0,
    invalidCount: data.invalidCount ?? 0,
    results: Array.isArray(data.results) ? data.results : [],
    message: data.message || 'ইমেইল পাঠানোর প্রক্রিয়া সম্পন্ন হয়েছে।',
  };
}

