/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, onSnapshot, setDoc, deleteDoc, Unsubscribe } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { PlatformSettings, WelcomePopupImageSize } from '../types';

export const PLATFORM_CONFIG_PATH = 'siteSettings/platformConfig';
const SITE_LOGO_CACHE_KEY = 'medha_custom_site_logo';

let globalSiteLogoUrl: string = (() => {
  try {
    return (typeof window !== 'undefined' && window.localStorage.getItem(SITE_LOGO_CACHE_KEY)) || '';
  } catch {
    return '';
  }
})();

const siteLogoListeners = new Set<() => void>();

export function getGlobalSiteLogoUrl(): string {
  return globalSiteLogoUrl;
}

export function subscribeGlobalSiteLogo(listener: () => void): () => void {
  siteLogoListeners.add(listener);
  return () => {
    siteLogoListeners.delete(listener);
  };
}

export function setGlobalSiteLogoUrl(rawUrl?: string | null): void {
  const next = typeof rawUrl === 'string' ? rawUrl.trim().slice(0, 500) : '';
  if (next === globalSiteLogoUrl) return;
  globalSiteLogoUrl = next;
  try {
    if (typeof window !== 'undefined') {
      if (next) {
        window.localStorage.setItem(SITE_LOGO_CACHE_KEY, next);
      } else {
        window.localStorage.removeItem(SITE_LOGO_CACHE_KEY);
      }
    }
  } catch {
    // Ignore storage quota errors
  }
  siteLogoListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore listener errors
    }
  });
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  maintenanceTitle: 'ওয়েবসাইটের জরুরি আপডেট চলছে',
  maintenanceMessage:
    'সেবার মান আরও উন্নত করতে সিস্টেমে জরুরি রক্ষণাবেক্ষণ ও আপডেটের কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর পুনরায় চেষ্টা করুন।',
  siteName: 'মেধা এক্সাম',
  siteTagline: 'Job Exam Portal',
  siteLogoUrl: '',
  defaultTheme: 'light',
  seoTitle: 'Medha Exam – সরকারি চাকরির অনলাইন মডেল টেস্ট',
  seoDescription:
    'Medha Exam-এ সরকারি চাকরি ও বিসিএস পরীক্ষার সেরা প্রস্তুতি নিন লাইভ মডেল টেস্ট এবং ব্যাখ্যাসহ প্রশ্ন সমাধানের মাধ্যমে।',
  whatsappUrl: 'https://wa.me/message/CMBTDT2F7TBNB1',
  telegramUrl: 'https://t.me/Medhaexam',
  facebookUrl: 'https://www.facebook.com/medhaexam',
  youtubeUrl: 'https://www.youtube.com/channel/UCeEFIEQjlsNHJTz4ZY-_WvA',
  supportEmail: 'support@medhaexam.com',
  helplinePhone: '01873-423847',
  officeAddress: 'মাদারীপুর, ঢাকা, বাংলাদেশ',
  welcomePopupEnabled: false,
  welcomePopupBadge: 'জরুরি ঘোষণা',
  welcomePopupTitle: '',
  welcomePopupMessage: '',
  welcomePopupImageUrl: '',
  welcomePopupImageSize: 'landscape',
  welcomePopupCtaText: '',
  welcomePopupCtaLink: '',
};

function boundedString(raw: unknown, fallback: string, maxLen: number): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return fallback;
  return val.slice(0, maxLen);
}

function optionalBoundedString(raw: unknown, maxLen: number): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return val.slice(0, maxLen);
}

function normalizeImageSize(raw: unknown): WelcomePopupImageSize {
  if (raw === 'square' || raw === 'landscape' || raw === 'portrait') {
    return raw;
  }
  return 'landscape';
}

export function normalizePlatformSettings(raw?: Partial<PlatformSettings> | null): PlatformSettings {
  const d = DEFAULT_PLATFORM_SETTINGS;
  return {
    maintenanceMode: Boolean(raw?.maintenanceMode),
    maintenanceTitle: boundedString(raw?.maintenanceTitle, d.maintenanceTitle, 160),
    maintenanceMessage: boundedString(raw?.maintenanceMessage, d.maintenanceMessage, 1000),
    siteName: boundedString(raw?.siteName, d.siteName, 100),
    siteTagline: boundedString(raw?.siteTagline, d.siteTagline, 160),
    siteLogoUrl: optionalBoundedString(raw?.siteLogoUrl, 500),
    defaultTheme: raw?.defaultTheme === 'dark' ? 'dark' : 'light',
    seoTitle: boundedString(raw?.seoTitle, d.seoTitle, 160),
    seoDescription: boundedString(raw?.seoDescription, d.seoDescription, 400),
    whatsappUrl: optionalBoundedString(raw?.whatsappUrl ?? d.whatsappUrl, 300),
    telegramUrl: optionalBoundedString(raw?.telegramUrl ?? d.telegramUrl, 300),
    facebookUrl: optionalBoundedString(raw?.facebookUrl ?? d.facebookUrl, 300),
    youtubeUrl: optionalBoundedString(raw?.youtubeUrl ?? d.youtubeUrl, 300),
    supportEmail: optionalBoundedString(raw?.supportEmail ?? d.supportEmail, 160),
    helplinePhone: optionalBoundedString(raw?.helplinePhone ?? d.helplinePhone, 40),
    officeAddress: optionalBoundedString(raw?.officeAddress ?? d.officeAddress, 200),
    welcomePopupEnabled: Boolean(raw?.welcomePopupEnabled),
    welcomePopupBadge: optionalBoundedString(raw?.welcomePopupBadge ?? d.welcomePopupBadge, 60),
    welcomePopupTitle: optionalBoundedString(raw?.welcomePopupTitle, 160),
    welcomePopupMessage: optionalBoundedString(raw?.welcomePopupMessage, 600),
    welcomePopupImageUrl: optionalBoundedString(raw?.welcomePopupImageUrl, 500),
    welcomePopupImageSize: normalizeImageSize(raw?.welcomePopupImageSize),
    welcomePopupCtaText: optionalBoundedString(raw?.welcomePopupCtaText, 80),
    welcomePopupCtaLink: optionalBoundedString(raw?.welcomePopupCtaLink, 300),
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt.slice(0, 64) : undefined,
    updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy.slice(0, 160) : undefined,
  };
}

export function subscribeToPlatformSettings(
  callback: (settings: PlatformSettings) => void
): Unsubscribe {
  const ref = doc(db, 'siteSettings', 'platformConfig');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        setGlobalSiteLogoUrl('');
        callback(DEFAULT_PLATFORM_SETTINGS);
        return;
      }
      const normalized = normalizePlatformSettings(snap.data() as Partial<PlatformSettings>);
      setGlobalSiteLogoUrl(normalized.siteLogoUrl || '');
      callback(normalized);
    },
    (err) => {
      console.warn('Error subscribing to siteSettings/platformConfig:', err);
      callback(DEFAULT_PLATFORM_SETTINGS);
    }
  );
}

export async function savePlatformSettings(
  input: PlatformSettings,
  adminIdentity: string
): Promise<PlatformSettings> {
  const ref = doc(db, 'siteSettings', 'platformConfig');
  const normalized = normalizePlatformSettings(input);
  const payload: PlatformSettings = {
    maintenanceMode: normalized.maintenanceMode,
    maintenanceTitle: normalized.maintenanceTitle,
    maintenanceMessage: normalized.maintenanceMessage,
    siteName: normalized.siteName,
    siteTagline: normalized.siteTagline,
    siteLogoUrl: normalized.siteLogoUrl || '',
    defaultTheme: normalized.defaultTheme,
    seoTitle: normalized.seoTitle,
    seoDescription: normalized.seoDescription,
    whatsappUrl: normalized.whatsappUrl,
    telegramUrl: normalized.telegramUrl,
    facebookUrl: normalized.facebookUrl,
    youtubeUrl: normalized.youtubeUrl,
    supportEmail: normalized.supportEmail,
    helplinePhone: normalized.helplinePhone,
    officeAddress: normalized.officeAddress,
    welcomePopupEnabled: Boolean(normalized.welcomePopupEnabled),
    welcomePopupBadge: normalized.welcomePopupBadge || '',
    welcomePopupTitle: normalized.welcomePopupTitle || '',
    welcomePopupMessage: normalized.welcomePopupMessage || '',
    welcomePopupImageUrl: normalized.welcomePopupImageUrl || '',
    welcomePopupImageSize: normalizeImageSize(normalized.welcomePopupImageSize),
    welcomePopupCtaText: normalized.welcomePopupCtaText || '',
    welcomePopupCtaLink: normalized.welcomePopupCtaLink || '',
    updatedAt: new Date().toISOString().slice(0, 64),
    updatedBy: String(adminIdentity || 'admin').trim().slice(0, 160),
  };

  try {
    await setDoc(ref, payload);
    setGlobalSiteLogoUrl(payload.siteLogoUrl || '');
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, PLATFORM_CONFIG_PATH);
    throw err;
  }
}

export async function resetPlatformSettings(adminIdentity: string): Promise<PlatformSettings> {
  try {
    await deleteDoc(doc(db, 'siteSettings', 'platformConfig'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, PLATFORM_CONFIG_PATH);
  }
  setGlobalSiteLogoUrl('');
  return savePlatformSettings(DEFAULT_PLATFORM_SETTINGS, adminIdentity);
}
