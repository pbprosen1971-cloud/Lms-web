/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getGlobalSiteLogoUrl } from '../services/platformSettingsService';

const FALLBACK_MEDHA_LOGO_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" rx="115" fill="#00a854"/>
  <path d="M 112 118 C 112 105 125 96 138 103 L 260 220 L 230 250 L 112 135 Z" fill="#1d4ed8"/>
  <path d="M 100 335 L 100 125 C 100 102 124 92 142 108 L 335 305" stroke="#ffffff" stroke-width="42" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M 230 220 L 340 115" stroke="#ffffff" stroke-width="42" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M 345 125 L 345 285" stroke="#ffffff" stroke-width="42" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="368" cy="368" r="66" fill="#ffffff"/>
  <circle cx="368" cy="368" r="54" fill="#2563eb"/>
  <path d="M 336 368 L 358 390 L 404 336" stroke="#ffffff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>
`.trim();

function loadImageWithCors(src: string, timeoutMs = 3500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function loadFallbackSvgImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const svgBlob = new Blob([FALLBACK_MEDHA_LOGO_SVG], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const blobUrl = URL.createObjectURL(svgBlob);
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(blobUrl);
      resolve(img);
    };
    const timer = setTimeout(() => finish(null), 2000);
    const fallbackImg = new Image();
    fallbackImg.onload = () => finish(fallbackImg);
    fallbackImg.onerror = () => finish(null);
    fallbackImg.src = blobUrl;
  });
}

let cachedSourceKey: string | null = null;
let cachedWatermarkDataUrl = '';
let cachedHeaderLogoDataUrl = '';

/**
 * Resolves pre-baked PNG data URIs for the currently active site logo
 * (custom uploaded logo if set, otherwise official Medha logo).
 * Re-bakes automatically whenever the site logo URL changes.
 */
export async function resolvePdfLogoAssets(): Promise<{
  sourceUrl: string;
  watermarkDataUrl: string;
  headerLogoDataUrl: string;
}> {
  const customUrl = getGlobalSiteLogoUrl();
  const sourceKey = customUrl || '__default_medha_logo__';

  if (cachedSourceKey === sourceKey && cachedWatermarkDataUrl && cachedHeaderLogoDataUrl) {
    return {
      sourceUrl: customUrl,
      watermarkDataUrl: cachedWatermarkDataUrl,
      headerLogoDataUrl: cachedHeaderLogoDataUrl,
    };
  }

  let logoImg: HTMLImageElement | null = null;
  if (customUrl) {
    logoImg = await loadImageWithCors(customUrl);
  }
  if (!logoImg) {
    logoImg = await loadImageWithCors('/icon-512.png');
  }
  if (!logoImg) {
    logoImg = await loadFallbackSvgImage();
  }

  if (!logoImg) {
    return { sourceUrl: customUrl, watermarkDataUrl: '', headerLogoDataUrl: '' };
  }

  try {
    const wmCanvas = document.createElement('canvas');
    wmCanvas.width = 420;
    wmCanvas.height = 420;
    const wmCtx = wmCanvas.getContext('2d');
    if (wmCtx) {
      wmCtx.clearRect(0, 0, 420, 420);
      wmCtx.globalAlpha = 0.065;
      wmCtx.drawImage(logoImg, 20, 20, 380, 380);
      cachedWatermarkDataUrl = wmCanvas.toDataURL('image/png');
    }

    const hdrCanvas = document.createElement('canvas');
    hdrCanvas.width = 128;
    hdrCanvas.height = 128;
    const hdrCtx = hdrCanvas.getContext('2d');
    if (hdrCtx) {
      hdrCtx.clearRect(0, 0, 128, 128);
      hdrCtx.drawImage(logoImg, 0, 0, 128, 128);
      cachedHeaderLogoDataUrl = hdrCanvas.toDataURL('image/png');
    }

    cachedSourceKey = sourceKey;
  } catch (err) {
    console.warn('Could not bake PDF logo assets:', err);
  }

  return {
    sourceUrl: customUrl,
    watermarkDataUrl: cachedWatermarkDataUrl,
    headerLogoDataUrl: cachedHeaderLogoDataUrl,
  };
}
