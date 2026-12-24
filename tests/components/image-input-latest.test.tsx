import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ runs: [] as ((v: unknown) => void)[] }));
vi.mock('@/vision/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  recognizeScreenshot: () => new Promise((resolve) => h.runs.push(resolve)),
}));

import ImageInput from '@/components/input/ImageInput';

const outcome = (confidence: number) => ({
  outcome: {
    status: 'ok',
    result: {
      squares: Array.from({ length: 64 }, () => ({ piece: null, confidence })),
      meanConfidence: confidence,
    },
  },
  totalMs: 1000,
});

beforeEach(() => {
  h.runs.length = 0;
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
});

it('ignores the result of a screenshot that was replaced by another one', async () => {
  const { container } = render(<ImageInput onOpenEditor={() => {}} />);
  const input = container.querySelector('input[type=file]')!;
  for (const name of ['first.png', 'second.png']) {
    fireEvent.change(input, { target: { files: [new File(['x'], name, { type: 'image/png' })] } });
  }
  expect(h.runs).toHaveLength(2);
  await act(async () => h.runs[1](outcome(0.9)));
  expect(screen.getByText(/90/)).toBeTruthy();
  await act(async () => h.runs[0](outcome(0.3)));
  expect(screen.getByText(/90/)).toBeTruthy();
});
