---
name: Met promotional video capture
description: Project guardrails for accurate, safe promotional app videos.
---

Met promotional videos should record the current app UI instead of rebuilding screens as illustrations. Keep the app inside a full-screen phone frame, and use isolated demo identities with mocked app APIs so the interaction looks real without changing user data. Remove blank reload waits in the edit, not by substituting fake app screens.

The user likes the approved video’s clean Met-green branding, full phone frame, and clear real-app-screen presentation; retain that style for future promo clips unless asked to change it.

**Why:** Earlier recreated screens did not match how Met actually works, and the user asked for an authentic, legible demonstration of the live product flow.

**How to apply:** Preserve the approved phone-frame style while adapting the story to each request. Capture the current UI with host and invitee demo roles, intercept every API write, and block nonessential external requests. Describe the footage as a sandboxed app capture, not a production-user session.
