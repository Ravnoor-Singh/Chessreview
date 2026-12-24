import { expect, it } from 'vitest';
import { plyFeedback } from '@/analysis/feedback';
import { buildAnnotatedPgn } from '@/lib/export';
import { ensureDictionary, LOCALES } from '@/i18n';
import { buildReview } from '../components/fixture';

// A saved review is shown and exported in the language chosen now, not in the
// one it was analyzed in: the sentences come from its data.
it('writes the coach text of a saved review in any language', async () => {
  await Promise.all(LOCALES.map(ensureDictionary));
  const review = buildReview(['e4', 'e5', 'Nf3', 'Nc6'], [{}, {}, { classification: 'mistake' }]);
  const [, , before, move] = review.plies;
  Object.assign(before, {
    evalWhiteCp: 100,
    lines: [{ multipv: 1, depth: 18, scoreCp: 100, pv: ['f1c4', 'g8f6'] }],
  });
  Object.assign(move, { evalWhiteCp: -150, bestMoveSan: 'Bc4', reason: 'epl_threshold' });

  const en = plyFeedback(before, move, 'en');
  expect(en).toContain('Best was Bc4 (+1.0).');
  expect(en).toContain('by about 2.5 pawns');
  expect(en).toContain('Best line: Bc4 Nf6.');
  expect(plyFeedback(before, move, 'es')).toContain('unos 2,5 peones');
  expect(plyFeedback(before, move, 'hi')).toMatch(/^[^A-Za-z]*Nf3 [\u0900-\u097f]/);
  expect(buildAnnotatedPgn(review, 'es')).toContain('Error. ' + plyFeedback(before, move, 'es'));
  expect(plyFeedback(review.plies[0], review.plies[1], 'en')).toBe('');
});
