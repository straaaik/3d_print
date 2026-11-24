# Review fixes and design alignment — 2026-10-03

## Scope and approved direction

The user authorized all eleven confirmed review fixes and a visual redesign of the added functionality using main as the reference. Keep the existing business rules, calculation engine, historic snapshots, inventory semantics and local fallback. Change logic only to fix the demonstrated defects. Do not install dependencies, apply cloud SQL, commit or push during this work.

Main reference: 76bdf4a. Screenshots and initial diff are saved in `.codex-tmp/design-review-20261003/`. Matte graphite console, warm paper receipt, existing controls and typography, compact information hierarchy, restrained Motion transitions with reduced-motion support. No neon shadows or 3D receipt piles. Main remains unchanged.

## Sequence and verification

- [x] Fix financial backup/restore rounding and stale-generation legacy sync, with regressions. Prepare additive repair SQL and matching schema; no cloud application.
- [x] Fix material operation identifiers/retries and align material registry/modal with main.
- [x] Restore calculator project Save/Load/name, always reachable aggregate receipt, item agreed-price/labor controls; use one shared receipt breakdown.
- [x] Align added product editor, finished-stock controls, order item details/review and maintenance controls with the existing console.
- [x] Fix stable accessible navigation labels and all seven lint errors; verify keyboard/reduced motion and mobile layouts.
- [x] Run unit, TypeScript, lint, build and disposable SQL checks. Inspect desktop/mobile screenshots and iterate visible defects.
- [x] Full final E2E after the implementation is coherent (user requested all errors corrected). Never update screenshot baselines without explicit authorization; record intentional visual differences against pre-redesign images separately.

Independent workers own nonoverlapping core/material/business UI files. Coordinator owns Calculator, receipt, shared controls and navigation. Tests run in isolated output directories; final full suites run centrally.

## Final verification and remaining approval

All eleven confirmed defects from `.codex-tmp/phase-modernization/REVIEW_20261003.md` are closed. Independent read-only review found no new confirmed P1/P2; its evidence table is in `.codex-tmp/phase-modernization/final-fix-review-20261003.md`.

- `npm test`: **477 passed, 0 failed** (`unit-final.log`).
- TypeScript `tsc --noEmit`: exit 0 (`typecheck-final.log`).
- `npm run lint`: **0 errors, 61 existing warnings** (`lint-final.log`).
- `npm run build`: exit 0 (`build-final.log`).
- Disposable PostgreSQL checks: **151 passed, 0 failed** (`.codex-tmp/phase-modernization/fix-core-sql-final.log`); the server is stopped. Covers real concurrent maintenance/legacy-resource writes and old-function upgrade.
- Before baseline approval, full E2E `npm run test:e2e -- --workers=1`: **94 passed, 4 failed, 4 skipped**, 102 total (`e2e-final-serial.log`). The only failures were desktop/mobile calculator and orders snapshots against the old design.
- **Final full E2E after authorized baseline updates: 98 passed, 0 failed, 4 skipped**, 102 total, exit 0 (`e2e-after-baselines.log`). Final HTML report: `playwright-report/index.html`. Post-update `npm test`: **477 passed, 0 failed**, exit 0 (`unit-after-baselines.log`).
- The initial two-worker full run had 89 passed / 9 failed / 4 skipped. Fixed the hardcoded screenshot path outside this repository with `testInfo.outputPath` and waited for home hydration/canvas sizing in its interaction test. The unchanged strict transition timing and reduced-motion focus checks passed in the final serial run; no thresholds, assertions or baselines were weakened.
- Actual browser UI exercised project Save/Load, two-part aggregate/compare receipts, creating a project order, material creation with purchase, product editor, financial order editor, finished-stock controls and maintenance page. Inspected screenshots at 1440 and 390 widths; checked no document horizontal overflow and modal bounds, Escape and reduced motion. Mobile markup/defect presets now wrap rather than clip.

Screenshots and logs are under `.codex-tmp/design-review-20261003/`. Reviewable final images: `calculator-final-desktop.png`, `calculator-mobile.png`, `product-editor-desktop.png`, `product-editor-mobile.png`, `order-finances-desktop.png`, `order-finances-mobile.png`, `project-review-mobile.png`, `material-modal-desktop.png`, `material-modal-mobile.png`, `finished-stock-desktop.png`, `finished-stock-mobile.png`, `data-management-desktop.png`, `data-management-mobile.png`. The main reference is `main-calculator.png`.

**Complete:** the user explicitly approved updating only the four calculator/orders desktop/mobile visual baselines and repeating complete E2E. All four have been regenerated and inspected. SHA-256 comparison confirms both operations-hub baselines are unchanged. The calculator pair passed in the selected update run; the orders pair initially encountered a stalled dev server after production build, then both passed on recovery in the separate selected update run. No screenshot threshold or existing visual assertion changed. Fresh post-update unit run: 477/0; final complete E2E: 98/0 with four existing skips. The temporary main preview on port 3001 was stopped; the working preview on 3000 remains available. No commit or push has been made, main remains `76bdf4a`, and automatic continuation was deleted earlier at the user's request.

## SQL the user must apply

In Supabase Dashboard → SQL Editor, execute the complete contents of `supabase_migration_20261003_business_maintenance_repair.sql` **after** `supabase_migration_20261001_business_maintenance.sql` (and its existing prerequisites). If the October 1 maintenance migration is already installed, apply only this additive repair. It repairs fractional restore cost validation and adds atomic owner/generation-checked legacy-resource synchronization; it is safe to reapply and changes no existing data. `supabase_schema.sql` includes the repair. Cloud SQL was not applied. LocalStorage/cache fallback and queued-operation recovery remain available without the migration.
