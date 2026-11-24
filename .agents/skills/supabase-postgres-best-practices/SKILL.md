---
name: supabase-postgres-best-practices
description: "Guide PostgreSQL schema, migration, RLS, index, and query-performance changes; read only rules relevant to the database operation."
license: MIT
metadata:
  author: supabase
  version: "1.1.1"
  organization: Supabase
---

# PostgreSQL Guidance

Read the relevant rule before changing a database object or authoring its migration. For application-only work that does not change SQL or database behavior, this reference is usually unnecessary.

| Operation | Rule files |
| --- | --- |
| Tables, columns, and constraints | `references/schema-*.md` |
| Row access and tenant isolation | `references/security-*.md` |
| Query plans and indexes | `references/query-*.md` |
| Locking and concurrent writes | `references/lock-*.md` |
| Pooling and connection exhaustion | `references/conn-*.md` |
| Pagination and batching | `references/data-*.md` |
| Diagnostics | `references/monitor-*.md` |
| Specialized PostgreSQL features | `references/advanced-*.md` |

Use `rg --files references` to find the specific rule; prefixes are selectors. The category index is [references/_sections.md](references/_sections.md).

Preserve the actual ownership and authorization model. Validate schema changes and rollout compatibility, and choose checks that establish the intended behavior. Use a query plan before claiming a performance improvement.

Follow the repository's database workflow and authorization requirements in `AGENTS.md`; generating a migration does not authorize applying it to a live database.
