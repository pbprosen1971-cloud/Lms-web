/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import Cropper, { Area } from 'react-easy-crop';
import {
  Wrench,
  Globe,
  Sun,
  Moon,
  Phone,
  Mail,
  MapPin,
  Save,
  RotateCcw,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  Megaphone,
  Upload,
  Trash2,
  Eye,
  Check,
  X,
  ZoomIn,
  Square,
  RectangleHorizontal,
  RectangleVertical,
  Image as ImageIcon,
} from 'lucide-react';
import { PlatformSettings, UserProfile, WelcomePopupImageSize } from '../types';
import {
  DEFAULT_PLATFORM_SETTINGS,
  subscribeToPlatformSettings,
  savePlatformSettings,
  resetPlatformSettings,
} from '../services/platformSettingsService';
import { uploadImageToCloudinary } from '../services/cloudinaryUploadService';
import WelcomePopupModal from './WelcomePopupModal';
import MedhaLogo from './MedhaLogo';

interface AdminPlatformSettingsTabProps {
  currentUser?: UserProfile | null;
  onShowToast: (message: string, type?: 'success' | 'error') => void;
}

const IMAGE_SIZE_OPTIONS: Array<{
  id: WelcomePopupImageSize;
  label: string;
  ratioText: string;
  aspect: number;
  targetWidth: number;
  targetHeight: number;
}> = [
  {
    id: 'square',
    label: 'Square (বর্গাকার)',
    ratioText: '1:1 (1080×1080)',
    aspect: 1,
    targetWidth: 1080,
    targetHeight: 1080,
  },
  {
    id: 'landscape',
    label: 'Landscape (আড়াআড়ি)',
    ratioText: '16:9 (1280×720)',
    aspect: 16 / 9,
    targetWidth: 1280,
    targetHeight: 720,
  },
  {
    id: 'portrait',
    label: 'Portrait (লম্বালম্বি)',
    ratioText: '3:4 (900×1200)',
    aspect: 3 / 4,
    targetWidth: 900,
    targetHeight: 1200,
  },
];

const BADGE_PRESETS = ['জরুরি ঘোষণা', 'পরীক্ষার রুটিন', 'কোর্স ডিসকাউন্ট'];

const CTA_ROUTE_PRESETS = [
  { label: 'Job এক্সাম ব্যাচ', path: '/job-exam-batch' },
  { label: 'লাইভ পরীক্ষা', path: '/live-exam' },
  { label: 'স্টাডি ম্যাটেরিয়ালস', path: '/study-materials' },
];

async function createCroppedBannerBlob(
  imageSrc: string,
  pixelCrop: Area,
  targetWidth: number,
  targetHeight: number
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = (err) => reject(err);
    image.src = imageSrc;
  });

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ছবি প্রসেস করার ক্যানভাস তৈরি করা যায়নি।');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    targetWidth,
    targetHeight
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('ছবিটি রূপান্তর করতে ব্যর্থ হয়েছে।'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      0.88
    );
  });
}

async function createCroppedLogoPngBlob(
  imageSrc: string,
  pixelCrop: Area,
  targetSize: number = 512
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = (err) => reject(err);
    image.src = imageSrc;
  });

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('লগো প্রসেস করার ক্যানভাস তৈরি করা যায়নি।');
  }

  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    targetSize,
    targetSize
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('লগোটি PNG ফরম্যাটে রূপান্তর করতে ব্যর্থ হয়েছে।'));
          return;
        }
        resolve(blob);
      },
      'image/png'
    );
  });
}

export default function AdminPlatformSettingsTab({
  currentUser,
  onShowToast,
}: AdminPlatformSettingsTabProps) {
  const [formState, setFormState] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showPopupPreview, setShowPopupPreview] = useState(false);

  // Cloudinary Banner Upload & Cropper States
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropSourceName, setCropSourceName] = useState<string>('welcome-popup-banner.jpg');
  const [crop, setCrop] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Site Logo Upload & 1:1 Cropper States
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [logoCropSourceUrl, setLogoCropSourceUrl] = useState<string | null>(null);
  const [logoCropSourceName, setLogoCropSourceName] = useState<string>('site-logo.png');
  const [logoCrop, setLogoCrop] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [logoZoom, setLogoZoom] = useState<number>(1);
  const [logoCroppedPixels, setLogoCroppedPixels] = useState<Area | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);

  useEffect(() => {
    const unsub = subscribeToPlatformSettings((settings) => {
      setFormState(settings);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    return () => {
      if (cropSourceUrl) {
        URL.revokeObjectURL(cropSourceUrl);
      }
    };
  }, [cropSourceUrl]);

  useEffect(() => {
    return () => {
      if (logoCropSourceUrl) {
        URL.revokeObjectURL(logoCropSourceUrl);
      }
    };
  }, [logoCropSourceUrl]);

  const adminIdentity =
    currentUser?.email || currentUser?.fullName || currentUser?.uid || 'admin';

  const selectedSizeConfig =
    IMAGE_SIZE_OPTIONS.find((opt) => opt.id === formState.welcomePopupImageSize) ||
    IMAGE_SIZE_OPTIONS[1];

  const handleSelectBannerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onShowToast('দয়া করে একটি বৈধ ইমেজ ফাইল (JPG, PNG, WEBP) নির্বাচন করুন।', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onShowToast('ছবির সাইজ ১০ মেগাবাইটের কম হতে হবে।', 'error');
      return;
    }

    if (cropSourceUrl) {
      URL.revokeObjectURL(cropSourceUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setCropSourceUrl(objectUrl);
    setCropSourceName(file.name.replace(/\.[^/.]+$/, '') + '.jpg');
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    e.target.value = '';
  };

  const handleConfirmCropAndUpload = async () => {
    if (!cropSourceUrl || !croppedAreaPixels) {
      onShowToast('অনুগ্রহ করে ছবিটি সঠিকভাবে পজিশন করে আবার চেষ্টা করুন।', 'error');
      return;
    }

    setUploadingBanner(true);
    setUploadProgress(5);

    try {
      const croppedBlob = await createCroppedBannerBlob(
        cropSourceUrl,
        croppedAreaPixels,
        selectedSizeConfig.targetWidth,
        selectedSizeConfig.targetHeight
      );

      const fileName = `welcome-popup-${selectedSizeConfig.id}-${Date.now()}.jpg`;
      const result = await uploadImageToCloudinary(croppedBlob, fileName, {
        preserveAspectRatio: true,
        maxWidth: selectedSizeConfig.targetWidth,
        maxHeight: selectedSizeConfig.targetHeight,
        onProgress: (percent) => setUploadProgress(percent),
      });

      setFormState((prev) => ({
        ...prev,
        welcomePopupImageUrl: result.secureUrl,
      }));
      URL.revokeObjectURL(cropSourceUrl);
      setCropSourceUrl(null);
      onShowToast('ওয়েলকাম পপ-আপ ব্যানার Cloudinary-তে আপলোড সম্পন্ন হয়েছে! প্রিভিউ দেখে সেভ করুন।', 'success');
    } catch (err: any) {
      onShowToast(
        err?.message || 'Cloudinary-তে ব্যানার আপলোড করতে সমস্যা হয়েছে।',
        'error'
      );
    } finally {
      setUploadingBanner(false);
      setUploadProgress(0);
    }
  };

  const handleCloseCropper = () => {
    if (uploadingBanner) return;
    if (cropSourceUrl) {
      URL.revokeObjectURL(cropSourceUrl);
    }
    setCropSourceUrl(null);
  };

  const handleSelectLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onShowToast('দয়া করে একটি বৈধ লগো ইমেজ ফাইল (PNG, JPG, WEBP, SVG) নির্বাচন করুন।', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onShowToast('লগো ফাইলের সাইজ ৫ মেগাবাইটের কম হতে হবে।', 'error');
      return;
    }

    if (logoCropSourceUrl) {
      URL.revokeObjectURL(logoCropSourceUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setLogoCropSourceUrl(objectUrl);
    setLogoCropSourceName(file.name.replace(/\.[^/.]+$/, '') + '.png');
    setLogoCrop({ x: 0, y: 0 });
    setLogoZoom(1);
    setLogoCroppedPixels(null);
    e.target.value = '';
  };

  const handleConfirmLogoCropAndUpload = async () => {
    if (!logoCropSourceUrl || !logoCroppedPixels) {
      onShowToast('অনুগ্রহ করে লগোটি সঠিকভাবে পজিশন করে আবার চেষ্টা করুন।', 'error');
      return;
    }

    setUploadingLogo(true);
    setLogoUploadProgress(5);

    try {
      const croppedPngBlob = await createCroppedLogoPngBlob(
        logoCropSourceUrl,
        logoCroppedPixels,
        512
      );

      const fileName = `site-logo-${Date.now()}.png`;
      const result = await uploadImageToCloudinary(croppedPngBlob, fileName, {
        skipCompression: true,
        onProgress: (percent) => setLogoUploadProgress(percent),
      });

      const updatedState: PlatformSettings = {
        ...formState,
        siteLogoUrl: result.secureUrl,
      };
      setFormState(updatedState);
      await savePlatformSettings(updatedState, adminIdentity);

      URL.revokeObjectURL(logoCropSourceUrl);
      setLogoCropSourceUrl(null);
      onShowToast(
        'নতুন ওয়েবসাইট লগো আপলোড ও সেভ হয়েছে! হেডার, ফুটার ও প্রশ্ন PDF-এর ওয়াটারমার্কসহ সব জায়গায় লগো আপডেট হয়েছে।',
        'success'
      );
    } catch (err: any) {
      onShowToast(
        err?.message || 'নতুন লগো আপলোড ও সংরক্ষণ করতে সমস্যা হয়েছে।',
        'error'
      );
    } finally {
      setUploadingLogo(false);
      setLogoUploadProgress(0);
    }
  };

  const handleCloseLogoCropper = () => {
    if (uploadingLogo) return;
    if (logoCropSourceUrl) {
      URL.revokeObjectURL(logoCropSourceUrl);
    }
    setLogoCropSourceUrl(null);
  };

  const handleResetSiteLogo = async () => {
    if (uploadingLogo || saving) return;
    setSaving(true);
    try {
      const updatedState: PlatformSettings = {
        ...formState,
        siteLogoUrl: '',
      };
      setFormState(updatedState);
      await savePlatformSettings(updatedState, adminIdentity);
      onShowToast('ডিফল্ট ওয়েবসাইট লগো পুনঃস্থাপন করা হয়েছে।', 'success');
    } catch {
      onShowToast('ডিফল্ট লগো ফিরিয়ে আনতে সমস্যা হয়েছে।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.siteName.trim()) {
      onShowToast('ওয়েবসাইটের নাম খালি রাখা যাবে না।', 'error');
      return;
    }
    if (
      formState.welcomePopupEnabled &&
      !formState.welcomePopupImageUrl?.trim() &&
      !formState.welcomePopupTitle?.trim() &&
      !formState.welcomePopupMessage?.trim()
    ) {
      onShowToast('ওয়েলকাম পপ-আপ চালু করতে অন্তত ব্যানার ছবি অথবা শিরোনাম/বার্তা দিন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await savePlatformSettings(formState, adminIdentity);
      onShowToast('প্লাটফর্ম সেটিংস সফলভাবে সংরক্ষিত ও কার্যকর হয়েছে!', 'success');
    } catch (err: any) {
      onShowToast(
        err?.message?.includes('permission')
          ? 'অননুমোদিত অ্যাক্সেস: শুধুমাত্র এডমিন সেটিংস পরিবর্তন করতে পারবেন।'
          : 'প্লাটফর্ম সেটিংস সংরক্ষণ করতে সমস্যা হয়েছে।',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setResetting(true);
    try {
      const defaults = await resetPlatformSettings(adminIdentity);
      setFormState(defaults);
      onShowToast('ডিফল্ট প্লাটফর্ম সেটিংস পুনঃস্থাপন করা হয়েছে।', 'success');
    } catch {
      onShowToast('ডিফল্ট রিসেট করতে সমস্যা হয়েছে।', 'error');
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <span className="text-sm font-semibold">প্লাটফর্ম সেটিংস লোড হচ্ছে...</span>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSave} className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>প্লাটফর্ম সেটিংস</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              মেইনটেন্যান্স মোড, ব্র্যান্ডিং, ডিফল্ট থিম, SEO মেটা, ওয়েলকাম পপ-আপ ও সাপোর্ট যোগাযোগের তথ্য শুধুমাত্র এডমিন নিয়ন্ত্রণ করতে পারবেন।
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
            <ShieldCheck className="h-4 w-4" />
            <span>শুধুমাত্র এডমিন সুরক্ষিত</span>
          </div>
        </div>

        {/* SECTION 1: MAINTENANCE MODE */}
        <div
          className={`rounded-2xl border p-5 sm:p-6 space-y-4 transition-colors ${
            formState.maintenanceMode
              ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/70'
              : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/80'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  formState.maintenanceMode
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    ১. মেইনটেন্যান্স মোড (Maintenance Mode)
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                      formState.maintenanceMode
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formState.maintenanceMode ? 'চালু (Active)' : 'বন্ধ (Off)'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  চালু করলে সাধারণ ইউজাররা কাস্টম নোটিশ দেখবেন এবং ওয়েবসাইটে প্রবেশ করতে পারবেন না। শুধুমাত্র এডমিন সাইট ও এডমিন প্যানেল ব্যবহার করতে পারবেন।
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={formState.maintenanceMode}
              onClick={() =>
                setFormState((prev) => ({
                  ...prev,
                  maintenanceMode: !prev.maintenanceMode,
                }))
              }
              className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                formState.maintenanceMode ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out ${
                  formState.maintenanceMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {formState.maintenanceMode && (
            <div className="p-3 rounded-xl bg-amber-100/80 dark:bg-amber-900/30 border border-amber-300/70 dark:border-amber-700/50 flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                সতর্কতা: সেভ করার পর সাধারণ ব্যবহারকারীদের জন্য পুরো সাইট সাময়িকভাবে বন্ধ থাকবে!
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                মেইনটেন্যান্স শিরোনাম
              </label>
              <input
                type="text"
                maxLength={160}
                value={formState.maintenanceTitle}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, maintenanceTitle: e.target.value }))
                }
                placeholder="যেমন: ওয়েবসাইটের জরুরি আপডেট চলছে"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                সাধারণ ইউজারদের দেখানোর কাস্টম নোটিশ
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={formState.maintenanceMessage}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
                }
                placeholder="মেইনটেন্যান্স চলাকালীন ইউজাররা যে বার্তাটি দেখতে পাবেন..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* SECTION 2: BRANDING, DEFAULT THEME & SEO */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                ২. সাইট ব্র্যান্ডিং, ডিফল্ট থিম ও কাস্টম SEO
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ওয়েবসাইটের নাম, ট্যাগলাইন, নতুন ভিজিটরদের জন্য ডিফল্ট থিম ও হোমপেজের SEO মেটা টাইটেল/বিবরণ সেট করুন।
              </p>
            </div>
          </div>

          {/* Website Logo Upload & Global Preview */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="h-16 w-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-xs">
                  {formState.siteLogoUrl?.trim() ? (
                    <img
                      src={formState.siteLogoUrl.trim()}
                      alt="Website Logo Preview"
                      crossOrigin="anonymous"
                      className="h-full w-full object-contain rounded-xl"
                    />
                  ) : (
                    <MedhaLogo className="h-full w-full" withBackground />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h5 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                      ওয়েবসাইট লগো (Website Logo)
                    </h5>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        formState.siteLogoUrl?.trim()
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formState.siteLogoUrl?.trim() ? 'কাস্টম লগো সক্রিয়' : 'ডিফল্ট লগো'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    নতুন লগো আপলোড করলে ওয়েবসাইটের হেডার, ফুটার, লগইন, ব্রাউজার আইকন, নোটিফিকেশন এবং প্রশ্ন/রেজাল্ট PDF-এর হেডার ও ওয়াটারমার্কসহ সব জায়গায় স্বয়ংক্রিয়ভাবে পরিবর্তন হবে।
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleSelectLogoFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingLogo || saving}
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>নতুন লগো আপলোড করুন</span>
                </button>

                {formState.siteLogoUrl?.trim() && (
                  <button
                    type="button"
                    disabled={uploadingLogo || saving}
                    onClick={handleResetSiteLogo}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>ডিফল্ট লগোতে ফিরুন</span>
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                লগো ইমেজ URL (স্বচ্ছ/Transparent PNG হলে PDF ওয়াটারমার্ক সবচেয়ে সুন্দর দেখায়)
              </label>
              <input
                type="url"
                maxLength={500}
                value={formState.siteLogoUrl || ''}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, siteLogoUrl: e.target.value }))
                }
                placeholder="https://res.cloudinary.com/... (খালি রাখলে ডিফল্ট লগো দেখাবে)"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ওয়েবসাইটের নাম *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={formState.siteName}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, siteName: e.target.value }))
                }
                placeholder="যেমন: মেধা এক্সাম"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ট্যাগলাইন (লোগোর নিচে দেখাবে)
              </label>
              <input
                type="text"
                maxLength={160}
                value={formState.siteTagline}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, siteTagline: e.target.value }))
                }
                placeholder="যেমন: Job Exam Portal"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ডিফল্ট থিম (Light / Dark)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormState((prev) => ({ ...prev, defaultTheme: 'light' }))}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    formState.defaultTheme === 'light'
                      ? 'bg-white border-emerald-600 text-emerald-700 ring-2 ring-emerald-500/20 shadow-xs'
                      : 'bg-white/60 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormState((prev) => ({ ...prev, defaultTheme: 'dark' }))}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    formState.defaultTheme === 'dark'
                      ? 'bg-slate-900 border-emerald-500 text-emerald-400 ring-2 ring-emerald-500/25 shadow-xs'
                      : 'bg-white/60 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Moon className="h-4 w-4 text-indigo-400" />
                  <span>Dark</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-700/60">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              <span>কাস্টম SEO মেটা তথ্য (হোমপেজ ও সোশ্যাল প্রিভিউ)</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                SEO মেটা টাইটেল
              </label>
              <input
                type="text"
                maxLength={160}
                value={formState.seoTitle}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, seoTitle: e.target.value }))
                }
                placeholder="যেমন: Medha Exam – সরকারি চাকরির অনলাইন মডেল টেস্ট"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                SEO মেটা বিবরণ (Description)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={formState.seoDescription}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, seoDescription: e.target.value }))
                }
                placeholder="সার্চ ইঞ্জিন ও শেয়ার লিংকের প্রিভিউ বিবরণ..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* SECTION 3: SUPPORT & SOCIAL LINKS */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Phone className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                ৩. সাপোর্ট ও সোশ্যাল লিংক (Footer ও Contact Us পেজ)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                হোয়াটসঅ্যাপ, টেলিগ্রাম, ফেসবুক পেজ, ইউটিউব, সাপোর্ট ইমেইল ও হেল্পলাইন নম্বর এক জায়গা থেকেই পরিবর্তন করুন।
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <Phone className="h-3.5 w-3.5 text-emerald-600" />
                <span>হেল্পলাইন নম্বর</span>
              </label>
              <input
                type="text"
                maxLength={40}
                value={formState.helplinePhone}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, helplinePhone: e.target.value }))
                }
                placeholder="01873-423847"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <Mail className="h-3.5 w-3.5 text-emerald-600" />
                <span>সাপোর্ট ইমেইল</span>
              </label>
              <input
                type="email"
                maxLength={160}
                value={formState.supportEmail}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, supportEmail: e.target.value }))
                }
                placeholder="support@medhaexam.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <ExternalLink className="h-3.5 w-3.5 text-[#25D366]" />
                <span>WhatsApp সাপোর্ট লিংক</span>
              </label>
              <input
                type="url"
                maxLength={300}
                value={formState.whatsappUrl}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, whatsappUrl: e.target.value }))
                }
                placeholder="https://wa.me/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <ExternalLink className="h-3.5 w-3.5 text-[#229ED9]" />
                <span>Telegram লিংক</span>
              </label>
              <input
                type="url"
                maxLength={300}
                value={formState.telegramUrl}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, telegramUrl: e.target.value }))
                }
                placeholder="https://t.me/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <ExternalLink className="h-3.5 w-3.5 text-[#1877F2]" />
                <span>Facebook পেজ লিংক</span>
              </label>
              <input
                type="url"
                maxLength={300}
                value={formState.facebookUrl}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, facebookUrl: e.target.value }))
                }
                placeholder="https://www.facebook.com/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <ExternalLink className="h-3.5 w-3.5 text-[#FF0000]" />
                <span>YouTube চ্যানেল লিংক</span>
              </label>
              <input
                type="url"
                maxLength={300}
                value={formState.youtubeUrl}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, youtubeUrl: e.target.value }))
                }
                placeholder="https://www.youtube.com/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                <span>অফিস ঠিকানা</span>
              </label>
              <input
                type="text"
                maxLength={200}
                value={formState.officeAddress}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, officeAddress: e.target.value }))
                }
                placeholder="মাদারীপুর, ঢাকা, বাংলাদেশ"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* SECTION 4: WELCOME POPUP BANNER */}
        <div
          className={`rounded-2xl border p-5 sm:p-6 space-y-5 transition-colors ${
            formState.welcomePopupEnabled
              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700/70'
              : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/80'
          }`}
        >
          {/* Toggle Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  formState.welcomePopupEnabled
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Megaphone className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    ৪. ওয়েলকাম পপ-আপ ব্যানার (Welcome Popup)
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                      formState.welcomePopupEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formState.welcomePopupEnabled ? 'পাবলিশড (Live)' : 'ড্রাফট / বন্ধ'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  জরুরি ঘোষণা, পরীক্ষার রুটিন বা কোর্স ডিসকাউন্টের জন্য Cloudinary দিয়ে Square, Landscape বা Portrait ব্যানার আপলোড করুন এবং পাবলিশ করার আগে লাইভ প্রিভিউ টেস্ট করুন।
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setShowPopupPreview(true)}
                className="px-3.5 py-2 rounded-xl border border-emerald-600/40 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Eye className="h-4 w-4" />
                <span>টেস্ট / প্রিভিউ দেখুন</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={Boolean(formState.welcomePopupEnabled)}
                onClick={() =>
                  setFormState((prev) => ({
                    ...prev,
                    welcomePopupEnabled: !prev.welcomePopupEnabled,
                  }))
                }
                className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                  formState.welcomePopupEnabled
                    ? 'bg-emerald-600'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out ${
                    formState.welcomePopupEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Step A: Banner Aspect / Image Size Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              পপ-আপ ইমেজ সাইজ নির্বাচন করুন (Square / Landscape / Portrait)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {IMAGE_SIZE_OPTIONS.map((option) => {
                const isSelected = selectedSizeConfig.id === option.id;
                const IconComp =
                  option.id === 'square'
                    ? Square
                    : option.id === 'landscape'
                    ? RectangleHorizontal
                    : RectangleVertical;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() =>
                      setFormState((prev) => ({
                        ...prev,
                        welcomePopupImageSize: option.id,
                      }))
                    }
                    className={`p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-white dark:bg-slate-800 border-emerald-600 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-white/60 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <IconComp className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {option.label}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {option.ratioText}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step B: Cloudinary Upload + Image Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Cloudinary ব্যানার ইমেজ আপলোড ({selectedSizeConfig.ratioText})
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleSelectBannerFile}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={uploadingBanner}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>Cloudinary-তে ব্যানার আপলোড করুন</span>
                </button>

                {formState.welcomePopupImageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((prev) => ({ ...prev, welcomePopupImageUrl: '' }))
                    }
                    className="px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>ছবি সরান</span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  অথবা সরাসরি ব্যানার ইমেজ URL দিন
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={formState.welcomePopupImageUrl || ''}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      welcomePopupImageUrl: e.target.value,
                    }))
                  }
                  placeholder="https://res.cloudinary.com/..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Badge & Texts */}
              <div className="space-y-3 pt-2">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      ব্যাজ / ট্যাগ লেবেল (ঐচ্ছিক)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {BADGE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setFormState((prev) => ({ ...prev, welcomePopupBadge: preset }))
                          }
                          className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={60}
                    value={formState.welcomePopupBadge || ''}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, welcomePopupBadge: e.target.value }))
                    }
                    placeholder="যেমন: জরুরি ঘোষণা / পরীক্ষার রুটিন / কোর্স ডিসকাউন্ট"
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    পপ-আপ শিরোনাম (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={formState.welcomePopupTitle || ''}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, welcomePopupTitle: e.target.value }))
                    }
                    placeholder="যেমন: ৪৭তম বিসিএস স্পেশাল এক্সাম ব্যাচে ৩০% ছাড়!"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    বিস্তারিত বিবরণ (ঐচ্ছিক)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={formState.welcomePopupMessage || ''}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        welcomePopupMessage: e.target.value,
                      }))
                    }
                    placeholder="পরীক্ষার সময়সূচি, ডিসকাউন্ট কুপন বা জরুরি নির্দেশনা লিখুন..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      বাটনের লেখা (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={formState.welcomePopupCtaText || ''}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          welcomePopupCtaText: e.target.value,
                        }))
                      }
                      placeholder="যেমন: বিস্তারিত দেখুন"
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      বাটন লিংক / পেজ রুট (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={formState.welcomePopupCtaLink || ''}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          welcomePopupCtaLink: e.target.value,
                        }))
                      }
                      placeholder="/job-exam-batch অথবা https://..."
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {CTA_ROUTE_PRESETS.map((route) => (
                        <button
                          key={route.path}
                          type="button"
                          onClick={() =>
                            setFormState((prev) => ({
                              ...prev,
                              welcomePopupCtaLink: route.path,
                            }))
                          }
                          className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          {route.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Thumbnail Card Preview inside Settings */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  <span>ব্যানার থাম্বনেইল প্রিভিউ</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px]">
                    {selectedSizeConfig.ratioText}
                  </span>
                </div>

                {formState.welcomePopupImageUrl ? (
                  <div
                    className={`w-full mx-auto overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 ${
                      selectedSizeConfig.id === 'square'
                        ? 'aspect-square max-w-[260px]'
                        : selectedSizeConfig.id === 'portrait'
                        ? 'aspect-[3/4] max-w-[230px]'
                        : 'aspect-video'
                    }`}
                  >
                    <img
                      src={formState.welcomePopupImageUrl}
                      alt="Welcome Popup Banner Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className={`w-full mx-auto rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 flex flex-col items-center justify-center p-6 text-center gap-2 ${
                      selectedSizeConfig.id === 'square'
                        ? 'aspect-square max-w-[260px]'
                        : selectedSizeConfig.id === 'portrait'
                        ? 'aspect-[3/4] max-w-[230px]'
                        : 'aspect-video'
                    }`}
                  >
                    <ImageIcon className="h-8 w-8 text-slate-400" />
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      এখনও কোনো ব্যানার ছবি আপলোড করা হয়নি
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowPopupPreview(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Eye className="h-4 w-4" />
                  <span>পাবলিশের আগে সাইটে কেমন দেখাবে টেস্ট করুন</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {formState.updatedAt
              ? `সর্বশেষ আপডেট: ${new Date(formState.updatedAt).toLocaleString('bn-BD')}`
              : 'এখনও কাস্টম সেটিংস সেভ করা হয়নি (ডিফল্ট মান সক্রিয়)'}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowPopupPreview(true)}
              className="px-4 py-2.5 rounded-xl border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="h-4 w-4" />
              <span>পপ-আপ প্রিভিউ</span>
            </button>

            <button
              type="button"
              disabled={resetting || saving}
              onClick={handleResetDefaults}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {resetting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              <span>ডিফল্ট রিসেট</span>
            </button>

            <button
              type="submit"
              disabled={saving || resetting || uploadingBanner || uploadingLogo}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>সেটিংস সংরক্ষণ করুন</span>
            </button>
          </div>
        </div>
      </form>

      {/* Interactive Cropper Modal for Square / Landscape / Portrait */}
      {cropSourceUrl && (
        <div className="fixed inset-0 z-[110] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  পপ-আপ ব্যানার ক্রপ ও Cloudinary আপলোড
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  নির্বাচিত সাইজ: <span className="font-bold text-emerald-600">{selectedSizeConfig.label} ({selectedSizeConfig.ratioText})</span> — {cropSourceName}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseCropper}
                disabled={uploadingBanner}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative w-full h-80 sm:h-96 bg-slate-950">
              <Cropper
                image={cropSourceUrl}
                crop={crop}
                zoom={zoom}
                aspect={selectedSizeConfig.aspect}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_croppedArea, pixels) => setCroppedAreaPixels(pixels)}
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                <ZoomIn className="h-4 w-4 text-slate-500 shrink-0" />
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-10 text-right">
                  {zoom.toFixed(1)}x
                </span>
              </div>

              {uploadingBanner && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-600">
                    <span>Cloudinary-তে আপলোড হচ্ছে...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={uploadingBanner}
                  onClick={handleCloseCropper}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={uploadingBanner || !croppedAreaPixels}
                  onClick={handleConfirmCropAndUpload}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {uploadingBanner ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>ক্রপ ও আপলোড করুন</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive 1:1 Logo Cropper Modal */}
      {logoCropSourceUrl && (
        <div className="fixed inset-0 z-[110] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  ওয়েবসাইট লগো ক্রপ ও সেভ (1:1 PNG)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  স্বচ্ছ ব্যাকগ্রাউন্ড সংরক্ষিত রেখে ৫১২×৫১২px PNG হিসেবে সেভ হবে — {logoCropSourceName}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseLogoCropper}
                disabled={uploadingLogo}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative w-full h-72 sm:h-80 bg-slate-900">
              <Cropper
                image={logoCropSourceUrl}
                crop={logoCrop}
                zoom={logoZoom}
                aspect={1}
                onCropChange={setLogoCrop}
                onZoomChange={setLogoZoom}
                onCropComplete={(_croppedArea, pixels) => setLogoCroppedPixels(pixels)}
              />
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                <ZoomIn className="h-4 w-4 text-slate-500 shrink-0" />
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={logoZoom}
                  onChange={(e) => setLogoZoom(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-10 text-right">
                  {logoZoom.toFixed(1)}x
                </span>
              </div>

              {uploadingLogo && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-600">
                    <span>লগো আপলোড ও সব জায়গায় সিঙ্ক হচ্ছে...</span>
                    <span>{logoUploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-200"
                      style={{ width: `${logoUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={handleCloseLogoCropper}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={uploadingLogo || !logoCroppedPixels}
                  onClick={handleConfirmLogoCropAndUpload}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {uploadingLogo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>লগো আপলোড ও কার্যকর করুন</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Publish Live Test / Preview Modal */}
      <WelcomePopupModal
        isOpen={showPopupPreview}
        onClose={() => setShowPopupPreview(false)}
        settings={formState}
        isPreview={true}
      />
    </>
  );
}
