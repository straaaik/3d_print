# Calculator paper tabs and comparison — 2026-10-03

## User direction

The latest request supersedes the earlier removal of comparison controls. Keep the
original paper receipt, attach numbered/name tabs directly to each sheet's right
edge, restore Compare beside the existing header actions, and present comparison
as a frameless dimmed screen: original receipts left/right, concise explanation
between them. Improve notebook-style page turns. Financial/business semantics,
project persistence and the complete reset remain unchanged.

## Implementation

- Paper tabs overlap the receipt edge and use the same warm paper. They have
  bounded heights, wrapped names, a current-item ink indicator and an internal
  scroll area for larger projects. A single receipt has no tabs or backings.
- Foreground sheets retain one shared grid cell and equal dimensions. Motion
  lifts/rotates the incoming opaque sheet from the left hinge. The previous sheet
  stays underneath until the incoming turn settles; there is no translucent
  text overlap. Transitions can reverse without timers or remounting the forms.
  Reduced motion disables rotation/lift; the four actions remain outside turns.
- Compare opens an empty selection. A first click chooses the left receipt,
  a second chooses the right; clicking another replaces the right. Clicking a
  selected receipt deselects it. Active form and item inputs are never changed.
- Both comparison sheets reuse `ReceiptPaperTicket`. The center explains unit
  price, unit cost and planned batch-profit differences from central results,
  with explicit warnings about different quantities/materials and print time.
  Mobile uses a compact summary followed by full-width papers.
- Optional `CockpitModal frameless` reuses the existing focus trap, focus return,
  Escape/backdrop handling, red close dot and body scroll lock. Default modal
  presentation remains intact. There is no panel frame, border or console body.
- Updated regression tests cover original receipt rendering, quantity-aware
  comparisons, selection/replacement without active-item/form mutation and modal
  interactions in the browser workflow suite.

## Verification

Two new UI regression tests failed before implementation (478 passed, 2 failed),
then passed. Selection regression added afterward. Verification on final sources
is recorded in `.codex-tmp/calculator-tabs-comparison-20261003/`.

Browser checks completed on desktop and touch/mobile: 1/2/3/10 receipts, attached
tab geometry, wrapped names, equal sheet sizes, rapid hover reversal, active-form
isolation, exact footer stability with different receipt contents, selection,
replacement, Escape, backdrop close, focus return/trapping, scroll lock/restore,
mobile layout and reduced motion. Three unequal-content desktop sheets measured
360×545 px; footer position/height did not move. Ten tabs measured 50 px high.
Normal-motion incoming sheets were opaque during a measured 3D turn; reduced
motion sheet transforms were `none`. No mobile content exceeded the viewport.

No schema changes, dependencies, commits or pushes. The earlier automation stays
deleted. Full E2E is reserved for final push or an explicit full-run request under
AGENTS.md; it was not run during this development pass. Existing snapshots and
the previous HTML report are retained, rather than relabelled as current evidence.

`npm test`: **481 passed, 0 failed**, including the three new comparison regression
tests. Scoped ESLint: **0 errors, 0 warnings**. A read-only review against the four
pre-task file backups found no remaining Critical, Important or Minor issues.
Final screenshot inspection caught a paper notch partly masking a tab number;
the labels now start beyond the notch, without changing the original paper.

Final production build passed, including TypeScript and all 19 static pages.
Logs: `unit-delivery.log`, `lint-final.log`, `build-delivery.log`.

The last browser pass confirmed ten equal 360×545 px sheets and tab numbers
outside the 16 px paper notch. `tabs-ten-final.png` preserves that view.
One first visit after restarting the development server timed out before the
page transition became ready; a fresh context completed all checks without code
changes. This is the previously observed development bootstrap intermittency.

Screenshots include `comparison-desktop-final.png`, `comparison-touch-final.png`,
`header-touch-final.png`, `tabs-ten-final.png` and `turn-final-110ms.png`.
Status: complete for this user-requested interface refinement.
