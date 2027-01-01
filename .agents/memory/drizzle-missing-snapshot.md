---
name: Drizzle migration without a snapshot
description: Avoid duplicate DDL when generating migrations after a manual migration omitted its snapshot.
---

When a prior manual SQL migration has no matching Drizzle snapshot, the next generated migration can emit DDL for schema changes that the manual migration already applied. Keep only the actual new schema delta in the generated migration before applying or committing it.

**Why:** Drizzle compares against the latest available snapshot, not the full effects of a journaled SQL migration with no snapshot. Duplicate table or index creation can make the next migration fail.

**How to apply:** After generation, compare the SQL with all intervening manual migrations and verify each statement is genuinely new before applying it to development or production.
