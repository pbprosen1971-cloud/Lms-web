/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X, Megaphone, ArrowRight, Eye } from 'lucide-react';
import { PlatformSettings, WelcomePopupImageSize } from '../types';

interface WelcomePopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PlatformSettings;
  onNavigate?: (pathOrView: string) => void;
  isPreview?: boolean;
}

const SIZE_CONTAINER_MAP: Record<WelcomePopupImageSize, { modalMaxWidth: string; aspectClass: string }> = {
  square: {
    modalMaxWidth: 'max-w-[min(92vw,440px)]',
    aspectClass: 'aspect-square',
  },
  landscape: {
    modalMaxWidth: 'max-w-[min(92vw,580px)]',
    aspectClass: 'aspect-video',
  },
  portrait: {
    modalMaxWidth: 'max-w-[min(92vw,380px)]',
    aspectClass: 'aspect-[3/4]',
  },
};

export default function WelcomePopupModal({
  isOpen,
  onClose,
  settings,
  onNavigate,
  isPreview = false,
}: WelcomePopupModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const imageSize: WelcomePopupImageSize =
    settings.welcomePopupImageSize === 'square' ||
    settings.welcomePopupImageSize === 'portrait' ||
    settings.welcomePopupImageSize === 'landscape'
      ? settings.welcomePopupImageSize
      : 'landscape';

  const { modalMaxWidth } = SIZE_CONTAINER_MAP[imageSize];
  const badge = (settings.welcomePopupBadge || '').trim();
  const title = (settings.welcomePopupTitle || '').trim();
  const message = (settings.welcomePopupMessage || '').trim();
  const imageUrl = (settings.welcomePopupImageUrl || '').trim();
  const ctaText = (settings.welcomePopupCtaText || '').trim();
  const ctaLink = (settings.welcomePopupCtaLink || '').trim();

  const hasTextSection = Boolean(title || message || ctaText);

  const handleCtaClick = () => {
    if (!ctaLink) {
      onClose();
      return;
    }

    if (isPreview) {
      onClose();
      return;
    }

    const isExternal = /^https?:\/\//i.test(ctaLink);
    if (isExternal) {
      window.open(ctaLink, '_blank', 'noopener,noreferrer');
      onClose();
      return;
    }

    if (onNavigate) {
      onNavigate(ctaLink);
    } else {
      window.location.assign(ctaLink);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'স্বাগতম ঘোষণা'}
      onClick={onClose}
    >
      <div
        className={`relative ${imageUrl ? 'w-fit bg-white/20 dark:bg-slate-950/35' : 'w-full bg-white/85 dark:bg-slate-900/85'} ${modalMaxWidth} max-h-[90vh] overflow-y-auto rounded-3xl backdrop-blur-xl border border-white/35 dark:border-white/15 shadow-2xl overflow-hidden transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Admin Live Preview Bar */}
        {isPreview && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-[11px] font-bold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>লাইভ প্রিভিউ মোড — পাবলিশ করার পর সাইটে এভাবে দেখাবে</span>
            </span>
            <span className="uppercase tracking-wider text-[10px] bg-white/20 px-2 py-0.5 rounded-md">
              {imageSize}
            </span>
          </div>
        )}

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="পপ-আপ বন্ধ করুন"
          className={`absolute ${isPreview ? 'top-11' : 'top-3'} right-3 z-20 h-9 w-9 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center shadow-lg border border-white/20 transition-transform hover:scale-105 cursor-pointer`}
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Banner Image Area */}
        {imageUrl ? (
          <div className="relative w-fit max-w-full mx-auto bg-transparent flex items-center justify-center overflow-hidden">
            <img
              src={imageUrl}
              alt={title || badge || 'Welcome Announcement Banner'}
              className={`block w-auto max-w-full h-auto ${hasTextSection ? 'max-h-[65vh]' : 'max-h-[82vh]'} object-contain ${ctaLink ? 'cursor-pointer' : ''}`}
              onClick={ctaLink ? handleCtaClick : undefined}
            />
            {badge && (
              <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600/95 text-white text-[11px] font-extrabold shadow-md backdrop-blur-xs">
                <Megaphone className="h-3 w-3" />
                <span>{badge}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="px-6 pt-6 pb-2 flex items-center gap-2">
            {badge && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold border border-emerald-200 dark:border-emerald-800">
                <Megaphone className="h-3.5 w-3.5" />
                <span>{badge}</span>
              </span>
            )}
          </div>
        )}

        {/* Text & CTA Area */}
        {hasTextSection && (
          <div
            className={`${imageUrl ? 'w-0 min-w-full' : 'w-full'} px-4 py-2.5 sm:px-5 sm:py-3 space-y-1.5 text-center bg-white/65 dark:bg-slate-900/65 backdrop-blur-xl border-t border-white/45 dark:border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]`}
          >
            {title && (
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                {title}
              </h2>
            )}
            {message && (
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-snug whitespace-pre-line">
                {message}
              </p>
            )}

            {ctaText && (
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCtaClick}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black shadow-md shadow-emerald-600/20 inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <span>{ctaText}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* If image-only popup with no text section, show clean subtle bottom dismiss bar if previewing or clickable */}
        {!hasTextSection && !imageUrl && (
          <div className="p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              এখনও ব্যানার ছবি বা ঘোষণার লেখা যোগ করা হয়নি।
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              প্রিভিউ বন্ধ করুন
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
