---
name: supabase
description: "Implement or troubleshoot Supabase client, auth, storage, database, or realtime behavior when the task changes or investigates that integration."
---

# Supabase

Check the installed client version and the existing integration before choosing an API. Look up relevant official documentation for an unresolved or version-sensitive question; inspect the changelog when upgrading or investigating a compatibility regression.

Use available documentation and project tools rather than assuming MCP or CLI commands. Discover unfamiliar CLI commands through help. Do not install tools, change connections, or run live mutations without the applicable authorization.

Read only the guidance needed by the operation:

- For auth, access control, views, storage policies, or privileged functions, read [references/security.md](references/security.md).
- For SQL, migrations, RLS, or database performance, use the relevant PostgreSQL rule files.
- For errors, reproduce the relevant request and inspect its result, credentials scope, grants, policies, or logs as the evidence requires. Avoid exposing secrets in output.

Follow the repository's migration and fallback rules in `AGENTS.md`. In this project, inspect `src/shared/api/` and existing scoped storage helpers before introducing another persistence path. A cache fallback must not turn an authorization failure into apparent success.

Verify the affected operation with local fixtures or an authorized environment. Distinguish generating a SQL script from applying it, and a local result from a live database result.
