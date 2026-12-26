/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Users,
  Mail,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Eye,
  Monitor,
  Smartphone,
  Bold,
  Italic,
  Heading2,
  List,
  Link as LinkIcon,
  Code2,
  Type,
  Crown,
  Trash2,
  RefreshCw,
  FileText,
  ShieldCheck,
  UserPlus,
  Calendar,
  RotateCcw,
} from 'lucide-react';
import { EmailConfig, EmailTemplate } from '../types';
import { EMAIL_VARIABLES, renderEmailTemplate } from '../lib/emailTemplates';
import {
  EMAIL_USER_BATCH_SIZE,
  EmailServerStatus,
  ManualEmailRecipient,
  ManualEmailSendResponse,
  RegisteredEmailUser,
  fetchRegisteredEmailUsers,
  sendManualOrBulkEmail,
} from '../services/emailService';
import { toBengaliDigits } from '../lib/dateUtils';

interface AdminEmailComposeTabProps {
  templates: EmailTemplate[];
  config: EmailConfig;
  serverStatus: EmailServerStatus | null;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  onGoToLogs: () => void;
}

const MAX_BULK_LIMIT = 100;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BATCH_STORAGE_KEY = 'medha_bulk_email_user_batches_v1';

interface SavedBatchState {
  loadedEmails: string[];
  batchCount: number;
}

function readSavedBatchState(): SavedBatchState {
  try {
    const raw = window.localStorage.getItem(BATCH_STORAGE_KEY);
    if (!raw) return { loadedEmails: [], batchCount: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedBatchState>;
    const emails = Array.isArray(parsed.loadedEmails)
      ? Array.from(
          new Set(
            parsed.loadedEmails
              .map((e) => String(e || '').trim().toLowerCase())
              .filter(Boolean)
          )
        )
      : [];
    const batchCount =
      typeof parsed.batchCount === 'number' && parsed.batchCount >= 0
        ? Math.floor(parsed.batchCount)
        : emails.length > 0
          ? Math.ceil(emails.length / EMAIL_USER_BATCH_SIZE)
          : 0;
    return { loadedEmails: emails, batchCount };
  } catch {
    return { loadedEmails: [], batchCount: 0 };
  }
}

function writeSavedBatchState(state: SavedBatchState): void {
  try {
    window.localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function formatRegistrationDateBn(iso: string): string {
  if (!iso) return 'তারিখ নেই';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'তারিখ নেই';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

const DEFAULT_CUSTOM_BODY = `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">প্রিয় {{userName}},</h2>
<p style="margin:0 0 14px 0;">আসসালামু আলাইকুম। এখানে আপনার বার্তাটি লিখুন।</p>
<p style="margin:0 0 16px 0;">যেকোনো প্রয়োজনে আমাদের ওয়েবসাইটে ভিজিট করুন: <a href="{{websiteUrl}}" style="color:#0284c7;font-weight:600;">{{websiteName}}</a></p>`;

export default function AdminEmailComposeTab({
  templates,
  config,
  serverStatus,
  onNotify,
  onGoToLogs,
}: AdminEmailComposeTabProps) {
  // Recipient source mode
  const [recipientInputMode, setRecipientInputMode] = useState<'single' | 'bulk_paste'>('single');
  const [singleEmail, setSingleEmail] = useState('');
  const [singleName, setSingleName] = useState('');
  const [bulkEmailsText, setBulkEmailsText] = useState('');

  // Registered users picker — 50-per-batch chronological pagination with persistent dedupe
  const initialBatchState = useMemo(() => readSavedBatchState(), []);
  const [allUsers, setAllUsers] = useState<RegisteredEmailUser[]>([]);
  const [allUsersFetched, setAllUsersFetched] = useState(false);
  const [users, setUsers] = useState<RegisteredEmailUser[]>([]); // active batch (max 50)
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [loadedEmails, setLoadedEmails] = useState<string[]>(initialBatchState.loadedEmails);
  const [batchCount, setBatchCount] = useState<number>(initialBatchState.batchCount);
  const [batchSortOrder, setBatchSortOrder] = useState<'oldest' | 'newest'>('oldest');
  const [batchExhausted, setBatchExhausted] = useState(false);
  const [confirmResetBatch, setConfirmResetBatch] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userLoadError, setUserLoadError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'premium' | 'free'>('all');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  // Composer state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('custom');
  const [subject, setSubject] = useState<string>('');
  const [bodyHtml, setBodyHtml] = useState<string>(DEFAULT_CUSTOM_BODY);
  const [editorMode, setEditorMode] = useState<'visual' | 'html'>('visual');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [extraServiceName, setExtraServiceName] = useState('');
  const [extraAdminNote, setExtraAdminNote] = useState('');
  const [lastFocusedField, setLastFocusedField] = useState<'subject' | 'body'>('body');

  const visualRef = useRef<HTMLDivElement | null>(null);
  const htmlRef = useRef<HTMLTextAreaElement | null>(null);
  const subjectRef = useRef<HTMLInputElement | null>(null);

  // Send confirmation & result
  const [showConfirm, setShowConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<ManualEmailSendResponse | null>(null);

  const loadedEmailSet = useMemo(() => new Set(loadedEmails), [loadedEmails]);

  const remainingUnloadedCount = useMemo(() => {
    if (!allUsersFetched) return 0;
    let count = 0;
    for (const u of allUsers) {
      if (!loadedEmailSet.has(u.email)) count += 1;
    }
    return count;
  }, [allUsers, allUsersFetched, loadedEmailSet]);

  const pickNextBatch = (
    masterList: RegisteredEmailUser[],
    existingLoaded: string[],
    existingBatchCount: number,
    order: 'oldest' | 'newest'
  ) => {
    const seen = new Set(existingLoaded);
    const ordered =
      order === 'newest'
        ? [...masterList].sort((a, b) => {
            const aMissing = a.createdAtMs === Number.MAX_SAFE_INTEGER;
            const bMissing = b.createdAtMs === Number.MAX_SAFE_INTEGER;
            if (aMissing !== bMissing) return aMissing ? 1 : -1;
            if (a.createdAtMs !== b.createdAtMs) return b.createdAtMs - a.createdAtMs;
            return a.id.localeCompare(b.id);
          })
        : masterList;
    const unseen = ordered.filter((u) => !seen.has(u.email));

    if (unseen.length === 0) {
      setUsers([]);
      setSelectedUserIds([]);
      setUsersLoaded(true);
      setBatchExhausted(true);
      onNotify(
        'সব নিবন্ধিত শিক্ষার্থী ইতিমধ্যে লোড করা হয়ে গেছে। আবার শুরু করতে "ব্যাচ রিসেট" করুন।',
        'error'
      );
      return;
    }

    const nextBatch = unseen.slice(0, EMAIL_USER_BATCH_SIZE);
    const updatedLoaded = [...existingLoaded, ...nextBatch.map((u) => u.email)];
    const updatedBatchCount = existingBatchCount + 1;

    setUsers(nextBatch);
    setSelectedUserIds([]);
    setShowConfirm(false);
    setUserSearch('');
    setUserFilter('all');
    setUsersLoaded(true);
    setBatchExhausted(false);
    setLoadedEmails(updatedLoaded);
    setBatchCount(updatedBatchCount);
    writeSavedBatchState({
      loadedEmails: updatedLoaded,
      batchCount: updatedBatchCount,
    });

    const leftAfter = Math.max(0, unseen.length - nextBatch.length);
    onNotify(
      `ব্যাচ ${toBengaliDigits(updatedBatchCount)}: নতুন ${toBengaliDigits(nextBatch.length)} জন শিক্ষার্থী লোড হয়েছে (বাকি: ${toBengaliDigits(leftAfter)} জন)।`,
      'success'
    );
  };

  const loadNextStudentBatch = async (forceRefetch: boolean = false) => {
    setLoadingUsers(true);
    setUserLoadError(null);
    setConfirmResetBatch(false);
    try {
      let masterList = allUsers;
      if (!allUsersFetched || forceRefetch) {
        masterList = await fetchRegisteredEmailUsers();
        setAllUsers(masterList);
        setAllUsersFetched(true);
      }
      pickNextBatch(masterList, loadedEmails, batchCount, batchSortOrder);
    } catch (err: any) {
      setUserLoadError(err?.message || 'শিক্ষার্থী তালিকা লোড করা যায়নি।');
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleSyncFreshUsersOnly = async () => {
    setLoadingUsers(true);
    setUserLoadError(null);
    try {
      const freshList = await fetchRegisteredEmailUsers();
      setAllUsers(freshList);
      setAllUsersFetched(true);
      const unseenCount = freshList.filter((u) => !loadedEmailSet.has(u.email)).length;
      setBatchExhausted(unseenCount === 0);
      onNotify(
        `সিঙ্ক সম্পন্ন: মোট ${toBengaliDigits(freshList.length)} জন বৈধ শিক্ষার্থী পাওয়া গেছে (নতুন লোডের জন্য বাকি: ${toBengaliDigits(unseenCount)} জন)।`,
        'success'
      );
    } catch (err: any) {
      setUserLoadError(err?.message || 'নতুন ডেটা সিঙ্ক করা যায়নি।');
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleResetBatchHistory = () => {
    setLoadedEmails([]);
    setBatchCount(0);
    setUsers([]);
    setSelectedUserIds([]);
    setUsersLoaded(false);
    setBatchExhausted(false);
    setConfirmResetBatch(false);
    setShowConfirm(false);
    writeSavedBatchState({ loadedEmails: [], batchCount: 0 });
    onNotify('ব্যাচ ইতিহাস রিসেট হয়েছে। এখন প্রথম থেকে নতুন করে ৫০ জন করে লোড করতে পারবেন।', 'success');
  };

  // Keep visual contentEditable synced when mode or template changes
  useEffect(() => {
    if (editorMode === 'visual' && visualRef.current) {
      if (visualRef.current.innerHTML !== bodyHtml) {
        visualRef.current.innerHTML = bodyHtml || '';
      }
    }
  }, [editorMode, selectedTemplateId]);

  // Parse pasted bulk emails
  const parsedManualInput = useMemo(() => {
    const valid: ManualEmailRecipient[] = [];
    const invalid: string[] = [];
    const seen = new Set<string>();
    let duplicateCount = 0;

    if (recipientInputMode === 'single') {
      const email = singleEmail.trim().toLowerCase();
      if (email) {
        if (EMAIL_REGEX.test(email)) {
          valid.push({ email, name: singleName.trim() || 'সম্মানিত শিক্ষার্থী' });
          seen.add(email);
        } else {
          invalid.push(email);
        }
      }
    } else {
      const tokens = bulkEmailsText
        .split(/[\n,; \t]+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      for (const token of tokens) {
        if (!EMAIL_REGEX.test(token)) {
          invalid.push(token);
          continue;
        }
        if (seen.has(token)) {
          duplicateCount += 1;
          continue;
        }
        seen.add(token);
        valid.push({ email: token, name: 'সম্মানিত শিক্ষার্থী' });
      }
    }

    return { valid, invalid, duplicateCount };
  }, [recipientInputMode, singleEmail, singleName, bulkEmailsText]);

  // Filtered registered users
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'premium' && !u.isPremium) return false;
      if (userFilter === 'free' && u.isPremium) return false;
      if (q) {
        return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      }
      return true;
    });
  }, [users, userSearch, userFilter]);

  const selectedUsersList = useMemo(() => {
    const idSet = new Set(selectedUserIds);
    return users.filter((u) => idSet.has(u.id));
  }, [users, selectedUserIds]);

  // Combined deduplicated recipient list
  const combinedRecipients = useMemo<ManualEmailRecipient[]>(() => {
    const seen = new Set<string>();
    const out: ManualEmailRecipient[] = [];

    for (const u of selectedUsersList) {
      if (!seen.has(u.email)) {
        seen.add(u.email);
        out.push({ email: u.email, name: u.name, userId: u.id });
      }
    }
    for (const r of parsedManualInput.valid) {
      if (!seen.has(r.email)) {
        seen.add(r.email);
        out.push(r);
      }
    }
    return out;
  }, [selectedUsersList, parsedManualInput.valid]);

  const isOverLimit = combinedRecipients.length > MAX_BULK_LIMIT;
  const isBulkMode = combinedRecipients.length > 1;

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || null,
    [templates, selectedTemplateId]
  );

  // Preview rendered with first selected recipient or fallback
  const previewVariables = useMemo(() => {
    const sample = combinedRecipients[0];
    return {
      userName: sample?.name || 'রহিম উদ্দিন',
      userEmail: sample?.email || 'student@example.com',
      serviceName: extraServiceName.trim() || 'Medha Exam আপডেট',
      amount: '—',
      transactionId: '—',
      paymentDate: new Intl.DateTimeFormat('bn-BD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date()),
      websiteName: config.websiteName || 'Medha Exam',
      websiteUrl: config.websiteUrl || 'https://medhaexam.site',
      adminNote: extraAdminNote.trim(),
    };
  }, [combinedRecipients, extraServiceName, extraAdminNote, config]);

  const livePreview = useMemo(() => {
    return renderEmailTemplate(
      { subject: subject || '(Subject লিখুন)', bodyHtml },
      previewVariables,
      { includeLayout: true }
    );
  }, [subject, bodyHtml, previewVariables]);

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    setShowConfirm(false);
    setSendResult(null);
    if (tplId === 'custom') {
      setSubject('');
      setBodyHtml(DEFAULT_CUSTOM_BODY);
      if (visualRef.current) visualRef.current.innerHTML = DEFAULT_CUSTOM_BODY;
      return;
    }
    const found = templates.find((t) => t.id === tplId);
    if (found) {
      setSubject(found.subject);
      setBodyHtml(found.bodyHtml);
      if (visualRef.current) visualRef.current.innerHTML = found.bodyHtml;
    }
  };

  const toggleUserSelection = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setShowConfirm(false);
  };

  const handleSelectAllFiltered = () => {
    const next = new Set(selectedUserIds);
    for (const u of filteredUsers) {
      if (next.size >= MAX_BULK_LIMIT) break;
      next.add(u.id);
    }
    setSelectedUserIds(Array.from(next));
    setShowConfirm(false);
    if (filteredUsers.length > MAX_BULK_LIMIT) {
      onNotify(`Resend Free সীমা অনুযায়ী এক ব্যাচে সর্বোচ্চ ${toBengaliDigits(MAX_BULK_LIMIT)} জন নির্বাচন করা হয়েছে।`, 'error');
    }
  };

  const handleClearAllRecipients = () => {
    setSelectedUserIds([]);
    setSingleEmail('');
    setSingleName('');
    setBulkEmailsText('');
    setShowConfirm(false);
  };

  const execVisualCommand = (command: string, value?: string) => {
    if (!visualRef.current) return;
    visualRef.current.focus();
    try {
      document.execCommand(command, false, value);
      setBodyHtml(visualRef.current.innerHTML);
    } catch {}
  };

  const insertVariable = (token: string) => {
    if (lastFocusedField === 'subject' && subjectRef.current) {
      const el = subjectRef.current;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      setSubject(el.value.slice(0, start) + token + el.value.slice(end));
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 10);
    } else if (editorMode === 'html' && htmlRef.current) {
      const el = htmlRef.current;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      setBodyHtml(el.value.slice(0, start) + token + el.value.slice(end));
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 10);
    } else if (editorMode === 'visual' && visualRef.current) {
      visualRef.current.focus();
      try {
        document.execCommand('insertText', false, token);
      } catch {
        visualRef.current.innerHTML += ` ${token}`;
      }
      setBodyHtml(visualRef.current.innerHTML);
    }
  };

  const handlePrepareSend = () => {
    setSendResult(null);
    if (combinedRecipients.length === 0) {
      onNotify('অন্তত একজন বৈধ প্রাপকের ইমেইল নির্বাচন বা লিখুন।', 'error');
      return;
    }
    if (isOverLimit) {
      onNotify(`এক ব্যাচে সর্বোচ্চ ${toBengaliDigits(MAX_BULK_LIMIT)} জনকে পাঠানো যাবে।`, 'error');
      return;
    }
    if (!subject.trim()) {
      onNotify('ইমেইল Subject লিখুন।', 'error');
      return;
    }
    if (!bodyHtml.trim()) {
      onNotify('ইমেইল বার্তা (Body) খালি রাখা যাবে না।', 'error');
      return;
    }
    setShowConfirm(true);
  };

  const handleConfirmSend = async () => {
    setSending(true);
    setSendResult(null);
    try {
      const res = await sendManualOrBulkEmail({
        recipients: combinedRecipients,
        subject: subject.trim(),
        bodyHtml,
        templateId: selectedTemplate?.id || '',
        templateName: selectedTemplate?.name || '',
        eventKey: selectedTemplate?.eventKey || 'custom',
        customVariables: {
          serviceName: extraServiceName.trim() || 'Medha Exam আপডেট',
          adminNote: extraAdminNote.trim(),
        },
        emailConfigSnapshot: config,
      });
      setSendResult(res);
      setShowConfirm(false);
      onNotify(res.message, res.success ? 'success' : 'error');
    } catch (err: any) {
      const msg = err?.message || 'ইমেইল পাঠাতে সমস্যা হয়েছে।';
      onNotify(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const failedItems = sendResult?.results.filter((r) => !r.success) || [];

  return (
    <div className="space-y-5">
      {/* Privacy & Limit Notice */}
      <div className="p-4 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 flex flex-col sm:flex-row sm:items-center gap-3 text-xs sm:text-sm text-sky-900 dark:text-sky-100">
        <ShieldCheck className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0" />
        <div className="space-y-0.5 leading-relaxed">
          <strong className="font-bold">ম্যানুয়াল ও Bulk ইমেইল (নিরাপদ ব্যক্তিগত ডেলিভারি):</strong>{' '}
          এখান থেকে <code>[TEST]</code> ট্যাগ ছাড়াই একক বা একাধিক প্রাপককে (এক ব্যাচে সর্বোচ্চ{' '}
          <strong>{toBengaliDigits(MAX_BULK_LIMIT)} জন</strong>) ইমেইল পাঠানো যাবে। প্রতিটি প্রাপক আলাদা ব্যক্তিগত ইমেইল পাবে—কেউ অন্যের ইমেইল ঠিকানা দেখতে পাবে না।
          {serverStatus && !serverStatus.configured && (
            <span className="block mt-1 text-amber-800 dark:text-amber-300 font-semibold">
              সতর্কতা: এখনো RESEND_API_KEY কনফিগার করা হয়নি—লাইভ ডেলিভারির জন্য API Key ও ডোমেইন ভেরিফিকেশন সম্পন্ন করুন।
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT COLUMN: RECIPIENTS + COMPOSER */}
        <div className="xl:col-span-7 space-y-5">
          {/* 1. RECIPIENT PICKER CARD */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-emerald-600" />
                <span>১. প্রাপক নির্বাচন (Single / Bulk)</span>
              </h4>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    isOverLimit
                      ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
                      : combinedRecipients.length > 0
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                  }`}
                >
                  মোট নির্বাচিত: {toBengaliDigits(combinedRecipients.length)} জন
                </span>
                {combinedRecipients.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllRecipients}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                    title="সব প্রাপক মুছুন"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Manual Input Toggle */}
            <div className="flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setRecipientInputMode('single')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  recipientInputMode === 'single'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>একটি ইমেইল লিখুন</span>
              </button>
              <button
                type="button"
                onClick={() => setRecipientInputMode('bulk_paste')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  recipientInputMode === 'bulk_paste'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>একাধিক ইমেইল পেস্ট করুন</span>
              </button>
            </div>

            {recipientInputMode === 'single' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    প্রাপকের ইমেইল ঠিকানা
                  </label>
                  <input
                    type="email"
                    value={singleEmail}
                    onChange={(e) => {
                      setSingleEmail(e.target.value);
                      setShowConfirm(false);
                    }}
                    placeholder="student@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    প্রাপকের নাম (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    placeholder="যেমন: রহিম উদ্দিন"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                  কমা, সেমিকোলন বা নতুন লাইনে ইমেইল ঠিকানা পেস্ট করুন
                </label>
                <textarea
                  rows={4}
                  value={bulkEmailsText}
                  onChange={(e) => {
                    setBulkEmailsText(e.target.value);
                    setShowConfirm(false);
                  }}
                  placeholder={`student1@gmail.com\nstudent2@gmail.com, student3@gmail.com`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-mono outline-none focus:ring-2 focus:ring-sky-500"
                />
                {(parsedManualInput.valid.length > 0 ||
                  parsedManualInput.invalid.length > 0 ||
                  parsedManualInput.duplicateCount > 0) && (
                  <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      বৈধ: {toBengaliDigits(parsedManualInput.valid.length)}
                    </span>
                    {parsedManualInput.duplicateCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        ডুপ্লিকেট বাদ: {toBengaliDigits(parsedManualInput.duplicateCount)}
                      </span>
                    )}
                    {parsedManualInput.invalid.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        অবৈধ ({toBengaliDigits(parsedManualInput.invalid.length)}):{' '}
                        {parsedManualInput.invalid.slice(0, 3).join(', ')}
                        {parsedManualInput.invalid.length > 3 ? '...' : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Registered Students Picker (50-per-batch chronological) */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-sky-600" />
                  <span>অথবা নিবন্ধিত শিক্ষার্থী থেকে বাছাই করুন (প্রতিবার ৫০ জন)</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={batchSortOrder}
                    onChange={(e) => setBatchSortOrder(e.target.value as 'oldest' | 'newest')}
                    title="নিবন্ধনের তারিখ অনুযায়ী ক্রম"
                    className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
                  >
                    <option value="oldest">পুরনো নিবন্ধন আগে</option>
                    <option value="newest">নতুন নিবন্ধন আগে</option>
                  </select>
                  <button
                    type="button"
                    disabled={loadingUsers || (allUsersFetched && remainingUnloadedCount === 0)}
                    onClick={() => loadNextStudentBatch(false)}
                    className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {loadingUsers ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Users className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {allUsersFetched && remainingUnloadedCount === 0
                        ? 'সব শিক্ষার্থী লোড সম্পন্ন'
                        : loadedEmails.length > 0
                          ? `পরবর্তী ${toBengaliDigits(
                              allUsersFetched
                                ? Math.min(EMAIL_USER_BATCH_SIZE, remainingUnloadedCount)
                                : EMAIL_USER_BATCH_SIZE
                            )} জন লোড করুন`
                          : `শিক্ষার্থী তালিকা লোড করুন (${toBengaliDigits(EMAIL_USER_BATCH_SIZE)} জন)`}
                    </span>
                  </button>
                  {allUsersFetched && (
                    <button
                      type="button"
                      disabled={loadingUsers}
                      onClick={handleSyncFreshUsersOnly}
                      title="নতুন নিবন্ধিত শিক্ষার্থীদের ফায়ারবেস থেকে সিঙ্ক করুন (পূর্বের লোড ইতিহাস অক্ষত থাকবে)"
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-sky-600 hover:border-sky-300 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                </div>
              </div>

              {/* Persistent Batch Progress Bar */}
              {(loadedEmails.length > 0 || allUsersFetched) && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
                    <span>
                      ব্যাচ: <strong className="text-slate-900 dark:text-white">{toBengaliDigits(batchCount)}</strong>
                    </span>
                    <span>
                      পূর্বে লোডকৃত:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {toBengaliDigits(loadedEmails.length)}
                        {allUsersFetched ? ` / ${toBengaliDigits(allUsers.length)}` : ''}
                      </strong>{' '}
                      জন
                    </span>
                    {allUsersFetched && (
                      <span>
                        নতুন বাকি:{' '}
                        <strong className="text-sky-700 dark:text-sky-300">
                          {toBengaliDigits(remainingUnloadedCount)}
                        </strong>{' '}
                        জন
                      </span>
                    )}
                    {!allUsersFetched && loadedEmails.length > 0 && (
                      <span className="text-slate-500 dark:text-slate-400">
                        (আগের ইমেইল পুনরায় লোড হবে না)
                      </span>
                    )}
                  </div>

                  {!confirmResetBatch ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResetBatch(true)}
                      disabled={loadedEmails.length === 0 && !usersLoaded}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 font-bold cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>ব্যাচ রিসেট</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-rose-700 dark:text-rose-300 font-bold">
                        প্রথম থেকে শুরু করবেন?
                      </span>
                      <button
                        type="button"
                        onClick={handleResetBatchHistory}
                        className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                      >
                        হ্যাঁ, রিসেট
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetBatch(false)}
                        className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                      >
                        না
                      </button>
                    </div>
                  )}
                </div>
              )}

              {userLoadError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {userLoadError}
                </div>
              )}

              {batchExhausted && usersLoaded && users.length === 0 && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    সব নিবন্ধিত শিক্ষার্থী ({toBengaliDigits(allUsers.length)} জন) ইতিমধ্যে লোড হয়ে গেছে। নতুন কোনো শিক্ষার্থী না থাকায় পুনরায় লোড করা হয়নি।
                  </span>
                  <button
                    type="button"
                    onClick={handleResetBatchHistory}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    প্রথম থেকে শুরু করুন
                  </button>
                </div>
              )}

              {usersLoaded && users.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="এই ব্যাচের নাম বা ইমেইল দিয়ে খুঁজুন..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
                      {[
                        { key: 'all' as const, label: 'সবাই' },
                        { key: 'premium' as const, label: 'প্রিমিয়াম' },
                        { key: 'free' as const, label: 'ফ্রি' },
                      ].map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setUserFilter(f.key)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            userFilter === f.key
                              ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      এই ব্যাচে: <strong>{toBengaliDigits(users.length)}</strong> জন (ফিল্টারকৃত:{' '}
                      <strong>{toBengaliDigits(filteredUsers.length)}</strong>) · নির্বাচিত:{' '}
                      <strong>{toBengaliDigits(selectedUserIds.length)}</strong> জন
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllFiltered}
                        disabled={filteredUsers.length === 0}
                        className="text-sky-600 dark:text-sky-400 font-bold hover:underline cursor-pointer disabled:opacity-40"
                      >
                        এই ব্যাচের সব সিলেক্ট ({toBengaliDigits(filteredUsers.length)})
                      </button>
                      {selectedUserIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedUserIds([])}
                          className="text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
                        >
                          আনসিলেক্ট
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
                    {filteredUsers.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        এই ব্যাচে ফিল্টার অনুযায়ী কোনো শিক্ষার্থী পাওয়া যায়নি।
                      </div>
                    ) : (
                      filteredUsers.map((u, idx) => {
                        const checked = selectedUserIds.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer text-xs transition-colors ${
                              checked
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/40'
                                : 'hover:bg-white dark:hover:bg-slate-900'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleUserSelection(u.id)}
                                className="w-4 h-4 accent-emerald-600 rounded shrink-0"
                              />
                              <span className="text-[10px] font-bold text-slate-400 w-5 shrink-0 text-right tabular-nums">
                                {toBengaliDigits(idx + 1)}.
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {u.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex flex-wrap items-center gap-x-2">
                                  <span className="truncate">{u.email}</span>
                                  <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 shrink-0">
                                    <Calendar className="h-2.5 w-2.5" />
                                    {formatRegistrationDateBn(u.createdAtIso)}
                                  </span>
                                </div>
                              </div>
                            </div>
                            {u.isPremium && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-bold shrink-0">
                                <Crown className="h-3 w-3" />
                                প্রিমিয়াম
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    টিপস: প্রতিটি ব্যাচে সর্বোচ্চ ৫০ জন করে নতুন শিক্ষার্থী লোড হয় যাতে Resend Free (দৈনিক ১০০ ইমেইল) সীমা না ছাড়ায়। লোডকৃত ইমেইলের তালিকা এই ব্রাউজারে সংরক্ষিত থাকে—পরের দিন <strong>&ldquo;পরবর্তী ৫০ জন লোড করুন&rdquo;</strong> ক্লিক করলে আগের কাউকে বাদ দিয়ে ঠিক তার পরের ৫০ জন লোড হবে।
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 2. COMPOSER CARD */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-4">
            <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="h-4.5 w-4.5 text-sky-600" />
              <span>২. ইমেইলের বিষয় ও বার্তা লিখুন</span>
            </h4>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                টেমপ্লেট নির্বাচন (ঐচ্ছিক)
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleSelectTemplate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="custom">কাস্টম ইমেইল লিখুন (নতুন বার্তা)</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} {!tpl.isActive ? '(Inactive)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Email Subject *
              </label>
              <input
                ref={subjectRef}
                type="text"
                value={subject}
                onFocus={() => setLastFocusedField('subject')}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setShowConfirm(false);
                }}
                placeholder="যেমন: গুরুত্বপূর্ণ বিজ্ঞপ্তি — মেধা এক্সাম"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Extra optional template variables */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  {`{{serviceName}}`} মান (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={extraServiceName}
                  onChange={(e) => setExtraServiceName(e.target.value)}
                  placeholder="যেমন: ৪৭তম বিসিএস ব্যাচ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  {`{{adminNote}}`} মান (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={extraAdminNote}
                  onChange={(e) => setExtraAdminNote(e.target.value)}
                  placeholder="অতিরিক্ত কোনো নোট..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Visual / HTML Editor */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  ইমেইল বার্তা (Body) *
                </span>
                <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditorMode('visual')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      editorMode === 'visual'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>Visual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('html')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      editorMode === 'html'
                        ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>HTML</span>
                  </button>
                </div>
              </div>

              {editorMode === 'visual' ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => execVisualCommand('bold')}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      title="Bold"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execVisualCommand('italic')}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      title="Italic"
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execVisualCommand('formatBlock', 'h2')}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      title="Heading"
                    >
                      <Heading2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execVisualCommand('insertUnorderedList')}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      title="Bullet List"
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execVisualCommand('createLink', config.websiteUrl || 'https://medhaexam.site')}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      title="Insert Website Link"
                    >
                      <LinkIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div
                    ref={visualRef}
                    contentEditable
                    suppressContentEditableWarning
                    onFocus={() => setLastFocusedField('body')}
                    onInput={(e) => {
                      setBodyHtml((e.target as HTMLDivElement).innerHTML);
                      setShowConfirm(false);
                    }}
                    className="min-h-[190px] p-4 bg-white dark:bg-slate-950/60 text-sm text-slate-900 dark:text-slate-100 outline-none leading-relaxed"
                  />
                </div>
              ) : (
                <textarea
                  ref={htmlRef}
                  rows={8}
                  value={bodyHtml}
                  onFocus={() => setLastFocusedField('body')}
                  onChange={(e) => {
                    setBodyHtml(e.target.value);
                    setShowConfirm(false);
                  }}
                  className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono text-xs outline-none focus:ring-2 focus:ring-sky-500"
                />
              )}

              {/* Quick clickable variables */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                  ভ্যারিয়েবল বসান:
                </span>
                {EMAIL_VARIABLES.filter((v) =>
                  ['userName', 'userEmail', 'serviceName', 'adminNote', 'websiteName', 'websiteUrl'].includes(v.key)
                ).map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() => insertVariable(v.token)}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 dark:bg-slate-800 dark:hover:bg-emerald-950/60 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                    title={v.descriptionBn}
                  >
                    {v.token}
                  </button>
                ))}
              </div>
            </div>

            {/* Action / Inline Confirmation */}
            {!showConfirm ? (
              <button
                type="button"
                disabled={sending || isOverLimit}
                onClick={handlePrepareSend}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>
                  {combinedRecipients.length > 1
                    ? `Bulk Email পাঠান (${toBengaliDigits(combinedRecipients.length)} জন)`
                    : combinedRecipients.length === 1
                      ? 'ম্যানুয়াল ইমেইল পাঠান (১ জন)'
                      : 'ইমেইল পাঠান'}
                </span>
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-3">
                <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-100 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>
                      {isBulkMode ? 'Bulk Email পাঠানোর চূড়ান্ত নিশ্চিতকরণ' : 'ম্যানুয়াল ইমেইল পাঠানোর নিশ্চিতকরণ'}
                    </span>
                  </div>
                  <p>
                    মোট <strong>{toBengaliDigits(combinedRecipients.length)} জন</strong> প্রাপকের কাছে আলাদা ব্যক্তিগত ইমেইল যাবে।
                    <br />
                    <strong>Subject:</strong> {subject}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleConfirmSend}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>{sending ? 'পাঠানো হচ্ছে...' : 'হ্যাঁ, এখন পাঠান'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setShowConfirm(false)}
                    className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            )}

            {/* Send Result Report */}
            {sendResult && (
              <div
                className={`p-4 rounded-2xl border space-y-2.5 text-xs sm:text-sm ${
                  sendResult.failedCount === 0 && sendResult.sentCount > 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-100'
                    : sendResult.sentCount > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-100'
                      : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-100'
                }`}
              >
                <div className="font-bold flex items-center gap-2">
                  {sendResult.sentCount > 0 && sendResult.failedCount === 0 ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="h-4.5 w-4.5 text-rose-600 shrink-0" />
                  )}
                  <span>{sendResult.message}</span>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 border border-current/20">
                    সফল: {toBengaliDigits(sendResult.sentCount)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 border border-current/20">
                    ব্যর্থ: {toBengaliDigits(sendResult.failedCount)}
                  </span>
                  {sendResult.invalidCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 border border-current/20">
                      অবৈধ: {toBengaliDigits(sendResult.invalidCount)}
                    </span>
                  )}
                </div>

                {failedItems.length > 0 && (
                  <div className="pt-2 border-t border-current/15 space-y-1 text-xs">
                    <div className="font-bold">ব্যর্থ প্রাপকদের তালিকা:</div>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {failedItems.slice(0, 10).map((f) => (
                        <li key={f.email}>
                          <span className="font-semibold">{f.email}</span> — {f.error || 'অজানা ত্রুটি'}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {sendResult.configured !== false && (
                  <button
                    type="button"
                    onClick={onGoToLogs}
                    className="text-xs font-bold underline cursor-pointer"
                  >
                    Email Logs-এ বিস্তারিত দেখুন →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: SANDBOXED LIVE PREVIEW */}
        <div className="xl:col-span-5">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 xl:sticky xl:top-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <Eye className="h-4 w-4 text-sky-600" />
                <span>ইমেইল প্রিভিউ</span>
              </div>
              <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    previewViewport === 'desktop'
                      ? 'bg-white dark:bg-slate-900 text-sky-600 shadow-xs'
                      : 'text-slate-500'
                  }`}
                  title="Desktop Preview"
                >
                  <Monitor className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    previewViewport === 'mobile'
                      ? 'bg-white dark:bg-slate-900 text-sky-600 shadow-xs'
                      : 'text-slate-500'
                  }`}
                  title="Mobile Preview"
                >
                  <Smartphone className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              প্রদর্শিত প্রাপক:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {previewVariables.userName} ({previewVariables.userEmail})
              </strong>
            </div>

            <div className="text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
              <span className="font-bold text-slate-500">Subject: </span>
              {livePreview.subject}
            </div>

            <div className="flex justify-center bg-slate-100 dark:bg-slate-950 rounded-xl p-2 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <iframe
                title="Manual Email Live Preview"
                sandbox=""
                srcDoc={livePreview.html}
                className={`bg-white rounded-lg border border-slate-200 transition-all duration-300 ${
                  previewViewport === 'mobile' ? 'w-[340px]' : 'w-full'
                } h-[480px]`}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
