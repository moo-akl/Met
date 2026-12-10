# Search-snippet evidence — Photon public demo status and uptime

Searches run 2026-12-08. These snippets support only the claims they explicitly state; absence of a result is not proof that no incident occurred.

## Photon official demo
- URL: https://photon.komoot.io/
- Title: Photon, search-as-you-type with OpenStreetMap
- Search result: Describes Photon as a simple API for search and location-biased search; no status page or uptime history surfaced on the page.

## Bytevancer — Photon API monitor/catalogue
- URL: https://bytetools.bytevancer.com/public-apis/geolocation/photon-geocoder-api
- Title: Photon API — Free OpenStreetMap Geocoding with Autocomplete
- Search result: Reports that the endpoint was tested and returned HTTP 200 on 20 August 2026. This is a dated point-in-time check, not December 2026 uptime history or a continuous monitor.

## Grafana Labs — Photon dashboard
- URL: https://grafana.com/grafana/dashboards/24901-photon/
- Title: Photon
- Search result: Describes a dashboard using Prometheus metrics from komoot/photon. It is a generic software/metrics dashboard; the result does not establish access to production metrics for photon.komoot.io or publish public-demo uptime.

## shipapis — conflicting search-result snapshots
- URL: https://shipapis.dev/api/photon-api
- Search result snapshots varied: one called the Photon API “HEALTHY checked 4h ago” and another titled it “95.6% uptime”; a separate result said it was “UNMONITORED.”
- Fetched page: `research/sources/gapfill-photon-status-01-shipapis-uptime.md` states that the API was not yet on its probe schedule, had no published live status or uptime charts, and that uptime history would begin after the first probe. Do not use the inconsistent search-result uptime percentage as verified uptime evidence.

## Search for a recent operator incident
- Search query: “Have operators reported recent downtime for the Photon public API in December 2026?”
- Results: No operator incident report specific to photon.komoot.io or December 2026 surfaced. Search results included the official demo, historical project materials, and a general hosted-Photon article; this negative search result is not proof that no incident occurred.
