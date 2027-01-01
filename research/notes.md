# Research Notes: Met Dating Flow and Competitive Review

**Status:** cross-checking
**Depth:** Deep

## Plan

- **Question:** How strong and complete is Met Dating’s end-to-end experience, and where does it stand against established dating apps?
- **Scope:** Review onboarding, profile creation/editing, discovery/location/filters, swipe and matching, likes/passes, messaging, safety, reviews/trust, notifications, and settings; compare publicly documented features of Tinder, Bumble, Hinge, and a limited Thailand/SEA set. Excludes private analytics, interviews, and live device testing.
- **Audience:** Met product owner; practical product recommendations.
- **Deliverable:** Written report with strengths, weaknesses, competitor comparison, prioritized recommendations, citations, and limitations.

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Met flow, screens, and product logic | done | project source and tests |
| 2 | Discovery, matching, and profile patterns | done | 13 public sources |
| 3 | Safety, verification, and trust patterns | done | 9 public sources |
| 4 | Messaging, matches, and user controls | done | 15 public sources |
| 5 | Thailand / Southeast Asia context | done | 10 public sources |

## Coverage Checklist

- [x] What is the actual Met Dating journey from setup through chat, and where are the handoffs unclear?
- [x] Which parts of Met’s trust-led positioning are genuinely differentiated and supported by product behavior?
- [x] How does discovery work in practice, including distance, filters, and candidate availability?
- [x] How do user-facing flows compare with leading apps on profiles, matching, messaging, safety, and controls?
- [x] Which weaknesses present the highest user, trust, retention, or operational risk?
- [x] What should Met fix first, and what can wait?
- [x] What market or competitive conclusions are uncertain due to missing local data?

## Findings Log

_[@key] markers reference sources in research/sources.json; they become numbered citations in the final report._

### Met product and code review

- Onboarding includes a Dating with trust slide. Setup is opt-in and three-step: age/gender/photos/shared bio and interests; preferences; up to three prompts. Adult confirmation is explicit. Source: artifacts/met/app/onboarding.tsx and DatingProfileSetup.tsx.
- Discovery uses current device location. Server eligibility requires active profiles, fresh candidate presence, mutual gender/age preferences, and excludes already-swiped, actively matched, and blocked pairs. It returns up to 100 profiles, Spotlight first, then nearest. No maximum-distance predicate exists. Source: artifacts/api-server/src/routes/dating.ts.
- maxDistanceKm is stored and submitted, but the form has no visible control and the candidate query does not read or apply it. The form default is 25 km while database/API defaults are 50 km. Source: DatingProfileSetup.tsx, dating.ts, and lib/db/src/schema/dating.ts.
- The interface describes nearby profiles and shows approximate distance. The API rounds coordinates to two decimal places and expires presence after 20 minutes; distance display is capped at 100 km, so a farther profile can still show 100 km. Source: dating.ts, datingMatching.ts, and English locale strings.
- Candidate cards include photos, name/age/distance, Trust Score, verification badges, bio, interests, prompts, Like/Pass, and report/block. The profile preview exposes additional profile content. Swipes use Reanimated/Gesture Handler and optimistic removal with restore on error. Source: artifacts/met/app/(tabs)/dating.tsx.
- A mutual Like opens a separate Dating chat. Ongoing Dating matches are in the Connections tab under Dating; real-life Met connections and Dating matches have separate histories and chats. No pre-match message action appears on the reviewed discovery card. Source: connections.tsx and connectionSections.ts.
- Settings expose profile/preferences, profile preview, optional photo comparison, optional government-ID review, Trust Score information, pause/resume, and Leave Dating. The current setup has no distance control. Source: SettingsSheet.tsx and DatingProfileSetup.tsx.
- Plus/Pro expose Likes You and recent-pass rewind; exact pricing and usage quotas are not assessed here. Source: dating.tsx.
- Trust Score starts at 100 even with zero reviews, adds 20 for a current approved Dating photo comparison, and changes with weighted positive/negative reviews. The calculator has no score cap and aggregation does not filter reviews by context. The compact discovery badge hides review count, so 100 may appear as a strong score without evidence. Source: reviewRecalc.ts, engagement.ts, and DatingTrustScore.tsx.
- Meeting reviews allow one submission and one edit, but new submissions require a recorded encounter and 30 minutes of recent overlapping same-place check-in sessions within 24 hours. The prompt is notification-driven, so an encounter notification can lead into a review flow that reports ineligibility. Source: engagement.ts, ReviewModal.tsx, and encounter notification routing.
- Setup offers Woman, Man, and Non-binary, while the API type also includes Another. This appears to be an unfinished inclusive option in the UI. Source: DatingProfileSetup.tsx and datingMatching.ts.

### Competitor research

- Tinder, Bumble, and Hinge document age/distance controls. Hinge offers a radius and an outside-preference option; Bumble documents filters and an outside-range fallback; Tinder describes distance/age settings and Dealbreaker toggles. This makes Met’s ineffective max-distance field a clear product gap. [@tinder-discovery] [@bumble-filters] [@hinge-location]
- Hinge supports three profile prompts and reordering; Bumble says prompts express personality and help matches start conversations. Met supports up to three answers from six prompt types but the reviewed flow has no Like-with-comment action. [@hinge-prompts] [@bumble-prompts] [@hinge-likes]
- Hinge documents profile-inspired conversation suggestions; Bumble documents a 72-hour message timer with extend/rematch controls; Met has text chat without a pre-match message action or visible timer. These are product tradeoffs rather than automatically required features. [@hinge-convo-starters] [@bumble-expired-matches] [@hinge-match-chat]
- Competitors describe location/privacy controls and report/block options. Met includes pause, block, and report, but lacks an effective radius control and no contact-based avoidance control was found in the reviewed settings. [@tinder-hide-profile] [@bumble-incognito] [@hinge-pausing] [@bumble-reporting] [@bumble-blocking]
- Verification checks have limited scope. Tinder says photo verification does not confirm every profile claim; Bumble describes its ID check as checking age and photo. Met has manual photo and government-ID review badges, but should explain exactly what each check proves and does not prove. [@tinder-photo-verification] [@bumble-id-verification] [@hinge-safety]

### Thailand / SEA evidence and gaps

- A 2025 online cross-sectional survey of 442 MSM in Thai urban areas is not representative of all Dating users. It documents associations between negative app experiences and mental-health outcomes; it cannot establish population prevalence or feature preferences. [@thai-msm-dating-study]
- A 2024 Thai qualitative romance-scam study and eSafety guidance support user caution and clear safety controls. Tinder reports a Thailand Face Check rollout and a commissioned survey; treat its survey finding as company-reported, not independent demand evidence. [@thai-romance-scam-study] [@esafety-online-dating] [@tinder-thai-face-check]
- Google Play metadata confirms a ThaiFriendly listing with a Thailand-specific proposition. Listing downloads and reviews are not Thailand-only active usage or market share. [@thaifriendly-play]
- No comparable, dated, independent Thailand market-share or user-preference data was found. Treat local recommendations as hypotheses to validate.

## Conflicts & Open Questions

- Competitor features and subscriptions vary by country and app version. Official help pages are primary evidence of company-stated behavior, not independent proof of availability for every user.
- Thai safety research covers limited samples and does not establish general Thai user preferences. Tinder survey claims are company-reported.
- We reviewed source and test coverage, not a signed-in live build or physical-device UX; actual runtime layout, local rollout, and usage outcomes remain unverified.

## Gaps

- General Thai dating-app user interviews or representative data: not found; recommendations should remain hypotheses to validate.
- Current Android/iOS live build visual flow: not inspected interactively; this is a code-backed review.
- Exact Hinge, Tinder, and Bumble feature availability in every country: not established by the reviewed company sources.
