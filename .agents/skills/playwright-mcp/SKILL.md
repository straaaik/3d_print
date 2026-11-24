---
name: playwright-mcp
description: "Inspect web UI, reproduce browser bugs, and verify interactions or responsive layouts with available browser automation tools."
---

# Browser Verification

Use the browser tools actually available in the session; do not assume a particular MCP command name or install browsers and packages automatically.

Inspect the configured local URL and relevant route. Reuse a suitable running development server or start the existing development command when needed. Avoid changing a user's live data while reproducing a problem; use the project's local fixtures.

Read the current accessibility snapshot before choosing controls. Verify the relevant interaction, rendered state, keyboard behavior, and viewport. Capture a screenshot when appearance is part of the requested result; use console and network output when it helps explain a failure.

A focused browser inspection is distinct from running the repository's full E2E suite. Follow `AGENTS.md` for when `npm run test:e2e` is required or permitted and for snapshot-update authorization.

State exactly what was inspected. Static code review or a screenshot alone does not establish that a flow completes successfully.
