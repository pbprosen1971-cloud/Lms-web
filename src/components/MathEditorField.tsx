/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Check, CornerDownLeft, Eye, EyeOff, Wand2, X } from 'lucide-react';
import {
  MathRichText,
  convertPlainTextToMathLatex,
  hasMathMarkup,
  isCursorInsideMathDelim,
} from '../lib/mathText';

export type MathEditorMode = 'question' | 'explanation';

interface MathEditorFieldProps {
  value: string;
  onChange: (nextVal: string) => void;
  mode?: MathEditorMode;
  placeholder?: string;
  label?: string;
  rows?: number;
  required?: boolean;
  compact?: boolean;
  textareaClassName?: string;
}

type BuilderTab = 'fraction' | 'mixed' | 'power' | 'root' | null;

const QUESTION_SYMBOLS: Array<{ label: string; insert: string; title: string }> = [
  { label: '×', insert: '\\times ', title: 'গুণ (×)' },
  { label: '÷', insert: '\\div ', title: 'ভাগ (÷)' },
  { label: '±', insert: '\\pm ', title: 'প্লাস-মাইনাস (±)' },
  { label: '≠', insert: '\\neq ', title: 'সমান নয় (≠)' },
  { label: '≈', insert: '\\approx ', title: 'প্রায় সমান (≈)' },
  { label: '≤', insert: '\\le ', title: 'ছোট বা সমান (≤)' },
  { label: '≥', insert: '\\ge ', title: 'বড় বা সমান (≥)' },
  { label: '°', insert: '^\\circ', title: 'ডিগ্রি (°)' },
  { label: '∠', insert: '\\angle ', title: 'কোণ (∠)' },
  { label: '△', insert: '\\triangle ', title: 'ত্রিভুজ (△)' },
  { label: 'π', insert: '\\pi ', title: 'পাই (π)' },
  { label: 'θ', insert: '\\theta ', title: 'থিটা (θ)' },
  { label: '%', insert: '\\%', title: 'শতকরা (%)' },
  { label: ':', insert: ':', title: 'অনুপাত (:)' },
];

const EXPLANATION_SYMBOLS: Array<{ label: string; insert: string; title: string }> = [
  { label: '=', insert: '= ', title: 'সমান (=)' },
  { label: '×', insert: '\\times ', title: 'গুণ (×)' },
  { label: '÷', insert: '\\div ', title: 'ভাগ (÷)' },
  { label: '±', insert: '\\pm ', title: 'প্লাস-মাইনাস (±)' },
  { label: '⇒', insert: '\\Rightarrow ', title: 'বা / অতএব চিহ্ন (⇒)' },
  { label: '∴', insert: '\\therefore ', title: 'অতএব (∴)' },
  { label: '≈', insert: '\\approx ', title: 'প্রায় সমান (≈)' },
  { label: '°', insert: '^\\circ', title: 'ডিগ্রি (°)' },
  { label: 'π', insert: '\\pi ', title: 'পাই (π)' },
  { label: '%', insert: '\\%', title: 'শতকরা (%)' },
];

const EXPLANATION_PHRASES: Array<{ label: string; insert: string; title: string }> = [
  { label: 'দেওয়া আছে,', insert: 'দেওয়া আছে, ', title: 'শুরুতে দেওয়া তথ্য লিখুন' },
  { label: 'শর্তমতে,', insert: 'প্রশ্নমতে, ', title: 'সমীকরণ শর্ত লিখুন' },
  { label: 'বা,', insert: '\nবা, ', title: 'পরবর্তী সমীকরণ লাইন (বা,)' },
  { label: 'অতএব,', insert: '\n$\\therefore$ ', title: 'চূড়ান্ত উত্তর লাইন (অতএব)' },
];

export const MathEditorField: React.FC<MathEditorFieldProps> = ({
  value,
  onChange,
  mode = 'question',
  placeholder,
  label,
  rows = 2,
  required = false,
  compact = false,
  textareaClassName = '',
}) => {
  const isExplanation = mode === 'explanation';
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const savedCursorRef = useRef<{ start: number; end: number } | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(() =>
    hasMathMarkup(value)
  );
  const [userToggledPreview, setUserToggledPreview] = useState<boolean>(false);

  // Visual interactive builder states
  const [activeBuilder, setActiveBuilder] = useState<BuilderTab>(null);
  const [fracNum, setFracNum] = useState('');
  const [fracDen, setFracDen] = useState('');
  const [mixedWhole, setMixedWhole] = useState('');
  const [mixedNum, setMixedNum] = useState('');
  const [mixedDen, setMixedDen] = useState('');
  const [powBase, setPowBase] = useState('');
  const [powExp, setPowExp] = useState('');
  const [powType, setPowType] = useState<'super' | 'sub'>('super');
  const [rootDeg, setRootDeg] = useState<'2' | '3' | 'n'>('2');
  const [rootCustomDeg, setRootCustomDeg] = useState('4');
  const [rootInner, setRootInner] = useState('');

  useEffect(() => {
    if (!userToggledPreview && hasMathMarkup(value)) {
      setShowPreview(true);
    }
  }, [value, userToggledPreview]);

  const rememberSelection = () => {
    const el = textareaRef.current;
    if (el) {
      savedCursorRef.current = {
        start: el.selectionStart,
        end: el.selectionEnd,
      };
    }
  };

  const insertAtCursor = (
    buildInsertion: (selected: string, insideMath: boolean) => {
      text: string;
      selectStartOffset: number;
      selectEndOffset: number;
    }
  ) => {
    const el = textareaRef.current;
    const current = value || '';
    const start =
      el && document.activeElement === el
        ? el.selectionStart
        : savedCursorRef.current?.start ?? current.length;
    const end =
      el && document.activeElement === el
        ? el.selectionEnd
        : savedCursorRef.current?.end ?? current.length;
    const selected = current.slice(start, end);
    const insideMath = isCursorInsideMathDelim(current, start);

    const { text, selectStartOffset, selectEndOffset } = buildInsertion(
      selected,
      insideMath
    );

    const nextVal = current.slice(0, start) + text + current.slice(end);
    onChange(nextVal);
    setShowPreview(true);
    savedCursorRef.current = {
      start: start + selectStartOffset,
      end: start + selectEndOffset,
    };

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

  const openBuilderOrConvertSelection = (tab: Exclude<BuilderTab, null>) => {
    rememberSelection();
    const el = textareaRef.current;
    const current = value || '';
    const start = el ? el.selectionStart : current.length;
    const end = el ? el.selectionEnd : current.length;
    const selected = current.slice(start, end).trim();

    if (tab === 'fraction') {
      const fracMatch = selected.match(/^([^/\n]+)\/([^/\n]+)$/);
      if (fracMatch) {
        setFracNum(fracMatch[1].trim());
        setFracDen(fracMatch[2].trim());
      } else if (selected) {
        setFracNum(selected);
        setFracDen('');
      }
    } else if (tab === 'mixed') {
      const mixedMatch = selected.match(/^([^\s/]+)\s+([^/\n]+)\/([^/\n]+)$/);
      if (mixedMatch) {
        setMixedWhole(mixedMatch[1].trim());
        setMixedNum(mixedMatch[2].trim());
        setMixedDen(mixedMatch[3].trim());
      }
    } else if (tab === 'power') {
      const caretMatch = selected.match(/^(.+?)\^(.+)$/);
      if (caretMatch) {
        setPowBase(caretMatch[1].trim());
        setPowExp(caretMatch[2].trim().replace(/^\{|\}$/g, ''));
        setPowType('super');
      } else if (selected) {
        setPowBase(selected);
      }
    } else if (tab === 'root' && selected) {
      setRootInner(selected);
    }

    setActiveBuilder((prev) => (prev === tab ? null : tab));
  };

  const handleInsertBuiltFraction = () => {
    const num = fracNum.trim() || 'লব';
    const den = fracDen.trim() || 'হর';
    insertAtCursor((_selected, insideMath) => {
      const core = `\\frac{${num}}{${den}}`;
      const wrapped = insideMath ? core : `$${core}$`;
      return {
        text: wrapped,
        selectStartOffset: wrapped.length,
        selectEndOffset: wrapped.length,
      };
    });
    setFracNum('');
    setFracDen('');
    setActiveBuilder(null);
  };

  const handleInsertBuiltMixed = () => {
    const whole = mixedWhole.trim() || '২';
    const num = mixedNum.trim() || '১';
    const den = mixedDen.trim() || '৩';
    insertAtCursor((_selected, insideMath) => {
      const core = `${whole}\\frac{${num}}{${den}}`;
      const wrapped = insideMath ? core : `$${core}$`;
      return {
        text: wrapped,
        selectStartOffset: wrapped.length,
        selectEndOffset: wrapped.length,
      };
    });
    setMixedWhole('');
    setMixedNum('');
    setMixedDen('');
    setActiveBuilder(null);
  };

  const handleInsertBuiltPower = () => {
    const base = powBase.trim() || 'x';
    const exp = powExp.trim() || (powType === 'super' ? '2' : '1');
    insertAtCursor((_selected, insideMath) => {
      const core =
        powType === 'super' ? `${base}^{${exp}}` : `${base}_{${exp}}`;
      const wrapped = insideMath ? core : `$${core}$`;
      return {
        text: wrapped,
        selectStartOffset: wrapped.length,
        selectEndOffset: wrapped.length,
      };
    });
    setPowBase('');
    setPowExp('');
    setActiveBuilder(null);
  };

  const handleInsertBuiltRoot = () => {
    const inner = rootInner.trim() || 'x';
    const deg =
      rootDeg === '2'
        ? ''
        : rootDeg === '3'
        ? '[3]'
        : `[${rootCustomDeg.trim() || 'n'}]`;
    insertAtCursor((_selected, insideMath) => {
      const core = `\\sqrt${deg}{${inner}}`;
      const wrapped = insideMath ? core : `$${core}$`;
      return {
        text: wrapped,
        selectStartOffset: wrapped.length,
        selectEndOffset: wrapped.length,
      };
    });
    setRootInner('');
    setActiveBuilder(null);
  };

  const handleEquationBlock = () => {
    insertAtCursor((selected) => {
      const trimmed = selected.trim();
      const body = trimmed || '\\frac{500 \\times 100}{125} = 400';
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

  const handleInsertStepLine = () => {
    insertAtCursor(() => {
      const prefix = value && !value.endsWith('\n') ? '\n' : '';
      const line = `${prefix}$\\Rightarrow$ `;
      return {
        text: line,
        selectStartOffset: line.length,
        selectEndOffset: line.length,
      };
    });
  };

  const handleInsertPhrase = (phrase: string) => {
    insertAtCursor(() => {
      return {
        text: phrase,
        selectStartOffset: phrase.length,
        selectEndOffset: phrase.length,
      };
    });
  };

  const handleSymbol = (symInsert: string) => {
    insertAtCursor((_selected, insideMath) => {
      const clean = symInsert.trim();
      if (clean === ':') {
        return {
          text: ':',
          selectStartOffset: 1,
          selectEndOffset: 1,
        };
      }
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

  // Visual preview strings for inline builders
  const fractionPreviewTex = `$\\frac{${fracNum.trim() || 'লব'}}{${
    fracDen.trim() || 'হর'
  }}$`;
  const mixedPreviewTex = `$${mixedWhole.trim() || '২'}\\frac{${
    mixedNum.trim() || '১'
  }}{${mixedDen.trim() || '৩'}}$`;
  const powerPreviewTex =
    powType === 'super'
      ? `$${powBase.trim() || 'x'}^{${powExp.trim() || '2'}}$`
      : `$${powBase.trim() || 'x'}_{${powExp.trim() || '1'}}$`;
  const rootPreviewTex = `$\\sqrt${
    rootDeg === '2'
      ? ''
      : rootDeg === '3'
      ? '[3]'
      : `[${rootCustomDeg.trim() || 'n'}]`
  }{${rootInner.trim() || 'x'}}$`;

  const theme = isExplanation
    ? {
        toolbarWrap:
          'bg-emerald-50/85 dark:bg-emerald-950/30 border-emerald-200/90 dark:border-emerald-800/60',
        badge:
          'bg-emerald-600 text-white',
        badgeLabel: 'ব্যাখ্যার ম্যাথ টুলস',
        activeBtn:
          'border-emerald-600 bg-emerald-600 text-white shadow-2xs',
        btn: compact
          ? 'px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors'
          : 'px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors',
        builderBox:
          'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700',
        focusRing: 'focus:ring-emerald-500',
        actionBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
        previewBox:
          'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-slate-100',
        previewLabel: 'text-emerald-700 dark:text-emerald-400',
        previewTitle: 'সমাধান ও ব্যাখ্যা প্রিভিউ:',
      }
    : {
        toolbarWrap:
          'bg-indigo-50/85 dark:bg-indigo-950/30 border-indigo-200/90 dark:border-indigo-800/60',
        badge:
          'bg-indigo-600 text-white',
        badgeLabel: 'প্রশ্নের ম্যাথ টুলস',
        activeBtn:
          'border-indigo-600 bg-indigo-600 text-white shadow-2xs',
        btn: compact
          ? 'px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors'
          : 'px-2 py-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors',
        builderBox:
          'bg-white dark:bg-slate-900 border-indigo-300 dark:border-indigo-700',
        focusRing: 'focus:ring-indigo-500',
        actionBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
        previewBox:
          'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-slate-100',
        previewLabel: 'text-indigo-700 dark:text-indigo-400',
        previewTitle: 'প্রশ্নের গণিত প্রিভিউ:',
      };

  const symbols = isExplanation ? EXPLANATION_SYMBOLS : QUESTION_SYMBOLS;

  return (
    <div className="space-y-1.5 w-full min-w-0 max-w-full">
      {label && (
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          {label}
        </label>
      )}

      {/* Role-specific Math Formatting Toolbar */}
      <div
        className={`p-2 rounded-xl border space-y-2 ${theme.toolbarWrap}`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-tight shrink-0 ${theme.badge}`}
          >
            {theme.badgeLabel}
          </span>

          {/* Visual Stacked Fraction Button */}
          <button
            type="button"
            onClick={() => openBuilderOrConvertSelection('fraction')}
            className={`inline-flex items-center gap-1.5 ${
              activeBuilder === 'fraction'
                ? `${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'} rounded-md border font-bold cursor-pointer ${theme.activeBtn}`
                : theme.btn
            }`}
            title="গণিতের মতো উপরে লব ও নিচে হর বসিয়ে ভগ্নাংশ লিখুন"
          >
            <span className="inline-flex flex-col items-center leading-[0.82] text-[8px] font-black">
              <span>লব</span>
              <span className="w-3 h-[1.5px] bg-current my-[1px]" />
              <span>হর</span>
            </span>
            <span>ভগ্নাংশ</span>
          </button>

          {/* Visual Mixed Fraction Button */}
          <button
            type="button"
            onClick={() => openBuilderOrConvertSelection('mixed')}
            className={`inline-flex items-center gap-1 ${
              activeBuilder === 'mixed'
                ? `${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'} rounded-md border font-bold cursor-pointer ${theme.activeBtn}`
                : theme.btn
            }`}
            title="মিশ্র ভগ্নাংশ (যেমন: ২ ১/৩) বসান"
          >
            <span className="inline-flex items-center gap-0.5 font-black">
              <span className="text-[10px]">২</span>
              <span className="inline-flex flex-col items-center leading-[0.8] text-[7px]">
                <span>১</span>
                <span className="w-2 h-[1px] bg-current my-[0.5px]" />
                <span>৩</span>
              </span>
            </span>
            <span>মিশ্র</span>
          </button>

          {/* Power / Subscript Builder */}
          <button
            type="button"
            onClick={() => openBuilderOrConvertSelection('power')}
            className={
              activeBuilder === 'power'
                ? `${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'} rounded-md border font-bold cursor-pointer ${theme.activeBtn}`
                : theme.btn
            }
            title="পাওয়ার / সূচক (xⁿ) বা নিচের সংখ্যা (xₙ) বসান"
          >
            xⁿ / xₙ
          </button>

          {/* Root Builder */}
          <button
            type="button"
            onClick={() => openBuilderOrConvertSelection('root')}
            className={
              activeBuilder === 'root'
                ? `${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'} rounded-md border font-bold cursor-pointer ${theme.activeBtn}`
                : theme.btn
            }
            title="বর্গমূল (√x), ঘনমূল (∛x) বা n-তম মূল বসান"
          >
            √x / ∛x
          </button>

          {/* Explanation-only step & block equation helpers */}
          {isExplanation && (
            <>
              <button
                type="button"
                onClick={handleEquationBlock}
                className={theme.btn}
                title="মাঝখানে বড় সমাধান সমীকরণ ব্লক বসান (যেমন ভগ্নাংশ কাটাকাটি)"
              >
                $$ সমীকরণ ব্লক
              </button>
              <button
                type="button"
                onClick={handleInsertStepLine}
                className={`${theme.btn} inline-flex items-center gap-1`}
                title="নতুন সমাধান ধাপ (⇒) শুরু করুন"
              >
                <CornerDownLeft className="h-3 w-3" />
                <span>ধাপ ⇒</span>
              </button>
            </>
          )}

          {/* Symbols row */}
          {symbols.map((sym) => (
            <button
              key={sym.label}
              type="button"
              onClick={() => handleSymbol(sym.insert)}
              className={theme.btn}
              title={sym.title}
            >
              {sym.label}
            </button>
          ))}

          {/* Auto Convert & Live Preview */}
          <button
            type="button"
            onClick={handleAutoConvert}
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${theme.actionBtn}`}
            title="প্লেইন টেক্সট (যেমন 3/4, 2 1/3, 2^5, sqrt(16)) অটো গণিত ফরম্যাটে রূপান্তর করুন"
          >
            <Wand2 className="h-3 w-3" />
            <span>অটো ম্যাথ</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUserToggledPreview(true);
              setShowPreview((v) => !v);
            }}
            className={`ml-auto px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
              showPreview
                ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
            }`}
            title="লাইভ গণিত প্রিভিউ দেখুন/লুকান"
          >
            {showPreview ? (
              <EyeOff className="h-3 w-3" />
            ) : (
              <Eye className="h-3 w-3" />
            )}
            <span>প্রিভিউ</span>
          </button>
        </div>

        {/* Extra Explanation Quick Connectors Strip */}
        {isExplanation && (
          <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 mr-1">
              সমাধান শুরু/সংযোগ:
            </span>
            {EXPLANATION_PHRASES.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleInsertPhrase(p.insert)}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer transition-colors"
                title={p.title}
              >
                + {p.label}
              </button>
            ))}
          </div>
        )}

        {/* Interactive Visual Math Fraction / Power / Root Builder */}
        {activeBuilder === 'fraction' && (
          <div
            className={`p-3 rounded-xl border shadow-xs space-y-2.5 ${theme.builderBox}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                ভগ্নাংশ তৈরি করুন (উপরে লব, নিচে হর)
              </span>
              <button
                type="button"
                onClick={() => setActiveBuilder(null)}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex flex-col items-center gap-1.5 min-w-[130px]">
                <input
                  type="text"
                  value={fracNum}
                  onChange={(e) => setFracNum(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInsertBuiltFraction();
                    }
                  }}
                  placeholder="লব (যেমন: 3 বা x+1)"
                  autoFocus
                  className={`w-36 px-2.5 py-1 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
                />
                <div className="w-36 h-[2px] bg-slate-800 dark:bg-slate-200 rounded-full" />
                <input
                  type="text"
                  value={fracDen}
                  onChange={(e) => setFracDen(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInsertBuiltFraction();
                    }
                  }}
                  placeholder="হর (যেমন: 4 বা y)"
                  className={`w-36 px-2.5 py-1 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
                />
              </div>

              <div className="flex flex-col items-start gap-2">
                <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white">
                  <span className="text-[10px] font-bold text-slate-400 mr-2">
                    দেখতে যেমন হবে:
                  </span>
                  <MathRichText text={fractionPreviewTex} inline />
                </div>
                <button
                  type="button"
                  onClick={handleInsertBuiltFraction}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${theme.actionBtn}`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>ভগ্নাংশ বসান</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeBuilder === 'mixed' && (
          <div
            className={`p-3 rounded-xl border shadow-xs space-y-2.5 ${theme.builderBox}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                মিশ্র ভগ্নাংশ তৈরি করুন (যেমন: ২ ১/৩)
              </span>
              <button
                type="button"
                onClick={() => setActiveBuilder(null)}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={mixedWhole}
                  onChange={(e) => setMixedWhole(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInsertBuiltMixed();
                    }
                  }}
                  placeholder="পূর্ণ (২)"
                  autoFocus
                  className={`w-16 px-2 py-2 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-sm font-black text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
                />
                <div className="flex flex-col items-center gap-1.5">
                  <input
                    type="text"
                    value={mixedNum}
                    onChange={(e) => setMixedNum(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleInsertBuiltMixed();
                      }
                    }}
                    placeholder="লব (১)"
                    className={`w-24 px-2 py-1 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
                  />
                  <div className="w-24 h-[2px] bg-slate-800 dark:bg-slate-200 rounded-full" />
                  <input
                    type="text"
                    value={mixedDen}
                    onChange={(e) => setMixedDen(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleInsertBuiltMixed();
                      }
                    }}
                    placeholder="হর (৩)"
                    className={`w-24 px-2 py-1 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
                  />
                </div>
              </div>

              <div className="flex flex-col items-start gap-2">
                <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white">
                  <span className="text-[10px] font-bold text-slate-400 mr-2">
                    দেখতে যেমন হবে:
                  </span>
                  <MathRichText text={mixedPreviewTex} inline />
                </div>
                <button
                  type="button"
                  onClick={handleInsertBuiltMixed}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${theme.actionBtn}`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>মিশ্র ভগ্নাংশ বসান</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeBuilder === 'power' && (
          <div
            className={`p-3 rounded-xl border shadow-xs space-y-2.5 ${theme.builderBox}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPowType('super')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                    powType === 'super'
                      ? theme.actionBtn
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  পাওয়ার (xⁿ)
                </button>
                <button
                  type="button"
                  onClick={() => setPowType('sub')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                    powType === 'sub'
                      ? theme.actionBtn
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  নিচের সংখ্যা (xₙ)
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveBuilder(null)}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={powBase}
                onChange={(e) => setPowBase(e.target.value)}
                placeholder="ভিত্তি (x বা 2)"
                autoFocus
                className={`w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
              />
              <span className="text-xs font-black text-slate-500">
                {powType === 'super' ? '^ (পাওয়ার)' : '_ (নিচে)'}
              </span>
              <input
                type="text"
                value={powExp}
                onChange={(e) => setPowExp(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleInsertBuiltPower();
                  }
                }}
                placeholder={powType === 'super' ? 'সূচক (2, 5)' : 'নম্বর (1, 2)'}
                className={`w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
              />
              <div className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white">
                <MathRichText text={powerPreviewTex} inline />
              </div>
              <button
                type="button"
                onClick={handleInsertBuiltPower}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${theme.actionBtn}`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>বসান</span>
              </button>
            </div>
          </div>
        )}

        {activeBuilder === 'root' && (
          <div
            className={`p-3 rounded-xl border shadow-xs space-y-2.5 ${theme.builderBox}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: '2', label: '√ বর্গমূল' },
                    { id: '3', label: '∛ ঘনমূল' },
                    { id: 'n', label: 'ⁿ√ অন্যান্য' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRootDeg(item.id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                      rootDeg === item.id
                        ? theme.actionBtn
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveBuilder(null)}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {rootDeg === 'n' && (
                <input
                  type="text"
                  value={rootCustomDeg}
                  onChange={(e) => setRootCustomDeg(e.target.value)}
                  placeholder="n"
                  className={`w-14 px-2 py-1.5 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
                />
              )}
              <input
                type="text"
                value={rootInner}
                onChange={(e) => setRootInner(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleInsertBuiltRoot();
                  }
                }}
                placeholder="রুটের ভেতরের রাশি (যেমন: 16 বা a^2+b^2)"
                autoFocus
                className={`w-full max-w-[12rem] min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 ${theme.focusRing}`}
              />
              <div className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white">
                <MathRichText text={rootPreviewTex} inline />
              </div>
              <button
                type="button"
                onClick={handleInsertBuiltRoot}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${theme.actionBtn}`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>বসান</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <textarea
        ref={textareaRef}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onSelect={rememberSelection}
        onClick={rememberSelection}
        onKeyUp={rememberSelection}
        placeholder={placeholder}
        required={required}
        className={
          textareaClassName ||
          `w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm resize-y outline-none focus:ring-2 ${theme.focusRing}`
        }
      />

      {showPreview && value?.trim() && (
        <div
          className={`p-3 rounded-xl border text-xs sm:text-sm shadow-2xs ${theme.previewBox}`}
        >
          <div className={`text-[10px] font-extrabold mb-1 ${theme.previewLabel}`}>
            {theme.previewTitle}
          </div>
          <MathRichText text={value} className="leading-relaxed" />
        </div>
      )}
    </div>
  );
};
