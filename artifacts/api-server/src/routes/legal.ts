import { Router, type IRouter, type Request, type Response } from "express";
import { eq, and, or, isNull } from "drizzle-orm";
import {
  communityEventsTable,
  db,
  venueEventsTable,
  venueOwnerProfilesTable,
} from "@workspace/db";
import {
  hashEventInviteToken,
  isValidEventInviteToken,
  parseCompactEventInviteToken,
  verifyCompactEventInviteToken,
} from "../lib/eventInviteLinks";
import { isValidEventCheckinToken } from "../lib/eventCheckinLinks";

const CANONICAL_APP_ORIGIN = "https://met-app.org";
const DEFAULT_EVENT_PREVIEW_IMAGE = `${CANONICAL_APP_ORIGIN}/opengraph.jpg`;
const EVENT_INVITE_APP_STORE_URL = "https://apps.apple.com/app/id6764364926";
const EVENT_INVITE_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=app.met.founders";

function buildEventInviteHandoffScript(token: string, userAgent: string): string {
  const isPreviewCrawler =
    /bot|crawler|spider|facebookexternalhit|facebot|twitterbot|whatsapp|telegram|slackbot|discordbot|linkedinbot/i
      .test(userAgent);
  const isAppleMobile = /iPhone|iPad|iPod/i.test(userAgent);
  const isAndroid = /Android/i.test(userAgent);
  if (isPreviewCrawler || (!isAppleMobile && !isAndroid)) return "";

  const appUrl = `met:///event-invite/${encodeURIComponent(token)}`;
  const storeUrl = isAppleMobile
    ? EVENT_INVITE_APP_STORE_URL
    : EVENT_INVITE_PLAY_STORE_URL;
  return `<script>
    (function () {
      var appUrl = ${JSON.stringify(appUrl)};
      var storeUrl = ${JSON.stringify(storeUrl)};
      var fallbackTimer = window.setTimeout(function () {
        if (!document.hidden) window.location.href = storeUrl;
      }, 1600);
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) window.clearTimeout(fallbackTimer);
      });
      window.location.href = appUrl;
    })();
  </script>`;
}

// ---------------------------------------------------------------------------
// Output-encoding helpers
// ---------------------------------------------------------------------------

/**
 * Escapes the five characters that have special meaning in HTML text/attribute
 * contexts. Must be applied to every untrusted value before it is interpolated
 * into an HTML string.
 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/**
 * Returns the URL unchanged only when its scheme is http or https.
 * Any other scheme (javascript:, data:, etc.) is replaced with an empty
 * string so it cannot appear in src/href attributes.
 */
function sanitizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return url;
    }
  } catch {
    // Relative paths (e.g. /api/storage/…) are not parseable as absolute URLs;
    // they are safe as-is since we control the prefix we prepend.
    if (url.startsWith("/")) return url;
  }
  return "";
}

// Public, static-ish pages that satisfy Apple App Store + Google Play
// Store requirements for a Support URL and a Privacy Policy URL.
//
// The pages are intentionally rendered as inline HTML strings so they
// have zero build-step dependencies and are guaranteed to be served
// even when the rest of the API is in trouble.
//
// To change the contact email, edit `SUPPORT_EMAIL` below.

const SUPPORT_EMAIL = "metapp.contact@gmail.com";
const COMPANY_NAME = "Met";
const APP_NAME = "Met: Plans, Hangouts & Events";
const PLAY_LISTING_NAME = APP_NAME;
const LAST_UPDATED = "December 23, 2026";
const POLICY_UPDATED = "December 25, 2026";

const baseStyles = `
  :root {
    color-scheme: light;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
      "Helvetica Neue", Arial, sans-serif;
    background: #F1F8F0;
    color: #1A2421;
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
  }
  a { color: #2A9C30; text-decoration: none; }
  a:hover { text-decoration: underline; }
  header {
    background: #3DCC44;
    color: #fff;
    padding: 32px 24px;
    text-align: center;
  }
  header .brand {
    font-weight: 800;
    font-size: 28px;
    letter-spacing: -0.02em;
  }
  header .tag {
    margin-top: 6px;
    opacity: 0.92;
    font-size: 14px;
  }
  main {
    max-width: 720px;
    margin: 0 auto;
    padding: 32px 24px 96px;
  }
  h1 {
    font-size: 28px;
    margin: 0 0 8px;
    letter-spacing: -0.02em;
  }
  h2 {
    margin: 32px 0 8px;
    font-size: 18px;
    color: #1A2421;
  }
  p, li { font-size: 15px; }
  .card {
    background: #fff;
    border: 1px solid #E3EDE0;
    border-radius: 14px;
    padding: 20px 22px;
    margin-top: 16px;
  }
  .muted { color: #5C6B66; font-size: 13px; }
  footer {
    text-align: center;
    color: #5C6B66;
    font-size: 12px;
    padding: 24px 16px 40px;
  }
  ul { padding-left: 20px; }
  code {
    background: #EAF3E6;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 13px;
  }
`;

const layout = (
  title: string,
  body: string,
  pageAppName = APP_NAME,
): string => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title} — ${pageAppName}</title>
    <meta name="robots" content="index,follow" />
    <style>${baseStyles}</style>
  </head>
  <body>
    <header>
      <div class="brand">${COMPANY_NAME}</div>
      <div class="tag">People you've crossed paths with</div>
    </header>
    <main>
      ${body}
    </main>
    <footer>
      &copy; ${new Date().getFullYear()} ${COMPANY_NAME}. All rights reserved.
      &nbsp;·&nbsp;
      <a href="/support">Support</a>
      &nbsp;·&nbsp;
      <a href="/privacy">Privacy</a>
      &nbsp;·&nbsp;
      <a href="/terms">Terms</a>
      &nbsp;·&nbsp;
      <a href="/child-safety">Child safety</a>
    </footer>
  </body>
</html>`;

const supportHtml = layout(
  "Support",
  `
  <h1>Support</h1>
  <p class="muted">We read every message. Most replies go out within two business days.</p>

  <div class="card">
    <h2 style="margin-top:0">Contact us</h2>
    <p>Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with your question, the device you're using, and (if it's a bug) what you were doing when it happened.</p>
  </div>

  <h2>Account &amp; sign in</h2>
  <p>You can sign in with Apple, Google, or an email and password. To delete your account, open Settings → Account → Delete account. Your account is hidden immediately and permanently deleted after a 30-day recovery window. Sign in again within 30 days to restore it. Account deletion does not cancel an Apple or Google Play subscription.</p>

  <h2>Subscriptions &amp; billing</h2>
  <p>${APP_NAME} is free to use. Met Plus and Met Pro are optional subscriptions billed by Apple (App Store) or Google (Play Store). To cancel:</p>
  <ul>
    <li><strong>iPhone</strong>: Settings → your name → Subscriptions → Met → Cancel.</li>
    <li><strong>Android</strong>: Play Store → your profile → Payments &amp; subscriptions → Subscriptions → Met → Cancel.</li>
  </ul>
  <p>Refund requests are handled by Apple and Google. We can't issue refunds directly, but we're happy to help you reach the right place.</p>

  <h2>Privacy &amp; safety</h2>
  <p>You're invisible until you choose to be seen. To change your visibility, open Settings → Discovery. To block someone, tap the three-dot menu on any encounter or connection and choose Block.</p>

  <h2>Reporting a problem</h2>
  <p>Send feedback or a safety concern from Met by opening Settings → About Met → Send feedback. For child-safety concerns, choose “Child safety / CSAM.” You can also report a profile or email us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. We review reports within 24 hours.</p>
  <p>Read our <a href="/child-safety">Child Safety Standards</a> for our rules against child sexual abuse and exploitation and how to report concerns.</p>

  <p class="muted" style="margin-top:32px">${APP_NAME} · Last updated ${LAST_UPDATED}</p>
  `,
);

const childSafetyHtml = layout(
  "Child Safety Standards",
  `
  <h1>Child Safety Standards</h1>
  <p class="muted">${PLAY_LISTING_NAME} · Last updated ${LAST_UPDATED}</p>

  <p><strong>Met has zero tolerance for child sexual abuse and exploitation (CSAE).</strong> These standards apply to every person using Met, all profiles, messages, events, and other content shared through the app.</p>

  <h2>Prohibited conduct and content</h2>
  <p>Met prohibits CSAE, including grooming a child for sexual purposes, sexual extortion, trafficking or solicitation of a child, sexualizing or exploiting a minor, and creating, requesting, possessing, or sharing child sexual abuse material (CSAM). Attempts to contact or move a minor into sexual activity are prohibited.</p>
  <p>Met is intended for adults aged 18 and older. An age restriction does not make CSAE or CSAM acceptable on the service.</p>

  <h2>How to report a concern</h2>
  <p>In the app, open Settings → About Met → Send feedback and choose “Child safety / CSAM.” Include the profile or content location and a description that helps us find it. Do not upload, forward, or copy sexual images or videos of minors. You may also contact us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
  <p>If a child appears to be in immediate danger, contact local emergency services or law enforcement.</p>

  <h2>How Met responds</h2>
  <p>We review and act on safety reports within 24 hours. When we become aware of CSAE or CSAM, we will restrict access to the content, remove it from Met, and take action on accounts involved. We cooperate with competent authorities and meet reporting or preservation obligations where required by applicable law.</p>
  <p>For child-safety questions, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. Met’s designated child-safety point of contact is provided to Google Play through Play Console.</p>

  <p class="muted" style="margin-top:32px">${PLAY_LISTING_NAME} · Last updated ${LAST_UPDATED}</p>
  `,
  PLAY_LISTING_NAME,
);

const termsHtml = layout(
  `Terms & Conditions for ${APP_NAME}`,
  `
  <h1>Terms &amp; Conditions for ${APP_NAME}</h1>
  <p class="muted">Last updated ${POLICY_UPDATED}</p>

  <h2>1. Introduction &amp; Acceptance</h2>
  <p>These Terms govern your access to and use of the ${APP_NAME} mobile application (“the App”). By using the App, you agree to these Terms. If you do not agree, do not use the App.</p>

  <h2>2. Eligibility</h2>
  <p><strong>Age:</strong> You must be at least 18 years old to use Met. By using the App, you represent and warrant that you meet this age requirement.</p>
  <p><strong>Account information:</strong> Keep the information you provide accurate and secure. Met may ask you to verify that your profile photo meets the App’s requirements.</p>

  <h2>3. The Service</h2>
  <p>Met helps people discover nearby users and venues, record encounters and check-ins, and create or join Networks, Plans, Hangouts, and Events. Some features use foreground location access. Bluetooth discovery may continue in the background on supported devices when you have enabled visibility and granted the required permissions. Met does not provide a continuous GPS route history.</p>
  <p>Your profile visibility, mutual-reveal choices, event audience settings, and venue features control which profile details or content other users can see. Met’s normal screens do not display your raw current GPS coordinates to other users. Location-based venue check-ins create separate visit records that may include the coordinates supplied when the check-in is recorded.</p>

  <h2>4. Dating, Trust Score &amp; Profile Checks</h2>
  <p><strong>Dating</strong> is an optional section for adults aged 18 and older. You must give your true date of birth and use your own recent photos. Other Dating users can see your profile, age and approximate distance. A match happens when two people like each other. Members with Met Plus or Met Pro may see that you liked them before you match. You can report, block, unmatch or leave Dating.</p>
  <p><strong>Trust Score</strong> is a community signal based on reviews after real encounters and a current approved photo comparison. Reviews from more credible members count more, and editing a review replaces the earlier one. Reviews must be honest and based on your own experience. Do not trade, buy or manipulate reviews.</p>
  <p><strong>Optional profile checks:</strong> a Met administrator may compare a selfie or a government ID image with your profile by hand. Submit only your own face and your own genuine document. Met may refuse or withdraw an approval, for example if your Dating photos or date of birth change.</p>
  <p>A Trust Score, photo check or “ID reviewed” indicator does not guarantee a person’s identity, honesty, intentions or safety.</p>

  <h2>5. User Content</h2>
  <p>You retain ownership of content you submit, including profile details, social links, event descriptions and photos, messages, reviews, and venue Guestbook notes and photos. You give Met permission to store, process, and display that content as needed to operate the features you choose and to the audiences those features allow. Do not post content you do not have the right to share.</p>

  <h2>6. Subscriptions</h2>
  <p>Met Plus and Met Pro subscriptions may be offered on monthly or yearly billing periods. They may add Dating benefits, such as unlimited likes, seeing who liked you, more photos, undoing passes and a weekly profile boost. Prices, current benefits and terms are shown in the App before purchase. Subscriptions purchased through the Apple App Store or Google Play are billed by that store and renew automatically unless canceled through your store account under the store’s cancellation rules. Manage cancellations and request refunds through the store that processed the purchase. Deleting your Met account does not cancel a store subscription.</p>

  <h2>7. User Conduct &amp; Safety</h2>
  <p>You agree not to use Met for:</p>
  <ul>
    <li>Stalking, harassing, or intimidating any individual.</li>
    <li>Impersonating others or creating bot accounts.</li>
    <li>Giving a false age, using another person’s photos or documents, or manipulating reviews or Trust Scores.</li>
    <li>Scams, asking for money, advertising or sexual solicitation.</li>
    <li>Scraping data or reverse-engineering the App’s radar technology.</li>
    <li>Child sexual abuse and exploitation (CSAE), including grooming, sexual extortion, trafficking, solicitation, or creating, requesting, possessing, or sharing child sexual abuse material (CSAM).</li>
  </ul>
  <p><strong>Real-world safety:</strong> You are solely responsible for your interactions with other users. Met facilitates digital discovery but does not vet the physical safety of every user. Always meet in public, well-lit places.</p>

  <h2>8. Objectionable Content &amp; Reporting</h2>
  <p>Met has a zero-tolerance policy for objectionable content or abusive users.</p>
  <p><strong>Reporting:</strong> Users can report profiles, including Dating profiles and matches, for inappropriate behavior. Child-safety reports can be sent in-app from Settings → About Met → Send feedback → “Child safety / CSAM.” Do not attach or forward sexual images or videos of minors. Met reviews and takes action on reports within 24 hours, and may remove content or suspend accounts for safety violations.</p>

  <h2>9. Account Deletion</h2>
  <p>You can request deletion in the App. Your account is hidden while deletion is pending and can be restored by signing in with the same account within 30 days. After that recovery period, Met deletes account-linked data and user content. A Network record you created is not automatically deleted with your account; its name, description, location, and internal creator reference may remain after your membership is removed. If you manage a venue, the deletion flow lets you choose whether its venue profile is kept or deleted. Deleting your Met account does not cancel a subscription purchased through Apple or Google.</p>

  <h2>10. Limitation of Liability</h2>
  <p>TO THE MAXIMUM EXTENT PERMITTED BY LAW, MET SHALL NOT BE LIABLE FOR ANY DAMAGES RESULTING FROM:</p>
  <ul>
    <li>Physical or emotional harm arising from real-world meetings between users.</li>
    <li>Reliance on a Trust Score, review, photo check or ID review.</li>
    <li>Unauthorized access to your location data resulting from device theft.</li>
    <li>Any technical failure of the “Social Radar” to accurately detect proximity.</li>
  </ul>

  <h2>11. Account Termination</h2>
  <p>We reserve the right to suspend or delete your account at our sole discretion, without notice, if we believe you have violated these Terms or pose a safety risk to the community.</p>

  <h2>12. Changes to These Terms</h2>
  <p>We may update these Terms as the App changes or as required. We will post the revised Terms with an updated date and provide in-app notice of material changes where appropriate. Continued use after the effective date means you accept the revised Terms, to the extent permitted by law.</p>

  <h2>13. Contact Us</h2>
  <p>For support or to report a violation, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>

  <p class="muted" style="margin-top:32px">${APP_NAME} · Last updated ${POLICY_UPDATED}</p>
  `,
);

const privacyHtml = layout(
  `Privacy Policy for ${APP_NAME}`,
  `
  <h1>Privacy Policy for ${APP_NAME}</h1>
  <p class="muted">Last updated ${POLICY_UPDATED}</p>

  <p>Nearby visibility is off until you choose to opt in. This page explains what data we collect, why, and what you can do about it.</p>

  <h2>1. Who we are</h2>
  <p>${COMPANY_NAME} ("we", "us", "our") provides the ${APP_NAME} mobile application. You can reach us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>

  <h2>2. Information we collect</h2>
  <ul>
    <li><strong>Account data</strong>: your email address (when you sign up with email), or a unique identifier from your Apple/Google account if you use those sign-in options.</li>
    <li><strong>Profile data</strong>: your name, bio, photo, social links, interests, and other profile details you choose to provide.</li>
    <li><strong>Dating profile</strong>: if you join Dating, we collect your date of birth, gender, who you are interested in, age preferences, bio, interests, prompt answers and Dating photos. Your gender and who you are interested in may reveal your sexual orientation; we use them to show you compatible people. Your date of birth is not shown to others, but your age is. Dating photos are automatically screened by Google Cloud Vision for safety and face requirements.</li>
    <li><strong>Dating activity</strong>: likes, passes, matches, unmatches, blocks, boosts, undo use and Dating chat messages.</li>
    <li><strong>Dating location</strong>: while you browse Dating, we receive your location and store a rounded position that expires after 20 minutes. Other users see an approximate distance, not your coordinates. This is separate from the nearby visibility setting.</li>
    <li><strong>Trust Score and reviews</strong>: reviews you give and receive after encounters, a saved measure of the reviewer’s credibility and your current photo check result are used to calculate the score shown on profiles.</li>
    <li><strong>Dating photo verification</strong>: if you opt in, a selfie captured in the app is stored privately for an authorized Met administrator to compare manually with your current Dating photos. This manual photo comparison does not verify a government ID, prove liveness, or use automated identity matching. The selfie is deleted after a decision; we retain the outcome and review date. If deletion fails, it is blocked from review and flagged for retry.</li>
    <li><strong>Dating government-ID review</strong>: if you opt in, one image of the front or photo page of your government-issued ID is stored privately so an authorized Met administrator can compare it manually with your current Dating profile photo and date of birth. Met does not use an automated third-party identity service and does not extract or separately store your ID number, name, or date of birth from the document. If approved, your Dating profile shows an “ID reviewed” indicator; the document image and details are never shown to other users. The image is deleted after a decision; we retain the review outcome, date, and a non-reversible profile-consistency fingerprint so an approval can be withdrawn if your Dating photos or date of birth change. Manual review does not prove that the document is authentic or that the image was captured live. If image deletion fails, it is blocked from review and flagged for retry.</li>
    <li><strong>Location and proximity data</strong>: when you grant foreground location permission and enable nearby visibility, the app sends your current location to Met’s API for GPS-based matching. The API updates one latest presence point rather than building a route history; nearby matching ignores it after 15 minutes without an update, and turning visibility off clears it. GPS-based matching runs while the app is active; Bluetooth discovery may continue in the background on supported devices. Met does not build a continuous GPS route history.</li>
    <li><strong>Venue check-ins</strong>: location-based check-in records include the venue and time and may include the coordinates supplied when the check-in is recorded. These discrete visit records support verification, venue lists, rewards, and related features; they are separate from continuous GPS tracking.</li>
    <li><strong>Venue guest lists and reports</strong>: approved venue owners and managers may see guest profile details shown in the venue guest list, such as display name, photo, bio, and interests, along with visit counts and last check-in time. Venue dashboards can show visit trends, top visitors, and RSVP totals. Met’s venue guest lists and dashboards do not display visitors’ raw GPS coordinates.</li>
    <li><strong>Encounters and connections</strong>: encounter records are linked internally to the accounts involved and include timing and encounter metadata. They are separate from the live presence point and are not a continuous route history. Profile details and social links are governed by visibility and mutual-reveal controls.</li>
    <li><strong>Plans, Hangouts, and Events</strong>: titles, descriptions, dates, locations, privacy and invite settings, invitations, RSVPs, join requests, attendance, and related conversations.</li>
    <li><strong>Networks</strong>: if you create or join a Network, Met processes its name, description, category, membership, and any neighborhood location and radius provided for the Network.</li>
    <li><strong>Content you submit</strong>: messages, photos, voice messages, venue Guestbook notes and photos, reviews, ratings, and reports. Content may be visible to the audience for the feature where you post it.</li>
    <li><strong>Device and service data</strong>: push-notification tokens and preferences, subscription status and identifiers, and diagnostic or security logs needed to operate and protect Met. Met also processes request IP addresses and account identifiers for temporary rate limits and abuse prevention. Counters expire after their configured window, generally one minute and up to one hour for some endpoints. Security logs may contain a shortened identifier; a troubleshooting log may include the request key if a rate-limit service fails.</li>
    <li><strong>Feedback and safety reports</strong>: the category and message you submit, plus your account identifier, so Met can review concerns and respond. Do not submit or forward sexual images or videos of minors.</li>
  </ul>

  <h2>3. Nearby visibility</h2>
  <p>Nearby visibility is optional. When enabled, nearby users may detect your device through Bluetooth and may encounter your profile according to the App’s visibility and mutual-reveal controls. Met’s normal screens do not display your raw current GPS coordinates to other users. GPS access is foreground-only; Bluetooth may operate in the background on supported devices.</p>
  <p>Turn visibility off in the App to stop participating in new nearby discovery. The App asks Met’s services to update your visibility and clear your current presence. If it cannot confirm the change, it will warn you. Turning visibility off does not erase past encounters, check-ins, content already shared, or existing connections.</p>

  <p><strong>Dating visibility:</strong> Dating is separate from nearby visibility. While your Dating profile is active, eligible Dating users can see it. Members with Met Plus or Met Pro may see that you liked them before you match. You can pause or leave Dating at any time.</p>

  <h2>4. What we don't do</h2>
  <ul>
    <li>We do not sell your data.</li>
    <li>We do not show you ads.</li>
    <li>We do not track you across other apps or websites.</li>
  </ul>

  <h2>5. Who we share data with</h2>
  <ul>
    <li><strong>Replit</strong>: hosts Met’s API and related service infrastructure.</li>
    <li><strong>Firebase and Google</strong>: provide authentication, database, media storage, and push-notification services. Google Cloud Vision checks profile and Dating photos for safety and face requirements. Google Places may receive coordinates for some venue lookups and check-in flows. Google privacy information: <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">policies.google.com/privacy</a>.</li>
    <li><strong>Apple or Android geocoder</strong>: on iOS and Android, the search text you enter for an event location is sent first to the phone’s built-in geocoding service to find address suggestions. This search does not send your device coordinates.</li>
    <li><strong>Photon by Komoot</strong>: if the phone geocoder has no usable matches, Photon receives the same event-location search text as a fallback and returns place suggestions. Web event-location searches use Photon directly. These event-search requests do not send your device coordinates. See <a href="https://www.komoot.com/privacy" target="_blank" rel="noopener">Komoot’s privacy information</a>.</li>
    <li><strong>OpenStreetMap Nominatim</strong>: may receive coordinates when you resolve or create a neighborhood network, to return the corresponding neighborhood name. See <a href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noopener">OpenStreetMap Foundation’s privacy policy</a>.</li>
    <li><strong>Rate-limiting service</strong>: Met may use Redis or an equivalent service to hold temporary request counters keyed by IP address or account identifier. These counters expire at the configured rate-limit window.</li>
    <li><strong>Expo</strong>: routes push notifications for devices using Expo push tokens. Push providers receive the token and notification content needed to deliver a notification. See <a href="https://expo.dev/privacy" target="_blank" rel="noopener">expo.dev/privacy</a>.</li>
    <li><strong>RevenueCat</strong>: processes subscription status and identifiers so purchases can be synchronized. See <a href="https://www.revenuecat.com/privacy" target="_blank" rel="noopener">revenuecat.com/privacy</a>.</li>
    <li><strong>Apple and Google</strong>: provide sign-in and process App Store or Google Play purchases and push delivery, when those services are used.</li>
    <li><strong>Email providers</strong>: configured email services, including Gmail or SMTP, may deliver account notices and venue-related messages.</li>
  </ul>
  <p>These providers process data to provide their services to Met. We do not sell your personal data.</p>

  <h2>6. How long we keep your data</h2>
  <p>We keep account and activity data while your account is active. Dating verification selfies and government-ID images are private and deleted after a decision; for the government-ID review, we retain the outcome, review date, and profile-consistency fingerprint. If image deletion fails, it is blocked from review and administrators can retry cleanup. A current presence point is updated rather than stored as a continuous route; the nearby service ignores it after 15 minutes without an update, and turning visibility off clears it. Discrete venue check-ins and content you post are retained while your account is active unless removed earlier. Event photos are scheduled for removal 12 hours after an event ends; Plan chat photos and voice messages are scheduled for removal after 12 hours. Guestbook entries do not automatically expire, but can be removed through account deletion or moderation.</p>
  <p>Leaving Dating removes your Dating profile, Dating photos, likes, passes and Dating location, and ends your matches and access to Dating chats. Match history, blocks, safety reports, review outcomes and messages already sent may be kept until no longer needed or until account deletion.</p>
  <p>When you request account deletion in Settings, we hide the account and retain account data, activity, event-creation history, and subscription association for 30 days so you can restore it by signing in with the same account. After 30 days, we delete account-linked data and user content. A Network record you created is not automatically deleted with your account; its name, description, location, and internal creator reference may remain after your membership is removed. If you manage a venue, the deletion flow lets you choose whether its venue profile is kept or deleted; a venue profile you choose to keep remains separate from the personal account. Deleting a Met account does not cancel an Apple App Store or Google Play subscription; cancel it through the store if you do not want future renewals.</p>

  <h2>7. Your rights</h2>
  <p>You can:</p>
  <ul>
    <li>Access or update your profile at any time inside the app.</li>
    <li>Delete your account at any time, from the app or by emailing us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</li>
    <li>Withdraw your location permission at any time from your device's Settings → ${COMPANY_NAME}.</li>
    <li>Request a copy of the data we hold about you by emailing <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</li>
  </ul>
  <p>Residents of the EU/EEA, UK, California, and other jurisdictions with data-protection laws have additional rights under their local laws (right to object, right to portability, right to lodge a complaint with a supervisory authority). Email us to exercise any of these.</p>

  <h2>8. Children</h2>
  <p>Met is for people who are at least 18 years old. Do not create an account if you are under 18. If we learn that an under-18 person has an account, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> so we can take appropriate action.</p>

  <h2>9. Security</h2>
  <p>Your data is transmitted over HTTPS and stored in encrypted form by our service providers. We use safeguards intended to protect information, but no system can guarantee absolute security. App Store and Google Play review submissions against their platform requirements; approval is not a security or privacy guarantee.</p>

  <h2>10. International transfers</h2>
  <p>Our service providers may process data in countries other than your own. The laws that apply to those transfers and the protections available to you depend on your location and the relevant service provider.</p>

  <h2>11. Changes to this policy</h2>
  <p>If we make material changes to this policy, we'll post the new version here and update the "Last updated" date at the top. For substantial changes we'll also notify you in the app.</p>

  <h2>12. Contact</h2>
  <p>Questions, requests, or concerns? Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
  `,
);

const venueManagerTermsHtml = layout(
  "Venue Manager Terms",
  `
  <h1>Venue Manager Terms</h1>
  <p class="muted">Review draft · Last updated ${LAST_UPDATED}</p>
  <div class="card">
    <p><strong>Draft for review.</strong> These general terms are presented for product and legal review and are not a final legal agreement. Please contact us with questions at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
  </div>

  <h2>1. Using Venue Manager</h2>
  <p>Venue Manager lets authorized venue owners and team members manage a venue's public listing and related content on Met. You are responsible for keeping your sign-in details private, limiting access to people you authorize, and activity carried out through your account.</p>

  <h2>2. Approved venue activation</h2>
  <p>After the first registration invitation is sent, the invited owner has 14 days to complete account registration. After registration, an approved venue is expected to receive at least 10 genuine guest check-ins verified by the venue's Met QR code within 30 days. A check-in counts only when it is QR-verified by the service; do not create or arrange false check-ins.</p>
  <p>If these activation milestones are not met, Met may delist the venue from public discovery. Delisting is reversible: the venue owner may contact support to discuss restoring an eligible listing. These milestones support an accurate and useful guest experience and are not a guarantee of placement, traffic, or business results.</p>

  <h2>3. Venue information and content</h2>
  <p>You confirm that information and materials you submit are accurate to the best of your knowledge, that you have permission to use them, and that they do not violate another person's rights or applicable requirements. Keep public details, hours, offers, and event information current. Do not post misleading, unlawful, abusive, or unsafe content.</p>
  <p>You retain your rights in submitted content. To operate and display a listing, you allow Met to host, format, reproduce, and show the materials you provide in the service and its guest-facing surfaces. You can update listing content through Venue Manager where those controls are available.</p>

  <h2>4. Access, review, and availability</h2>
  <p>Met may review, restrict, or remove content or a listing when reasonably needed to protect guests, maintain service integrity, address a report, or enforce these terms. Venue Manager and its features may change or be temporarily unavailable. Do not use the service to interfere with its operation or access data you are not authorized to view.</p>

  <h2>5. Team members</h2>
  <p>Owners are responsible for invitations and access levels they grant to team members. Remove access when it is no longer needed. Team members must use the service only for the venue and permissions assigned to them.</p>

  <h2>6. Changes and contact</h2>
  <p>We may update this draft and will identify a new version when terms change. Material changes should be reviewed before being treated as final. Contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> for support or questions about a listing.</p>
  <p class="muted">This review draft describes proposed product rules and is not legal advice.</p>
  `,
);

const venueManagerPrivacyHtml = layout(
  "Venue Manager Privacy",
  `
  <h1>Venue Manager Privacy</h1>
  <p class="muted">Review draft · Last updated ${LAST_UPDATED}</p>
  <div class="card">
    <p><strong>Draft for review.</strong> This general overview is intended to help venue owners and team members understand information involved in Venue Manager. It is not a final privacy notice. Contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with questions.</p>
  </div>

  <h2>1. Information that may be used</h2>
  <ul>
    <li><strong>Account and access details</strong>, such as name, business email, password credentials, membership role, invitations, and account-security events.</li>
    <li><strong>Venue listing information</strong>, such as venue name, contact and location details, description, images, opening hours, events, rewards, announcements, and Guestbook content that you or your team provide.</li>
    <li><strong>Visitor and event activity</strong>, such as venue check-in totals and trends, top-visitor counts, RSVP totals, event attendance, and guest-list profile details including display name, photo, bio, interests, and last check-in time. Venue guest lists and dashboards do not show visitors’ raw GPS coordinates; the <a href="/privacy">main Met Privacy Policy</a> explains location data stored by the service.</li>
    <li><strong>Service activity</strong>, such as listing changes, invitations, QR-verified check-in totals, and operational logs needed to provide, secure, and support the portal. Met may process request IP addresses and account identifiers for temporary rate limits and abuse prevention.</li>
  </ul>

  <h2>2. How information may be used</h2>
  <p>Information is used to operate accounts and team access, display and manage venue listings and content, provide guest lists and venue activity reports, measure activation and service use, respond to support requests, protect the service, and meet applicable requirements. Public listing fields and published content may be visible to Met guests. Guest-list and visitor-report details are available only to venue owners and managers with access to that venue.</p>

  <h2>3. Sharing and service providers</h2>
  <p>Information may be handled by service providers that support hosting, authentication, email delivery, storage, place lookup, subscription services, notifications, and rate limiting. The <a href="/privacy">main Met Privacy Policy</a> lists the providers used by the mobile app. Information may also be shared when needed to protect people or the service or respond to a valid request. Confirm the production provider and retention details for rate limiting during legal review.</p>

  <h2>4. Retention and security</h2>
  <p>Information is retained for as long as needed to operate the listing, maintain account and security records, resolve issues, or meet applicable requirements. Met’s main Privacy Policy explains retention of visitor check-in records and user account data. Access controls and other safeguards are used to protect information, but no online service can promise absolute security. Specific retention periods and safeguards should be confirmed before this review draft is finalized.</p>

  <h2>5. Choices and requests</h2>
  <p>Owners and team members can keep account and listing details current through available portal controls. For access, correction, deletion, or other privacy requests, email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. We may need to verify a request before acting on it.</p>

  <h2>6. Updates</h2>
  <p>This notice may be revised as Venue Manager changes. A final notice should identify its version and effective date and explain any material changes.</p>
  <p class="muted">This review draft is not a complete description of verified operational practices or legal advice.</p>
  `,
);

// Android App Links verification file.
// Google's Play Console verifies this JSON at:
//   https://<domain>/.well-known/assetlinks.json
// The SHA-256 fingerprint here must match the app signing key shown in
// Play Console → Setup → App integrity → App signing key certificate.
const assetLinks = JSON.stringify(
  [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "app.met.founders",
        sha256_cert_fingerprints: [
          "A0:FF:D9:D6:F1:6C:9F:C8:FB:72:7A:84:F6:3E:01:5B:FE:9F:B1:F1:83:A3:ED:0B:AC:00:55:23:5B:3F:42:59",
        ],
      },
    },
  ],
  null,
  2,
);

// iOS Universal Links verification file.
// Apple's servers fetch this at:
//   https://<domain>/.well-known/apple-app-site-association
// to confirm the app is allowed to claim the listed paths.
// Team ID + bundle identifier must match the values in eas.json / app.json.
const appleAppSiteAssociation = JSON.stringify(
  {
    applinks: {
      apps: [],
      details: [
        {
          appID: "AWHU9BTQQX.app.met.founders",
          paths: [
            // Referral links  e.g. /r/ABC123
            "/r/*",
            // Personal connection invites  e.g. /connect/ABC123
            "/connect/*",
            // Network invite links  e.g. /join/CODE1234
            "/join/*",
            // Shareable event invitations.
            "/event-invite/*",
            "/i/*",
            // Venue event QR check-in links.
            "/event-check-in/*",
            // Shared event detail links  e.g. /event-details/venue/123
            "/event-details/*",
            // Venue-owner registration / dashboard entry point
            "/venue-owner",
            "/venue-owner/*",
            // Venue QR check-in links  e.g. /v/ChIJxxx?t=<uuid>
            "/v/*",
          ],
        },
      ],
    },
  },
  null,
  2,
);

const router: IRouter = Router();

// Serve without a file extension too — both variants are required.  Apple's
// crawler requests the no-extension form; some older tools use the .json form.
router.get(
  [
    "/.well-known/apple-app-site-association",
    "/.well-known/apple-app-site-association.json",
  ],
  (_req: Request, res: Response) => {
    res
      .status(200)
      .type("application/json")
      .set("Cache-Control", "public, max-age=3600")
      .send(appleAppSiteAssociation);
  },
);

router.get("/.well-known/assetlinks.json", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("application/json")
    .set("Cache-Control", "public, max-age=3600")
    .send(assetLinks);
});

router.get(
  ["/event-invite/:token", "/i/:token"],
  async (req: Request, res: Response): Promise<void> => {
    const token =
      typeof req.params["token"] === "string" ? req.params["token"] : "";
    if (!isValidEventInviteToken(token)) {
      res.status(404).type("text").send("Invitation not found.");
      return;
    }
    const appUrl = `met:///event-invite/${encodeURIComponent(token)}`;
    const handoffScript = buildEventInviteHandoffScript(
      token,
      req.get("user-agent") ?? "",
    );
    let publicActivity: {
      title: string;
      description: string | null;
      startsAt: Date;
      location: string | null;
      imageUrl: string | null;
      joinApprovalRequired: boolean;
    } | null = null;
    let privatePlan: {
      title: string;
      imageUrl: string | null;
    } | null = null;
    try {
      const compactInvite = parseCompactEventInviteToken(token);
      const eventRows = compactInvite?.eventType === "venue"
        ? []
        : await db
            .select({
              id: communityEventsTable.id,
              inviteTokenHash: communityEventsTable.inviteTokenHash,
              title: communityEventsTable.title,
              description: communityEventsTable.description,
              startsAt: communityEventsTable.startsAt,
              location: communityEventsTable.location,
              imageUrl: communityEventsTable.imageUrl,
              galleryPhotos: communityEventsTable.galleryPhotos,
              visibility: communityEventsTable.visibility,
              joinApprovalRequired: communityEventsTable.joinApprovalRequired,
            })
            .from(communityEventsTable)
            .where(
              and(
                compactInvite
                  ? eq(communityEventsTable.id, compactInvite.eventId)
                  : eq(communityEventsTable.inviteTokenHash, hashEventInviteToken(token)),
                eq(communityEventsTable.verifiedExplorersOnly, false),
                eq(communityEventsTable.isHidden, false),
                or(
                  eq(communityEventsTable.visibility, "public"),
                  and(
                    eq(communityEventsTable.visibility, "invite_only"),
                    eq(communityEventsTable.joinApprovalRequired, false),
                    isNull(communityEventsTable.invitePasscodeHash),
                  ),
                ),
              ),
            )
            .limit(1);
      const eventCandidate = eventRows[0];
      const event =
        eventCandidate &&
        (!compactInvite ||
          verifyCompactEventInviteToken(
            token,
            "member",
            eventCandidate.id,
            eventCandidate.inviteTokenHash,
          ))
          ? eventCandidate
          : undefined;
      if (event?.visibility === "invite_only" && event.title) {
        privatePlan = {
          title: event.title,
          imageUrl: event.galleryPhotos?.[0] ?? event.imageUrl ?? null,
        };
      } else {
        const startsAt = event?.startsAt ?? null;
        publicActivity =
          event &&
          event.visibility === "public" &&
          typeof event.title === "string" &&
          startsAt &&
          Number.isFinite(startsAt.getTime())
            ? {
                title: event.title,
                description: event.description ?? null,
                startsAt,
                location: event.location ?? null,
                imageUrl: event.galleryPhotos?.[0] ?? event.imageUrl ?? null,
                joinApprovalRequired: event.joinApprovalRequired,
              }
            : null;
      }
    } catch (error) {
      req.log?.warn({ error }, "Could not load event share preview");
    }
    const previewTitle =
      publicActivity || privatePlan
        ? escapeHtml((publicActivity ?? privatePlan)!.title)
        : "You’re invited to Met";
    const previewDescription = publicActivity
      ? escapeHtml(
          [
            new Intl.DateTimeFormat("en", {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZone: "UTC",
              timeZoneName: "short",
            }).format(publicActivity.startsAt),
            publicActivity.location,
            publicActivity.description?.trim(),
          ]
            .filter(Boolean)
            .join(" · "),
        )
      : privatePlan
        ? "Open this private plan in Met to see the details."
        : "Open your invitation in Met to see the details.";
    const previewImage = escapeHtml(
      publicActivity
        ? resolveEventPreviewImageUrl(publicActivity.imageUrl)
        : privatePlan
          ? resolveEventPreviewImageUrl(privatePlan.imageUrl)
          : DEFAULT_EVENT_PREVIEW_IMAGE,
    );
    const previewUrl = escapeHtml(
      new URL(req.originalUrl, CANONICAL_APP_ORIGIN).toString(),
    );
    const visibleEventDetails = publicActivity
      ? `<section class="event">
        <p class="eyebrow">MET ACTIVITY</p>
        <h1>${previewTitle}</h1>
        ${publicActivity.imageUrl ? `<img src="${previewImage}" alt="${escapeHtml(publicActivity.title)}" />` : ""}
        <p>${previewDescription}</p>
        <p>${publicActivity.joinApprovalRequired ? "Open Met to request to join. The host still approves every request." : "Open Met to respond to the invitation."}</p>
      </section>`
      : privatePlan
        ? `<section class="event">
        <p class="eyebrow">PRIVATE PLAN INVITATION</p>
        <h1>${previewTitle}</h1>
        ${privatePlan.imageUrl ? `<img src="${previewImage}" alt="${escapeHtml(privatePlan.title)}" />` : ""}
        <p>Open Met to see the plan details and respond to the invitation.</p>
      </section>`
        : `<section class="event">
        <div class="mark" aria-hidden="true">M</div>
        <p class="eyebrow">A LITTLE CLOSER, TOGETHER</p>
        <h1>You’re invited</h1>
        <p>Your invitation is ready in Met. Open the app to see the details and respond.</p>
      </section>`;
    res
      .status(200)
      .type("html")
      .set("Cache-Control", "no-store")
      .set("Referrer-Policy", "no-referrer")
      .send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <meta name="referrer" content="no-referrer" />
    <title>${previewTitle} · Met</title>
    <link rel="canonical" href="${previewUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Met" />
    <meta property="og:url" content="${previewUrl}" />
    <meta property="og:title" content="${previewTitle}" />
    <meta property="og:description" content="${previewDescription}" />
    <meta property="og:image" content="${previewImage}" />
    <meta property="og:image:alt" content="${previewTitle}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${previewTitle}" />
    <meta name="twitter:description" content="${previewDescription}" />
    <meta name="twitter:image" content="${previewImage}" />
    <style>
      *{box-sizing:border-box}
      body{margin:0;min-height:100vh;padding:24px;display:grid;place-items:center;background:#f1f8f0;color:#1a2421;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      main{width:min(520px,100%);overflow:hidden;border:1px solid #dce8d9;border-radius:28px;background:white;box-shadow:0 22px 70px #15311a18}
      .top{height:8px;background:#3dcc44}
      .content{padding:30px}
      .event img{display:block;width:100%;max-height:260px;object-fit:cover;border-radius:20px;margin-bottom:22px}
      .mark{width:48px;height:48px;border-radius:16px;background:#3dcc44;color:white;display:grid;place-items:center;font-weight:800;font-size:22px;margin-bottom:20px}
      .eyebrow{margin:0 0 8px;color:#23862c;font-size:11px;font-weight:800;letter-spacing:.14em}
      h1{font-size:clamp(25px,6vw,34px);line-height:1.15;letter-spacing:-.035em;margin:0 0 12px}
      p{margin:0 0 12px;color:#58645e}
      .actions{display:grid;gap:10px;padding:0 30px 30px}
      a{display:flex;min-height:50px;align-items:center;justify-content:center;padding:12px 18px;border-radius:16px;background:#3dcc44;color:#fff;text-decoration:none;font-weight:750}
      a.secondary{background:#f1f8f0;color:#1a2421;border:1px solid #dce8d9}
      .muted{font-size:12px;text-align:center;padding:0 28px 24px;margin:0}
      @media(max-width:480px){body{padding:14px}.content{padding:24px}.actions{padding:0 24px 24px}}
    </style>
  </head>
  <body>
    <main>
      <div class="top"></div>
      <div class="content">${visibleEventDetails}</div>
      <div class="actions">
        <a href="${appUrl}">Open invitation in Met</a>
        <a class="secondary" href="${EVENT_INVITE_APP_STORE_URL}">Get Met on the App Store</a>
        <a class="secondary" href="${EVENT_INVITE_PLAY_STORE_URL}">Get Met on Google Play</a>
      </div>
      <p class="muted">If you install Met, return here and tap “Open invitation in Met”. Passcode-protected invitations will still ask for their passcode in the app.</p>
    </main>
    ${handoffScript}
  </body>
</html>`);
  },
);

router.get("/event-check-in/:token", (req: Request, res: Response) => {
  const token = typeof req.params["token"] === "string" ? req.params["token"] : "";
  if (!isValidEventCheckinToken(token)) {
    res.status(404).type("text").send("Event check-in code not found.");
    return;
  }
  const appStoreUrl =
    "https://apps.apple.com/vn/app/met-city-social-hubs/id6764364926";
  const playStoreUrl =
    "https://play.google.com/store/apps/details?id=app.met.founders";
  const appUrl = `met:///event-check-in/${encodeURIComponent(token)}`;
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "no-store")
    .send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>Event check-in · Met</title>
    <style>
      body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f3;color:#1a2421;font:16px system-ui,sans-serif}
      main{width:min(440px,calc(100% - 40px));padding:30px;border-radius:20px;background:white;box-shadow:0 12px 40px #132a1918;text-align:center}
      h1{font-size:25px;margin:0 0 10px}p{line-height:1.55;color:#58645e}
      a{display:inline-block;margin:8px;padding:12px 18px;border-radius:10px;background:#1a2421;color:white;text-decoration:none;font-weight:700}
    </style>
  </head>
  <body>
    <main>
      <h1>Check in with Met</h1>
      <p>Open this event check-in code in the Met app to record your attendance.</p>
      <p><a href="${appStoreUrl}">App Store</a><a href="${playStoreUrl}">Google Play</a></p>
      <p><a href="${appUrl}">Continue in Met</a></p>
    </main>
  </body>
</html>`);
});

router.get("/event-details/:eventType/:eventId", async (req: Request, res: Response): Promise<void> => {
  const eventType = req.params["eventType"];
  const eventId = req.params["eventId"];
  if (
    eventType !== "venue" ||
    typeof eventId !== "string" ||
    !/^[1-9]\d*$/.test(eventId) ||
    !Number.isSafeInteger(Number(eventId))
  ) {
    res.status(404).type("text").send("Event not found.");
    return;
  }

  const [event] = await db
    .select({
      title: venueEventsTable.title,
      startsAt: venueEventsTable.startsAt,
      imageUrl: venueEventsTable.imageUrl,
      venueName: venueOwnerProfilesTable.businessName,
    })
    .from(venueEventsTable)
    .innerJoin(
      venueOwnerProfilesTable,
      eq(venueOwnerProfilesTable.placeId, venueEventsTable.placeId),
    )
    .where(
      and(
        eq(venueEventsTable.id, Number(eventId)),
        eq(venueEventsTable.isPublished, true),
        eq(venueEventsTable.isHidden, false),
        eq(venueEventsTable.visibility, "public"),
        eq(venueOwnerProfilesTable.isApproved, true),
        eq(venueOwnerProfilesTable.applicationStatus, "approved"),
      ),
    )
    .limit(1);

  if (!event) {
    res
      .status(404)
      .type("html")
      .set("Cache-Control", "no-store")
      .send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>Event unavailable · Met</title>
  </head>
  <body><main><h1>Event unavailable</h1><p>This event is no longer available.</p></main></body>
</html>`);
    return;
  }

  const eventUrl = new URL(
    `/event-details/venue/${eventId}`,
    CANONICAL_APP_ORIGIN,
  );
  const previewVersion = req.query["preview"];
  if (
    typeof previewVersion === "string" &&
    /^[1-9]\d{0,15}$/.test(previewVersion) &&
    Number.isSafeInteger(Number(previewVersion))
  ) {
    eventUrl.searchParams.set("preview", previewVersion);
  }
  const canonicalEventUrl = eventUrl.toString();
  const appUrl = `met:///event-details/venue/${encodeURIComponent(eventId)}`;
  const appStoreUrl =
    "https://apps.apple.com/vn/app/met-city-social-hubs/id6764364926";
  const playStoreUrl =
    "https://play.google.com/store/apps/details?id=app.met.founders";
  const eventTitle = escapeHtml(event.title);
  const venueName = escapeHtml(event.venueName);
  const eventDate = escapeHtml(
    new Intl.DateTimeFormat("en", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    }).format(event.startsAt),
  );
  const eventImage = escapeHtml(resolveEventPreviewImageUrl(event.imageUrl));
  const previewDescription = escapeHtml(`${eventDate} · ${event.venueName}`);
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "no-store")
    .send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>${eventTitle} · Met</title>
    <link rel="canonical" href="${escapeHtml(canonicalEventUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${escapeHtml(canonicalEventUrl)}" />
    <meta property="og:title" content="${eventTitle}" />
    <meta property="og:description" content="${previewDescription}" />
    <meta property="og:image" content="${eventImage}" />
    <meta property="og:image:alt" content="${escapeHtml(`${event.title} at ${event.venueName}`)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${eventTitle}" />
    <meta name="twitter:description" content="${previewDescription}" />
    <meta name="twitter:image" content="${eventImage}" />
    <style>
      body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f3;color:#1a2421;font:16px system-ui,sans-serif}
      main{width:min(440px,calc(100% - 40px));padding:30px;border-radius:20px;background:white;box-shadow:0 12px 40px #132a1918;text-align:center}
      h1{font-size:25px;margin:0 0 10px}p{line-height:1.55;color:#58645e}
      a{display:inline-block;margin:8px;padding:12px 18px;border-radius:10px;background:#1a2421;color:white;text-decoration:none;font-weight:700}
    </style>
  </head>
  <body>
    <main>
      <img src="${eventImage}" alt="${escapeHtml(`${event.title} at ${event.venueName}`)}" style="display:block;width:100%;max-height:280px;object-fit:cover;border-radius:14px;margin-bottom:18px" />
      <h1>${eventTitle}</h1>
      <p>${eventDate}<br />${venueName}</p>
      <p>Open this event in Met to RSVP.</p>
      <p><a href="${appUrl}">Open event in Met</a></p>
      <p><a href="${appStoreUrl}">App Store</a><a href="${playStoreUrl}">Google Play</a></p>
    </main>
  </body>
</html>`);
});

function resolveEventPreviewImageUrl(imageUrl: string | null): string {
  if (!imageUrl) return DEFAULT_EVENT_PREVIEW_IMAGE;
  try {
    const parsed = new URL(imageUrl, `${CANONICAL_APP_ORIGIN}/`);
    return parsed.protocol === "https:"
      ? parsed.href
      : DEFAULT_EVENT_PREVIEW_IMAGE;
  } catch {
    return DEFAULT_EVENT_PREVIEW_IMAGE;
  }
}

// Venue QR check-in landing page.
//
// Primary path: a device with Met installed is intercepted by the OS via
// Universal Links (iOS) / App Links (Android) before this page ever loads —
// the app opens directly at the QR check-in confirmation screen.
//
// Fallback path (no app): validate the QR, then send mobile visitors directly
// to their platform's store. Unknown devices keep the store-choice page.
router.get("/v/:placeId", async (req: Request, res: Response) => {
  const APP_STORE_URL =
    "https://apps.apple.com/vn/app/met-city-social-hubs/id6764364926";
  const PLAY_STORE_URL =
    "https://play.google.com/store/apps/details?id=app.met.founders";

  const { placeId } = req.params as { placeId: string };
  const token = typeof req.query["t"] === "string" ? req.query["t"] : "";

  const host = req.get("host") ?? "metapp.replit.app";
  const proto = req.secure || process.env["NODE_ENV"] === "production" ? "https" : req.protocol;

  const storeButtons = `
    <p style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px">
      <a href="${APP_STORE_URL}" style="background:#1A2421;color:#fff;padding:11px 20px;border-radius:9px;font-weight:700;font-size:14px;text-decoration:none">App Store (iPhone)</a>
      <a href="${PLAY_STORE_URL}" style="background:#1A2421;color:#fff;padding:11px 20px;border-radius:9px;font-weight:700;font-size:14px;text-decoration:none">Google Play (Android)</a>
    </p>`;

  // Look up the approved venue by placeId.
  let venue: typeof venueOwnerProfilesTable.$inferSelect | undefined;
  try {
    [venue] = await db
      .select()
      .from(venueOwnerProfilesTable)
      .where(
        and(
          eq(venueOwnerProfilesTable.placeId, placeId),
          eq(venueOwnerProfilesTable.isApproved, true),
          eq(venueOwnerProfilesTable.applicationStatus, "approved"),
        ),
      )
      .limit(1);
  } catch {
    // DB error — fall through to generic page rather than 500.
  }

  // Venue not registered in Met.
  if (!venue) {
    const html = layout(
      "Venue not found",
      `
      <h1>Venue not found</h1>
      <p>This QR code doesn't match any venue registered on Met. The venue may have removed their listing.</p>
      <div class="card">
        <h2 style="margin-top:0">Download Met</h2>
        <p>Met helps you discover people you've crossed paths with. Download the app to get started.</p>
        ${storeButtons}
      </div>
      `,
    );
    res.status(404).type("html").set("Cache-Control", "no-cache").send(html);
    return;
  }

  // Token present but doesn't match — QR code is invalid or was rotated.
  if (token && venue.qrToken !== token) {
    const safeName = escapeHtml(venue.placeName);
    const html = layout(
      "Invalid check-in link",
      `
      <h1>Invalid check-in link</h1>
      <p>This QR code is no longer valid. Please ask the venue for an updated QR code and scan it again.</p>
      <div class="card">
        <h2 style="margin-top:0">Don't have Met yet?</h2>
        <p>Download the app, then scan the updated QR code at <strong>${safeName}</strong> to check in.</p>
        ${storeButtons}
      </div>
      `,
    );
    res.status(400).type("html").set("Cache-Control", "no-cache").send(html);
    return;
  }

  // Installed apps are opened by iOS Universal Links / Android App Links
  // before this web route is requested. If the OS opens the web fallback,
  // send first-time mobile visitors directly to the matching store.
  const userAgent = req.get("user-agent") ?? "";
  if (/(iPhone|iPad|iPod)/i.test(userAgent)) {
    res.set("Cache-Control", "no-store").redirect(302, APP_STORE_URL);
    return;
  }
  if (/Android/i.test(userAgent)) {
    res.set("Cache-Control", "no-store").redirect(302, PLAY_STORE_URL);
    return;
  }

  // Valid venue (token matches or no token provided). Show the branded page.
  const baseUrl = `${proto}://${host}`;

  // Resolve cover photo to an absolute URL, then sanitize the scheme.
  const rawCoverUrl = venue.coverPhotoUrl
    ? venue.coverPhotoUrl.startsWith("/")
      ? `${baseUrl}${venue.coverPhotoUrl}`
      : venue.coverPhotoUrl
    : null;
  const safeCoverUrl = rawCoverUrl ? sanitizeUrl(rawCoverUrl) : null;

  // Escape all untrusted text values before interpolating into HTML.
  const safeName = escapeHtml(venue.placeName);
  const safeTagline = venue.tagline ? escapeHtml(venue.tagline) : null;
  // An explicit scheme link can reopen an installed app from a same-domain
  // browser page where Universal Links may intentionally stay in the browser.
  // Construct it from encoded components, never from user-supplied markup.
  const safeDeepLink = escapeHtml(`met:///v/${encodeURIComponent(placeId)}${token ? `?t=${encodeURIComponent(token)}` : ""}`);

  const coverBlock = safeCoverUrl
    ? `<img src="${escapeHtml(safeCoverUrl)}" alt="${safeName}" style="width:100%;max-height:260px;object-fit:cover;border-radius:14px;margin-bottom:20px;display:block" />`
    : "";

  const taglineBlock = safeTagline
    ? `<p style="color:#5C6B66;margin:4px 0 0">${safeTagline}</p>`
    : "";

  const html = layout(
    `Check in at ${safeName}`,
    `
    ${coverBlock}
    <h1 style="margin-bottom:4px">Check in at ${safeName}</h1>
    ${taglineBlock}

    <div class="card" style="margin-top:24px">
      <h2 style="margin-top:0">Already have Met?</h2>
      <p>Open Met to check in. If you need to sign in, we will keep this location ready for you.</p>
      <p style="margin-top:16px">
        <a href="${safeDeepLink}" style="background:#246B3B;color:#fff;padding:12px 22px;border-radius:9px;font-weight:700;font-size:15px;text-decoration:none;display:inline-block">Open Met to check in</a>
      </p>
    </div>

    <div class="card">
      <h2 style="margin-top:0">Don't have Met yet?</h2>
       <p>1. Install Met using your store below.</p>
       <p>2. Return to this browser page and tap <strong>Open Met to check in</strong>, or scan the printed QR code again.</p>
       <p>3. Sign in to confirm your visit. You can add a profile photo later, before using social features.</p>
      ${storeButtons}
      <p class="muted">Installing alone does not check you in. Your visit is confirmed inside Met, and private check-in does not make you visible to other people.</p>
    </div>
    `,
  );
  res.status(200).type("html").set("Cache-Control", "no-cache").send(html);
});

router.get("/support", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "public, max-age=300")
    .send(supportHtml);
});

router.get("/child-safety", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "public, max-age=300")
    .send(childSafetyHtml);
});

router.get("/privacy", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "public, max-age=300")
    .send(privacyHtml);
});

router.get("/terms", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "public, max-age=300")
    .send(termsHtml);
});

router.get("/venue-manager-terms", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "public, max-age=300")
    .send(venueManagerTermsHtml);
});

router.get("/venue-manager-privacy", (_req: Request, res: Response) => {
  res
    .status(200)
    .type("html")
    .set("Cache-Control", "public, max-age=300")
    .send(venueManagerPrivacyHtml);
});

export default router;
