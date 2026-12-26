/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mail,
  Plus,
  Edit3,
  Eye,
  Send,
  Save,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  RefreshCw,
  Code2,
  Type,
  Bold,
  Italic,
  Heading2,
  List,
  Link as LinkIcon,
  Minus,
  Copy,
  Sparkles,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Monitor,
  Loader2,
  FileCode2,
  Check,
  RotateCcw,
  Terminal,
  Info,
} from 'lucide-react';
import { EmailConfig, EmailLog, EmailTemplate, UserProfile } from '../types';
import {
  DEFAULT_EMAIL_CONFIG,
  EMAIL_EVENT_TYPES,
  EMAIL_VARIABLES,
  buildSampleVariables,
  getDefaultEmailTemplates,
  getEventMeta,
  renderEmailTemplate,
} from '../lib/emailTemplates';
import {
  EmailServerStatus,
  deleteEmailLog,
  deleteEmailTemplate,
  fetchEmailServerStatus,
  resendEmailFromLog,
  saveEmailConfig,
  saveEmailTemplate,
  seedDefaultEmailTemplates,
  sendAdminTestEmail,
  subscribeEmailConfig,
  subscribeEmailLogs,
  subscribeEmailTemplates,
  toggleEmailTemplateActive,
} from '../services/emailService';
import { toBengaliDigits } from '../lib/dateUtils';
import AdminEmailComposeTab from './AdminEmailComposeTab';

interface AdminEmailManagementProps {
  currentUser?: UserProfile | null;
  onShowToast?: (message: string, type?: 'success' | 'error') => void;
}

type EmailSubTab = 'templates' | 'editor' | 'compose' | 'logs' | 'settings';
type EditorMode = 'visual' | 'html';
type PreviewViewport = 'desktop' | 'mobile';

function formatLogDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export default function AdminEmailManagement({
  currentUser,
  onShowToast,
}: AdminEmailManagementProps) {
  const adminIdentity = currentUser?.email || currentUser?.name || 'Admin';

  const [subTab, setSubTab] = useState<EmailSubTab>('templates');
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [config, setConfig] = useState<EmailConfig>(DEFAULT_EMAIL_CONFIG);
  const [serverStatus, setServerStatus] = useState<EmailServerStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // Template seeding / deletion
  const [seeding, setSeeding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor state
  const [editingTemplate, setEditingTemplate] = useState<EmailTemplate>(() => {
    const starter = getDefaultEmailTemplates(adminIdentity)[0];
    return { ...starter };
  });
  const [editorMode, setEditorMode] = useState<EditorMode>('visual');
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>('desktop');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const [lastFocusedField, setLastFocusedField] = useState<'subject' | 'body'>('body');

  const visualEditorRef = useRef<HTMLDivElement | null>(null);
  const htmlTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const subjectInputRef = useRef<HTMLInputElement | null>(null);

  // Test email state
  const [testEmailAddress, setTestEmailAddress] = useState<string>(currentUser?.email || '');
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Logs filter & resend
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'sent' | 'failed' | 'pending'>('all');
  const [logTypeFilter, setLogTypeFilter] = useState<string>('all');
  const [resendingLogId, setResendingLogId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  // Settings form
  const [savingConfig, setSavingConfig] = useState(false);
  const [localBanner, setLocalBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const notify = (message: string, type: 'success' | 'error' = 'success') => {
    setLocalBanner({ type, message });
    onShowToast?.(message, type);
    setTimeout(() => {
      setLocalBanner((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    const unsubTemplates = subscribeEmailTemplates((list) => setTemplates(list));
    const unsubLogs = subscribeEmailLogs((list) => setLogs(list), 200);
    const unsubConfig = subscribeEmailConfig((cfg) => setConfig(cfg));
    return () => {
      unsubTemplates();
      unsubLogs();
      unsubConfig();
    };
  }, []);

  const refreshServerStatus = async () => {
    setStatusLoading(true);
    try {
      const status = await fetchEmailServerStatus();
      setServerStatus(status);
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    refreshServerStatus();
  }, []);

  // Keep visual contentEditable synced when opening a template or switching to visual mode
  useEffect(() => {
    if (subTab === 'editor' && editorMode === 'visual' && visualEditorRef.current) {
      if (visualEditorRef.current.innerHTML !== editingTemplate.bodyHtml) {
        visualEditorRef.current.innerHTML = editingTemplate.bodyHtml || '';
      }
    }
  }, [subTab, editorMode, editingTemplate.id]);

  // Live preview using safe rendering (missing/unknown variable warnings)
  const sampleVars = useMemo(() => buildSampleVariables(config), [config]);
  const livePreview = useMemo(() => {
    return renderEmailTemplate(
      {
        subject: editingTemplate.subject,
        bodyHtml: editingTemplate.bodyHtml,
        bodyText: editingTemplate.bodyText,
      },
      sampleVars,
      { includeLayout: true }
    );
  }, [editingTemplate.subject, editingTemplate.bodyHtml, editingTemplate.bodyText, sampleVars]);

  // Metrics
  const stats = useMemo(() => {
    const activeTemplates = templates.filter((t) => t.isActive).length;
    const sentCount = logs.filter((l) => l.status === 'sent').length;
    const failedCount = logs.filter((l) => l.status === 'failed').length;
    const pendingCount = logs.filter((l) => l.status === 'pending').length;
    return { activeTemplates, sentCount, failedCount, pendingCount };
  }, [templates, logs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((log) => {
      if (logStatusFilter !== 'all' && log.status !== logStatusFilter) return false;
      if (logTypeFilter !== 'all' && log.eventKey !== logTypeFilter) return false;
      if (q) {
        return (
          (log.userName || '').toLowerCase().includes(q) ||
          (log.userEmail || '').toLowerCase().includes(q) ||
          (log.subject || '').toLowerCase().includes(q) ||
          (log.referenceId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, logSearch, logStatusFilter, logTypeFilter]);

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const count = await seedDefaultEmailTemplates(adminIdentity);
      if (count > 0) {
        notify(`${toBengaliDigits(count)}টি ডিফল্ট Email Template সফলভাবে তৈরি করা হয়েছে!`, 'success');
      } else {
        notify('সকল ডিফল্ট টেমপ্লেট ইতিমধ্যে সংরক্ষিত রয়েছে।', 'success');
      }
    } catch (err: any) {
      notify(err?.message || 'ডিফল্ট টেমপ্লেট তৈরি করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateNewTemplate = () => {
    const now = new Date().toISOString();
    setEditingTemplate({
      id: `tpl_custom_${Date.now()}`,
      name: 'নতুন ইমেইল টেমপ্লেট',
      eventKey: 'custom',
      description: '',
      subject: '{{websiteName}} — নতুন আপডেট',
      bodyHtml: `<h2 style="margin:0 0 12px 0;color:#059669;font-size:20px;">প্রিয় {{userName}},</h2>
<p style="margin:0 0 14px 0;">এখানে আপনার ইমেইলের মূল বার্তাটি লিখুন।</p>
<p style="margin:0 0 16px 0;">সার্ভিস: <strong>{{serviceName}}</strong></p>`,
      isActive: true,
      isDefault: false,
      availableVariables: EMAIL_VARIABLES.map((v) => v.key),
      createdAt: now,
      updatedAt: now,
      updatedBy: adminIdentity,
    });
    setTestFeedback(null);
    setSubTab('editor');
  };

  const handleEditTemplate = (tpl: EmailTemplate) => {
    setEditingTemplate({ ...tpl });
    setTestFeedback(null);
    setSubTab('editor');
  };

  const handleToggleActive = async (tpl: EmailTemplate) => {
    setTogglingId(tpl.id);
    try {
      await toggleEmailTemplateActive(tpl.id, !tpl.isActive, adminIdentity);
      notify(
        `"${tpl.name}" টেমপ্লেটটি ${!tpl.isActive ? 'Active' : 'Inactive'} করা হয়েছে।`,
        'success'
      );
    } catch (err: any) {
      notify(err?.message || 'স্ট্যাটাস পরিবর্তন করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteTemplate = async (tpl: EmailTemplate) => {
    try {
      await deleteEmailTemplate(tpl.id);
      setConfirmDeleteId(null);
      notify(`"${tpl.name}" টেমপ্লেটটি মুছে ফেলা হয়েছে।`, 'success');
    } catch (err: any) {
      notify(err?.message || 'টেমপ্লেট মুছতে সমস্যা হয়েছে।', 'error');
    }
  };

  const handleSaveTemplate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!editingTemplate.name.trim()) {
      notify('টেমপ্লেটের নাম লিখুন।', 'error');
      return;
    }
    if (!editingTemplate.subject.trim()) {
      notify('ইমেইল Subject লিখুন।', 'error');
      return;
    }
    if (!editingTemplate.bodyHtml.trim()) {
      notify('ইমেইল Body খালি রাখা যাবে না।', 'error');
      return;
    }
    setSavingTemplate(true);
    try {
      const saved = await saveEmailTemplate(
        {
          ...editingTemplate,
          availableVariables: EMAIL_VARIABLES.map((v) => v.key),
        },
        adminIdentity
      );
      setEditingTemplate(saved);
      notify(`"${saved.name}" টেমপ্লেটটি সফলভাবে সংরক্ষিত হয়েছে!`, 'success');
    } catch (err: any) {
      notify(err?.message || 'টেমপ্লেট সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleInsertVariable = (token: string) => {
    if (lastFocusedField === 'subject' && subjectInputRef.current) {
      const el = subjectInputRef.current;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const next = el.value.slice(0, start) + token + el.value.slice(end);
      setEditingTemplate((prev) => ({ ...prev, subject: next }));
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 10);
    } else if (editorMode === 'html' && htmlTextareaRef.current) {
      const el = htmlTextareaRef.current;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const next = el.value.slice(0, start) + token + el.value.slice(end);
      setEditingTemplate((prev) => ({ ...prev, bodyHtml: next }));
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      }, 10);
    } else if (editorMode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      try {
        document.execCommand('insertText', false, token);
      } catch {
        visualEditorRef.current.innerHTML += ` ${token}`;
      }
      setEditingTemplate((prev) => ({
        ...prev,
        bodyHtml: visualEditorRef.current?.innerHTML || prev.bodyHtml,
      }));
    }

    try {
      navigator.clipboard?.writeText(token);
    } catch {}
    setCopiedVar(token);
    setTimeout(() => setCopiedVar(null), 1500);
  };

  const execVisualCommand = (command: string, value?: string) => {
    if (!visualEditorRef.current) return;
    visualEditorRef.current.focus();
    try {
      document.execCommand(command, false, value);
      setEditingTemplate((prev) => ({
        ...prev,
        bodyHtml: visualEditorRef.current?.innerHTML || prev.bodyHtml,
      }));
    } catch {}
  };

  const insertVisualSnippet = (snippetHtml: string) => {
    if (editorMode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.focus();
      try {
        document.execCommand('insertHTML', false, snippetHtml);
      } catch {
        visualEditorRef.current.innerHTML += snippetHtml;
      }
      setEditingTemplate((prev) => ({
        ...prev,
        bodyHtml: visualEditorRef.current?.innerHTML || prev.bodyHtml,
      }));
    } else {
      setEditingTemplate((prev) => ({
        ...prev,
        bodyHtml: `${prev.bodyHtml}\n${snippetHtml}`,
      }));
    }
  };

  const handleSendTest = async () => {
    const cleanTo = testEmailAddress.trim();
    if (!cleanTo || !cleanTo.includes('@')) {
      setTestFeedback({ type: 'error', message: 'সঠিক টেস্ট ইমেইল ঠিকানা লিখুন।' });
      return;
    }
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await sendAdminTestEmail({
        toEmail: cleanTo,
        template: {
          id: editingTemplate.id,
          name: editingTemplate.name,
          eventKey: editingTemplate.eventKey,
          subject: editingTemplate.subject,
          bodyHtml: editingTemplate.bodyHtml,
          bodyText: editingTemplate.bodyText,
        },
        sampleVariables: sampleVars,
        emailConfigSnapshot: config,
      });
      setTestFeedback({
        type: res.success ? 'success' : 'error',
        message: res.message,
      });
      notify(res.message, res.success ? 'success' : 'error');
    } catch (err: any) {
      const msg = err?.message || 'টেস্ট ইমেইল পাঠানো যায়নি।';
      setTestFeedback({ type: 'error', message: msg });
      notify(msg, 'error');
    } finally {
      setSendingTest(false);
    }
  };

  const handleResendLog = async (log: EmailLog) => {
    setResendingLogId(log.id);
    try {
      const res = await resendEmailFromLog(log, config);
      notify(res.message, res.success ? 'success' : 'error');
    } catch (err: any) {
      notify(err?.message || 'ইমেইল পুনরায় পাঠানো যায়নি।', 'error');
    } finally {
      setResendingLogId(null);
    }
  };

  const handleDeleteLog = async (log: EmailLog) => {
    setDeletingLogId(log.id);
    try {
      await deleteEmailLog(log.id);
      notify('ব্যর্থ ইমেইল লগটি মুছে ফেলা হয়েছে।', 'success');
    } catch (err: any) {
      notify(err?.message || 'লগ মুছে ফেলা যায়নি।', 'error');
    } finally {
      setDeletingLogId(null);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await saveEmailConfig(config, adminIdentity);
      notify('ইমেইল প্রেরক কনফিগারেশন সংরক্ষিত হয়েছে।', 'success');
    } catch (err: any) {
      notify(err?.message || 'কনফিগারেশন সংরক্ষণ করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div
      className="space-y-6"
      style={{ fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif" }}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-5">
        <div className="space-y-1">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white shadow-sm">
              <Mail className="h-5 w-5" />
            </span>
            <span>Email Template Management</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Resend API ও Netlify Functions ভিত্তিক স্বয়ংক্রিয় পেমেন্ট কনফার্মেশন, ম্যানুয়াল/Bulk ইমেইল ও ইমেইল লগ (Firebase Blaze প্ল্যান প্রয়োজন নেই)।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={refreshServerStatus}
            disabled={statusLoading}
            className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
              serverStatus?.configured
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
            }`}
          >
            {statusLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : serverStatus?.configured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            <span>
              {serverStatus?.configured ? 'Resend সংযুক্ত' : 'Resend কনফিগারেশন বাকি'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCreateNewTemplate}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন টেমপ্লেট</span>
          </button>
        </div>
      </div>

      {/* Inline Notification Banner */}
      {localBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            localBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {localBanner.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{localBanner.message}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">সক্রিয় টেমপ্লেট</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {toBengaliDigits(stats.activeTemplates)} / {toBengaliDigits(templates.length)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60">
          <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">সফল ইমেইল (Sent)</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {toBengaliDigits(stats.sentCount)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60">
          <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">ব্যর্থ ইমেইল (Failed)</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {toBengaliDigits(stats.failedCount)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60">
          <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">অপেক্ষমাণ (Pending)</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {toBengaliDigits(stats.pendingCount)}
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
        {[
          { key: 'templates' as EmailSubTab, label: 'টেমপ্লেট তালিকা', icon: FileCode2 },
          { key: 'editor' as EmailSubTab, label: 'এডিটর ও প্রিভিউ', icon: Edit3 },
          { key: 'compose' as EmailSubTab, label: 'ম্যানুয়াল / Bulk ইমেইল', icon: Send },
          { key: 'logs' as EmailSubTab, label: 'Email Logs', icon: Clock },
          { key: 'settings' as EmailSubTab, label: 'সেটআপ ও কনফিগারেশন', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubTab(item.key)}
              className={`flex-1 min-w-[130px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-sm border border-emerald-200/70 dark:border-emerald-800/70'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
              {item.key === 'logs' && stats.failedCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-rose-600 text-white">
                  {toBengaliDigits(stats.failedCount)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ========================================================== */}
      {/* SUB-TAB 1: TEMPLATES LIST                                  */}
      {/* ========================================================== */}
      {subTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/60">
            <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <strong className="text-sky-800 dark:text-sky-300">স্বয়ংক্রিয় স্টার্টার টেমপ্লেট:</strong>{' '}
              Payment Successful, Payment Rejected, Course Purchase Confirmation, Premium Service Activated এবং Important Announcement — এক ক্লিকে যোগ করতে পারেন।
            </div>
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={seeding}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>ডিফল্ট টেমপ্লেট তৈরি করুন</span>
            </button>
          </div>

          {templates.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 space-y-3">
              <Mail className="h-10 w-10 text-slate-400 mx-auto" />
              <h4 className="text-base font-bold text-slate-800 dark:text-white">
                এখনো কোনো Email Template তৈরি করা হয়নি
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                উপরের <strong>ডিফল্ট টেমপ্লেট তৈরি করুন</strong> বাটনে ক্লিক করে ৫টি প্রয়োজনীয় টেমপ্লেট তৈরি করুন অথবা নতুন একটি টেমপ্লেট লিখুন।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {templates.map((tpl) => {
                const meta = getEventMeta(tpl.eventKey);
                return (
                  <div
                    key={tpl.id}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm hover:border-emerald-300 dark:hover:border-emerald-700 transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.colorClass}`}>
                            {meta.labelBn}
                          </span>
                          <h4 className="font-bold text-base text-slate-900 dark:text-white truncate">
                            {tpl.name}
                          </h4>
                        </div>
                        <button
                          type="button"
                          disabled={togglingId === tpl.id}
                          onClick={() => handleToggleActive(tpl)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors shrink-0 ${
                            tpl.isActive
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700'
                              : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-600'
                          }`}
                        >
                          {togglingId === tpl.id ? '...' : tpl.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
                        <span className="font-bold text-slate-500 dark:text-slate-400">Subject: </span>
                        {tpl.subject}
                      </div>

                      {tpl.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {tpl.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-400">
                        আপডেট: {formatLogDateTime(tpl.updatedAt)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditTemplate(tpl)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>সম্পাদনা ও প্রিভিউ</span>
                        </button>
                        {confirmDeleteId === tpl.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteTemplate(tpl)}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                            >
                              নিশ্চিত
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tpl.id)}
                            className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="টেমপ্লেট মুছুন"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================== */}
      {/* SUB-TAB 2: VISUAL / HTML EDITOR + LIVE PREVIEW + TEST SEND */}
      {/* ========================================================== */}
      {subTab === 'editor' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Left: Form & Editor */}
            <form onSubmit={handleSaveTemplate} className="xl:col-span-7 space-y-4">
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      টেমপ্লেটের নাম *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingTemplate.name}
                      onChange={(e) => setEditingTemplate((p) => ({ ...p, name: e.target.value }))}
                      placeholder="যেমন: Payment Successful"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      ইভেন্টের ধরন (Event Type)
                    </label>
                    <select
                      value={editingTemplate.eventKey}
                      onChange={(e) => setEditingTemplate((p) => ({ ...p, eventKey: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {EMAIL_EVENT_TYPES.map((ev) => (
                        <option key={ev.key} value={ev.key}>
                          {ev.label} — {ev.labelBn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Subject *
                  </label>
                  <input
                    ref={subjectInputRef}
                    type="text"
                    required
                    value={editingTemplate.subject}
                    onFocus={() => setLastFocusedField('subject')}
                    onChange={(e) => setEditingTemplate((p) => ({ ...p, subject: e.target.value }))}
                    placeholder="যেমন: পেমেন্ট সফল হয়েছে — {{serviceName}}"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingTemplate.isActive}
                      onChange={(e) => setEditingTemplate((p) => ({ ...p, isActive: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>টেমপ্লেট সক্রিয় (Active)</span>
                  </label>

                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setEditorMode('visual')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        editorMode === 'visual'
                          ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Type className="h-3.5 w-3.5" />
                      <span>সহজ এডিটর</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('html')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        editorMode === 'html'
                          ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>HTML কোড</span>
                    </button>
                  </div>
                </div>

                {/* Rich Visual Editor Toolbar */}
                {editorMode === 'visual' ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => execVisualCommand('bold')}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Bold"
                      >
                        <Bold className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => execVisualCommand('italic')}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Italic"
                      >
                        <Italic className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => execVisualCommand('formatBlock', 'h2')}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Heading"
                      >
                        <Heading2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => execVisualCommand('insertUnorderedList')}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="List"
                      >
                        <List className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          insertVisualSnippet(
                            `<a href="{{websiteUrl}}" style="display:inline-block;background-color:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 22px;border-radius:8px;">ওয়েবসাইটে যান</a>`
                          )
                        }
                        className="px-2 py-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="বাটন যুক্ত করুন"
                      >
                        <LinkIcon className="h-3.5 w-3.5" />
                        <span>বাটন</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          insertVisualSnippet(
                            `<hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;" />`
                          )
                        }
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Divider"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                    </div>
                    <div
                      ref={visualEditorRef}
                      contentEditable
                      suppressContentEditableWarning
                      onFocus={() => setLastFocusedField('body')}
                      onInput={(e) => {
                        const html = (e.currentTarget as HTMLDivElement).innerHTML;
                        setEditingTemplate((prev) => ({ ...prev, bodyHtml: html }));
                      }}
                      className="min-h-[260px] p-4 bg-white dark:bg-slate-950 text-sm text-slate-800 dark:text-slate-100 outline-none leading-relaxed overflow-y-auto"
                    />
                  </div>
                ) : (
                  <textarea
                    ref={htmlTextareaRef}
                    rows={12}
                    value={editingTemplate.bodyHtml}
                    onFocus={() => setLastFocusedField('body')}
                    onChange={(e) => setEditingTemplate((p) => ({ ...p, bodyHtml: e.target.value }))}
                    placeholder="<div>এখানে HTML ইমেইল ডিজাইন লিখুন...</div>"
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed outline-none focus:ring-2 focus:ring-sky-500"
                  />
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={editingTemplate.description || ''}
                    onChange={(e) => setEditingTemplate((p) => ({ ...p, description: e.target.value }))}
                    placeholder="এই টেমপ্লেটটি কখন ব্যবহার হবে..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Variable Validation Warnings */}
                {(livePreview.unknownVariables.length > 0 || livePreview.missingVariables.length > 0) && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                    {livePreview.unknownVariables.length > 0 && (
                      <div>
                        <strong>অপরিচিত ভেরিয়েবল:</strong> {livePreview.unknownVariables.map((v) => `{{${v}}}`).join(', ')}
                      </div>
                    )}
                    {livePreview.missingVariables.length > 0 && (
                      <div>
                        <strong>ফাঁকা ভেরিয়েবল (নিরাপদ ফলব্যাক ব্যবহার হয়েছে):</strong>{' '}
                        {livePreview.missingVariables.map((v) => `{{${v}}}`).join(', ')}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSubTab('templates')}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    তালিকায় ফিরুন
                  </button>
                  <button
                    type="submit"
                    disabled={savingTemplate}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {savingTemplate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    <span>টেমপ্লেট সংরক্ষণ করুন</span>
                  </button>
                </div>
              </div>

              {/* Dynamic Variables Reference */}
              <div className="p-4 sm:p-5 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-800/60 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-sky-800 dark:text-sky-300">
                  <Info className="h-4 w-4" />
                  <span>Dynamic Email Variables (ক্লিক করে বসিয়ে নিন)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  যেকোনো Variable-এ ক্লিক করলে সেটি আপনার সর্বশেষ নির্বাচিত Subject অথবা Body অংশে যুক্ত হয়ে যাবে এবং কপি হয়ে থাকবে। কোনো তথ্য না থাকলে স্বয়ংক্রিয়ভাবে নিরাপদ ফলব্যাক ব্যবহার করা হবে।
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {EMAIL_VARIABLES.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => handleInsertVariable(v.token)}
                      className="text-left p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-sky-200/70 dark:border-sky-800/60 hover:border-emerald-400 dark:hover:border-emerald-600 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <code className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {v.token}
                        </code>
                        {copiedVar === v.token ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3 text-slate-400 group-hover:text-emerald-600" />
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mt-0.5">
                        {v.labelBn}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                        {v.descriptionBn}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </form>

            {/* Right: Sandboxed Live Preview + Test Email Sender */}
            <div className="xl:col-span-5 space-y-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                    <Eye className="h-4 w-4 text-sky-600" />
                    <span>লাইভ প্রিভিউ</span>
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

                <div className="text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  <span className="font-bold text-slate-500">Subject: </span>
                  {livePreview.subject || '(ফাঁকা)'}
                </div>

                <div className="flex justify-center bg-slate-100 dark:bg-slate-950 rounded-xl p-2 border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <iframe
                    title="Email Template Preview"
                    sandbox=""
                    srcDoc={livePreview.html}
                    className={`bg-white rounded-lg border border-slate-200 transition-all duration-300 ${
                      previewViewport === 'mobile' ? 'w-[340px]' : 'w-full'
                    } h-[460px]`}
                  />
                </div>
              </div>

              {/* Test Email Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Send className="h-4 w-4 text-emerald-600" />
                  <span>Test Email পাঠান</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  সার্ভারের Resend API দিয়ে এই টেমপ্লেটটি আসল ইনবক্সে কেমন দেখাচ্ছে তা পরীক্ষা করুন।
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={testEmailAddress}
                    onChange={(e) => setTestEmailAddress(e.target.value)}
                    placeholder="your-email@example.com"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    disabled={sendingTest}
                    onClick={handleSendTest}
                    className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {sendingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>Test পাঠান</span>
                  </button>
                </div>
                {testFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-semibold border ${
                      testFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {testFeedback.message}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* SUB-TAB: MANUAL & BULK EMAIL COMPOSE                       */}
      {/* ========================================================== */}
      {subTab === 'compose' && (
        <AdminEmailComposeTab
          templates={templates}
          config={config}
          serverStatus={serverStatus}
          onNotify={notify}
          onGoToLogs={() => setSubTab('logs')}
        />
      )}

      {/* ========================================================== */}
      {/* SUB-TAB 3: EMAIL LOGS                                      */}
      {/* ========================================================== */}
      {subTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="নাম, ইমেইল, Subject বা Reference ID দিয়ে খুঁজুন..."
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <select
              value={logStatusFilter}
              onChange={(e) => setLogStatusFilter(e.target.value as any)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold outline-none"
            >
              <option value="all">সব স্ট্যাটাস</option>
              <option value="sent">Sent (সফল)</option>
              <option value="failed">Failed (ব্যর্থ)</option>
              <option value="pending">Pending (অপেক্ষমাণ)</option>
            </select>
            <select
              value={logTypeFilter}
              onChange={(e) => setLogTypeFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold outline-none"
            >
              <option value="all">সব ইভেন্ট</option>
              {EMAIL_EVENT_TYPES.map((ev) => (
                <option key={ev.key} value={ev.key}>
                  {ev.label}
                </option>
              ))}
              <option value="test">Test Email</option>
            </select>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 space-y-2">
              <Clock className="h-9 w-9 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                কোনো Email Log পাওয়া যায়নি
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Test Email পাঠালে বা কোনো পেমেন্ট Approved / Rejected হলে এখানে বিস্তারিত লগ সংরক্ষিত হবে।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                    <th className="p-3.5">ইউজার ও ইমেইল</th>
                    <th className="p-3.5">Subject ও ধরন</th>
                    <th className="p-3.5">রেফারেন্স</th>
                    <th className="p-3.5">তারিখ ও সময়</th>
                    <th className="p-3.5">স্ট্যাটাস</th>
                    <th className="p-3.5 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{log.userName}</div>
                        <div className="text-slate-500 dark:text-slate-400 break-all">{log.userEmail}</div>
                      </td>
                      <td className="p-3.5 max-w-[260px]">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 line-clamp-2">
                          {log.subject}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                            {log.emailType || log.eventKey}
                          </span>
                          {log.isManualResend && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Manual Resend
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-slate-600 dark:text-slate-300">
                        <div className="font-semibold">{log.referenceType}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                          {log.referenceId || '—'}
                        </div>
                      </td>
                      <td className="p-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatLogDateTime(log.sentAt || log.createdAt)}
                      </td>
                      <td className="p-3.5">
                        {log.status === 'sent' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold text-[11px]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Sent
                          </span>
                        )}
                        {log.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-bold text-[11px]">
                            <Clock className="h-3.5 w-3.5" /> Pending
                          </span>
                        )}
                        {log.status === 'failed' && (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-bold text-[11px]">
                              <XCircle className="h-3.5 w-3.5" /> Failed
                            </span>
                            {log.failureReason && (
                              <div className="text-[10px] text-rose-600 dark:text-rose-400 max-w-[200px] leading-snug">
                                {log.failureReason}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        {log.status === 'failed' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={resendingLogId === log.id || deletingLogId === log.id}
                              onClick={() => handleResendLog(log)}
                              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {resendingLogId === log.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              <span>পুনরায় পাঠান</span>
                            </button>
                            <button
                              type="button"
                              disabled={deletingLogId === log.id || resendingLogId === log.id}
                              onClick={() => handleDeleteLog(log)}
                              title="ব্যর্থ লগ মুছুন"
                              className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                            >
                              {deletingLogId === log.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ========================================================== */}
      {/* SUB-TAB 4: SETTINGS & SETUP INSTRUCTIONS                   */}
      {/* ========================================================== */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveConfig}
            className="lg:col-span-6 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-4"
          >
            <h4 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Settings className="h-4 w-4 text-emerald-600" />
              <span>প্রেরক (Sender) কনফিগারেশন</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              নিরাপত্তার স্বার্থে <strong>Resend API Key</strong> কখনোই এই ফর্ম বা Frontend-এ রাখা হবে না। সেটি কেবল Netlify Environment Variables অথবা Server Environment-এ সংরক্ষণ করুন।
            </p>

            <label className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 cursor-pointer">
              <div>
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  স্বয়ংক্রিয় ইমেইল সিস্টেম চালু রাখুন
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  বন্ধ রাখলে পেমেন্ট Approved হলেও স্বয়ংক্রিয় ইমেইল যাবে না।
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig((c) => ({ ...c, enabled: e.target.checked }))}
                className="w-5 h-5 accent-emerald-600"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Sender Name
                </label>
                <input
                  type="text"
                  required
                  value={config.senderName}
                  onChange={(e) => setConfig((c) => ({ ...c, senderName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Verified Domain Sender Email
                </label>
                <input
                  type="email"
                  required
                  value={config.senderEmail}
                  onChange={(e) => setConfig((c) => ({ ...c, senderEmail: e.target.value }))}
                  placeholder="noreply@medhaexam.site"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Reply-To Email (ঐচ্ছিক)
              </label>
              <input
                type="email"
                value={config.replyToEmail || ''}
                onChange={(e) => setConfig((c) => ({ ...c, replyToEmail: e.target.value }))}
                placeholder="support@medhaexam.site"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Website Name
                </label>
                <input
                  type="text"
                  value={config.websiteName}
                  onChange={(e) => setConfig((c) => ({ ...c, websiteName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Website URL
                </label>
                <input
                  type="url"
                  value={config.websiteUrl}
                  onChange={(e) => setConfig((c) => ({ ...c, websiteUrl: e.target.value }))}
                  placeholder="https://medhaexam.site"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingConfig}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {savingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>কনফিগারেশন সংরক্ষণ করুন</span>
            </button>
          </form>

          {/* Step-by-step Setup Guide */}
          <div className="lg:col-span-6 p-5 rounded-2xl bg-slate-900 text-slate-100 border border-slate-700 space-y-4">
            <h4 className="font-bold text-base flex items-center gap-2 text-emerald-400">
              <Terminal className="h-4 w-4" />
              <span>Resend ও Netlify Functions সেটআপ নির্দেশিকা</span>
            </h4>

            <div className="space-y-3 text-xs leading-relaxed text-slate-300">
              <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 space-y-1">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>১. Resend ডোমেইন ভেরিফিকেশন</span>
                </div>
                <p>
                  Resend Dashboard-এ গিয়ে <strong>Domains → Add Domain</strong> থেকে আপনার ডোমেইন (<code>medhaexam.site</code>) যুক্ত করুন এবং প্রদত্ত <strong>SPF, DKIM ও DMARC</strong> DNS রেকর্ড আপনার ডোমেইন প্রোভাইডারে সেট করুন।
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 space-y-1">
                <div className="font-bold text-white">২. Netlify Environment Variables সেট করুন</div>
                <p>
                  Netlify Dashboard → <strong>Site configuration → Environment variables</strong>-এ নিচের ভেরিয়েবলগুলো যোগ করুন (কখনো <code>VITE_</code> প্রিফিক্স দেবেন না):
                  <br />
                  <code>RESEND_API_KEY</code> (Secret/Functions scope), <code>RESEND_FROM_EMAIL</code>, <code>RESEND_FROM_NAME</code> এবং ঐচ্ছিক <code>RESEND_REPLY_TO</code>।
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 space-y-1">
                <div className="font-bold text-white">৩. কোড Push ও Redeploy দিন</div>
                <p>
                  GitHub/Netlify রিপোজিটরিতে কোড পুশ করে <strong>Deploys → Trigger deploy → Clear cache and deploy site</strong> দিন। <code>netlify/functions/email-api.ts</code> স্বয়ংক্রিয়ভাবে চালু হবে — Firebase <strong>Blaze প্ল্যান প্রয়োজন নেই</strong>।
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 space-y-1">
                <div className="font-bold text-white">৪. যাচাই ও টেস্টিং</div>
                <p>
                  Deploy শেষ হলে এই পেজটি রিলোড করুন — উপরে সবুজ <strong>Resend সংযুক্ত</strong> ব্যাজ দেখা যাবে। এরপর <strong>এডিটর ও প্রিভিউ</strong> থেকে Test Email পাঠিয়ে ইনবক্স যাচাই করুন।
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={refreshServerStatus}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              <span>সার্ভার স্ট্যাটাস পুনরায় যাচাই করুন</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
