/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { QrCode, Download, ZoomIn, X } from 'lucide-react';

/**
 * Official bKash Logo
 * Exact vector graphic from bkash-logo-png_seeklogo-273684
 * Features the official bKash wordmark and origami bird with zero distortion
 */
export function BKashLogo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <img
      src="/images/bkash-logo.png"
      alt="bKash"
      className={`${className} object-contain`}
      draggable={false}
    />
  );
}

/**
 * Official Authentic Nagad Logo
 * Features the official circular swirl with runner silhouette, Bengali typography 'নগদ',
 * and the postal division subtitle 'ডাক বিভাগের ডিজিটাল লেনদেন'
 */
export function NagadLogo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <img
      src="/images/nagad-logo.png"
      alt="নগদ"
      className={`${className} object-contain`}
      draggable={false}
    />
  );
}

/**
 * Authentic Rocket Logo
 * Features the official purple box, origami paper rocket in white,
 * ROCKET in bold uppercase, 'রকেট' in Bengali, and 'ডাচ্-বাংলা ব্যাংক মোবাইল ব্যাংকিং'
 */
export function RocketLogo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Rocket"
    >
      {/* Official Rocket Purple Background Container */}
      <rect width="160" height="56" rx="8" fill="#8C3494" />

      {/* White Paper Rocket / Jet Symbol */}
      <g transform="translate(90, 8) scale(0.65)">
        <polygon points="2,22 48,2 26,44" fill="#FFFFFF" />
        <polygon points="26,44 48,2 32,24" fill="#EDE0EE" />
        <polygon points="16,28 26,44 23,24" fill="#D7B5DC" />
      </g>

      {/* English 'ROCKET' */}
      <text
        x="14"
        y="21"
        fill="#FFFFFF"
        fontFamily="sans-serif"
        fontWeight="900"
        fontSize="12"
        letterSpacing="1.2px"
      >
        ROCKET
      </text>

      {/* Bengali 'রকেট' */}
      <text
        x="12"
        y="41"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="900"
        fontSize="22"
        letterSpacing="0.2px"
      >
        রকেট
      </text>

      {/* Small dot under 'র' */}
      <circle cx="21" cy="45" r="1.5" fill="#FFFFFF" />

      {/* Dutch-Bangla Bank Tagline */}
      <text
        x="14"
        y="50"
        fill="#F3E5F5"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="500"
        fontSize="5.2"
      >
        ডাচ্-বাংলা ব্যাংক মোবাইল ব্যাংকিং
      </text>
    </svg>
  );
}

/**
 * Official Upay (উপায়) Logo
 * Exact vector graphic from official Upay brand assets with zero distortion
 * Preserves the authentic smiling U emblem (yellow & blue) and official Bengali typography 'উপায়'
 */
export function UpayLogo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 150 208"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} object-contain`}
      aria-label="Upay (উপায়)"
    >
      <g>
        {/* Bengali typography paths for 'উপায়' */}
        <path
          d="M 106.234375 157.117188 C 106.234375 154.875 105.1875 153.753906 103.097656 153.753906 C 96.019531 153.753906 88.941406 153.753906 81.863281 153.753906 C 80.496094 153.753906 79.449219 154.636719 79.371094 156 C 79.289062 158.484375 79.289062 161.050781 79.289062 163.535156 C 79.289062 163.929688 79.289062 164.332031 79.289062 164.734375 C 80.09375 164.734375 80.898438 164.652344 81.703125 164.734375 C 84.757812 164.972656 86.847656 166.496094 88.054688 169.300781 C 89.261719 172.023438 89.261719 174.910156 89.261719 177.796875 C 89.261719 181.800781 89.339844 185.804688 89.261719 189.808594 C 89.261719 194.054688 87.089844 196.859375 82.988281 197.820312 C 77.277344 199.105469 71.566406 198.863281 65.855469 198.300781 C 64.488281 198.140625 63.683594 197.421875 63.683594 196.058594 C 63.683594 191.089844 63.683594 186.121094 63.683594 181.15625 C 63.683594 180.753906 63.683594 180.355469 63.683594 179.953125 C 62.71875 179.953125 61.914062 180.035156 61.109375 179.953125 C 59.179688 179.792969 58.132812 178.671875 58.054688 176.746094 C 58.054688 173.863281 58.054688 170.976562 58.054688 168.089844 C 58.054688 165.765625 58.054688 163.441406 58.054688 161.117188 C 58.054688 156.46875 61.351562 153.835938 65.9375 153.753906 C 70.039062 153.675781 74.140625 153.753906 78.484375 153.753906 C 78.484375 152.070312 78.484375 150.546875 78.484375 149.027344 C 78.484375 145.421875 77.039062 143.976562 73.417969 143.976562 C 70.363281 143.976562 67.304688 143.976562 64.089844 143.976562 C 64.089844 142.292969 64.089844 140.769531 64.089844 139.167969 C 68.914062 139.167969 73.738281 139.167969 78.566406 139.167969 C 85.082031 139.246094 88.863281 143.011719 88.863281 149.425781 C 88.863281 150.871094 88.863281 152.3125 88.863281 153.753906 C 94.65625 153.753906 100.367188 153.753906 106.234375 153.753906 Z M 78.804688 188.765625 C 78.804688 185.082031 78.804688 181.476562 78.804688 177.796875 C 78.804688 175.792969 78.164062 174.671875 76.074219 174.1875 C 75.109375 173.953125 73.984375 174.113281 73.019531 174.433594 C 70.847656 175.074219 69.476562 176.597656 69.316406 178.84375 C 69.15625 181.089844 69.15625 183.332031 69.15625 185.574219 C 69.15625 187.820312 69.15625 190.0625 69.234375 192.308594 C 69.316406 193.75 70.121094 194.226562 71.488281 194.070312 C 73.578125 193.828125 75.667969 193.347656 77.597656 192.386719 C 78.484375 191.90625 78.804688 190.707031 78.804688 189.65625 Z"
          fill="#0B0B0B"
        />
        <path
          d="M 38.085938 170.339844 C 36.398438 170.578125 34.789062 171.140625 33.097656 171.460938 C 26.421875 172.984375 25.777344 172.421875 26.097656 165.53125 C 26.179688 164.167969 26.582031 163.929688 27.789062 163.929688 C 30.847656 164.007812 33.902344 163.929688 36.960938 163.929688 C 42.753906 163.929688 42.914062 163.769531 42.835938 157.839844 C 42.835938 157.601562 42.835938 157.28125 42.835938 157.039062 C 42.753906 154.875 41.789062 153.675781 39.453125 153.753906 C 38.085938 153.753906 36.800781 153.753906 35.191406 153.753906 C 37.042969 146.0625 34.707031 141.335938 28.351562 139.894531 C 26.261719 139.414062 24.089844 139.652344 21.914062 139.972656 C 16.605469 140.855469 11.296875 142.21875 6.386719 138.53125 C 4.777344 137.328125 3.332031 138.292969 2.527344 140.054688 C 0.191406 145.179688 2.445312 149.027344 8.078125 149.988281 C 12.984375 150.789062 17.730469 150.070312 22.558594 149.1875 C 24.652344 148.785156 26.664062 149.988281 26.582031 151.671875 C 26.5 153.835938 24.8125 153.835938 23.285156 153.835938 C 17.972656 153.835938 12.664062 153.835938 7.355469 153.835938 C 0.433594 153.835938 0.515625 153.835938 0.59375 160.804688 C 0.59375 163.128906 1.480469 164.089844 3.8125 164.007812 C 7.355469 163.929688 10.8125 164.089844 14.351562 163.929688 C 15.960938 163.847656 16.527344 164.25 16.445312 165.933594 C 16.285156 169.296875 16.363281 172.742188 16.445312 176.1875 C 16.445312 179.953125 17.8125 181.316406 21.433594 181.875 C 24.570312 182.355469 27.46875 181.476562 30.523438 181.15625 C 31.25 181.074219 32.054688 180.355469 32.777344 181.234375 C 33.5 182.117188 32.777344 182.996094 32.375 183.71875 C 30.285156 187.484375 26.582031 188.207031 22.800781 188.605469 C 16.125 189.328125 12.339844 186.523438 10.972656 180.195312 C 10.410156 177.628906 10.25 175.066406 10.25 172.421875 C 10.25 166.894531 10.25 166.894531 4.699219 166.894531 C 4.539062 166.894531 4.296875 166.894531 4.136719 166.894531 C 2.042969 166.652344 0.996094 167.695312 0.675781 169.699219 C -0.210938 174.425781 -0.289062 179.152344 0.835938 183.800781 C 1.640625 187.402344 3.089844 190.769531 5.746094 193.492188 C 10.570312 198.460938 16.765625 199.421875 23.203125 198.941406 C 40.179688 197.660156 44.605469 187.003906 42.59375 173.382812 C 42.191406 171.058594 40.5 169.9375 38.085938 170.339844 Z"
          fill="#0B0B0B"
        />
        <path
          d="M 150 157.117188 C 150 154.875 149.035156 153.753906 146.78125 153.753906 C 135.355469 153.753906 123.851562 153.753906 112.425781 153.753906 C 110.496094 153.753906 109.371094 154.636719 109.449219 156.71875 C 109.449219 159.523438 109.371094 162.246094 109.449219 165.050781 C 109.613281 170.660156 110.65625 171.78125 116.207031 172.664062 C 117.738281 172.902344 119.910156 172.824219 120.152344 174.824219 C 120.394531 176.910156 118.21875 177.230469 116.851562 177.710938 C 107.679688 180.753906 109.773438 181.875 109.371094 188.765625 C 109.371094 189.007812 109.371094 189.328125 109.371094 189.566406 C 109.691406 192.210938 109.933594 195.257812 112.910156 195.898438 C 116.046875 196.617188 119.589844 197.578125 122.484375 194.695312 C 126.347656 190.929688 132.21875 191.410156 135.4375 195.738281 C 135.839844 196.21875 136.082031 197.019531 136.5625 197.257812 C 139.703125 198.460938 142.839844 199.582031 146.136719 197.980469 C 149.195312 196.457031 149.917969 193.8125 149.917969 190.847656 C 149.917969 185.402344 149.917969 179.871094 149.917969 174.425781 C 150 168.65625 150 162.886719 150 157.117188 Z M 137.53125 187.082031 C 133.265625 186.121094 129 186.042969 124.65625 186.042969 C 123.691406 186.042969 122.402344 186.28125 122.164062 185.082031 C 121.839844 183.800781 123.046875 183.238281 124.011719 182.835938 C 125.703125 182.117188 127.390625 181.234375 128.839844 180.035156 C 133.507812 176.105469 132.542969 170.179688 126.828125 167.933594 C 125.460938 167.453125 124.09375 166.972656 122.886719 166.414062 C 122.164062 166.09375 121.519531 165.371094 121.921875 164.410156 C 122.242188 163.609375 123.046875 164.007812 123.609375 164.007812 C 125.78125 163.929688 127.957031 164.007812 130.046875 164.007812 C 131.898438 164.007812 133.828125 164.089844 135.679688 164.007812 C 138.011719 163.847656 138.976562 164.972656 139.058594 167.132812 C 139.136719 170.660156 139.21875 174.105469 139.300781 177.628906 C 139.378906 180.113281 139.539062 182.597656 139.703125 185.082031 C 139.78125 186.683594 139.21875 187.484375 137.53125 187.082031 Z"
          fill="#0B0B0B"
        />
        <path
          d="M 128.679688 193.894531 C 124.65625 193.894531 121.679688 196.859375 121.679688 200.785156 C 121.679688 204.710938 124.65625 207.675781 128.679688 207.675781 C 132.703125 207.675781 135.519531 204.710938 135.519531 200.625 C 135.4375 196.777344 132.542969 193.894531 128.679688 193.894531 Z"
          fill="#0B0B0B"
        />

        {/* Official Upay Smiley / Smile Graphic */}
        {/* Left Yellow Dot */}
        <path
          d="M 44.441406 19.875 C 44.441406 9.078125 35.652344 0.324219 24.8125 0.324219 C 13.96875 0.324219 5.179688 9.078125 5.179688 19.875 C 5.179688 30.671875 13.96875 39.421875 24.8125 39.421875 C 35.652344 39.421875 44.441406 30.671875 44.441406 19.875 Z"
          fill="#FACF01"
        />
        {/* Right Blue Dot */}
        <path
          d="M 144.289062 19.875 C 144.289062 9.078125 135.5 0.324219 124.65625 0.324219 C 113.816406 0.324219 105.027344 9.078125 105.027344 19.875 C 105.027344 30.671875 113.816406 39.421875 124.65625 39.421875 C 135.5 39.421875 144.289062 30.671875 144.289062 19.875 Z"
          fill="#0D56A3"
        />
        {/* Right Blue Smile Arc */}
        <path
          d="M 57.878906 114.09375 C 57.316406 119.863281 59.648438 125.152344 63.671875 128.675781 C 66.648438 131.320312 70.671875 132.921875 75.015625 133.003906 C 85.234375 133.164062 95.691406 131.960938 105.589844 128.597656 C 130.851562 120.265625 144.691406 98.710938 144.527344 72.59375 C 144.527344 70.832031 144.527344 67.386719 144.527344 63.859375 C 144.527344 61.296875 143.5625 58.894531 142.035156 57.050781 C 140.105469 54.726562 137.128906 53.285156 133.910156 53.285156 C 128.761719 53.285156 123.53125 53.285156 118.382812 53.285156 C 115.003906 53.285156 112.023438 54.808594 110.09375 57.210938 C 108.566406 59.054688 107.679688 61.375 107.679688 63.941406 L 107.679688 67.386719 C 107.679688 68.585938 107.679688 71.472656 107.679688 72.511719 C 107.679688 76.917969 106.714844 82.046875 104.625 85.574219 C 102.050781 90.058594 98.429688 92.785156 93.28125 94.867188 C 87.164062 97.269531 80.726562 98.3125 75.417969 98.710938 C 79.441406 98.953125 83.0625 100.554688 85.957031 103.117188 C 89.175781 105.683594 91.269531 109.609375 91.671875 114.09375 Z"
          fill="#0D56A3"
        />
        {/* Left Yellow Smile Arc */}
        <path
          d="M 91.671875 114.09375 C 92.234375 119.863281 89.898438 125.152344 85.878906 128.675781 C 82.902344 131.320312 78.878906 132.921875 74.535156 133.003906 C 64.316406 133.164062 53.855469 131.960938 43.960938 128.597656 C 18.699219 120.265625 4.859375 98.710938 5.019531 72.59375 C 5.019531 70.832031 5.019531 67.386719 5.019531 63.859375 C 5.019531 61.296875 5.984375 58.894531 7.515625 57.050781 C 9.445312 54.726562 12.421875 53.285156 15.640625 53.285156 C 20.789062 53.285156 26.019531 53.285156 31.167969 53.285156 C 34.546875 53.285156 37.523438 54.808594 39.453125 57.210938 C 40.984375 59.054688 41.867188 61.375 41.867188 63.941406 L 41.867188 67.386719 C 41.867188 68.585938 41.867188 71.472656 41.867188 72.511719 C 41.867188 76.917969 42.835938 82.046875 44.925781 85.574219 C 47.5 90.058594 51.121094 92.785156 56.269531 94.867188 C 62.382812 97.269531 68.820312 98.3125 75.417969 98.710938 C 79.441406 98.953125 83.0625 100.554688 85.957031 103.117188 C 89.175781 105.683594 91.269531 109.609375 91.671875 114.09375 Z"
          fill="#FACF01"
        />
      </g>
    </svg>
  );
}

/**
 * Official Bangla QR Logo
 * Exact official Bangla QR logo asset with zero distortion
 */
export function BanglaQRLogo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/bangla-qr_2140fd9f.webp"
      alt="Bangla QR"
      className={`${className} object-contain`}
      draggable={false}
    />
  );
}

/**
 * Helper to render the appropriate official logo based on method key
 */
export function PaymentMethodLogo({
  methodKey,
  className = 'h-6 w-auto'
}: {
  methodKey: string;
  className?: string;
}) {
  switch (methodKey.toLowerCase()) {
    case 'bkash':
      return <BKashLogo className={className} />;
    case 'nagad':
      return <NagadLogo className={className} />;
    case 'rocket':
      return <RocketLogo className={className} />;
    case 'upay':
      return <UpayLogo className={className} />;
    case 'bangla_qr':
      return <BanglaQRLogo className={className} />;
    default:
      return null;
  }
}

/**
 * PaymentPartnersBar - used in Footer and promotional sections
 */
export function PaymentPartnersBar() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5">
      <div className="h-7 sm:h-9 px-2 sm:px-3 py-0.5 sm:py-1 bg-white rounded-lg sm:rounded-xl border border-slate-700/50 shadow-sm flex items-center justify-center">
        <BKashLogo className="h-4 sm:h-6 w-auto" />
      </div>
      <div className="h-7 sm:h-9 px-2 sm:px-3 py-0.5 sm:py-1 bg-white rounded-lg sm:rounded-xl border border-slate-700/50 shadow-sm flex items-center justify-center">
        <NagadLogo className="h-4 sm:h-6 w-auto" />
      </div>
      <div className="h-7 sm:h-9 px-2 sm:px-3 py-0.5 sm:py-1 bg-white rounded-lg sm:rounded-xl border border-slate-700/50 shadow-sm flex items-center justify-center">
        <RocketLogo className="h-4 sm:h-6 w-auto" />
      </div>
      <div className="h-7 sm:h-9 px-2 sm:px-3 py-0.5 sm:py-1 bg-white rounded-lg sm:rounded-xl border border-slate-700/50 shadow-sm flex items-center justify-center">
        <UpayLogo className="h-4 sm:h-6 w-auto" />
      </div>
      <div className="h-7 sm:h-9 px-2 sm:px-3 py-0.5 sm:py-1 bg-white rounded-lg sm:rounded-xl border border-slate-700/50 shadow-sm flex items-center justify-center">
        <BanglaQRLogo className="h-4 sm:h-6 w-auto" />
      </div>
    </div>
  );
}

/**
 * PaymentQrDisplay - renders Admin-uploaded QR code cleanly across all payment checkout modals
 * with click-to-zoom lightbox and one-tap device download (no window.open).
 */
export function PaymentQrDisplay({
  qrImageUrl,
  methodKey,
  methodName,
  accentColor = '#006A4E'
}: {
  qrImageUrl?: string;
  methodKey: string;
  methodName: string;
  accentColor?: string;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const cleanUrl = (qrImageUrl || '').trim();
  if (!cleanUrl) {
    if (methodKey === 'bangla_qr') {
      return (
        <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-center space-y-1">
          <QrCode className="h-6 w-6 text-amber-600 dark:text-amber-400 mx-auto" />
          <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
            এডমিন প্যানেল থেকে এখনো {methodName} QR ছবি আপলোড করা হয়নি।
          </p>
        </div>
      );
    }
    return null;
  }

  const handleDownloadQr = async () => {
    if (downloading) return;
    setDownloading(true);
    const fileName = `${methodKey || 'payment'}-qr-medha-exam.png`;
    try {
      if (cleanUrl.startsWith('data:')) {
        const a = document.createElement('a');
        a.href = cleanUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        const res = await fetch(cleanUrl, { mode: 'cors' });
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      }
    } catch {
      const a = document.createElement('a');
      a.href = cleanUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex flex-col items-center text-center space-y-2.5">
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
          style={{
            backgroundColor: `${accentColor}15`,
            color: accentColor,
          }}
        >
          <QrCode className="h-3.5 w-3.5" />
          <span>{methodName} QR কোড স্ক্যান করে পেমেন্ট করুন</span>
        </div>

        <button
          type="button"
          onClick={() => setZoomed(true)}
          className="group relative p-2 rounded-2xl bg-white border border-slate-200 shadow-xs hover:shadow-md transition-all cursor-zoom-in"
          title="QR কোড বড় করে দেখুন"
        >
          <img
            src={cleanUrl}
            alt={`${methodName} QR Code`}
            className="w-40 h-40 sm:w-44 sm:h-44 object-contain rounded-lg"
          />
          <span className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-900/75 text-white opacity-85 group-hover:opacity-100 transition-opacity">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            <span>বড় করে দেখুন</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={downloading}
            style={{ backgroundColor: accentColor }}
            className="px-3 py-1.5 rounded-xl text-white text-[11px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloading ? 'ডাউনলোড হচ্ছে...' : 'QR ডাউনলোড'}</span>
          </button>
        </div>
      </div>

      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white rounded-3xl p-5 sm:p-6 max-w-sm w-full shadow-2xl border border-slate-200 text-center space-y-4"
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className="absolute top-3 right-3 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="space-y-1 pt-1">
              <h4 className="text-sm font-black text-slate-900">{methodName} Payment QR</h4>
              <p className="text-[11px] text-slate-500">আপনার অ্যাপ দিয়ে QR কোডটি স্ক্যান করুন</p>
            </div>

            <div className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-center">
              <img
                src={cleanUrl}
                alt={`${methodName} QR Code Full View`}
                className="w-64 h-64 sm:w-72 sm:h-72 object-contain"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={downloading}
              style={{ backgroundColor: accentColor }}
              className="w-full py-2.5 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{downloading ? 'ডাউনলোড হচ্ছে...' : 'গ্যালারিতে QR সেভ করুন'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default PaymentPartnersBar;
