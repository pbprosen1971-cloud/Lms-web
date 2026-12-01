/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { Eye, EyeOff, Wand2 } from 'lucide-react';
import {
  MathRichText,
  convertPlainTextToMathLatex,
  hasMathMarkup,
  isCursorInsideMathDelim,
} from '../lib/mathText';

interface MathEditorFieldProps {
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
  label?: string;
  rows?: number;
  required?: boolean;
  compact?: boolean;
  textareaClassName?: string;
}

const MATH_SYMBOLS: Array<{ label: string; insert: string; title: string }> = [
  { label: '×', insert: '\\times ', title: 'গুণ (×)' },
  { label: '÷', insert: '\\div ', title: 'ভাগ (÷)' },
  { label: '±', insert: '\\pm ', title: 'প্লাস-মাইনাস (±)' },
  { label: '≠', insert: '\\neq ', title: 'সমান নয় (≠)' },
  { label: '≈', insert: '\\approx ', title: 'প্রায় সমান (≈)' },
  { label: '≤', insert: '\\le ', title: 'ছোট বা সমান (≤)' },
  { label: '≥', insert: '\\ge ', title: 'বড় বা সমান (≥)' },
  { label: '⇒', insert: '\\Rightarrow ', title: 'বা / অতএব চিহ্ন (⇒)' },
  { label: '∴', insert: '\\therefore ', title: 'অতএব (∴)' },
  { label: '°', insert: '^\\circ', title: 'ডিগ্রি (°)' },
  { label: 'π', insert: '\\pi ', title: 'পাই (π)' },
  { label: 'θ', insert: '\\theta ', title: 'থিটা (θ)' },
  { label: '%', insert: '\\%', title: 'শতকরা (%)' },
];

export const MathEditorField: React.FC<MathEditorFieldProps> = ({
  value,
  onChange,
  placeholder,
  label,
  rows = 2,
  required = false,
  compact = false,
  textareaClassName = '',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(() =>
    hasMathMarkup(value)
  );

  const insertAtCursor = (
    buildInsertion: (selected: string, insideMath: boolean) => {
      text: string;
      selectStartOffset: number;
      selectEndOffset: number;
    }
  ) => {
    const el = textareaRef.current;
    const current = value || '';
    const start = el ? el.selectionStart : current.length;
    const end = el ? el.selectionEnd : current.length;
    const selected = current.slice(start, end);
    const insideMath = isCursorInsideMathDelim(current, start);

    const { text, selectStartOffset, selectEndOffset } = buildInsertion(
      selected,
      insideMath
    );

    const nextVal = current.slice(0, start) + text + current.slice(end);
    onChange(nextVal);
    setShowPreview(true);

    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (target) {
        target.focus();
        target.setSelectionRange(
          start + selectStartOffset,
          start + selectEndOffset
        );
      }
    });
  };

  const handleFraction = () => {
    insertAtCursor((selected, insideMath) => {
      const trimmed = selected.trim();
      if (trimmed && /^[^/\n]+\/[^/\n]+$/.test(trimmed)) {
        const [num, den] = trimmed.split('/').map((s) => s.trim());
        const core = `\\frac{${num}}{${den}}`;
        const wrapped = insideMath ? core : `$${core}$`;
        return {
          text: wrapped,
          selectStartOffset: wrapped.length,
          selectEndOffset: wrapped.length,
        };
      }
      const num = trimmed || 'লব';
      const core = `\\frac{${num}}{হর}`;
      const wrapped = insideMath ? core : `$${core}$`;
      const horOffset = wrapped.lastIndexOf('হর');
      return {
        text: wrapped,
        selectStartOffset: trimmed ? horOffset : wrapped.indexOf('লব'),
        selectEndOffset: trimmed ? horOffset + 2 : wrapped.indexOf('লব') + 2,
      };
    });
  };

  const handleMixedFraction = () => {
    insertAtCursor((selected, insideMath) => {
      const trimmed = selected.trim();
      const mixedMatch = trimmed.match(/^([^\s/]+)\s+([^/\n]+)\/([^/\n]+)$/);
      if (mixedMatch) {
        const [, whole, num, den] = mixedMatch;
        const core = `${whole.trim()}\\frac{${num.trim()}}{${den.trim()}}`;
        const wrapped = insideMath ? core : `$${core}$`;
        return {
          text: wrapped,
          selectStartOffset: wrapped.length,
          selectEndOffset: wrapped.length,
        };
      }
      const core = `২\\frac{১}{৩}`;
      const wrapped = insideMath ? core : `$${core}$`;
      const numStart = wrapped.indexOf('২');
      return {
        text: wrapped,
        selectStartOffset: numStart,
        selectEndOffset: wrapped.length - (insideMath ? 0 : 1),
      };
    });
  };

  const handlePower = () => {
    insertAtCursor((selected, insideMath) => {
      const trimmed = selected.trim();
      // If user selected e.g. "2^5", convert straight to "$2^{5}$"
      const caretMatch = trimmed.match(/^(.+?)\^(.+)$/);
      if (caretMatch) {
        const base = caretMatch[1].trim();
        const exp = caretMatch[2].trim().replace(/^\{|\}$/g, '');
        const core = `${base}^{${exp}}`;
        const wrapped = insideMath ? core : `$${core}$`;
        return {
          text: wrapped,
          selectStartOffset: wrapped.length,
          selectEndOffset: wrapped.length,
        };
      }

      if (trimmed) {
        const core = `${trimmed}^{2}`;
        const wrapped = insideMath ? core : `$${core}$`;
        const expPos = wrapped.lastIndexOf('2');
        return {
          text: wrapped,
          selectStartOffset: expPos,
          selectEndOffset: expPos + 1,
        };
      }

      const core = '2^{5}';
      const wrapped = insideMath ? core : `$${core}$`;
      const expPos = wrapped.lastIndexOf('5');
      return {
        text: wrapped,
        selectStartOffset: insideMath ? 0 : 1,
        selectEndOffset: expPos + 1,
      };
    });
  };

  const handleSubscript = () => {
    insertAtCursor((selected, insideMath) => {
      const base = selected.trim() || 'x';
      const core = `${base}_{1}`;
      const wrapped = insideMath ? core : `$${core}$`;
      const idxPos = wrapped.lastIndexOf('1');
      return {
        text: wrapped,
        selectStartOffset: idxPos,
        selectEndOffset: idxPos + 1,
      };
    });
  };

  const handleSqrt = () => {
    insertAtCursor((selected, insideMath) => {
      const inner = selected.trim() || 'x';
      const core = `\\sqrt{${inner}}`;
      const wrapped = insideMath ? core : `$${core}$`;
      const pos = wrapped.lastIndexOf(inner);
      return {
        text: wrapped,
        selectStartOffset: pos,
        selectEndOffset: pos + inner.length,
      };
    });
  };

  const handleCubeRoot = () => {
    insertAtCursor((selected, insideMath) => {
      const inner = selected.trim() || 'x';
      const core = `\\sqrt[3]{${inner}}`;
      const wrapped = insideMath ? core : `$${core}$`;
      const pos = wrapped.lastIndexOf(inner);
      return {
        text: wrapped,
        selectStartOffset: pos,
        selectEndOffset: pos + inner.length,
      };
    });
  };

  const handleEquationBlock = () => {
    insertAtCursor((selected) => {
      const trimmed = selected.trim();
      const body = trimmed || 'x = \\frac{500 \\times 100}{125}';
      const prefix = value && !value.endsWith('\n') ? '\n' : '';
      const block = `${prefix}$$\n${body}\n$$\n`;
      const bodyStart = `${prefix}$$\n`.length;
      return {
        text: block,
        selectStartOffset: bodyStart,
        selectEndOffset: bodyStart + body.length,
      };
    });
  };

  const handleSymbol = (symInsert: string) => {
    insertAtCursor((_selected, insideMath) => {
      const clean = symInsert.trim();
      const wrapped = insideMath ? ` ${symInsert}` : `$${clean}$`;
      return {
        text: wrapped,
        selectStartOffset: wrapped.length,
        selectEndOffset: wrapped.length,
      };
    });
  };

  const handleAutoConvert = () => {
    const converted = convertPlainTextToMathLatex(value);
    onChange(converted);
    setShowPreview(true);
  };

  const btnCls = compact
    ? 'px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors'
    : 'px-2 py-1 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors';

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          {label}
        </label>
      )}

      {/* Math Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60">
        <span className="text-[10px] font-black text-indigo-700 dark:text-indigo-300 px-1">
          গণিত টুলস:
        </span>
        <button
          type="button"
          onClick={handleFraction}
          className={btnCls}
          title="ভগ্নাংশ বসান (যেমন: 3/4 সিলেক্ট করে ক্লিক করুন)"
        >
          a/b ভগ্নাংশ
        </button>
        <button
          type="button"
          onClick={handleMixedFraction}
          className={btnCls}
          title="মিশ্র ভগ্নাংশ বসান (যেমন: 2 1/3)"
        >
          a b/c মিশ্র
        </button>
        <button
          type="button"
          onClick={handlePower}
          className={btnCls}
          title="পাওয়ার / সূচক বসান (যেমন: 2^5)"
        >
          xⁿ পাওয়ার
        </button>
        <button
          type="button"
          onClick={handleSubscript}
          className={btnCls}
          title="নিচে সংখ্যা/অক্ষর বসান (Subscript)"
        >
          xₙ
        </button>
        <button
          type="button"
          onClick={handleSqrt}
          className={btnCls}
          title="বর্গমূল চিহ্ন (√)"
        >
          √x
        </button>
        <button
          type="button"
          onClick={handleCubeRoot}
          className={btnCls}
          title="ঘনমূল চিহ্ন (∛)"
        >
          ∛x
        </button>
        <button
          type="button"
          onClick={handleEquationBlock}
          className={btnCls}
          title="মাঝখানে বড় সমীকরণ লাইন বসান (ছবির মতো ফরম্যাট)"
        >
          $$ সমীকরণ ব্লক
        </button>

        {MATH_SYMBOLS.map((sym) => (
          <button
            key={sym.label}
            type="button"
            onClick={() => handleSymbol(sym.insert)}
            className={btnCls}
            title={sym.title}
          >
            {sym.label}
          </button>
        ))}

        <button
          type="button"
          onClick={handleAutoConvert}
          className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
          title="প্লেইন টেক্সট (যেমন 2^5, 3/4, (500*100)/125) অটো ম্যাথ ফরম্যাটে রূপান্তর করুন"
        >
          <Wand2 className="h-3 w-3" />
          <span>অটো ম্যাথ</span>
        </button>

        <button
          type="button"
          onClick={() => setShowPreview((v) => !v)}
          className={`ml-auto px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
            showPreview
              ? 'bg-emerald-600 text-white'
              : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
          }`}
          title="লাইভ সমীকরণ প্রিভিউ দেখুন/লুকান"
        >
          {showPreview ? (
            <EyeOff className="h-3 w-3" />
          ) : (
            <Eye className="h-3 w-3" />
          )}
          <span>প্রিভিউ</span>
        </button>
      </div>

      <textarea
        ref={textareaRef}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className={
          textareaClassName ||
          'w-full p-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs resize-y outline-none focus:ring-2 focus:ring-indigo-500'
        }
      />

      {showPreview && value?.trim() && (
        <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 border border-slate-700 text-xs sm:text-sm">
          <div className="text-[10px] font-bold text-emerald-400 mb-1">
            ম্যাথ প্রিভিউ:
          </div>
          <MathRichText text={value} className="leading-relaxed" />
        </div>
      )}
    </div>
  );
};
