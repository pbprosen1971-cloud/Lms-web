/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

let lastGeneratedTimestamp = 0;

/**
 * Generates a unique purely-numeric exam ID (e.g. "1795752396447").
 */
export function generateNumericExamId(): string {
  const now = Date.now();
  const next = now > lastGeneratedTimestamp ? now : lastGeneratedTimestamp + 1;
  lastGeneratedTimestamp = next;
  return String(next);
}

/**
 * Extracts a clean purely-numeric ID from an exam ID string when possible.
 * Example: "upcoming-exam-1791981899545" -> "1791981899545"
 * Example: "exam-created-1795752396447" -> "1795752396447"
 * Example: "1795752396447" -> "1795752396447"
 */
export function normalizeNumericExamId(rawId?: string | null): string {
  const trimmed = String(rawId || '').trim();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) return trimmed;

  const prefixStripped = trimmed
    .replace(/^(upcoming-exam-|exam-created-|live-exam-|exam-)/i, '')
    .trim();
  if (/^\d+$/.test(prefixStripped)) return prefixStripped;

  const longDigits = trimmed.match(/\d{6,}/);
  if (longDigits) return longDigits[0];

  const anyDigits = prefixStripped.match(/^\d+/);
  if (anyDigits) return anyDigits[0];

  return prefixStripped || trimmed;
}

/**
 * Returns true if the exam ID has a legacy prefix (e.g. "upcoming-exam-...")
 * and can be converted to a purely-numeric ID.
 */
export function isPrefixedNumericExamId(rawId?: string | null): boolean {
  const trimmed = String(rawId || '').trim();
  if (!trimmed) return false;
  if (/^\d+$/.test(trimmed)) return false;

  const hasKnownPrefix = /^(upcoming-exam-|exam-created-|live-exam-|exam-)/i.test(trimmed);
  if (!hasKnownPrefix) return false;

  const normalized = normalizeNumericExamId(trimmed);
  return /^\d+$/.test(normalized) && normalized !== trimmed;
}

/**
 * Compares two exam IDs allowing matches between prefixed legacy IDs
 * ("upcoming-exam-1791981899545") and clean numeric IDs ("1791981899545").
 */
export function matchesExamId(idA?: string | null, idB?: string | null): boolean {
  const a = String(idA || '').trim();
  const b = String(idB || '').trim();
  if (!a || !b) return false;
  if (a === b) return true;

  const normA = normalizeNumericExamId(a);
  const normB = normalizeNumericExamId(b);
  return Boolean(normA && normB && normA === normB);
}
