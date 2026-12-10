---
name: Activity location search costs
description: Provider policy for location lookup in member Plans, Hangouts, and Events.
---

Use the phone's built-in geocoder first on iOS and Android, then fall back to Photon when there are no usable matches. Use Photon directly on web. Do not switch activity location search to Google Places without explicit approval.

**Why:** The user asked for a no-cost place search. Google Places Text Search can charge after its monthly no-cost cap, while native geocoding and Photon avoid billing Met's Google Cloud project for those lookups.

**How to apply:** Keep the provider order and matching privacy disclosures aligned. Device geocoder coverage can vary by OS, device, and region; preserve the Photon fallback and do not claim native results are guaranteed.
