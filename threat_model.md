# Threat Model

## Project Overview

Met is an Expo mobile social app with an Express API, PostgreSQL, and Firebase
services. Dating discovery uses authenticated requests and short-lived, coarse
location cells to find nearby opted-in profiles.

## Assets

- **Account identity and profile data** — authentication, dating preferences,
  photos, and profile details must remain scoped to the signed-in user and
  authorized discovery results.
- **Location data** — Dating discovery receives device coordinates, but should
  persist only a rounded cell for a short time and expose only approximate
  distance buckets. Location queries must not reveal coordinates through logs.
- **Relationship data** — likes, matches, blocks, and Dating chat access require
  mutual consent and must not be exposed to unrelated users.
- **Application secrets and service access** — database, Firebase, session, and
  provider credentials grant access to user and service data.

## Trust Boundaries

- **Mobile app to API** — authenticated clients still control request parameters,
  including submitted coordinates; the server must validate and limit them.
- **API to PostgreSQL** — the API stores profiles, relationship state, and
  expiring coarse Dating presence. Queries must preserve user authorization and
  the short presence lifetime.
- **API to Firebase** — Firestore mirrors selected Dating match/chat state. The
  API must synchronize that state without granting access from client claims.
- **Authenticated to public access** — profile discovery and relationship routes
  require server-verified identity; client-side controls are not authorization.

## Scan Anchors

- Production API routes: `artifacts/api-server/src/routes/`
- Dating discovery and matching: `artifacts/api-server/src/routes/dating.ts`,
  `artifacts/api-server/src/lib/datingMatching.ts`
- Request logging and rate limits: `artifacts/api-server/src/app.ts`,
  `artifacts/api-server/src/middlewares/rateLimit.ts`
- Mobile Dating client: `artifacts/met/app/(tabs)/dating.tsx`
- Development-only component previews: `artifacts/mockup-sandbox/`

## Threat Categories

### Spoofing

An authenticated user can submit coordinates that do not come from the device's
current GPS reading. Authentication proves account identity, not location.
Treat coordinates as untrusted, reject implausible rapid relocations, and rate
limit discovery requests. Do not claim device location is cryptographically
verified.

### Tampering

Malformed, out-of-range, or rapidly changed coordinates could manipulate
discovery results or support geographic probing. Validate coordinates on the
server, compare fresh updates against the previous coarse cell, and calculate
discovery distances from the rounded coordinate rather than the raw request.

### Information Disclosure

Raw coordinates in request logs, API responses, or persistent history could
expose a person's movements. Request logs must omit query strings; Dating
presence must contain only rounded coordinates, expire quickly, and never
include exact coordinates in discovery responses.

### Denial of Service

Repeated location queries can consume database resources and enumerate profiles
across regions. Apply authenticated-user and IP request limits, bound discovery
results, and avoid storing a sequence of location updates.

### Elevation of Privilege

A client could try to discover profiles outside its authorized Dating audience
or use another user's identifier to affect their location. The API must derive
the requesting user from authentication, require active Dating profiles, and
enforce mutual preferences, blocks, and distance limits server-side.
