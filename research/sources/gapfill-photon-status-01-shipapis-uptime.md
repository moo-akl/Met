Source: https://shipapis.dev/api/photon-api
Title: Photon API — free open data API (catalogued) · shipapis
Fetched: 2026-12-08T16:04:44.567Z

[Skip to content](https://shipapis.dev/api/photon-api#main)

ON PROBE SCHEDULE

We probe a documented GET and expect 2xx JSON — full uptime and health score. [Open provider docs ↗](https://photon.komoot.io/)

Uptime historystarts after first probe

**On our probe schedule.** Uptime charts appear after the first check lands.

Example responsefrom provider docs — not verified by us

COPY

```
GET https://photon.komoot.io/status

{
  "status": "Ok",
  "import_date": "2026-06-27T22:59:58Z",
  "version": "1.2.0",
  "git_commit": "c6dc628a"
}
```

Call itcurl · fetch · python

CURLFETCHPYTHON

COPY

```
curl "https://photon.komoot.io/status"
```

COPY

```
const res = await fetch("https://photon.komoot.io/status");
const data = await res.json();
console.log(data);
```

COPY

```
import requests

res = requests.get("https://photon.komoot.io/status")
print(res.json())
```

▶ Run it — live from your browser

```

```

Endpoints · 3On schedule [FULL DOCS ↗](https://photon.komoot.io/)

●On schedule — GET /status awaits first probe

GET`/status`PROBEDCOPY URL

Photon API — Open source geocoding built on OpenStreetMap

GET`/health`COPY URL

Health check — confirms the service is up.

GET`/ping`COPY URL

Lightweight ping endpoint.

**Machine-readable spec**

We probe a documented GET and expect 2xx JSON — full uptime and health score. Export includes every documented route below.

Copy JSON

Response-shape history

**Not tracked yet.** Shape-change history starts once this API joins our probe schedule.

## Photon API: common questions

### Is Photon API free to use?

Yes — Photon API is a free open data API. Free tier: Free — limits not published. Whether the free tier allows commercial use is unclear — check the provider docs.

### Does Photon API need an API key?

No — Photon API needs no API key or signup. You can call it straight away; rate limits still apply (Unpublished).

### Can I call Photon API from the browser?

Yes — Photon API returns CORS headers over HTTPS, so front-end code can fetch it directly with no backend proxy. Use the fetch snippet on this page, or hit "Run live" to try it now.

### Is Photon API up right now?

Photon API is catalogued but not yet on our probe schedule, so we don't publish a live status for it. Check the provider's own status page or docs for its current state.

`esc`

KEYBOARD `esc`

`/` focus search

`⌘K` command palette

`← →` switch snippet tabs

`esc` close · clear

`?` this help