/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import katex from 'katex';

export function isMathSubject(subject?: string): boolean {
  const s = (subject || '').trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  return (
    s === 'গণিত' ||
    s === 'গনিত' ||
    s === 'সাধারণ গণিত' ||
    s === 'উচ্চতর গণিত' ||
    s === 'গাণিতিক যুক্তি' ||
    lower === 'math' ||
    lower === 'mathematics' ||
    lower === 'general math' ||
    lower === 'higher math'
  );
}

export function hasMathMarkup(text?: string): boolean {
  if (!text) return false;
  return (
    /\$\$[\s\S]+?\$\$/.test(text) ||
    /\$[^\n$]+?\$/.test(text) ||
    /\\(?:frac|sqrt|times|div|pm|neq|approx|le|ge|pi|theta|circ|angle|triangle|therefore|Rightarrow)\b/.test(text) ||
    /[A-Za-z0-9\u09E6-\u09EF)]\^(?:\{[^}]+\}|-?[A-Za-z0-9]+)/.test(text)
  );
}

function renderKatexHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'html',
    });
  } catch {
    return latex;
  }
}

interface TextSegment {
  type: 'text' | 'inline-math' | 'display-math';
  content: string;
}

function tokenizeMathSegments(input: string): TextSegment[] {
  const segments: TextSegment[] = [];
  // Match $$...$$ (display) or $...$ (inline)
  const regex = /\$\$([\s\S]+?)\$\$|\$([^\n$]+?)\$/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    // Guard against currency false-positives like "$5 এবং $10"
    if (match[2] !== undefined && /^\d+\s+[\u0980-\u09FF]/.test(match[2].trim())) {
      continue;
    }
    if (match.index > lastIdx) {
      segments.push({
        type: 'text',
        content: input.slice(lastIdx, match.index),
      });
    }
    if (match[1] !== undefined) {
      segments.push({ type: 'display-math', content: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ type: 'inline-math', content: match[2].trim() });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < input.length) {
    segments.push({
      type: 'text',
      content: input.slice(lastIdx),
    });
  }

  return segments;
}

function renderPlainWithBarePowers(
  text: string,
  keyPrefix: string
): React.ReactNode[] {
  const powerRegex = /([A-Za-z0-9\u09E6-\u09EF]+(?:\.[0-9]+)?|\([^)\n]+\))\^(\{[^}]+\}|-?[A-Za-z0-9]+)/g;
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let counter = 0;

  while ((match = powerRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const base = match[1];
    const exp = match[2].startsWith('{') ? match[2] : `{${match[2]}}`;
    const html = renderKatexHtml(`${base}^${exp}`, false);
    nodes.push(
      <span
        key={`${keyPrefix}-pw-${counter++}`}
        className="inline-block align-baseline mx-0.5"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
    lastIdx = powerRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

interface MathRichTextProps {
  text?: string | null;
  className?: string;
  inline?: boolean;
}

export const MathRichText: React.FC<MathRichTextProps> = ({
  text,
  className = '',
  inline = false,
}) => {
  const value = text || '';
  if (!value) return null;

  const segments = tokenizeMathSegments(value);

  const rendered = segments.map((seg, idx) => {
    if (seg.type === 'display-math') {
      const html = renderKatexHtml(seg.content, true);
      if (inline) {
        return (
          <span
            key={idx}
            className="inline-block align-middle mx-1"
            dangerouslySetInnerHTML={{ __html: renderKatexHtml(seg.content, false) }}
          />
        );
      }
      return (
        <div
          key={idx}
          className="math-display-block my-2 overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    if (seg.type === 'inline-math') {
      const html = renderKatexHtml(seg.content, false);
      return (
        <span
          key={idx}
          className="inline-block align-baseline mx-0.5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    return (
      <React.Fragment key={idx}>
        {renderPlainWithBarePowers(seg.content, `seg-${idx}`)}
      </React.Fragment>
    );
  });

  if (inline) {
    return <span className={`math-rich-text ${className}`}>{rendered}</span>;
  }

  return (
    <div className={`math-rich-text whitespace-pre-line ${className}`}>
      {rendered}
    </div>
  );
};

/**
 * Converts plain-text math notation (e.g. 2^5, 3/4, (500*100)/125, sqrt(x))
 * outside existing $...$ delimiters into KaTeX-ready syntax.
 */
export function convertPlainTextToMathLatex(input: string): string {
  if (!input) return input;
  const segments = tokenizeMathSegments(input);

  return segments
    .map((seg) => {
      if (seg.type === 'display-math') return `$$${seg.content}$$`;
      if (seg.type === 'inline-math') return `$${seg.content}$`;

      let txt = seg.content;

      // 1. Parenthesized fraction: (500 * 100) / 125 or (a+b)/(c+d)
      txt = txt.replace(
        /\(([^()\n]+)\)\s*\/\s*(?:\(([^()\n]+)\)|([A-Za-z0-9\u09E6-\u09EF.]+))/g,
        (_m, num: string, denParen?: string, denSimple?: string) => {
          const cleanNum = num.trim().replace(/\s*\*\s*/g, ' \\times ').replace(/×/g, '\\times ');
          const cleanDen = (denParen ?? denSimple ?? '')
            .trim()
            .replace(/\s*\*\s*/g, ' \\times ')
            .replace(/×/g, '\\times ');
          return `$\\frac{${cleanNum}}{${cleanDen}}$`;
        }
      );

      // 2. Cube root & Square root: cbrt(expr), sqrt(expr)
      txt = txt.replace(/\bcbrt\(([^()\n]+)\)/gi, (_m, inner: string) => {
        return `$\\sqrt[3]{${inner.trim()}}$`;
      });
      txt = txt.replace(/\bsqrt\(([^()\n]+)\)/gi, (_m, inner: string) => {
        return `$\\sqrt{${inner.trim()}}$`;
      });

      // 3. Exponents: 2^5, x^2, (x+y)^2 -> $2^{5}$
      txt = txt.replace(
        /(^|[^\w$])([A-Za-z0-9\u09E6-\u09EF]+|\([^)\n]+\))\^(\{[^}]+\}|-?[A-Za-z0-9\u09E6-\u09EF]+)/g,
        (_m, prefix: string, base: string, exp: string) => {
          const cleanExp = exp.startsWith('{') && exp.endsWith('}') ? exp.slice(1, -1) : exp;
          return `${prefix}$${base}^{${cleanExp}}$`;
        }
      );

      // 4. Mixed fraction like "2 1/3" or "২ ১/৩" -> "$2\frac{1}{3}$"
      txt = txt.replace(
        /(^|[^/\d$A-Za-z\u09E6-\u09EF])([0-9\u09E6-\u09EF]+)\s+([0-9\u09E6-\u09EF]+)\s*\/\s*([0-9\u09E6-\u09EF]+)(?=$|[^/\dA-Za-z\u09E6-\u09EF])/g,
        (_m, prefix: string, whole: string, num: string, den: string) => {
          return `${prefix}$${whole}\\frac{${num}}{${den}}$`;
        }
      );

      // 5. Simple numeric/variable fraction like 3/4 or 100/125 (avoiding dates like 12/05/2025)
      txt = txt.replace(
        /(^|[^/\d$A-Za-z])([A-Za-z0-9\u09E6-\u09EF]+)\s*\/\s*([A-Za-z0-9\u09E6-\u09EF]+)(?=$|[^/\dA-Za-z])/g,
        (_m, prefix: string, num: string, den: string) => {
          return `${prefix}$\\frac{${num}}{${den}}$`;
        }
      );

      // 6. Merge adjacent $...$ blocks separated only by simple operators like =, +, -, ×
      txt = txt.replace(/\$\s*([=+\-×÷])\s*\$/g, (_m, op: string) => {
        const latexOp = op === '×' ? '\\times' : op === '÷' ? '\\div' : op;
        return ` ${latexOp} `;
      });

      return txt;
    })
    .join('');
}

export function isCursorInsideMathDelim(text: string, pos: number): boolean {
  const before = text.slice(0, pos);
  // Count unescaped $ occurrences before cursor
  const dollarMatches = before.match(/(?<!\\)\$\$/g) || [];
  const withoutDouble = before.replace(/(?<!\\)\$\$/g, '');
  const singleMatches = withoutDouble.match(/(?<!\\)\$/g) || [];
  return dollarMatches.length % 2 === 1 || singleMatches.length % 2 === 1;
}
