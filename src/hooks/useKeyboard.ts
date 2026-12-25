'use client';

import { useEffect } from 'react';

export type ShortcutMap = Record<string, (e: KeyboardEvent) => void>;

/**
 * Global keyboard shortcuts (spec 10.11). Keys are matched case-insensitively;
 * special keys use their KeyboardEvent.key names ('ArrowLeft', ' ', 'Escape'…).
 * Ignores events while typing in inputs/textareas (except Escape), keys the
 * focused control already used or needs itself (Space on a button, arrows on
 * a select), combinations with Ctrl, Cmd or Alt, and everything inside an open
 * dialog. Escape works even when the visitor turned the shortcuts off.
 */
export function useKeyboard(map: ShortcutMap, enabled = true): void {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (e.defaultPrevented || target?.closest('[role="dialog"]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ' && target?.closest('button, summary')) return;
      const typing =
        target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if ((typing || !enabled) && key !== 'Escape') return;
      const fn = map[key] ?? map[e.key];
      if (fn) {
        e.preventDefault();
        fn(e);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [map, enabled]);
}
