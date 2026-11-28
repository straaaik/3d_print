# Attached paper tabs and curved page turns — 2026-10-03

## Scope

This refinement follows `20261003_CALCULATOR_TABS_COMPARISON.md`. The user approved
the comparison interface and requested three changes: every tab must belong to
its own receipt, edge cutouts must not obscure tabs, and page turns must feel like
bending paper rather than a rotating flat card. The comparison arrangement and
all financial/project/storage behavior remain intact.

## Implementation

- Each `data-receipt-leaf` contains its corresponding sheet, paper backing and
  numbered tab. The tab overlaps its own paper edge by 1 px. Empty parts of the
  foreground leaf do not intercept another leaf's tab. The presented leaf is
  above every backing; the animation layer is above sheets and below actions.
- Shared `PaperSurface` clips small trapezoid notches into the real paper contour.
  A resize observer keeps them on the perforation line without layout reads per
  animation frame. No black circles or backdrop-colored patches remain.
- Existing Three.js and html-to-image dependencies are loaded dynamically only
  for a book with multiple sheets and normal motion. Motion drives an inextensible
  curved mesh with a leading corner, front/reverse textures and a projected
  shadow. A receipt and its tab are part of the same texture and mesh; the tab's
  canvas drawing uses the live tab's text, dimensions, font and paper color.
- Reverse requests continue from current progress; rapid third choices finish
  the current turn faster and select the latest request. Captures are discarded
  when their request becomes stale. Resizing cancels the old-sized surface.
- Normal, accessible HTML renders the resting sheet; WebGL renders only during
  a turn. GPU textures, geometry, materials and context are disposed on cleanup.
  Unsupported GPU/export uses the HTML path. Reduced motion does not load or
  instantiate the paper renderer and uses a short opacity transition.
- A common grid gives every sheet the longest receipt's height. The four action
  buttons remain mounted outside the animated surface. Long tab lists have a
  bounded area, wheel/touch scrolling and focus-driven visibility.

## Verification

Three new unit regressions initially failed: leaf/tab identity, transparent paper
contours and curved geometry. They now pass. The geometry test also measures arc
length, checks a fixed binding edge and verifies front/reverse endpoints.

`npm test`: **484 passed, 0 failed**. Scoped ESLint: **0 errors, 0 warnings**.
Logs and screenshots: `.codex-tmp/calculator-curved-paper-20261003/`.
One earlier unit run lost the workshop test subprocess without a diagnostic
(405 passed, 1 failed); subsequent complete runs passed all 484 tests. An initial
development page bootstrap also intermittently failed to become ready, as noted
in the previous report; fresh isolated contexts completed the UI checks.

Browser checks:

- Desktop: ten equal 360×501 px sheets; every tab belongs to its own leaf and
  overlaps that sheet's edge by 1 px. Hover preserves the active item and its
  20 g input; clicking changes the active item. Rapid hover choices settle on
  the latest requested sheet. Action-footer position remains identical.
- Touch/mobile, 390×844: two equal 261×556 px sheets, selection by tap, four
  stable actions, no horizontal document overflow. Reset leaves one sheet,
  zero tabs, zero canvas elements and zero weight.
- Reduced motion: sixteen sheets, no canvas renderer. Focusing/pressing Enter
  on the last tab scrolls it into its bounded area and selects it.
- Forced WebGL unavailability: navigation, inline naming and all four actions
  continue to work through HTML.
- Comparison: original two-paper layout, frameless dialog and central summary
  preserved. No browser errors or warnings in the normal desktop/mobile checks.

Screenshots: `ten-desktop-final.png`, `curved-paper-reverse.png`,
`two-mobile-final.png`, `sixteen-reduced.png`, `comparison-preserved.png`.

Full E2E and snapshot updates have **not** been run in this development pass,
per AGENTS.md. Existing calculator snapshots and `playwright-report/index.html`
are retained and are historical evidence, not a report for this refinement.
No dependencies were installed, no database changes were made, and no commit or
push was performed. The old automation remains deleted.

Production build passed, including TypeScript and all 19 static pages. Final
direct source review found no outstanding in-scope correctness issue. E2E source
now also asserts leaf/tab ownership, physical edge attachment, real contour
clipping and canvas cleanup on reset; that suite remains unrun in this pass.

Final logs: `unit-delivery.log` (484/0), `lint-final.log` (0/0),
`build-final.log` (exit 0). `receipt-book-detail.png` is the final close-up.
Status: complete for this requested refinement.
