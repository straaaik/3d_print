---
name: frontend-design
description: "Design or refine 3D Labs UI within its existing design system; explore a new visual identity only for an explicitly requested redesign."
---

# 3D Labs Frontend Design

For visual changes, read the relevant section of [DESIGN_SYSTEM.md](../../../DESIGN_SYSTEM.md). The calculator and orders pages are the maintained references; inspect the corresponding flow rather than inventing a new aesthetic.

Start with existing controls in `src/shared/ui/` and theme definitions in `src/shared/theme/`. Preserve their typography, spacing, surfaces, semantic colors, and interaction patterns. New shared controls should have typed props and fit the established system.

Make hierarchy serve the task: readable data, clear actions, useful empty and error states, and concise Russian UI copy. Keep layout stable, controls keyboard-accessible, and behavior usable on mobile.

For animation, use `motion/react` and the relevant animation guidance. Verify reduced-motion behavior and watch overflow, portals, and stacking contexts.

A small UI refinement needs a focused implementation and inspection. Explore palettes, fonts, hero layouts, or a new visual signature only when the user asks for a redesign. Ask about design choices only when they materially change the result.
