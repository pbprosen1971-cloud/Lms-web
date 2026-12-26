/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BookOpenCheck, Radio } from 'lucide-react';

interface MobileBottomNavProps {
  currentView: string;
  onNavigate: (view: string) => void;
}

function FilledHomeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M11.34 2.52a1 1 0 0 1 1.32 0l8 7.11a1 1 0 0 1 .34.75V19.5a2 2 0 0 1-2 2h-4a1 1 0 0 1-1-1v-4.25a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1V20.5a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-9.12a1 1 0 0 1 .34-.75l8-7.11Z" />
    </svg>
  );
}

function FilledCapIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M11.55 3.1a1 1 0 0 1 .9 0l9.5 4.75a.8.8 0 0 1 0 1.44l-9.5 4.75a1 1 0 0 1-.9 0L2.05 9.29a.8.8 0 0 1 0-1.44l9.5-4.75Z" />
      <path d="M6 12.6v4.15c0 1.55 2.78 2.95 6 2.95s6-1.4 6-2.95V12.6l-5.1 2.55a2 2 0 0 1-1.8 0L6 12.6Z" />
      <path d="M20.5 10.2a.85.85 0 0 1 .85.85v4.9a.85.85 0 1 1-1.7 0v-4.9a.85.85 0 0 1 .85-.85Z" />
      <circle cx="20.5" cy="17.1" r="1.15" />
    </svg>
  );
}

function SquareBarsIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="3.2" />
      <line x1="8.3" y1="16.2" x2="8.3" y2="12.4" />
      <line x1="12" y1="16.2" x2="12" y2="8.4" />
      <line x1="15.7" y1="16.2" x2="15.7" y2="10.8" />
    </svg>
  );
}

const HIDDEN_VIEWS = new Set(['exam', 'admin']);

export default function MobileBottomNav({
  currentView,
  onNavigate,
}: MobileBottomNavProps) {
  if (HIDDEN_VIEWS.has(currentView)) {
    return null;
  }

  const isHomeActive = currentView === 'home';
  const isLiveActive = currentView === 'live-exam';
  const isQuestionBankActive = currentView === 'job-questionbank';
  const isExamCourseActive = currentView === 'job-exam-batch';
  const isDashboardActive = currentView === 'dashboard';

  const sideBtnClass = (active: boolean) =>
    `flex-1 min-w-0 flex flex-col items-center justify-end pb-2.5 pt-2 gap-1 cursor-pointer select-none transition-colors active:scale-95 ${
      active
        ? 'text-[#059669] dark:text-emerald-400'
        : 'text-[#636D7E] dark:text-slate-400 hover:text-[#059669] dark:hover:text-emerald-300'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden print:hidden fixed inset-x-0 bottom-0 z-40 px-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-5 pointer-events-none"
    >
      <div className="relative pointer-events-auto mx-auto max-w-md h-[62px] rounded-full bg-white/98 dark:bg-slate-900/95 border border-[#D4E3DC] dark:border-slate-700/80 shadow-[0_6px_24px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.45)] backdrop-blur-md grid grid-cols-5 items-stretch px-1.5">
        {/* 1. Live Exam */}
        <button
          type="button"
          onClick={() => onNavigate('live-exam')}
          aria-current={isLiveActive ? 'page' : undefined}
          className={sideBtnClass(isLiveActive)}
        >
          <Radio className="w-[21px] h-[21px] shrink-0" strokeWidth={2.1} />
          <span className="text-[9.5px] leading-none font-semibold tracking-tight whitespace-nowrap">
            Live Exam
          </span>
        </button>

        {/* 2. Question Bank */}
        <button
          type="button"
          onClick={() => onNavigate('job-questionbank')}
          aria-current={isQuestionBankActive ? 'page' : undefined}
          className={sideBtnClass(isQuestionBankActive)}
        >
          <BookOpenCheck className="w-[21px] h-[21px] shrink-0" strokeWidth={2.1} />
          <span className="text-[9.5px] leading-none font-semibold tracking-tight whitespace-nowrap">
            Question Bank
          </span>
        </button>

        {/* 3. Home (Middle Raised Circle Button) */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={isHomeActive ? 'page' : undefined}
          className="relative flex flex-col items-center justify-end pb-2.5 cursor-pointer select-none group active:scale-95 transition-transform"
        >
          <span
            className={`absolute -top-[21px] w-[54px] h-[54px] rounded-full bg-white dark:bg-slate-900 border flex items-center justify-center transition-all shadow-[0_3px_12px_rgba(5,150,105,0.16)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.4)] ${
              isHomeActive
                ? 'border-[#A7F3D0] dark:border-emerald-500/60 text-[#059669] dark:text-emerald-400'
                : 'border-[#D4E3DC] dark:border-slate-700 text-[#047857] dark:text-emerald-300 group-hover:text-[#059669]'
            }`}
          >
            <FilledHomeIcon className="w-[25px] h-[25px]" />
          </span>
          <span
            className={`text-[10px] leading-none font-bold tracking-tight whitespace-nowrap ${
              isHomeActive
                ? 'text-[#059669] dark:text-emerald-400'
                : 'text-[#636D7E] dark:text-slate-400 group-hover:text-[#059669]'
            }`}
          >
            Home
          </span>
        </button>

        {/* 4. Exam Course */}
        <button
          type="button"
          onClick={() => onNavigate('job-exam-batch')}
          aria-current={isExamCourseActive ? 'page' : undefined}
          className={sideBtnClass(isExamCourseActive)}
        >
          <FilledCapIcon className="w-[23px] h-[23px] shrink-0" />
          <span className="text-[9.5px] leading-none font-semibold tracking-tight whitespace-nowrap">
            Exam Course
          </span>
        </button>

        {/* 5. Dashboard */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          aria-current={isDashboardActive ? 'page' : undefined}
          className={sideBtnClass(isDashboardActive)}
        >
          <SquareBarsIcon className="w-[21px] h-[21px] shrink-0" />
          <span className="text-[9.5px] leading-none font-semibold tracking-tight whitespace-nowrap">
            Dashboard
          </span>
        </button>
      </div>
    </nav>
  );
}
