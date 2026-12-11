---
name: CodeQL rate-limit findings
description: How to triage missing-rate-limiting alerts against the API's custom middleware.
---

The current CodeQL `js/missing-rate-limiting` analysis does not recognize the API's custom global or route-level rate-limit middleware. It can report routes that are already rate-limited.

**Why:** A successful scan continued to report API routes covered by the app-wide IP cap and custom per-user limiters.

**How to apply:** Verify every finding is mounted behind the global limiter before dismissing it as a false positive. Add per-user limits to sensitive writes that need protection against users rotating IPs. Dismiss only the verified rate-limit findings with a comment explaining the global middleware; leave unrelated CodeQL rules open.
