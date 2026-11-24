# Calculator fixes and workspace improvements

Scope: all confirmed findings and six UX recommendations in the 2026-10-24 audit, plus undo, agreed-price review, profiles, profitability guidance and large-project navigation. No database schema changes or dependency changes.

Implementation order:
1. Add regression coverage and pure state helpers for receipt allocation, reversible destructive actions, price-review signatures, profiles and ordering.
2. Correct client-document initialization/totals, automatic controls, metadata isolation, spool display and numeric/accessibility defects.
3. Integrate reversible draft actions, scoped profiles, agreed-price review and shared profitability controls.
4. Improve receipt height, project search/compact mode/order, mobile disclosure, action scope, selectors and real storage status. Remove unused calculator UI.
5. Run npm test, scoped ESLint and focused browser checks at desktop/mobile sizes, including normal/reduced motion and export. Do not run the full E2E suite without a push/full-suite request.

Decisions:
- Weight/time continue to describe the whole batch; labels explain this instead of silently repricing existing drafts.
- Spool display uses the most recent physical purchase with its weight. Where no purchase/legacy spool data exists, display an explicitly labelled per-kg estimate.
- Profiles replace pricing/labor/services only, after an explicit apply action; resource and batch inputs remain attached to the current calculation. Custom profiles are scoped to the signed-in user's local storage.
- Agreed prices never change silently. Local signatures record reviewed inputs and current costs; older unverified prices require review. Reconfirming does not alter the amount.
- Undo restores deleted positions without losing later edits. Undoing reset retains calculations entered after the reset.
- Search and ordering only affect project navigation/presentation; totals always include every position.

Verification results:
- npm test: 558 passed, 0 failed (includes allocation, approval signatures, undo with subsequent edits, profile isolation and margin targets).
- Focused browser: both price approvals/reconfirmation, 50 ₽ client total below a 100 ₽ service, retained document edits and stable receipt number, keyboard modal containment, per-item catalog metadata, undo/delete/reset, built-in/custom profiles and persistence, target margin, search/order, numeric bounds and keyboard tooltips.
- Responsive: 320, 390, 768, 1024, 1280 and 1440 px; no horizontal page overflow, equal paper widths. Long/short receipt heights measured separately (1177 / 754 px in the fixture).
- Normal motion: successful WebGL turn between differently sized sheets; reduced-motion navigation also checked. Projects over 12 items use HTML fallback; a 100-item project selects/searches without canvases or a changed total.
- Actual PNG downloaded and visually inspected. Fixed an additional early-export issue by rendering a static, fully visible clone with live field values and without editor controls. The same renderer serves copy and print/PDF; system printing and real Supabase writes were not exercised.
- Full E2E suite and snapshot updates were not run (no push/full-suite request). Existing playwright-report/index.html was not refreshed.
- Scoped ESLint: 0 errors, 0 warnings.
- Final checks also cover profile deletion/undo, clearing stale search state on reset/restore, identical accounting-switch styles, and margin recommendations respecting the configured minimum price. An empty cost calculation does not offer a free recommended price.
- Evidence: `docs/audit/2026-10-24-calculator-evidence/fixed-client-receipt.png` and `fixed-mobile.png` (isolated QA fixtures).

Accounting follow-up:
- Replaced the remaining two-state labor switch with the same three-button accounting control as services: markup / profit / pass-through expense. Both calculator and product calculation editor use `AccountingModeToggle`.
- Pass-through labor contributes to cost, receives no markup and is identified in both receipts. Optional labor mode persists in drafts, profiles and the existing product JSON snapshot; legacy booleans retain their meaning. No database migration is needed.
- npm test: 563 passed, 0 failed. Scoped ESLint: 0 errors, 0 warnings. Regression coverage includes quantity, mixed service modes, agreed prices, legacy drafts/profiles and product reopening.
- Focused browser checks: all three modes and correct totals, keyboard activation, profile save/apply, duplicate independence and reload persistence. Desktop/mobile screenshots inspected at 1440/390 px; no horizontal overflow at 320, 390, 768, 1280 or 1440 px. No runtime errors in the isolated fixture.
