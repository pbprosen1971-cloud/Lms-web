/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Immediately resets window and document scroll position to the top (0, 0),
 * plus schedules a post-paint frame reset so shorter target views never stay
 * clamped near the footer after React swaps out a taller previous page.
 */
export function scrollPageToTopInstant(): void {
  if (typeof window === 'undefined') return;

  const reset = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  reset();
  requestAnimationFrame(reset);
}
