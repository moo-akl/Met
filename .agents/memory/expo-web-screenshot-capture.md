---
name: Expo web screenshot capture
description: Reliable Expo web screenshots and safe recordings of nested app flows.
---

Directly opening a nested Expo route in the preview screenshot can render a blank page. Start the root demo screen first, navigate to the target route in the same browser session, and wait for `document.fonts.ready` before capturing so icon fonts have loaded.

Browser-only Expo previews do not provide native map modules. If a native map import crashes on web, add a platform-specific web fallback rather than replacing the real app screen. For authenticated screen recordings, keep the demo identity page-session-only, outside Firebase auth, and keep demo mode active across in-app route changes. Keep the UI inert and intercept API requests so recordings cannot mutate real data.

**Why:** Direct route capture rendered blank, missing icon fonts made early screenshots incomplete, and native map imports failed in the browser. Persisting the demo marker only for the current app session keeps routed screens available without turning demo identity into a real signed-in account.

**How to apply:** Warm the root app, navigate to nested screens through Expo Router, and wait for fonts before capture. Use the smallest web-only fallback for unsupported native components. Mock all backend data and block external writes during recordings.
