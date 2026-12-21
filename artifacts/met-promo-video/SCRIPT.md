# Met short films — clear-screen revision

## Creative treatment

- **Promise:** See the actual app flow at a glance: an idea becomes an editable plan; a friend invite survives sign-in and opens the plan.
- **Identity:** Existing Met mark, leaf-green `#3DCC44`, warm paper and forest surfaces; Fraunces display and DM Sans interface lettering.
- **Hero:** The complete app screen, shown as one large, upright phone interface with its frame and all content kept inside the 9:16 safe area.
- **Motion:** Field-by-field reveals, restrained focus pulses, and a carried rounded screen-frame outline at each handoff.
- **Arc:** Clear screen first, then one meaningful state change at a time; each clip moves from a complete starting screen to the flow result.
- **Payoff:** The last UI state stays readable while a gentle screen-frame pulse initiates the loop handoff.

## Revision intent

The previous compositions put a large marketing headline above a small phone, making the actual app screen partial and difficult to read. The revision removes the oversized headline blocks, enlarges the complete phone to 88% of the canvas width and 83% of its height, and keeps every explanatory line and app state inside the screen. Top labels are limited to a compact brand and scene indicator. Screens remain upright and uncropped; motion focuses the eye on one interface change at a time.

## Quick Draft — `?clip=quick-draft`

**Format:** Vertical 9:16. **Runtime:** 18.00 seconds. **Audience:** People turning a casual idea into a plan. **Takeaway:** Quick Draft makes a small local draft from the user’s words; its fields remain editable and the user makes the final venue selection.

### Timeline overview

| Time | Focus | Motion / composition | Handoff |
|---|---|---|---|
| 00:00–00:06 | Idea input | Complete composer screen nearly fills frame; sentence and action are readable together | Rounded screen outline pulses into the next full-screen app state |
| 00:06–00:12 | Parsed draft | Full New Plan screen; title, time, place cue and caveat arrive in sequence | Place-cue screen outline carries into edit form |
| 00:12–00:18 | User review | Full Edit Plan screen; location text and review instruction remain visible with Save draft | Screen frame scales inward to opening composer geometry for loop |

### Shot 01 / 00:00–00:06 / 6.00s — “Plans begin as a sentence.”

- **Purpose:** Show the real input and create action immediately, with the whole app screen visible rather than subordinated to a poster headline.
- **Exact content:** Compact top label: “met” and “Quick Draft · 01 / 03”. App screen: “Make a plan”; “A little idea is enough to begin.”; “Your idea”; `Let’s have coffee at Sunroom Cafe tomorrow at 9 pm`; “Words stay yours.” changes to “Ready to shape it.”; “No blank-page stare. Just say what you mean.”; “Create draft”; “A quick draft, made locally.”
- **Composition:** Warm paper background. Full upright phone centered at x=6%, y=12%, width 88%, height 83%; all edges remain visible. Compact brand/step label outside the phone; generous screen padding inside. Input, helper copy, and button occupy separate stacked rows with no overlap. The input text is the largest element in the app interface.
- **Artistic idea:** Turn the sample sentence into a tangible, editable input surface; its green focus border ties the cursor and create action into one product-led visual.
- **Timed choreography:** 0.00s: complete interface and brand label are already visible. 0.50s: composer border takes focus and cursor blinks. 1.45s: helper changes to “Ready to shape it.” 2.70s: “Create draft” compresses and releases. 4.05s: local-processing note resolves under the action. 5.05s: rounded green screen-frame outline brightens and expands slightly; the frame remains in motion through 6.00s.
- **Transition contract:** The full phone silhouette remains the visual carrier; the outline pulse overlaps the incoming dark New Plan scene while the field changes from warm paper to forest. No blank wipe or crop.
- **Assets / technique:** Existing `public/images/met-app-icon.png`; CSS interface and phone shell; Framer Motion transform/opacity; `useSceneTimer` at 500, 1450, 2700, 4050, and 5050ms.
- **Sound intent:** Existing instrumental `public/audio/bg_music.mp3`; no VO or SFX. Cut alignment is unverified.

### Shot 02 / 00:06–00:12 / 6.00s — “A sentence takes shape.”

- **Purpose:** Show exactly what the draft derives, and clearly distinguish a place cue from a confirmed venue match.
- **Exact content:** Compact top label: “met” and “Quick Draft · 02 / 03”. App screen: “Quick Draft”; “New plan”; “Draft”; “A small draft from your own words.”; “Title / Coffee”; “When / Tomorrow · 9:00 PM”; “Place cue / Sunroom Cafe”; “From your words. Editable text—not a confirmed venue match.”; “Title · time · place cue”.
- **Composition:** Forest-green surround with the same complete centered 88%-wide, 83%-high phone. Three warm-paper fields stack vertically with comfortable spacing; information note and recap remain fully inside the visible display. No overlaid headline competes with the fields.
- **Artistic idea:** The plan takes shape in reading order: title, time, then place cue; the green-tinted time row briefly draws focus, while the explicit caveat is kept in the same app screen.
- **Timed choreography:** 0.00s: screen frame and New Plan header are on screen at scene entry. 0.50s: Coffee field settles. 1.35s: time field arrives. 2.20s: Sunroom Cafe place cue appears. 3.15s: editability/venue caveat resolves. 5.05s: the screen outline brightens and expands to bridge into Edit your plan; all fields remain visible through the transition.
- **Transition contract:** The whole rounded screen frame is carried into shot 03; warm-paper app interior matches, with the surrounding forest field yielding to paper. The incoming screen continues from “place cue” into “Location text.”
- **Assets / technique:** CSS-native app fields, existing Met mark, no API/model calls; deterministic `useSceneTimer` at 500, 1350, 2200, 3150, and 5050ms.
- **Sound intent:** Existing instrumental continues; no generated or paid media and no beat-alignment claim.

### Shot 03 / 00:12–00:18 / 6.00s — “You review. You decide.”

- **Purpose:** Show the editable location value and make clear the user must review/select a venue before saving.
- **Exact content:** Compact top label: “met” and “Quick Draft · 03 / 03”. App screen: “Edit your plan”; “Coffee”; “Draft”; “Starts / Tomorrow · 9:00 PM”; “Location text / Sunroom Cafe”; “Review & select”; “Choose the venue that feels right. The place cue is editable text, not a venue confirmation.”; “Save draft”; “You review. You decide. · Your words. Your plan.”
- **Composition:** Full centered phone at the same scale as the preceding shot. Title/time/location and review note appear as distinct screen rows; the Save draft action and final line remain inside the screen, not clipped below it.
- **Artistic idea:** The place cue resolves into a highlighted editable text field, while a warm review note sits directly beneath it, clarifying responsibility without implying an automatic venue match.
- **Timed choreography:** 0.00s: edit form frame is already in the safe area. 0.50s: editable field appears with the cue as its value. 1.35s: location row receives a single focus pulse and check. 2.45s: review/select caveat opens beneath the field. 3.65s: Save draft settles into view and the tagline resolves. 5.05s: green rounded screen outline pulses inward toward the initial composer frame; keep the form legible during the loop handoff to 6.00s.
- **Transition contract:** The last 0.95s uses the full screen frame as the loop carrier. It scales inward toward the same frame position used by shot 01; no empty field or text-only end card.
- **Assets / technique:** Existing app mark; CSS-authored edit form and text-only place cue; Framer Motion transform/opacity; `useSceneTimer` at 500, 1350, 2450, 3650, and 5050ms.
- **Sound intent:** Existing instrumental. No VO/SFX; loop alignment remains unverified.

## Plan invitation — `?clip=invite-plan`

**Format:** Vertical 9:16. **Runtime:** 18.00 seconds. **Audience:** A friend opening a personal Plan invitation, including a recipient who must sign in first. **Takeaway:** A valid friend invitation is retained through sign-in, accepted automatically, and opens Plan details with the host’s welcome note. This is the direct friend-invite path, not an invite requiring host approval.

### Timeline overview

| Time | Focus | Motion / composition | Handoff |
|---|---|---|---|
| 00:00–00:06 | Invitation arrives | Complete invitation screen with real cover, sender, time, note and Open action | Full-screen outline carries into sign-in |
| 00:06–00:12 | Sign-in and acceptance | Complete sign-in screen; identity and invitation acceptance state appear in order | Acceptance outline resolves into Plan details screen |
| 00:12–00:18 | Plan details | Full details screen, host and welcome note visible together | Screen outline scales toward invitation geometry for loop |

### Shot 01 / 00:00–00:06 / 6.00s — “Good plans find their people.”

- **Purpose:** Make it immediately clear that Maya invited Eli to Coffee at Sunroom Cafe, and show the complete invitation screen.
- **Exact content:** Compact top label: “met” and “Plan invitation · 01 / 03”. App screen: “Invitation”; “A friend made a plan”; “Friend plan”; “Maya invited you”; “Coffee at Sunroom Cafe”; “Maya”; “Tomorrow · 9:00 PM”; “Open”; “I saved you a spot by the window.”; “Invite received”.
- **Composition:** Warm paper surround and a centered complete phone at 88% width and 83% height. The supplied Sunroom Cafe cover sits inside the screen, followed by Maya’s sender/time row, readable welcome note, and Open action. No headline covers or pushes the interface below frame.
- **Artistic idea:** One coherent invitation: image, title, host, time, and window-seat note all describe the same fictional demo Plan. The Open action is the only bright green control.
- **Timed choreography:** 0.00s: full invitation screen is visible. 0.50s: the cover image settles into its frame. 1.55s: Maya’s note appears. 2.85s: Open receives one restrained tap pulse. 4.05s: “Invite received” becomes clear. 5.05s: the phone’s rounded outline brightens and expands as the screen transitions toward sign-in.
- **Transition contract:** Carry the phone outline and the invitation’s rounded card geometry through the cut. Warm-paper field changes to forest; the next screen explicitly explains that the valid invitation stays with Eli.
- **Assets / technique:** Fictional demo host Maya and guest Eli; supplied `public/images/sunroom-cafe-cover.jpg`; existing Met mark; CSS phone/app screen; `useSceneTimer` at 500, 1550, 2850, 4050, and 5050ms.
- **Sound intent:** Existing instrumental `public/audio/bg_music.mp3`; no VO/SFX.

### Shot 02 / 00:06–00:12 / 6.00s — “Sign in. Come right back.”

- **Purpose:** Show the interrupted-but-preserved path when the recipient is not signed in and the valid direct friend invitation’s automatic acceptance.
- **Exact content:** Compact top label: “met” and “Plan invitation · 02 / 03”. App screen: Met mark; “Welcome to Met”; “Sign in to continue to Maya’s plan. Your invitation stays with you.”; “Demo account / Eli Rivera”; “Continue”; “Valid invite accepted”; “Returned to the plan automatically”; “Invite → Sign in → Accepted”.
- **Composition:** Forest surround and complete centered phone. Sign-in details sit inside the screen with generous separation; acceptance appears below Continue without covering the sign-in content. The route summary stays in the screen’s lower safe area.
- **Artistic idea:** The screen changes state instead of cutting to an abstract success card: a small green check enters below the visible sign-in action, then the route summary confirms what happened.
- **Timed choreography:** 0.00s: full sign-in screen and Met mark visible. 0.50s: mark gives a short identity pulse. 1.45s: Demo account / Eli Rivera highlights. 2.55s: Continue compresses and releases. 3.65s: valid invitation acceptance tile appears. 5.05s: phone outline pulses and expands while “Returned to the plan automatically” and route summary remain readable.
- **Transition contract:** The acceptance tile’s rounded shape and the full screen border carry into shot 03; the next scene opens at Plan details on warm paper and resolves the “returned” destination directly.
- **Assets / technique:** Existing `public/images/met-app-icon.png`; fictitious demo account Eli Rivera; CSS-authored sign-in screen; `useSceneTimer` at 500, 1450, 2550, 3650, and 5050ms.
- **Sound intent:** Existing instrumental; the visual acceptance beat is an editorial cue only, not a claimed music accent.

### Shot 03 / 00:12–00:18 / 6.00s — “One invite. A real hello.”

- **Purpose:** Complete the flow on Maya’s Plan details screen, with the host’s welcome note clearly readable as part of the actual destination.
- **Exact content:** Compact top label: “met” and “Plan invitation · 03 / 03”. App screen: “Plan details”; “You’re going”; “Tomorrow · 9:00 PM”; “Coffee at Sunroom Cafe”; “Hosted by Maya”; “2 going”; “A note from Maya”; “So glad you’re coming, Eli. I saved you a spot by the window.”; “Welcome note included”.
- **Composition:** Warm paper and complete centered phone at the same scale as previous shots. Cover image, badge, host row, note, and welcome-note indicator are all in the screen and fit without cropping. The note is the largest text after the plan title.
- **Artistic idea:** Invitation status is now a compact “You’re going” badge; the host’s note becomes the human payoff while all details remain visible around it.
- **Timed choreography:** 0.00s: Plan details interface is in frame. 0.50s: “You’re going” badge arrives. 1.40s: host row and attendance count resolve. 2.45s: welcome note opens. 3.55s: “Welcome note included” and check settle. 5.05s: outer screen outline pulses inward and continues in motion to 6.00s, looping toward the opening invitation geometry.
- **Transition contract:** The note stays visible as the phone outline scales inward; the final screen’s card shape returns to the same broad invitation frame as shot 01. Do not leave a blank or isolated brand card.
- **Assets / technique:** Fictional demo details only; Maya invites Eli to Coffee at Sunroom Cafe tomorrow at 9 PM; existing app mark and cover image; CSS-authored Plan details screen; `useSceneTimer` at 500, 1400, 2450, 3550, and 5050ms.
- **Sound intent:** Existing instrumental only. No music, voice, SFX, API, image-generation, or video-generation services added.

## Audio spec

- **Runtime:** 18 seconds per independently selected film.
- **Music:** Reuse existing `public/audio/bg_music.mp3` at restrained level. No soundtrack change; beat alignment is not claimed.
- **Voiceover / SFX:** None requested; none added.
- **Playback file:** `public/audio/bg_music.mp3`, seeked at each 6-second scene boundary and reset on loop.

## Runtime / export map

- `quick-draft`: `draft_open` 6.00s + `draft_parse` 6.00s + `draft_apply` 6.00s = **18.00s**.
- `invite-plan`: `invite_open` 6.00s + `invite_signin` 6.00s + `invite_details` 6.00s = **18.00s**.
- **Scene count:** 3 scenes per clip; 6 scene components total.
- Export routes: default or `?clip=quick-draft`; `?clip=invite-plan`.
- The shell’s film selector is outside `VideoTemplate`; each composition and recording route remains independently playable.

---

# Venue showcase — `?clip=venue-showcase`

## Creative treatment

- **Promise:** Show the actual visitor-side venue journey, then a clearly marked sandbox demo of source-verified owner controls for inviting previous visitors and starting a guest connection request. Keep the separate community-connection flow distinct.
- **Identity:** Met forest `#173b2d`, leaf green `#3dcc44`, warm paper `#f4f0e4`, supplied app mark. Keep the prior vertical creator-cut caption styling, now quieter and slower.
- **Hero:** Actual app screens in the unchanged complete x=6%, y=12%, width=88%, height=83% phone frame.
- **Motion:** Hold each scene for six seconds, with paired state changes held for three seconds. A fine progress stroke advances one quiet step per second; captions use deliberate three-second holds. Use the same complete `PhoneShell`, screen ratio, gentle scale transition, and series title rail as the birthday invitation clip. Screen changes remain hard cuts, never ghosted or doubled.
- **Arc:** Venue profile → actual announcement screen → actual reward screen → actual Home map with sample venue pins → sandbox check-in and its mocked result → sample Visitors list → actual Events tab and event cards → actual Gather tab → sandbox invitation-only owner form and past-visitor picker → sandbox owner Guests list and profile → optional personal-note composer for a connection request → actual community-plan connection picker, clearly identified as a separate flow.
- **Pacing:** Twelve scenes, 72 seconds total. Each scene gets six seconds; state changes are held for three seconds each. No rapid caption swaps or simultaneous venue states. Backgrounds alternate warm paper and forest while the birthday-matched phone shell stays fixed.
- **Format:** Vertical 9:16. Each actual app capture is 402×716 CSS at DPR 2, saved as 804×1432, then kept upright at its native ratio inside the existing phone frame. Nothing is stretched or cropped.

## Capture provenance and sample-data handling

- Active captures in `public/images/app-captures/` use 402×716 CSS pixels, `deviceScaleFactor=2`, Playwright `scale="device"` (804×1432 PNG): `venue-profile.png`, `venue-announcement.png`, `venue-reward.png`, `venue-home-map.png`, `venue-home-map-expanded.png`, `venue-visitors-full.png`, `venue-events-tab.png`, `venue-events-list.png`, `venue-gather-events.png`, `venue-checkin-open.png`, `venue-checkin-after.png`, and `venue-community-connections-selected.png`. The two Events screenshots are the actual Events tab from `app/(tabs)/events.tsx`, using the read-only `storeShot=11&view=events` sample feed at the top and a scroll position where a full card and the next section are legible. The connection-picker screenshot is the actual `CommunityEventForm` invite sheet with one sample connection selected in local state; the form was not saved. The older `venue-checkin-demo.png` remains illustrative and is not shown as a successful check-in. The former signed-Guestbook image is now inactive and is not shown in the revised film.
- Read-only sample venue screens came from the actual app at `http://localhost:25933` in disposable browser contexts: warm `/?demo=1&storeDemo=home`, then route in-place to `/venue/met-sample-mira-house?demo=1&storeDemo=venue`; scroll inside the real app and capture its profile, announcement, reward, and Gather views. The new map frames are actual Home captures from `/?demo=1&storeDemo=home`: the first shows the sample New York map in its Home context, and the second shows the same real `CanopyMapCard` after tapping “Explore map.” Both are 402×716 CSS at DPR 2 and use Playwright `scale="device"`; no map art was recreated, stretched, or cropped. The Visitors capture is the actual `/leaderboard/[placeId]` sample route. For Events, warm the root first, then route in-place to `/events?demo=1&storeShot=11&view=events` and capture the real app's Events screen.
- During the new map capture, request interception was active before removing `#root[inert]` in the disposable context. All non-GET requests were aborted before network; `/api/` GETs were fixture-blocked if requested; external requests were blocked. Two app-origin `POST /v1/events` requests were observed and blocked before network. No API read or write reached a production service, and no user location was shown. The read-only sample disclosure “4 sample venue pins · New York City” remains visible in both captures; only fixture pins from `storeVenueDemo.ts` appear.
- The open-mode check-in capture used an isolated demo identity, mocked geolocation, and local fixture API responses. The actual `POST /api/hubs/checkin` was intercepted and fulfilled with a sample success response; every other write (including every other `/api/` write) was blocked before network. No production endpoint, user data, or app source was changed.
- Keep the app's sample labels legible. The community preview, visitor ranks/counts, event cards/attendance, and the check-in response's Guestbook state are sample content, not real venue analytics or posts. The dedicated signed-Guestbook scene and its mismatched notes image were removed.
- `venue-checkin-demo.png` remains the actual QR demo and visibly says “Illustrative code · no visit recorded”; it is not a successful visit and is not shown as one. The open-mode sequence uses the actual venue profile/check-in flow with a mocked location and intercepted API success. The app then shows its real Guestbook state and the Visitors route with sample API data. This is a sandbox simulation only: no physical visit or production check-in occurred.
- Approved-owner routes remained behind the actual app lifecycle guard in the read-only sandbox; they did not render there. By the user's approval, Shots 09–11 are built inside this video sandbox from the exact labels, structure, and controls in `VenueOwnerEventForm.tsx`, `InvitePeopleSheet.tsx`, and `app/venue-owner/guests.tsx`. These are explicitly labeled “Sample sandbox” and are not presented as captured app footage. They show the invitation-only selection, previous-visitor picker, Guests/profile request CTA, and optional-note composer. All content is demo-only: no create/save/send action runs, no API or app/backend code is used, and no event, invitation, message, or connection request is persisted. The real app supports a connection request with an optional note; do not imply direct messaging before acceptance.
- Community connection invitations are shown on the actual `CommunityEventForm` hangout-plan picker, not mislabeled as a venue-owner control. The captured selection is sample-only, kept in local form state, and not submitted.
- The MP4 begins with a 1.00s hold on the first fully painted frame from the actual venue-profile capture; the remaining recording is trimmed to the canonical 72-second scene timeline. This removes the browser's blank app-paint lead-in without altering the capture.

## Timeline overview

| Time | Focus | Captured app state | Handoff |
|---|---|---|---|
| 00:00–00:06 | Venue profile | Actual sample venue profile and community preview | Hold the full profile; quiet caption handoff to announcements |
| 00:06–00:12 | Announcements | Actual announcement capture | Let the posts read; stable phone handoff to rewards |
| 00:12–00:18 | Rewards | Actual active reward capture | Hold reward details; soft frame handoff to the Home map |
| 00:18–00:24 | Home map | Actual sample Home screen → actual expanded map state | Three-second Home context, then three-second expanded map hold |
| 00:24–00:30 | Guest check-in | Actual open-mode venue action → Guestbook access after intercepted mock success | First state holds 3s; hard cut to response; then Visitors |
| 00:30–00:36 | Visitors | Actual sample Visitors leaderboard | Hold visitor rows and counts; handoff to app Events |
| 00:36–00:42 | Events | Actual Events tab and sample event cards | Keep event cards legible; handoff to Gather |
| 00:42–00:48 | Gather for venues | Actual Gather tab; verified owner capabilities remain editorial copy | Three slow owner-feature captions; phone carries into the owner-flow demo |
| 00:48–00:54 | Invitation-only event | Sandbox-built source-faithful form state → previous-visitor picker | Three seconds per state; no event saved or invitations sent |
| 00:54–01:00 | Venue Guests | Sandbox-built sample guest list → sample guest profile with connection-request CTA | Three seconds per state; no request sent |
| 01:00–01:06 | Contact by request | Sandbox-built optional personal-note composer | Hold the request composer; do not imply chat or send |
| 01:06–01:12 | Community connections | Actual CommunityEventForm “Invite Connections” picker with one sample selection | Clearly separate community flow; full phone frame resolves back to the profile |

## Shot 01 / 00:00–00:06 / 6.00s — “Your venue, in their pocket.”

- **Purpose:** Open on the real venue page and identify it as sample content.
- **Screen:** `venue-profile.png` from the sample Sunroom Café route: venue identity, Sample community preview, Today / Gather / Guestbook tabs, About, and Announcements heading.
- **Caption beats:** 0.00s “YOUR VENUE, UP CLOSE” / SAMPLE; 3.00s “ACTUAL APP PAGE” / READ-ONLY.
- **Composition:** Complete native-ratio capture in the established 88%-wide phone frame; keep all edges and sample labels visible.
- **Artistic idea:** A complete real screen reads as the product rather than as a phone-shaped ad mockup; the stable shell and shared chapter rail establish the series.
- **Timed choreography:** 0.00s first caption; 1.00–5.00s the thin green progress stroke advances one step each second; 3.00s caption changes to “ACTUAL APP PAGE” / READ-ONLY; 5.05s the phone outline blooms for the handoff.
- **Transition contract:** Hold the exact phone position and title rail while the warm-paper field hands off to forest for Announcements; only the captured app image changes.
- **Sound intent:** Existing instrumental under offline English VO at 00:00.35: “A venue page puts its updates, rewards, and events together.” No SFX.

## Shot 02 / 00:06–00:12 / 6.00s — “Announcements at the venue.”

- **Purpose:** Give the real announcement cards time to read.
- **Screen:** `venue-announcement.png`, captured from the sample venue's actual Announcements section.
- **Caption beats:** 0.00s “VENUE ANNOUNCEMENTS” / SAMPLE; 3.00s “READ UPDATES HERE” / PREVIEW.
- **Composition / timing:** One complete, upright app capture in the same phone frame. Hold each caption for three seconds; transition softly to Rewards without overlaying or rebuilding the cards.
- **Artistic idea:** Contrast the real announcement cards with a dark forest surround while preserving the unchanged in-app page.
- **Timed choreography:** Progress stroke advances at 1s intervals; the caption changes once at 3.00s; the late outline cue begins at 5.05s.
- **Transition contract:** Keep the centered phone and chapter rail fixed; invert back to warm paper for Rewards. No simulated post animation.
- **Sound intent:** Same bed with offline English VO at 00:06.35: “Owners share timely announcements right on their page.” No SFX.

## Shot 03 / 00:12–00:18 / 6.00s — “Small reasons to come back.”

- **Purpose:** Show actual reward details as their own function, not as a fast insert in the news shot.
- **Screen:** `venue-reward.png`, captured from the real venue page; reward labels and visitor activity remain visibly sample content.
- **Caption beats:** 0.00s “ACTIVE REWARDS” / SAMPLE; 3.00s “ON THE VENUE PAGE” / ACTUAL APP.
- **Composition / timing:** Full-ratio app capture held steady for six seconds, then a quiet phone-frame handoff to the Home map.
- **Artistic idea:** The real rewards page is treated as its own beat rather than a quick insert between two unrelated app states.
- **Timed choreography:** Progress stroke advances at 1s intervals; caption replacement at 3.00s; outline cue at 5.05s.
- **Transition contract:** Same phone silhouette, returned to dark forest for the Home map shot; app content stays unwarped.
- **Sound intent:** Same bed with offline English VO at 00:12.35: “Rewards give visitors another reason to return.” No SFX.

## Shot 04 / 00:18–00:24 / 6.00s — “Nearby venues, on the map.”

- **Purpose:** Replace the mismatched signed-note shot with the actual Home map and make the sample venue pins easy to understand.
- **Screen:** `venue-home-map.png` is the actual read-only Home screen from `/?demo=1&storeDemo=home`; at 3.00s switch to `venue-home-map-expanded.png`, the same app's expanded “Explore map” state. Both screenshots show the sample-pin disclosure “4 sample venue pins · New York City.”
- **Caption beats:** 0.00s “NEARBY VENUES” / SAMPLE MAP; 3.00s “BROWSE THE MAP” / 4 SAMPLE PINS.
- **Composition / timing:** Keep both native-ratio 804×1432 app captures upright and uncropped inside the established whole-phone shell. First hold the full Home context with its compact map; then make one direct cut to the expanded map capture for the last three seconds. Keep the full phone frame and sample disclosure visible.
- **Artistic idea:** The actual app moves from a useful overview to a larger map view through two captured Home states; the film never enlarges, stretches, redraws, or crops the map itself.
- **Timed choreography:** Progress stroke advances at 1s intervals. At 3.00s the captured Home state and caption hard-cut together to the expanded map. The outline cue begins at 5.05s.
- **Transition contract:** The map scene returns to warm paper for the actual open-mode check-in action; keep the phone geometry fixed and do not suggest that a map pin is a completed visit.
- **Sound intent:** Same instrumental with offline English VO at 00:18.35: “Browse nearby venues on the sample map.” No SFX.

## Shot 05 / 00:24–00:30 / 6.00s — “Check in. Open the community.”

- **Purpose:** Show the real open-mode check-in action and its sandboxed result without implying a real visit.
- **Screen:** Start with `venue-checkin-open.png`. At 3.00s hard-cut to `venue-checkin-after.png`, the actual Guestbook after the app handler receives the intercepted mock success response.
- **Caption beats:** 0.00s “CHECK IN HERE” / SANDBOX; 3.00s “GUESTBOOK ACCESS” / MOCK · NO REAL VISIT.
- **Composition / timing:** The open-mode action holds for three seconds, followed by the Guestbook result for three seconds. API/location responses are mocked; all other writes are blocked before network. No QR scan, production check-in, or completed visit is implied.
- **Artistic idea:** The cut is the only depiction of the transaction; the explicit MOCK · NO REAL VISIT tag prevents the simulated success from reading as a real visit.
- **Timed choreography:** Progress stroke advances once per second; at 3.00s both the actual captured app state and the caption hard-cut; at 5.05s the outline cue starts.
- **Transition contract:** Use a direct state cut without a dissolve, overlay, or illustrative QR screen; move from warm paper to forest for Visitors.
- **Sound intent:** Same bed with offline English VO at 00:24.35: “Guests can check in; this sample records no real visit.” No success chime or invented SFX.

## Shot 06 / 00:30–00:36 / 6.00s — “See who has been here.”

- **Purpose:** Give the sample visitor rows and counts a dedicated, readable screen.
- **Screen:** `venue-visitors-full.png`, the actual Visitors route with sample profiles and counts.
- **Caption beats:** 0.00s “VISITORS LIST” / SAMPLE; 3.00s “SAMPLE PROFILES + COUNTS” / PREVIEW.
- **Composition / timing:** Keep the native-ratio screen static inside the matched phone frame for six seconds; only captions crossfade gently.
- **Artistic idea:** Give the app's actual leaderboard a dedicated uninterrupted read, with sample counts identified outside its real UI.
- **Timed choreography:** Progress stroke advances at 1s intervals; caption replacement at 3.00s; outline cue begins at 5.05s.
- **Transition contract:** Carry the centered phone into the light Events-tab shot; no profile or count animation is invented.
- **Sound intent:** Same bed with offline English VO at 00:30.35: “Visitor rows and counts are sample data.” No SFX.

## Shot 07 / 00:36–00:42 / 6.00s — “Events on the Events tab.”

- **Purpose:** Show the visitor-facing Events destination and its event cards, not just events inside Gather.
- **Screen:** `venue-events-tab.png` and `venue-events-list.png`, captured from the real app's `/(tabs)/events` Events view with read-only `storeShot=11` fixture data.
- **Caption beats:** 0.00s “THE EVENTS TAB” / SAMPLE FEED; 3.00s “EVENT CARDS IN APP” / SAMPLE.
- **Composition / timing:** Start with the actual Events heading and filters, then hard-cut to the actual scrolled list state at 3.00s so a complete event card and the next section can be read. Both are full, unwarped app captures in the same phone frame; no faux cards or interface recreation.
- **Artistic idea:** A restrained, exact scroll-state cut reveals event cards within the dedicated Events view rather than relying on Gather alone.
- **Timed choreography:** Progress stroke advances once per second; at 3.00s the app capture and caption change together; outline cue begins at 5.05s.
- **Transition contract:** Match the actual Events bottom-tab state into the venue's actual Gather screen, with the shared full-phone border as the carrier.
- **Sound intent:** Same bed with offline English VO at 00:36.35: “The Events screen gathers upcoming local plans.” No SFX.

## Shot 08 / 00:42–00:48 / 6.00s — “Create the next reason to meet.”

- **Purpose:** Close on the actual Gather tab, then explain verified venue-owner event tools.
- **Screen:** `venue-gather-events.png`, actual Gather tab for the sample venue. Event names and attendance are sample content.
- **Caption beats:** 0.00s “CREATE EVENTS” / PUBLIC · INVITE-ONLY; 2.00s “INVITE PAST VISITORS” / OWNER FEATURE; 4.00s “SHARE PRIVATE LINKS” / SOCIAL APPS.
- **Composition:** Actual full-ratio app screen stays visible. Editorial captions describe only source-verified owner capabilities: create events, choose Public or Invitation only, invite previous visitors, and share invitation-only links with social apps. Do not fabricate owner controls or share sheets.
- **Artistic idea:** The visitor-facing Gather screen stays real while concise editorial labels explain the separate, source-verified owner operations.
- **Timed choreography:** Caption holds at 0.00, 2.00, and 4.00s; the progress stroke advances at 1s intervals; the 5.05s outline cue leads into the next actual screen.
- **Transition contract:** The actual Gather capture remains unchanged. Keep its owner-feature labels editorial and separate from the app UI, then carry the shared phone shell into the clearly labeled sandbox event form.
- **Sound intent:** Same bed with offline English VO at 00:42.35: “Owners can publish public events or keep them invitation-only.” No invented effect.

## Shot 09 / 00:48–00:54 / 6.00s — “Invite the people who have been here.”

- **Purpose:** Show the actual owner event form's invitation-only option and the previous-visitor picker without implying that an event or invite is saved.
- **Screen:** Video-sandbox scene modeled on `VenueOwnerEventForm.tsx` and `InvitePeopleSheet.tsx`. First state uses the source labels “New event,” “Guest settings,” “Visibility,” “Public,” “Invitation only,” “Invite previous visitors,” “Only people who have checked in can be invited,” and “Choose visitors.” The second state shows “Invite previous visitors,” “Search visitors,” sample visitor rows, one local selection, and “Done · 1.”
- **Caption beats:** 0.00s “INVITATION ONLY” / SAMPLE OWNER FLOW; 3.00s “CHOOSE VISITORS” / SAMPLE · NOT SENT.
- **Composition:** Source-faithful sandbox screen within the same whole-phone `PhoneShell`, exact birthday-invitation frame geometry. The in-screen “SAMPLE DRAFT” label stays visible. The selection and Done control are shown as local demo state only.
- **Artistic idea:** The two source-grounded states make the owner flow legible while a small sandbox/sample mark prevents the designed preview from being mistaken for an app capture.
- **Timed choreography:** Show the form for 0.00–3.00s, then hard-cut to the selected visitor picker for 3.00–6.00s. Progress advances once a second; closing outline cue at 5.05s. No save or invite action.
- **Transition contract:** Keep phone size and chapter rail unchanged; move the dark outer field to the sandbox Guests list.
- **Sound intent:** Same bed with offline English VO at 00:48.35: “For private events, owners can invite previous visitors.” No success effect or send action.

## Shot 10 / 00:54–01:00 / 6.00s — “Start with a guest profile.”

- **Purpose:** Show the owner Guests list and the source-supported connection-request entry point.
- **Screen:** Video-sandbox scene modeled on `app/venue-owner/guests.tsx`: All time / This month / This week filters, search, sample check-in count, sample guest rows, then the selected sample profile with visits, QR/nearby status, bio, interests, and “Send Connection Request.”
- **Caption beats:** 0.00s “VENUE GUESTS” / SAMPLE LIST; 3.00s “CONNECTION REQUEST” / NOT A CHAT.
- **Composition:** The list and profile use a clear “Sample sandbox” marker. The profile reproduces the source hierarchy and CTA; it does not show a sent state or chat.
- **Artistic idea:** The list-to-profile handoff makes the contact action traceable to a guest, rather than presenting an abstract messaging feature.
- **Timed choreography:** Hold the sample guest list for three seconds; hard-cut to the selected profile for three seconds. Keep the source CTA visible and still. No request is submitted.
- **Transition contract:** Continue the same phone-shell width and title rail. The profile CTA leads into the optional-note composer, not a chat screen.
- **Sound intent:** Same bed with offline English VO at 00:54.35: “Guest profiles offer a way to start a connection request.” No request or message is sent.

## Shot 11 / 01:00–01:06 / 6.00s — “A request, with an optional note.”

- **Purpose:** Explain the real contact mechanism without claiming that owners can directly message guests before acceptance.
- **Screen:** Video-sandbox rendering modeled on the source profile composer in `app/venue-owner/guests.tsx`: “Add a personal note… (optional),” “0/240,” “Send Connection Request,” and “Cancel.” The request remains unsent; no success state appears.
- **Caption beats:** 0.00s “OPTIONAL PERSONAL NOTE” / SAMPLE REQUEST; 3.00s “CONNECTION REQUEST” / NO CHAT BEFORE ACCEPTANCE.
- **Composition:** Keep the sample guest identity, sandbox label, empty note field, character count, and source button within the full phone. The composer is a sandbox preview, not a live send form.
- **Artistic idea:** The blank optional note is the full-screen focal point; the no-chat caveat stays readable beside the actual request button.
- **Timed choreography:** Hold the complete composer for all six seconds; transition only the editorial caption at 3.00s. Do not animate typing or invoke the button.
- **Transition contract:** Carry the whole phone into the real CommunityEventForm picker, clearly separate from venue-owner contact.
- **Sound intent:** Same bed with offline English VO at 01:00.35: “Add an optional note; it's a request, not a direct message.” No send sound or invented acceptance.

## Shot 12 / 01:06–01:12 / 6.00s — “Invite your connections.”

- **Purpose:** Show the actual connection-picker UI while making clear that this is a community-plan flow, not a venue-owner-only tool.
- **Screen:** `venue-community-connections-selected.png`, captured from the actual `CommunityEventForm` at `/event-create?demo=1&storeDemo=home&demoPlanCover=1&mode=plan`. The real Invite Connections sheet lists sample connections; one was selected in local form state. No plan was saved.
- **Caption beats:** 0.00s “INVITE CONNECTIONS” / SAMPLE; 3.00s “COMMUNITY PLAN” / SAMPLE · SEPARATE.
- **Composition:** Full actual 9:16 app capture inside the birthday-matched `PhoneShell`; preserve its list, search field, selected state, and Done row. No crop or stretch.
- **Artistic idea:** The selected circle gives the viewer a concrete local selection cue without suggesting that an invitation was sent.
- **Timed choreography:** Hold the selected sample connection for three seconds; at 3.00s only the editorial caption changes. Closing outline cue at 5.05s.
- **Transition contract:** At 72.00s the frame resolves to the actual venue-profile opener without a new end card.
- **Sound intent:** Same bed with offline English VO at 01:06.35: “Community plans can invite your connections in a separate flow.” No plan submission or send action.

## Audio spec

- **Runtime:** 72 seconds.
- **Music:** Keep Quick Draft and Plan invitation on `public/audio/bg_music.mp3`. For this venue film only, use the existing local instrumental `public/audio/venue_bg_music.mp3`, ducked under narration in the composite. No paid or hosted audio tools and no new composition are used.
- **Voiceover (requested):** Offline `espeak-ng`, English voice, synthesized locally and mixed at scene-relative +0.35s; one short line per shot: 00:00.35 “A venue page puts its updates, rewards, and events together.”; 00:06.35 “Owners share timely announcements right on their page.”; 00:12.35 “Rewards give visitors another reason to return.”; 00:18.35 “Browse nearby venues on the sample map.”; 00:24.35 “Guests can check in; this sample records no real visit.”; 00:30.35 “Visitor rows and counts are sample data.”; 00:36.35 “The Events screen gathers upcoming local plans.”; 00:42.35 “Owners can publish public events or keep them invitation-only.”; 00:48.35 “For private events, owners can invite previous visitors.”; 00:54.35 “Guest profiles offer a way to start a connection request.”; 01:00.35 “Add an optional note; it's a request, not a direct message.”; 01:06.35 “Community plans can invite your connections in a separate flow.”
- **SFX:** None.
- **Retained audio file:** `public/audio/venue_composite_audio.mp3` (existing instrumental mixed with the locally synthesized voiceover in FFmpeg). The temporary 12-line `venue_voiceover.wav` was removed after mixing and is not part of the public or production build. The preview and MP4 use the same unmuted composite; an accessible mute/unmute toggle is outside the recorded composition.

## Runtime / export map

- `venue-showcase`: `venue_profile` 6.00s + `venue_announcement` 6.00s + `venue_rewards` 6.00s + `venue_home_map` 6.00s + `venue_checkin` 6.00s + `venue_visitors` 6.00s + `venue_events_feed` 6.00s + `venue_owner_event` 6.00s + `venue_owner_invitation` 6.00s + `venue_owner_guests` 6.00s + `venue_guest_contact` 6.00s + `venue_community_connections` 6.00s = **72.00s**.
- **Venue scene count:** 12; actual app-capture scenes remain intact, and the three new owner scenes are labeled source-faithful sandbox previews. Paired states use deliberate three-second holds.
- Existing Quick Draft and Plan invitation clips remain unchanged and independently playable.
- The visitor-facing screens and CommunityEventForm picker are actual app captures. The owner event, previous-visitor picker, Guests/profile, and optional-note screens are explicitly sandbox-built source-faithful previews because approved-owner routes remain gated. Sample visitor counts, guest profiles, event attendance, and Guestbook posts are not real venue data. The open-mode check-in is a sandbox simulation with a mocked API response; it does not record a real visit. No external share is sent.
- Download deliverable: `public/videos/venue-showcase-tiktok.mp4`, H.264/AAC, 1080×1920 portrait, 30 fps, 72.00 seconds. A “Download MP4” control appears beside the venue clip selector, outside the recorded composition. Render only with free local browser/FFmpeg tooling.
