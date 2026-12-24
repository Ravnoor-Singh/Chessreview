'use client';

import { useEffect, useRef, type RefObject } from 'react';

const STOPS =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="file"]), select:not(:disabled), textarea, summary, [tabindex="0"]';

/**
 * Keyboard behaviour of a modal dialog: it takes the focus when it opens,
 * Tab stays inside, Escape closes it, and closing returns the focus to where
 * it was. Give the returned ref to the dialog element (with tabIndex -1).
 */
export function useModal(open: boolean, onClose: () => void): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    // Capture on the document: the page's own shortcuts must not see keys
    // that belong to the dialog.
    const onKey = (e: KeyboardEvent): void => {
      const dialog = ref.current;
      if (!dialog) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab') {
        const stops = [...dialog.querySelectorAll<HTMLElement>(STOPS)].filter(
          (el) => el.tabIndex >= 0 && !el.closest('details:not([open]) > :not(summary)'),
        );
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const edge = e.shiftKey ? at <= 0 : at < 0 || at === stops.length - 1;
        if (!edge) return;
        e.preventDefault();
        stops.at(e.shiftKey ? -1 : 0)?.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      before?.focus();
    };
  }, [open]);

  return ref;
}
