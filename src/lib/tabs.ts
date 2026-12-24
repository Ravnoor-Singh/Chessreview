import type { KeyboardEvent } from 'react';

/**
 * Arrow keys in a group that is one Tab stop: moves the focus between the
 * elements that match and returns the new one. Up and Down move `row` elements
 * and stop at the edge of a grid; in a single row they act like Left and Right.
 */
export function moveFocus(
  e: KeyboardEvent<HTMLElement>,
  selector: string,
  row = 1,
): HTMLElement | undefined {
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>(selector)];
  const at = items.indexOf(document.activeElement as HTMLElement);
  const to = {
    ArrowRight: at + 1,
    ArrowLeft: at - 1,
    ArrowDown: at + row,
    ArrowUp: at - row,
    Home: 0,
    End: items.length - 1,
  }[e.key];
  if (to === undefined || at < 0) return undefined;
  e.preventDefault();
  const next = row > 1 ? items[to] : items.at(to % items.length);
  next?.focus();
  return next;
}

/**
 * Keyboard moves inside a role="tablist": arrows, Home and End move the
 * focus, Enter or Space opens the tab. Moving does not open it, because
 * leaving a tab drops its unfinished work (an import, a recognized board).
 */
export function moveTabFocus(e: KeyboardEvent<HTMLElement>): void {
  const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const current = tabs.indexOf(document.activeElement as HTMLElement);
  const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: -1 }[e.key];
  if (next === undefined || current < 0) return;
  e.preventDefault();
  tabs.at(next % tabs.length)?.focus();
}
