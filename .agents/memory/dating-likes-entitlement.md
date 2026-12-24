---
name: Dating likes entitlement
description: Product access and privacy rules for the Dating Likes You list.
---

Only active Dating profiles on Met Plus or Pro can read incoming liker profiles. Free members should see the upgrade path but must not receive liker profile data. The API response is private and non-cacheable; the mobile client must remove saved liker results when the account, subscription, or Dating profile is no longer eligible. Liker results must preserve active-profile eligibility and exclude mutually incompatible pairs, blocks, reports, and active matches.

**Why:** The user chose Likes You as a benefit for both Plus and Pro, not Free, and expects the list to respect Dating safety and privacy exclusions.

**How to apply:** Keep entitlement enforcement on the server, use Plus/Pro together, clear client caches on entitlement or identity changes, and retain the upgrade route for Free members.
