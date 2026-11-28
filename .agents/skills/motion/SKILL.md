---
name: motion
description: "Implement or troubleshoot animation, transitions, and motion performance; read only guidance relevant to the platform and operation."
metadata:
  argument-hint: "Animation question, audit, transition preview, or upgrade."
---

# Motion

Check the installed version and project animation conventions. Choose the relevant reference rather than loading all workflows:

- [Animation best practices](best-practices/index.md): animation implementation and platform-specific behavior.
- [Documentation and examples](codex/index.md): unresolved APIs, version-specific guidance, and official examples.
- [CSS springs](css-spring/index.md): generating CSS easing when the project's conventions permit it.
- [Performance audits](performance-audit/index.md): investigate observed jank or a requested audit.
- [Transition preview](transition-preview/index.md): an interactive curve or spring preview when useful or requested.

For 3D Labs UI, follow `AGENTS.md` and use `motion/react`. Read the relevant installed guides first; query current official documentation when they do not answer the question. Preserve reduced-motion behavior and avoid layout thrashing or unstable stacking contexts.

For upgrades, identify the starting version, read the relevant migration sections in order, and follow the project's dependency-authorization rules before installing or uninstalling packages. Do not combine a routine animation change with an unrequested upgrade.

Use tools available in the current session. Local best-practice references remain usable without an MCP server. For a tool requiring an account or Motion+, respect its stated access boundary; do not reconstruct gated source or methodology from descriptions. Use public documentation for ordinary implementation. Report an unavailable capability only when it prevents the requested result.
