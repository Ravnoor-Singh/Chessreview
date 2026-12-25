# Accessibility

How this app is made usable with assistive technology and keyboards, and
how that is verified. Last audited: professionalization Phase 5
(2026-12-24).

## Automated gate

`tests/e2e/axe.spec.ts` runs axe-core and asserts **zero violations**, with
the 24 px `target-size` rule switched on. It covers:

- home, the review summary, the Moves view and the not-found page, in both
  themes at 360 and 1280 px;
- import errors (PGN, FEN, image), the username prompt, the board editor and
  `/review` without a game, at 360 and 1280 px;
- the settings drawer, and every settings section in all four languages.

The same file has a keyboard-only journey: settings drawer (focus stays
inside, Escape closes, focus returns), summary, moves, move list. The spec is
part of the light Playwright project (the CI PR gate). Lighthouse CI asserts
the accessibility category at 0.95 or more.

### Exceptions, checked by hand

| Rule                          | Where                                 | Why it is accepted                                                                                                                                             |
| ----------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label-content-name-mismatch` | Boards with coordinates; preset cards | The letters "a", "8" are `aria-hidden` decoration. The square's name starts with the square ("a8, black rook"); a preset card's name is its visible title      |
| `target-size`                 | Loss chart on the summary             | One bar per move, so long games make bars narrower than 24 px. The same moves are in the move list at full size, and the chart is one Tab stop with arrow keys |

## The board keyboard model

The chess board is a single tab stop when interactive:

- **Arrow keys** move a visible focus square (a black and white ring),
  screen-relative (flipping the board flips the arrows).
- **Enter / Space** selects the piece on the focus square, or — when a
  piece is already selected and the focus square is a legal target —
  plays the move. This is the exact click-click plumbing, shared with
  the pointer path.
- **Escape** clears the selection.
- Square names also say what the colours show: "in check", "selected" and
  "legal move".
- A polite **live region** announces every step: the focused square
  ("e4, white pawn"), selections with their legal-move list ("e2, white
  pawn selected. 2 legal moves: e3, e4"), played moves by SAN ("e4
  played"), and selection clears. The board carries a visually-hidden
  hint describing the model (`aria-describedby`).
- Handled keys are `stopPropagation`ed so they never also trigger the
  review page's own arrow-key ply navigation (found by the e2e test:
  without it, ArrowRight both moved the focus square and advanced the
  game).
- Squares are a real ARIA grid: `role="grid"` on the board, `role="row"`
  wrappers (`display: contents`, layout unchanged), `role="gridcell"`
  squares named "e4, white pawn" or the bare square when empty.

Verified by `tests/e2e/board-keyboard.spec.ts` (seeded review → first
position → focus, select, play 1.e4, select Black's e7 pawn, Escape).

## Keyboard elsewhere

Each of these is one Tab stop:

| Control                                                 | Keys                                                       |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| Tabs, segmented choices, theme cards with radio buttons | Arrow keys choose, Home and End jump to the ends           |
| Move list                                               | Up and Down select the previous or next move               |
| Evaluation graph                                        | Arrow keys go one move back or forward                     |
| Loss chart                                              | Arrow keys walk the bars, Enter opens the move             |
| Board editor                                            | Arrow keys walk the squares, Enter places the chosen piece |

On the review page Left, Right, Home and End go through the game from anywhere
except form fields and the controls above. Combinations with Ctrl, Cmd or Alt
stay with the browser. Settings > Accessibility turns all page shortcuts off
(Escape stays), for people who scroll with the keys or use voice control. When a view switch removes the
button that was pressed ("Start Review"), the focus goes to the switch that
names the new view.

## Semantics elsewhere

- The evaluation bar is a `role="meter"` (0–100, White's win chance)
  with a full text value ("Evaluation +0.3: White winning chance 57.0
  percent", plus the WDL breakdown when present).
- The evaluation graph is a `role="slider"` over plies with a text value
  naming the current move; the graph itself is `aria-hidden` decoration.
- The move list is a `role="listbox"` of options (virtualized for long
  games; `aria-posinset` and `aria-setsize` give the place in the whole
  game), labelled; the current move/classification is announced through
  the review page's polite live region ("3. Nf3 — Best") and the coach
  feedback section is itself a live region.
- The settings drawer is a `role="dialog"` (`aria-modal`) — it was an
  `<aside>` with a dialog role until Prompt 5's axe run flagged the
  disallowed combination. All dialogs share `useModal`: focus moves in, Tab
  stays inside, Escape closes, and focus returns to where it was.
- The game statistics are a real table with row and column headers.
- The summary counts panel is a labelled `role="group"` of toggle
  buttons (it is not a data table; `role="table"` around buttons was an
  axe `aria-required-children` violation, fixed in Prompt 5).

## Color contrast

Fixed under the Prompt 5 axe gate and kept since:

- White text on the brand green `#81b64c` is 2.41:1 — primary buttons
  and every accent-green text control now use dark `#1d2b12` text
  (6.21:1); the brand green itself is unchanged.
- The "Great" steel blue `#5c8bb0` (3.72:1 on the panel) was lightened
  to `#7fb0d8` (5.87:1) wherever it carries text.

## Motion

- A global CSS rule collapses all CSS animations/transitions under
  `prefers-reduced-motion: reduce`.
- JS-driven animation honors the same query explicitly: the settings
  drawer's framer-motion slide/fade is disabled under reduced motion
  (`useReducedMotion`), and the in-app animation setting can reduce
  piece-slide duration to zero.

## Touch targets

On coarse pointers, a global rule raises every `button` to a 44px
minimum height. The primary review action measures ≥ 44px in the 360px
mobile test; board squares are grid cells sized by the board (an
inherent 1/8-of-board dimension) and are fully keyboard-operable as
above. `tests/e2e/mobile.spec.ts` asserts no horizontal scrolling and
target sizes at 360px on both routes.

## Focus visibility

`globals.css` draws one `:focus-visible` outline in the accent text colour for
every control. Controls inside a clipped frame draw it on the inside. Board
squares use a black and white ring, which shows on every board theme. A selected
choice also has a ring, so selection does not depend on colour alone. The
settings page keeps the focused control above its sticky save bar.

## Zoom and large text

At 400 % zoom (320 px wide) and at 200 % text size no page scrolls sideways and
no control is cut off. On a phone at 200 % text size two parts scroll sideways
inside their own frame: the player table and the move list.

## Languages

- `<html lang>` names the language that is really on the page. While a
  dictionary is still loading, that is English.
- Coach comments and the performance label are written when they are shown, from
  the data of the review, so a saved review follows the chosen language.
- Error texts from our own code are translated. Technical details from the
  engine or the browser stay in English, in brackets after a translated sentence.
- An error already on the home page keeps its language until the next action.

## Not verified

- No test with a real screen reader (NVDA, JAWS, VoiceOver, TalkBack). Roles,
  names and live regions are checked in the browser's accessibility tree only.
- No real phone; touch is emulated in Chrome.
- The Hindi, Spanish and Punjabi texts were read through once, not reviewed by
  native speakers. `i18n/review/*.csv` is ready for them.
