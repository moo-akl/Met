---
name: Canonical privacy policy
description: The authoritative public privacy policy URL and source of truth.
---

### Canonical URL

Serve Met’s public Privacy Policy at `https://met-app.org/privacy` from the API server. Keep app and outreach links pointed to this route; do not redirect it to a third-party hosted copy.

**Why:** The third-party hosted policy was stale and contradicted current visibility behavior, while its source was not editable in this repository. Serving the policy at Met's own route keeps the public copy aligned with code and testable.

**How to apply:** Update the API server's public policy page and verify that onboarding, paywall, store-facing, and outreach links continue to resolve to `met-app.org/privacy`.

### Legal identity

Do not name a registered legal entity or incorporation country in Met’s policies unless the user later supplies verified details. Met has not registered a company entity.

**Why:** The user stated that no company has been registered and there is no country to include.

**How to apply:** Use “Met” as the service name and omit registered-entity and incorporation-country claims from policies.
