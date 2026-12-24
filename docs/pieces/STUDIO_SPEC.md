# "Studio" piece set: specification and visual check

Status: the default piece set of the app (`studio`).

Drawn for this project. A Chess.com board screenshot supplied by the owner was
the style reference: outline, shading, colours, proportions, and the ideas of
an open crown and a cut mitre. Every curve was written by hand; no file was
extracted and no outline was traced.

Source and generator: `scripts/make-studio-pieces.mjs`. To change a piece, edit
its shapes there and run the script: it writes the files and the three pictures
in this folder. `npm run themes:check` fails if a file does not match the
source or breaks a limit below.

## Files

In `public/pieces/studio/`, named like every other set in the app:

| Piece  | White    | Black    |
| ------ | -------- | -------- |
| King   | `wK.svg` | `bK.svg` |
| Queen  | `wQ.svg` | `bQ.svg` |
| Rook   | `wR.svg` | `bR.svg` |
| Bishop | `wB.svg` | `bB.svg` |
| Knight | `wN.svg` | `bN.svg` |
| Pawn   | `wP.svg` | `bP.svg` |

`LICENSE.txt` in the same folder: CC0 1.0, original artwork.
Contact sheet: `studio-large.png`.

## Specification

| Item      | Value (viewBox 0 0 45 45)                                                                        |
| --------- | ------------------------------------------------------------------------------------------------ |
| Technique | Layered SVG. No 3D renderer is installed here, and vectors stay sharp at every size              |
| View      | Straight from the front, the same for all pieces                                                 |
| Light     | From the upper left: a thin light rim there, a broad flat shade on the right                     |
| White     | Body `#ffffff` to `#f6f5f2`, shade `#d3d1ce`, outline `#434040`                                  |
| Black     | Body `#5f5c5a` to `#565351`, shade `#454241`, rim `#7d7976`, outline `#292625`                   |
| Outline   | 0.95 units, outside the shape. Parts of one layer share one outline                              |
| Shadow    | One soft ellipse under the foot, 20 % black at most                                              |
| Baseline  | 42.3 for every piece                                                                             |
| Margin    | At least 3 units left and right, 1 above                                                         |
| Height    | King 91 %, queen and bishop 90, knight 88, rook 81, pawn 74. The board adds its own small margin |
| File size | Under 6 KB each (now 1.0 to 1.7 KB)                                                              |

## Visual check

Looked at in the preview pictures (240, 80 and 40 pixels) and in Chrome at 90
and 40 pixels, on brown, green, blue and highlighted squares.

| Check                                                          | Result                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Every piece recognizable at 40 pixels                          | Yes                                                                             |
| Halo: light half-transparent edge pixels at 450 and 512 pixels | None                                                                            |
| Cropping, transparent corners, common baseline                 | Correct                                                                         |
| White against light squares                                    | The body has little contrast (1.1 to 1.4); the outline carries it (7.2 or more) |
| Black against dark squares                                     | Body 1.9 to 2.4 on brown and green, outline 4.4 or more                         |

Changed after comparing the board with the reference at the same size: fuller
shapes, one rounded foot instead of two tiers, an open crown and an open mitre,
a thinner outline and a broad shade. Drawn anew by hand, with differences that
are kept on purpose: five points on the queen, a straight diagonal cut in the
bishop, a flared cross, a round collar on the pawn and another horse's head.
