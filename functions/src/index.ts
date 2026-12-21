/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Medha Exam - Automated Email Notification System (Firebase Cloud Functions v2)
 * Uses Resend Email API with API key stored strictly in Firebase Secret Manager.
 *
 * Setup Commands:
 *   firebase functions:secrets:set RESEND_API_KEY
 *   firebase deploy --only functions
 */

import * as admin from "firebase-admin";
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret, defineString } from "firebase-functions/params";
import { Resend } from "resend";
import {
  EmailTemplateDoc,
  formatBengaliDate,
  getFallbackTemplate,
  isValidEmailAddress,
  renderTemplate,
} from "./emailRenderer";

admin.initializeApp();
const db = admin.firestore();

// Secrets & Parameters (NEVER hardcode API keys in source code)
const resendApiKey = defineSecret("RESEND_API_KEY");
const defaultFromEmail = defineString("RESEND_FROM_EMAIL", {
  default: "noreply@medhaexam.site",
});
const defaultFromName = defineString("RESEND_FROM_NAME", {
  default: "Medha Exam",
});

const PRIMARY_ADMIN_EMAIL = "pbprosen1971@gmail.com";

interface EmailConfigDoc {
  enabled?: boolean;
  senderName?: string;
  senderEmail?: string;
  replyToEmail?: string;
  websiteName?: string;
  websiteUrl?: string;
}

function assertVerifiedAdmin(auth?: { uid?: string; token?: Record<string, any> }) {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "অননুমোদিত অনুরোধ। অনুগ্রহ করে লগইন করুন।");
  }
  const email = String(auth.token?.email || "").toLowerCase().trim();
  const verified = auth.token?.email_verified === true;
  if (!verified || email !== PRIMARY_ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", "শুধুমাত্র ভেরিফায়েড অ্যাডমিন এই অ্যাকশনটি করতে পারবেন।");
  }
}

async function getEmailConfig(): Promise<Required<EmailConfigDoc>> {
  const snap = await db.doc("siteSettings/emailConfig").get();
  const data = (snap.exists ? snap.data() : {}) as EmailConfigDoc;
  return {
    enabled: data.enabled !== false,
    senderName: (data.senderName || defaultFromName.value() || "Medha Exam").trim(),
    senderEmail: (data.senderEmail || defaultFromEmail.value() || "noreply@medhaexam.site").trim(),
    replyToEmail: (data.replyToEmail || "").trim(),
    websiteName: (data.websiteName || "Medha Exam").trim(),
    websiteUrl: (data.websiteUrl || "https://medhaexam.site").trim(),
  };
}

async function getActiveTemplateForEvent(
  eventKey: string,
  preferredTemplateId?: string
): Promise<{ template: EmailTemplateDoc | null; skippedInactive: boolean }> {
  if (preferredTemplateId) {
    const prefSnap = await db.collection("emailTemplates").doc(preferredTemplateId).get();
    if (prefSnap.exists) {
      const data = prefSnap.data() as EmailTemplateDoc;
      if (data.isActive === false) {
        return { template: null, skippedInactive: true };
      }
      return { template: { ...data, id: prefSnap.id }, skippedInactive: false };
    }
  }

  const querySnap = await db
    .collection("emailTemplates")
    .where("eventKey", "==", eventKey)
    .limit(5)
    .get();

  if (!querySnap.empty) {
    const docs = querySnap.docs.map((d) => ({ ...(d.data() as EmailTemplateDoc), id: d.id }));
    const activeDoc = docs.find((d) => d.isActive !== false);
    if (activeDoc) {
      return { template: activeDoc, skippedInactive: false };
    }
    // Template(s) exist for this event, and Admin explicitly marked them Inactive
    return { template: null, skippedInactive: true };
  }

  return { template: getFallbackTemplate(eventKey), skippedInactive: false };
}

interface DispatchEmailArgs {
  eventKey: string;
  idempotencyKey: string;
  referenceType: "payment_request" | "job_exam_purchase" | "announcement" | "test" | "manual_resend";
  referenceId: string;
  userId?: string;
  userName: string;
  userEmail: string;
  variables: Record<string, string | number | null | undefined>;
  templateId?: string;
  overrideTemplate?: EmailTemplateDoc;
  isManualResend?: boolean;
  originalLogId?: string;
  triggeredBy?: string;
  bypassIdempotency?: boolean;
}

async function dispatchEmailWithResend(args: DispatchEmailArgs): Promise<{
  success: boolean;
  duplicate?: boolean;
  skipped?: boolean;
  logId?: string;
  messageId?: string;
  error?: string;
}> {
  const apiKey = resendApiKey.value();
  const config = await getEmailConfig();
  const nowIso = new Date().toISOString();

  if (!config.enabled && args.referenceType !== "test" && !args.isManualResend) {
    return { success: false, skipped: true, error: "ইমেইল সিস্টেম সেটিংস থেকে সাময়িকভাবে বন্ধ রাখা হয়েছে।" };
  }

  if (!isValidEmailAddress(args.userEmail)) {
    return { success: false, error: "ইউজারের সঠিক ইমেইল ঠিকানা পাওয়া যায়নি।" };
  }

  const eventRef = db.collection("emailEvents").doc(args.idempotencyKey);

  // Atomic idempotency guard (prevents duplicate sends on retries or concurrent triggers)
  if (!args.bypassIdempotency) {
    const acquired = await db.runTransaction(async (tx) => {
      const snap = await tx.get(eventRef);
      if (snap.exists) {
        const existing = snap.data() || {};
        if (existing.status === "sent" || existing.status === "processing") {
          return { ok: false, existingStatus: existing.status as string };
        }
        tx.update(eventRef, {
          status: "processing",
          attempts: admin.firestore.FieldValue.increment(1),
          updatedAt: nowIso,
        });
        return { ok: true };
      }
      tx.set(eventRef, {
        id: args.idempotencyKey,
        eventKey: args.eventKey,
        referenceType: args.referenceType,
        referenceId: args.referenceId,
        status: "processing",
        attempts: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      return { ok: true };
    });

    if (!acquired.ok) {
      return {
        success: true,
        duplicate: true,
        skipped: true,
      };
    }
  }

  // Resolve template
  let template: EmailTemplateDoc | null = args.overrideTemplate || null;
  if (!template) {
    const lookup = await getActiveTemplateForEvent(args.eventKey, args.templateId);
    if (lookup.skippedInactive) {
      if (!args.bypassIdempotency) {
        await eventRef.set(
          { status: "failed", lastError: "টেমপ্লেটটি Inactive অবস্থায় আছে।", updatedAt: new Date().toISOString() },
          { merge: true }
        );
      }
      return { success: false, skipped: true, error: "এই ইভেন্টের টেমপ্লেটটি বর্তমানে Inactive রয়েছে।" };
    }
    template = lookup.template;
  }

  if (!template) {
    const msg = "এই ইভেন্টের জন্য কোনো সক্রিয় Email Template পাওয়া যায়নি।";
    if (!args.bypassIdempotency) {
      await eventRef.set({ status: "failed", lastError: msg, updatedAt: new Date().toISOString() }, { merge: true });
    }
    return { success: false, error: msg };
  }

  const mergedVariables: Record<string, string | number | null | undefined> = {
    websiteName: config.websiteName,
    websiteUrl: config.websiteUrl,
    ...args.variables,
    userName: args.variables.userName || args.userName,
    userEmail: args.variables.userEmail || args.userEmail,
  };

  const rendered = renderTemplate(template, mergedVariables);
  const logRef = db.collection("emailLogs").doc(`log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  // Record initial Pending log
  await logRef.set({
    id: logRef.id,
    eventKey: args.eventKey,
    idempotencyKey: args.idempotencyKey,
    userId: args.userId || "",
    userName: args.userName || "শিক্ষার্থী",
    userEmail: args.userEmail.trim(),
    subject: rendered.subject,
    emailType: template.name || args.eventKey,
    templateId: template.id || "",
    templateName: template.name || "",
    referenceType: args.referenceType,
    referenceId: args.referenceId || "",
    status: "pending",
    providerMessageId: "",
    failureReason: "",
    isManualResend: Boolean(args.isManualResend),
    originalLogId: args.originalLogId || "",
    renderedHtml: rendered.html.slice(0, 60000),
    variablesSnapshot: Object.fromEntries(
      Object.entries(mergedVariables).map(([k, v]) => [k, String(v ?? "").slice(0, 500)])
    ),
    triggeredBy: args.triggeredBy || "cloud_function",
    createdAt: nowIso,
  });

  if (!apiKey) {
    const errMsg = "RESEND_API_KEY সেট করা হয়নি। Firebase Secret Manager-এ API Key কনফিগার করুন।";
    await Promise.all([
      logRef.update({ status: "failed", failureReason: errMsg }),
      !args.bypassIdempotency
        ? eventRef.set({ status: "failed", lastError: errMsg, updatedAt: new Date().toISOString() }, { merge: true })
        : Promise.resolve(),
    ]);
    return { success: false, logId: logRef.id, error: errMsg };
  }

  try {
    const resend = new Resend(apiKey);
    const fromHeader = `${config.senderName} <${config.senderEmail}>`;
    const sendPayload: any = {
      from: fromHeader,
      to: [args.userEmail.trim()],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    };
    if (config.replyToEmail && isValidEmailAddress(config.replyToEmail)) {
      sendPayload.reply_to = config.replyToEmail;
    }

    const result = await resend.emails.send(sendPayload);
    if (result.error) {
      throw new Error(result.error.message || "Resend API ইমেইল পাঠাতে ব্যর্থ হয়েছে।");
    }

    const messageId = result.data?.id || "";
    const sentAt = new Date().toISOString();

    await Promise.all([
      logRef.update({
        status: "sent",
        providerMessageId: messageId,
        sentAt,
      }),
      !args.bypassIdempotency
        ? eventRef.set(
            {
              status: "sent",
              providerMessageId: messageId,
              sentAt,
              updatedAt: sentAt,
            },
            { merge: true }
          )
        : Promise.resolve(),
    ]);

    return { success: true, logId: logRef.id, messageId };
  } catch (err: any) {
    const errMsg = String(err?.message || err || "ইমেইল পাঠাতে অজানা ত্রুটি ঘটেছে।").slice(0, 600);
    await Promise.all([
      logRef.update({
        status: "failed",
        failureReason: errMsg,
      }),
      !args.bypassIdempotency
        ? eventRef.set(
            {
              status: "failed",
              lastError: errMsg,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          )
        : Promise.resolve(),
    ]);
    return { success: false, logId: logRef.id, error: errMsg };
  }
}

async function resolveUserEmail(userId?: string, fallbackEmail?: string): Promise<string> {
  if (fallbackEmail && isValidEmailAddress(fallbackEmail)) return fallbackEmail.trim();
  if (!userId) return "";
  try {
    const userSnap = await db.collection("users").doc(userId).get();
    if (userSnap.exists) {
      const email = String(userSnap.data()?.email || "").trim();
      if (isValidEmailAddress(email)) return email;
    }
  } catch {
    // ignore lookup failure
  }
  return "";
}

// ==================================================================
// 1. AUTOMATIC TRIGGER: Manual Payment Request Approved / Rejected
//    NEVER sends email when payment is initially created/pending.
// ==================================================================
export const onPaymentRequestUpdated = onDocumentUpdated(
  {
    document: "paymentRequests/{requestId}",
    secrets: [resendApiKey],
    region: "asia-south1",
  },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;

    const requestId = event.params.requestId;
    const prevStatus = String(before.status || "");
    const nextStatus = String(after.status || "");
    if (prevStatus === nextStatus) return;

    const userEmail = await resolveUserEmail(after.userId, after.userEmail);
    if (!userEmail) return;

    const userName = String(after.userName || "সম্মানিত শিক্ষার্থী").trim();
    const serviceName = String(after.packageTitle || "প্রিমিয়াম মেম্বারশিপ").trim();
    const amountStr = after.amount !== undefined && after.amount !== null ? `৳ ${after.amount}` : "প্রযোজ্য নয়";
    const transactionId = String(after.transactionId || "প্রযোজ্য নয়").trim();
    const paymentDate = formatBengaliDate(after.approvedAt || after.rejectedAt || after.updatedAt);
    const adminNote = String(after.adminNote || "").trim();

    const baseVars = {
      userName,
      userEmail,
      serviceName,
      amount: amountStr,
      transactionId,
      paymentDate,
      adminNote,
    };

    if (nextStatus === "approved") {
      await dispatchEmailWithResend({
        eventKey: "payment_approved",
        idempotencyKey: `payment_approved__${requestId}`,
        referenceType: "payment_request",
        referenceId: requestId,
        userId: after.userId,
        userName,
        userEmail,
        variables: baseVars,
        triggeredBy: after.approvedBy || "payment_approved_trigger",
      });
    } else if (nextStatus === "rejected") {
      await dispatchEmailWithResend({
        eventKey: "payment_rejected",
        idempotencyKey: `payment_rejected__${requestId}`,
        referenceType: "payment_request",
        referenceId: requestId,
        userId: after.userId,
        userName,
        userEmail,
        variables: baseVars,
        triggeredBy: after.rejectedBy || "payment_rejected_trigger",
      });
    }
  }
);

// ==================================================================
// 2. AUTOMATIC TRIGGER: Job Exam Batch Course Purchase Approved / Rejected
//    NEVER sends email when purchase is initially created/pending.
// ==================================================================
export const onJobExamPurchaseUpdated = onDocumentUpdated(
  {
    document: "jobExamPurchases/{purchaseId}",
    secrets: [resendApiKey],
    region: "asia-south1",
  },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;

    const purchaseId = event.params.purchaseId;
    const prevStatus = String(before.status || "");
    const nextStatus = String(after.status || "");
    if (prevStatus === nextStatus) return;

    const userEmail = await resolveUserEmail(after.userId, after.userEmail);
    if (!userEmail) return;

    const userName = String(after.userName || "সম্মানিত শিক্ষার্থী").trim();
    const serviceName = String(after.courseTitle || "Job Exam Batch কোর্স").trim();
    const amountStr = after.amount !== undefined && after.amount !== null ? `৳ ${after.amount}` : "প্রযোজ্য নয়";
    const transactionId = String(after.transactionId || "প্রযোজ্য নয়").trim();
    const paymentDate = formatBengaliDate(after.approvedAt || after.rejectedAt || after.updatedAt);
    const adminNote = String(after.adminNote || "").trim();

    const baseVars = {
      userName,
      userEmail,
      serviceName,
      amount: amountStr,
      transactionId,
      paymentDate,
      adminNote,
    };

    if (nextStatus === "approved") {
      await dispatchEmailWithResend({
        eventKey: "course_purchase_confirmed",
        idempotencyKey: `course_purchase_confirmed__${purchaseId}`,
        referenceType: "job_exam_purchase",
        referenceId: purchaseId,
        userId: after.userId,
        userName,
        userEmail,
        variables: baseVars,
        triggeredBy: after.approvedBy || "course_approved_trigger",
      });
    } else if (nextStatus === "rejected") {
      await dispatchEmailWithResend({
        eventKey: "payment_rejected",
        idempotencyKey: `payment_rejected__${purchaseId}`,
        referenceType: "job_exam_purchase",
        referenceId: purchaseId,
        userId: after.userId,
        userName,
        userEmail,
        variables: baseVars,
        triggeredBy: after.rejectedBy || "course_rejected_trigger",
      });
    }
  }
);

// ==================================================================
// 3. CALLABLE: Send Admin Test Email
// ==================================================================
export const sendAdminTestEmail = onCall(
  {
    secrets: [resendApiKey],
    region: "asia-south1",
  },
  async (request) => {
    assertVerifiedAdmin(request.auth);

    const toEmail = String(request.data?.toEmail || "").trim();
    const template = request.data?.template as EmailTemplateDoc | undefined;
    const sampleVariables = (request.data?.sampleVariables || {}) as Record<string, string>;

    if (!isValidEmailAddress(toEmail)) {
      throw new HttpsError("invalid-argument", "সঠিক প্রাপকের ইমেইল ঠিকানা প্রদান করুন।");
    }
    if (!template?.subject || !template?.bodyHtml) {
      throw new HttpsError("invalid-argument", "ইমেইল Subject এবং Body উভয়ই প্রয়োজন।");
    }

    return dispatchEmailWithResend({
      eventKey: template.eventKey || "test",
      idempotencyKey: `test__${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      referenceType: "test",
      referenceId: template.id || "preview",
      userName: sampleVariables.userName || "Admin Preview",
      userEmail: toEmail,
      variables: { ...sampleVariables, userEmail: toEmail },
      overrideTemplate: template,
      bypassIdempotency: true,
      triggeredBy: request.auth?.token?.email || "admin_test",
    });
  }
);

// ==================================================================
// 4. CALLABLE: Admin Manual Resend of Failed Email (Separate Event)
// ==================================================================
export const resendFailedEmail = onCall(
  {
    secrets: [resendApiKey],
    region: "asia-south1",
  },
  async (request) => {
    assertVerifiedAdmin(request.auth);

    const logId = String(request.data?.logId || "").trim();
    if (!logId) {
      throw new HttpsError("invalid-argument", "Email Log ID প্রয়োজন।");
    }

    const logSnap = await db.collection("emailLogs").doc(logId).get();
    if (!logSnap.exists) {
      throw new HttpsError("not-found", "সংশ্লিষ্ট ইমেইল লগ পাওয়া যায়নি।");
    }

    const original = logSnap.data() || {};
    const resendIdempotencyKey = `manual_resend__${logId}__${Date.now()}`;

    return dispatchEmailWithResend({
      eventKey: String(original.eventKey || "custom"),
      idempotencyKey: resendIdempotencyKey,
      referenceType: "manual_resend",
      referenceId: String(original.referenceId || logId),
      userId: String(original.userId || ""),
      userName: String(original.userName || "সম্মানিত শিক্ষার্থী"),
      userEmail: String(original.userEmail || ""),
      variables: (original.variablesSnapshot || {}) as Record<string, string>,
      templateId: String(original.templateId || "") || undefined,
      overrideTemplate: original.renderedHtml
        ? {
            id: String(original.templateId || ""),
            name: String(original.templateName || original.emailType || "Resent Email"),
            eventKey: String(original.eventKey || "custom"),
            subject: String(original.subject || ""),
            bodyHtml: String(original.renderedHtml || ""),
            isActive: true,
          }
        : undefined,
      isManualResend: true,
      originalLogId: logId,
      bypassIdempotency: true,
      triggeredBy: request.auth?.token?.email || "admin_manual_resend",
    });
  }
);

// ==================================================================
// 5. CALLABLE: Send Important Announcement Email (Admin-only)
// ==================================================================
export const sendAnnouncementEmail = onCall(
  {
    secrets: [resendApiKey],
    region: "asia-south1",
  },
  async (request) => {
    assertVerifiedAdmin(request.auth);

    const userEmail = String(request.data?.userEmail || "").trim();
    const userName = String(request.data?.userName || "সম্মানিত শিক্ষার্থী").trim();
    const message = String(request.data?.message || "").trim();
    const templateId = String(request.data?.templateId || "").trim() || undefined;

    if (!isValidEmailAddress(userEmail)) {
      throw new HttpsError("invalid-argument", "সঠিক প্রাপকের ইমেইল ঠিকানা দিন।");
    }

    return dispatchEmailWithResend({
      eventKey: "important_announcement",
      idempotencyKey: `announcement__${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      referenceType: "announcement",
      referenceId: `ann_${Date.now()}`,
      userName,
      userEmail,
      variables: {
        userName,
        userEmail,
        adminNote: message,
        paymentDate: formatBengaliDate(),
      },
      templateId,
      bypassIdempotency: true,
      triggeredBy: request.auth?.token?.email || "admin_announcement",
    });
  }
);
