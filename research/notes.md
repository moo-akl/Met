# Research Notes: Photon Search Reliability

**Status:** completed
**Depth:** Deep

## Plan

- **Question:** What caused missing Hangout place suggestions, and which safe, affordable fixes fit Met's current API/mobile architecture?
- **Scope:** Verify the observed timeout, distinguish outage from app/network causes, compare Photon operations, hosted alternatives, self-hosting, and user-entered fallbacks; include pricing, privacy, terms, coverage, and release path.
- **Audience:** Met product owner and engineering team.
- **Deliverable:** Cited decision report at `research/photon-location-search.md`, with a ranked option table, recommendation, limitations, and verification steps.

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Photon service behavior, support, and availability guarantees | done | 10 |
| 2 | Failure diagnosis in Met's request path | done | 6 |
| 3 | Hosted autocomplete alternatives, pricing, and data terms | done | 14 |
| 4 | Self-hosting Photon and operating OpenStreetMap data | done | 10 |
| 5 | Free-provider and manual-entry fallbacks, including policy constraints | done | 9 |

## Coverage Checklist

- [x] What exactly is confirmed about the timeout, and what remains unknown?
- [x] Does Photon provide an availability guarantee or a published request quota for its public demo?
- [x] What tests would distinguish Photon outage, throttling, DNS/egress failure, slow responses, and app/auth issues?
- [x] Which hosted providers support place autocomplete, and what do their current free tiers and overage prices say?
- [x] What user search text or location data would each option send to a provider, and what storage/use restrictions apply?
- [x] What hardware, data refresh, operations, and cost does self-hosting Photon require?
- [x] Which free OpenStreetMap-based options are suitable for autocomplete, and which policies rule out keypress-driven use?
- [x] Which options can improve existing installed apps through API-server changes alone, and which require a new mobile build?

## Findings Log

Source-key markers reference records in `research/sources.json`; the final report renders them as numbered citations.

### Photon service and failure diagnosis

- The current Photon README limits use of the public demo to “very occasional searches,” says all other uses should run a private instance, and disclaims availability guarantees. A Dec 7, 2026 commit replaced stronger older wording that mentioned a “reasonable limit” and throttling/bans; neither version publishes a numeric quota [@photon-repo] [@photon-demo-policy-commit].
- Historical maintainer/user reports describe slowdowns, abuse-related blocking, and connection failures in 2025. They show plausible failure modes, but they do not prove the cause of Met’s current symptom [@photon-issue-867] [@photon-issue-910] [@photon-issue-976].
- Local app-server logs recorded three event-location requests returning 503 after about 8.2 seconds. The server applies an 8-second timeout to Photon and converts all provider exceptions/non-2xx responses into its own 503; the 503 is not evidence that Photon returned HTTP 503.
- Direct workspace probes to both Photon `/api` and `/status` timed out without response bytes after 20 and 15 seconds. In the `/status` probe, DNS, TCP, and TLS setup completed quickly, but no first HTTP byte arrived. This points to a stall after TLS in the observed path, but does not identify whether Photon, a network/egress layer, or another intermediary is responsible.
- An unauthenticated request to Met’s production route returned 401, confirming the route exists; an authenticated production search has not been tested. Therefore the evidence confirms a local timeout symptom, not a production outage or a single root cause.

### Gap-fill: current public Photon demo availability

- The targeted searches found no official Photon/Komoot status page or published public-demo uptime history. A 2025 maintainer response in the Photon issue tracker said the demo was run separately and had no status page or graphs at that time [@photon-issue-910].
- A third-party Photon API catalogue describes `/status`, `/health`, and `/ping` checks, but its fetched page says photon.komoot.io had not yet entered its probe schedule and it publishes no live status or uptime chart [@shipapis-photon]. Search-result snippets for this same catalogue conflicted (95.6% uptime / healthy versus unmonitored), so the percentage is not treated as verified uptime. A separate catalogue reported one HTTP 200 check on 2026-08-20, which is only a dated point-in-time check [@bytevancer-photon].
- A Grafana Photon dashboard exists for Prometheus metrics, but search results do not show that it monitors Komoot’s public demo or provides public-demo uptime history [@grafana-photon-dashboard].
- No operator report of photon.komoot.io downtime in December 2026 surfaced in the targeted searches. This is an absence of located evidence, not evidence that the service had no incident. ChibiGeo’s December 1, 2026 article says the public instance has no availability guarantee, but it does not report December downtime [@chibigeo-hosted-photon].
- Fetched pages: `research/sources/gapfill-photon-status-01-shipapis-uptime.md`; `research/sources/gapfill-photon-status-02-chibigeo-hosted-photon.md`. Search-only snippets: `research/sources/gapfill-photon-status-snippets.md`.

### Alternatives and constraints

- Geoapify documents up to 3,000 free credits/day, one credit per autocomplete request, and a free-plan limit of up to 5 requests/second. Its product page says results can be stored with attribution and describes production use within limits; its Terms require OSM and Geoapify attribution, leave some production limits subject to confirmation, and reserve the right to suspend service or apply overage charges. Confirm these details and disable any paid spillover before production use [@geoapify-pricing] [@geoapify-pricing-details] [@geoapify-autocomplete] [@geoapify-autocomplete-docs] [@geoapify-terms].
- Google Places Autocomplete has a listed 10,000-request monthly free usage cap, then per-1,000 pricing; sessions and any Place Details request affect the actual bill. Google permits retaining Place IDs, but its Places policies restrict caching/storing other content and require attribution, a publicly accessible privacy policy, and terms. The app stores event coordinates for ongoing use, so this is a material policy fit to resolve before choosing Google [@google-places-pricing] [@google-places-billing] [@google-places-sessions] [@google-places-policy].
- Mapbox Search Box supports suggest/retrieve autocomplete and requires a per-search session token; the provider says returned Search Box data is temporary unless storage is separately authorized. This conflicts with Met’s long-term event coordinate storage unless the correct product/contract permits it [@mapbox-searchbox] [@mapbox-pricing].
- Public Nominatim is not permitted for client-side autocomplete and has a maximum application-wide rate of one request per second. A deliberately user-submitted single lookup may be a separate constrained design, but it is still a shared community service and not the recommended drop-in replacement [@nominatim-policy].
- A text-only fallback would change product behavior: the current Hangout form blocks saving without a selected result and sends the provider result’s place ID and coordinates; the app uses coordinates for nearby/distance features. The current mobile UI must change to offer unverified text, and a new EAS build would be needed.
- Provider changes made behind the existing API route can preserve the response shape and avoid a mobile build; client UI changes require a new build because Met has no Expo OTA update path.

## Conflicts & Open Questions

- The local Photon timeouts may reflect a temporary upstream outage, request throttling, workspace/API-server egress, DNS/TLS/connectivity, or another network cause; no authenticated production trace or provider status notice confirms which.
- Photon does not publish a numeric request quota for the public demo; the current README limits use to “very occasional searches,” after a Dec 7 policy revision removed earlier “reasonable limit” and throttling/banning wording [@photon-repo] [@photon-demo-policy-commit].
- Provider pricing/free allowances vary by region, billing account, request design, and publication date; verify primary pricing sources and flag assumptions.
- Photon `/status` is documented as a health check, but the provider publishes no formal uptime service and this workspace did not receive a response from either `/status` or `/api` [@photon-api] [@shipapis-photon].
- Historical user reports show past slowdowns/access blocks; they do not prove a current global Photon outage [@photon-issue-867] [@photon-issue-910] [@photon-issue-976].
- Nominatim's public endpoint explicitly prohibits client-side autocomplete; its policy applies to `nominatim.openstreetmap.org`, not self-hosted/other-operated instances [@nominatim-policy].
- Current search-result and vendor pages show hosted options with free usage caps, but caps are not uptime guarantees and live terms/pricing must be rechecked before use [@geoapify-pricing] [@google-places-pricing] [@mapbox-pricing].

## Gaps

- Current Photon status and root cause -> no authenticated production trace or authoritative current outage notice found; keep this as a limitation.
- Photon public-demo uptime in December 2026 -> no official status page, authoritative uptime history, or operator incident report found; third-party evidence is sparse and inconsistent.
- Exact alternative-provider pricing and storage restrictions -> primary vendor pages fetched; volatile caps/rates still need rechecking at approval time.
- Production request path -> production authentication is unavailable in this investigation; report this as a limitation and provide a safe reproduction plan for the owner.

## Final Report

- Decision report completed at `research/photon-location-search.md`.
- The report cites 36 distinct sources and keeps the local timeout evidence separate from the unverified production root cause.
- No provider, privacy disclosure, credentials, app behavior, or production service was changed.

## Gap-fill: illustrative planet-scale Photon hosting cost

**Question:** What illustrative recurring cloud costs should be budgeted for a self-hosted planet Photon instance in Singapore?

**Search date:** 2026-12-08. Searches covered Singapore 64-GB VM list prices, AWS EC2 in `ap-southeast-1`, Google Compute Engine `n2-highmem-8` in `asia-southeast1`, and separate disk/network charges.

### Findings

- Photon’s current upstream requirements say a planet-wide database needs about 95 GB of disk, grows about 10% annually, and strongly recommends SSD (NVMe preferred) and at least 64 GB RAM. This sets a minimum resource baseline, not a complete production capacity plan [@photon-repo].
- **AWS:** `r7i.2xlarge` is a plausible 8-vCPU/64-GiB match, but the official EC2 On-Demand page fetch did not expose its Singapore rate. It also directs users to EBS pricing for disks; the general transfer examples returned by that page are for Ohio, not Singapore. Thus no verified AWS Singapore hourly or monthly total is stated here. Official fetched source: `research/sources/gapfill-selfhost-cost-01-aws-ec2-pricing.md`.
- **Google Cloud:** `n2-highmem-8` is the requested 8-vCPU/64-GB configuration. The official VM instance pricing page fetch confirms N2 is billed by vCPU and memory separately and excludes disk, images, and networking; it did not expose the Singapore rate. Thus no verified Google Singapore hourly or monthly total is stated here. Official fetched source: `research/sources/gapfill-selfhost-cost-02-google-compute-pricing.md`.
- For a transparent monthly compute comparison, use 730 VM-hours (24×365/12) and apply the current regional on-demand rates from each provider’s calculator/pricing export. Add SSD capacity beyond the 95-GB index minimum for OS, logs, temporary import/update space, and growth; include snapshots/backups if used. The right-size disk and their billed rates must be explicit assumptions.
- Include public IPv4/static address and load-balancer charges if applicable, plus internet egress for geocoding responses and any downloads/replication that are billable. Inbound data transfer is commonly free, but check current regional rules. Egress cannot be estimated without response volume and destination mix. Do not treat Photon index-download/import traffic as necessarily free without checking the source and cloud network path.
- **Budget conclusion:** a defensible exact 2026 all-in Singapore monthly price could not be verified from the official pages surfaced/fetched in this pass. Treat any single monthly total as unverified until instance, storage, snapshots, and outbound GB are entered into the AWS and Google calculators. This closes the specification gap but not the exact-rate gap.

### Search-result-only evidence

Additional page snippets and URLs are recorded in `research/sources/gapfill-selfhost-cost-snippets.md`; they were not fetched and should not be treated as primary evidence for an exact bill.

### Conflicts & open questions

- AWS’s fetched price page did not supply the `ap-southeast-1` price for the matched 64-GiB instance. A US-region sample or third-party region listing cannot safely substitute for that rate.
- Google’s fetched page explains its pricing model but sends readers to specific pricing pages/calculators for machine-family pricing. Singapore's regional rate remains to be confirmed.
- No workload throughput, expected query volume, output payload size, data-transfer destination mix, import/update method, retention policy, or production availability target was supplied. These affect the all-in estimate and potential need for a second node.
