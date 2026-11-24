# Calculator receipt book — 2026-10-03

## Scope and authorization

The user requested calculator cleanup, a complete reset, inline receipt titles,
equal-size paper sheets, numbered right-hand spines, hover previews and 3D page flips.
The attached receipt screenshot and the original `main` calculator define the paper design.
This request removed project toolbar/name fields and comparison UI;
financial semantics in `DECISIONS_AND_CONSTRAINTS.md` remain unchanged.
The user explicitly approved updating only the calculator desktop/mobile snapshots.

## Implementation

- Removed project New/Save/Load buttons, project/name cards, the header connection badge,
  and calculator comparison controls/modal.
- Restored the original production receipt: warm paper, monospace rows, dotted leaders,
  cost/markup sections, edge notches, authentication stamp, barcode and action ordering.
  All amounts still come from the central calculation engine. Minimum/agreed prices
  and below-cost warnings remain visible. Negative profit has one minus sign and a
  loss color; the original paper template's misleading `+-` prefix was removed.
- Receipt titles edit the active draft inline; localStorage persistence is retained.
- One calculation has no backings or spine rail. Multiple calculations render equal
  grid-sized sheets, unscaled paper backings and a bounded, scrollable spine rail.
- Hover previews affect presentation only. Click/Enter select the active calculation.
  Motion animates `rotateY` under perspective, with separate foreground/backing layers.
  Reduced-motion preferences at page load use opacity without rotation.
- All four action buttons remain mounted outside sheet transforms in a fixed footer.
  Project totals remain accessible below the stack without replacing a paper receipt.
- Reset creates a fresh project and exactly one calculation, clears linked products,
  extra costs, adjustments, auxiliary forms, receipt/export/catalog states and print inputs.
  Explicit numeric zeros prevent settings defaults from restoring labor/markup/defect;
  quantity stays 1, resources remain unselected. Global settings and saved data are retained.
  The electricity/wear card shows the actual zero values instead of the old fabricated
  185 ₽/hour and 350 W placeholders when no printer is selected.

## Verification

- Regression tests first failed for missing spine/sheet behavior, then passed.
- `npm test`: 478 passed, 0 failed (including reset and receipt regressions).
- TypeScript check and production build passed; scoped ESLint had no warnings/errors.
- Manual browser checks: desktop/mobile, 1/2/10 calculations, hover versus selection,
  rapid previews, keyboard selection, layering, persistence, complete reset and reduced motion.
  Ten desktop sheets measured 360×501 px; the footer position/height remained identical
  through rapid previews (160 px footer).
  Unequal-content receipts initially moved the footer 0.8 px on selection: the read-only
  heading lacked the inline input's transparent border. Matching both title boxes fixed
  this; hover/click now retain exactly the same footer bounds. E2E covers unequal rows
  and checks the footer displacement below 0.1 px.
- Snapshot update: exactly two calculator references passed. Orders and home references
  retained their SHA-256 hashes. One initial mobile run stopped on the loading overlay;
  isolated reproduction had no JS errors, and both references passed after a fresh dev server.
- First full E2E: 97 passed, 1 failed, 4 skipped. The failure was an initial page
  remaining at transition id 0 before the tested tab navigation, rather than a receipt
  regression. A subsequent trace captured a pending dev-session POST during another
  initial-load failure. A parallel run passed both calculator workflows/references but
  failed a background raster check and profile bootstrap. Auth/business logic and
  screenshot tolerances were not changed to bypass these failures.
- Full serial E2E on frozen sources: **98 passed, 0 failed, 4 skipped**, exit 0,
  recorded in `e2e-final-serial.log`; the HTML report is retained at the standard path.
- After the final profit-sign presentation fix: `npm test` again passed **478/0**,
  production build passed, scoped ESLint clean. The added loss-sign regression failed
  before the fix and passed afterward. Focused calculator workflow/visual checks on
  the final presentation passed **4/4**, exit 0 (`calculator-final.log`); the line-only
  reporter preserved the full 102-test HTML report (verified by SHA-256).

Status: complete for this earlier calculator request. The subsequent user-directed
paper-tab/frameless-comparison refinement is recorded in
`20261003_CALCULATOR_TABS_COMPARISON.md` and restores the header Compare action.

Evidence and logs: `.codex-tmp/calculator-receipt-20261003/`.
Browser report: `playwright-report/index.html`.
No database changes, new migrations, dependency installs, commits or pushes for this request.
The previously removed automation remains removed.
