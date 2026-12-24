import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useKeyboard } from '@/hooks/useKeyboard';
import { useModal } from '@/hooks/useModal';

function Demo({ onKey }: { onKey: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useModal(open, () => setOpen(false));
  useKeyboard({ ' ': onKey, ArrowDown: onKey, Escape: onKey });
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <select aria-label="Depth" />
      <div data-testid="handled" onKeyDown={(e) => e.preventDefault()} />
      {open && (
        <div ref={ref} role="dialog" tabIndex={-1}>
          <button>First</button>
          <details>
            <summary>Last</summary>
            <button>Folded away</button>
          </details>
        </div>
      )}
    </>
  );
}
const key = (el: Element, k: string, shiftKey = false) =>
  fireEvent.keyDown(el, { key: k, shiftKey });

describe('a modal', () => {
  it('takes the focus, keeps it, closes on Escape and gives the focus back', () => {
    const onKey = vi.fn();
    render(<Demo onKey={onKey} />);
    const opener = screen.getByText('Open');
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('dialog')).toHaveFocus();

    const [first, last] = [screen.getByText('First'), screen.getByText('Last')];
    key(screen.getByRole('dialog'), 'Tab', true);
    expect(last).toHaveFocus();
    key(last, 'Tab');
    expect(first).toHaveFocus();
    key(first, 'Tab', true);
    expect(last).toHaveFocus();

    // The page's own shortcuts are off while it is open, Escape included.
    key(first, 'ArrowDown');
    key(first, 'Escape');
    expect(onKey).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });
});

describe('page shortcuts', () => {
  it('leave a key alone that the focused control needs', () => {
    const onKey = vi.fn();
    render(<Demo onKey={onKey} />);
    key(screen.getByText('Open'), ' ');
    key(screen.getByLabelText('Depth'), 'ArrowDown');
    key(screen.getByTestId('handled'), 'ArrowDown');
    expect(onKey).not.toHaveBeenCalled();
    key(document.body, ' ');
    key(screen.getByText('Open'), 'ArrowDown');
    expect(onKey).toHaveBeenCalledTimes(2);
  });
});
