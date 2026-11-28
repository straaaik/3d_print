---
name: context7
description: "Retrieve version-specific library documentation when installed guides do not resolve an API, compatibility, or migration question."
---

# Context7

Check the installed package version and available local guides first. Use Context7 for an unresolved API question, version-specific behavior, or migration guidance.

Discover the actual available tools. With the current Context7 server, resolve the library using `resolve_library_id`, then query the relevant topic with `query_docs`; tool prefixes may differ by runtime. Use a library identifier already supplied by the user when appropriate.

Ask a focused question with the package version and relevant API or error. Confirm retrieved guidance applies to the installed version. Do not read a whole manual when a relevant page answers the question.

If the server is unavailable, use the library's official documentation or installed guides. Do not install a CLI or modify MCP configuration merely to answer a documentation question. Report uncertainty if the available sources do not establish the behavior.
