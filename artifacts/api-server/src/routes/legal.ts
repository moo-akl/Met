import { Router, type IRouter, type Request, type Response } from "express";
import { eq, and } from "drizzle-orm";
import { db, venueEventsTable, venueOwnerProfilesTable } from "@workspace/db";
import { isValidEventInviteToken } from "../lib/eventInviteLinks";
import { isValidEventCheckinToken } from "../lib/eventCheckinLinks";

const CANONICAL_APP_ORIGIN = "https://met-app.org";
const DEFAULT_EVENT_PREVIEW_IMAGE = `${CANONICAL_APP_ORIGIN}/opengraph.jpg`;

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
const APP_NAME = "Met: We Crossed Paths";
const PLAY_LISTING_NAME = "Met: Plans, Hangouts & Events";
const LAST_UPDATED = "November 26, 2026";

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
  <p>Send feedback or a safety concern from Met by opening Settings → About Met → Send feedback. You can also report a profile or email us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. We review reports within 24 hours.</p>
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
  <p>We review safety reports and take appropriate action. When we become aware of CSAE or CSAM, we will restrict access to the content, remove it from Met, and take action on accounts involved. We cooperate with competent authorities and meet reporting or preservation obligations where required by applicable law.</p>
  <p>For child-safety questions, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. Met’s designated child-safety point of contact is provided to Google Play through Play Console.</p>

  <p class="muted" style="margin-top:32px">${PLAY_LISTING_NAME} · Last updated ${LAST_UPDATED}</p>
  `,
  PLAY_LISTING_NAME,
);

const termsHtml = layout(
  "Terms & Conditions for Met",
  `
  <h1>Terms &amp; Conditions for Met</h1>
  <p class="muted">Last updated April 27, 2026</p>

  <h2>1. Introduction &amp; Acceptance</h2>
  <p>By downloading or using the Met mobile application (“the App”), you agree to be bound by these Terms &amp; Conditions. If you do not agree, do not use the App. These terms constitute a legally binding agreement between you and MetApp Founders.</p>

  <h2>2. Eligibility</h2>
  <p><strong>Age:</strong> You must be at least 18 years old to use Met. By using the App, you represent and warrant that you meet this age requirement.</p>
  <p><strong>Verification:</strong> You agree to provide accurate information and may be required to complete AI-powered face verification to maintain account standing.</p>

  <h2>3. Description of Service: The “Social Radar”</h2>
  <p>Met is a social discovery platform that uses Background Location and Bluetooth Low Energy (BLE) to detect when users “cross paths” in the real world.</p>
  <p><strong>Encounters:</strong> An “Encounter” is recorded when two users are within a specific proximity.</p>
  <p><strong>Visibility:</strong> You can toggle your visibility at any time. When “Ghost Mode” is active, your location will not be broadcast to others.</p>

  <h2>4. Location &amp; Background Data Usage</h2>
  <p>To provide the core “Social Radar” value, Met requires Always-On Location Access.</p>
  <p><strong>Purpose:</strong> We collect your location data even when the app is closed or not in use to facilitate proximity alerts and record encounters.</p>
  <p><strong>Privacy:</strong> We do not share your live, exact GPS coordinates with other users. We only notify users that an “Encounter” has occurred within a general proximity.</p>
  <p><strong>Event location search:</strong> When you search for an event location, Met sends the text you enter to Photon by Komoot for place suggestions. If you choose device address search, that search text is sent to your phone’s built-in geocoder. Neither search sends your device coordinates.</p>

  <h2>5. User Conduct &amp; Safety</h2>
  <p>You agree not to use Met for:</p>
  <ul>
    <li>Stalking, harassing, or intimidating any individual.</li>
    <li>Impersonating others or creating bot accounts.</li>
    <li>Scraping data or reverse-engineering the App’s radar technology.</li>
    <li>Child sexual abuse and exploitation (CSAE), including grooming, sexual extortion, trafficking, solicitation, or creating, requesting, possessing, or sharing child sexual abuse material (CSAM).</li>
  </ul>
  <p><strong>Real-world safety:</strong> You are solely responsible for your interactions with other users. Met facilitates digital discovery but does not vet the physical safety of every user. Always meet in public, well-lit places.</p>

  <h2>6. Objectionable Content &amp; Reporting</h2>
  <p>Met has a zero-tolerance policy for objectionable content or abusive users.</p>
  <p><strong>User content:</strong> You own the content you post, but you grant Met a license to display it.</p>
  <p><strong>Reporting:</strong> Users can report profiles for inappropriate behavior. Child-safety reports can be sent in-app from Settings → About Met → Send feedback. Do not attach or forward sexual images or videos of minors. Met reviews and takes action on reports within 24 hours, and may remove content or suspend accounts for safety violations.</p>

  <h2>7. Limitation of Liability</h2>
  <p>TO THE MAXIMUM EXTENT PERMITTED BY LAW, MET SHALL NOT BE LIABLE FOR ANY DAMAGES RESULTING FROM:</p>
  <ul>
    <li>Physical or emotional harm arising from real-world meetings between users.</li>
    <li>Unauthorized access to your location data resulting from device theft.</li>
    <li>Any technical failure of the “Social Radar” to accurately detect proximity.</li>
  </ul>

  <h2>8. Account Termination</h2>
  <p>We reserve the right to suspend or delete your account at our sole discretion, without notice, if we believe you have violated these Terms or pose a safety risk to the community.</p>

  <h2>9. Changes to Terms</h2>
  <p>We may update these terms in 2026 to reflect new technology or regulations. Continued use of the App after changes constitutes acceptance of the new terms.</p>

  <h2>10. Contact Us</h2>
  <p>For support or to report a violation, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>

  <p class="muted" style="margin-top:32px">${APP_NAME} · Last updated April 27, 2026</p>
  `,
);

const privacyHtml = layout(
  "Privacy Policy",
  `
  <h1>Privacy Policy</h1>
  <p class="muted">Last updated ${LAST_UPDATED}</p>

  <p>Nearby visibility is off until you choose to opt in. This page explains what data we collect, why, and what you can do about it.</p>

  <h2>1. Who we are</h2>
  <p>${COMPANY_NAME} ("we", "us", "our") provides the ${APP_NAME} mobile application. You can reach us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>

  <h2>2. What we collect</h2>
  <ul>
    <li><strong>Account data</strong>: your email address (when you sign up with email), or a unique identifier from your Apple/Google account if you use those sign-in options.</li>
    <li><strong>Profile data</strong>: the name, bio, photo, and social handles you choose to share. You decide what to put here.</li>
    <li><strong>Location data</strong>: your approximate and precise location, used to detect nearby encounters. If you allow location access while creating an event, your device also uses it locally to sort place suggestions by distance; coordinates are not sent to the place-search provider for this feature. We do not store a continuous history of your location.</li>
    <li><strong>Encounter data</strong>: anonymous records of when and (approximately) where you crossed paths with other ${COMPANY_NAME} users. These are visible only to you and the other party (after mutual reveal).</li>
    <li><strong>Subscription data</strong>: if you subscribe to Met Plus or Met Pro, our payment partner (RevenueCat) records your subscription status and a device identifier so we can keep your subscription in sync across your devices.</li>
    <li><strong>Diagnostic data</strong>: basic crash and error reports so we can fix problems. These do not contain personal content.</li>
    <li><strong>Feedback and safety reports</strong>: the category and message you submit in the app, plus your account identifier, so we can review concerns, protect users, and respond. Do not submit or forward sexual images or videos of minors.</li>
  </ul>

  <h2>3. Nearby visibility</h2>
  <p>Nearby visibility is an optional setting. When you turn it on, nearby ${COMPANY_NAME} users can detect your phone over Bluetooth and see your name and profile photo. GPS coordinates are not shared through this visibility feature.</p>
  <p>Turn visibility off in the app to stop participating in new nearby discovery. The app stops local proximity activity and asks our services to update your account's visibility. If the app cannot confirm that the change reached every service, it will warn you; your account may remain visible on another device until the change is confirmed. Turning visibility off does not erase information already shared, past encounters, or existing connections.</p>

  <h2>4. What we don't do</h2>
  <ul>
    <li>We do not sell your data.</li>
    <li>We do not show you ads.</li>
    <li>We do not track you across other apps or websites.</li>
    <li>We do not share your GPS coordinates with nearby users through the visibility feature.</li>
  </ul>

  <h2>5. Who we share data with</h2>
  <ul>
    <li><strong>Firebase (Google)</strong>: handles authentication and stores your account/profile data. Firebase's privacy practices: <a href="https://firebase.google.com/support/privacy" target="_blank" rel="noopener">firebase.google.com/support/privacy</a>.</li>
    <li><strong>RevenueCat</strong>: handles subscription state. Their privacy notice: <a href="https://www.revenuecat.com/privacy" target="_blank" rel="noopener">revenuecat.com/privacy</a>.</li>
    <li><strong>Apple &amp; Google</strong>: process subscription payments and (if you choose to use them) sign-in.</li>
  </ul>
  <p>We do not share your data with anyone else.</p>

  <h2>6. How long we keep your data</h2>
  <p>We keep your account data for as long as your account exists. When you request account deletion in Settings, we hide the account and retain its data, event-creation history, and subscription association for 30 days so you can restore it by signing in with the same account. After 30 days, we permanently delete account data, including member-created events and their related records. Deleting a Met account does not cancel an Apple App Store or Google Play subscription; cancel it through the store if you do not want future renewals.</p>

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
  <p>${COMPANY_NAME} is not intended for anyone under 17. We do not knowingly collect data from children under 13. If you believe a child has created an account, email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> and we will remove it.</p>

  <h2>9. Security</h2>
  <p>Your data is transmitted over HTTPS and stored in encrypted form by our service providers. We use safeguards intended to protect information, but no system can guarantee absolute security. App Store and Google Play review submissions against their platform requirements; approval is not a security or privacy guarantee.</p>

  <h2>10. International transfers</h2>
  <p>Our service providers (Firebase, RevenueCat) operate servers in multiple countries. Your data may be transferred to and processed in countries other than your own.</p>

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
  <p class="muted">Review draft · Version venue-2026-09</p>
  <div class="card">
    <p><strong>Draft for review.</strong> These general terms are presented for product and legal review and are not a final legal agreement. They do not identify a legal entity or governing jurisdiction. Please contact us with questions at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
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
  <p class="muted">Review draft · Version venue-2026-09</p>
  <div class="card">
    <p><strong>Draft for review.</strong> This general overview is intended to help venue owners and team members understand information involved in Venue Manager. It is not a final privacy notice and does not identify a legal entity or governing jurisdiction. Contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with questions.</p>
  </div>

  <h2>1. Information that may be used</h2>
  <ul>
    <li><strong>Account and access details</strong>, such as name, business email, password credentials, membership role, invitations, and account-security events.</li>
    <li><strong>Venue listing information</strong>, such as venue name, contact and location details, description, images, opening hours, events, rewards, and announcements that you or your team provide.</li>
    <li><strong>Service activity</strong>, such as listing changes, QR-verified check-in totals, and operational logs needed to provide, secure, and support the portal.</li>
  </ul>

  <h2>2. How information may be used</h2>
  <p>Information is used to operate accounts and team access, display and manage venue listings and content, measure activation and service use, respond to support requests, protect the service, and meet applicable requirements. Public listing fields and published content may be visible to Met guests.</p>

  <h2>3. Sharing and service providers</h2>
  <p>Information may be handled by service providers that support hosting, authentication, email delivery, storage, and security. It may also be shared when needed to protect people or the service, respond to a valid request, or support a business transfer. Confirm provider details and applicable disclosures during legal review.</p>

  <h2>4. Retention and security</h2>
  <p>Information is retained for as long as needed to operate the listing, maintain account and security records, resolve issues, or meet applicable requirements. Access controls and other safeguards are used to protect information, but no online service can promise absolute security. Specific retention periods and safeguards should be confirmed before publication.</p>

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
            // Shareable community-event invitations  e.g. /event-invite/<token>
            "/event-invite/*",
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

router.get("/event-invite/:token", (req: Request, res: Response) => {
  const token = typeof req.params["token"] === "string" ? req.params["token"] : "";
  if (!isValidEventInviteToken(token)) {
    res.status(404).type("text").send("Invitation not found.");
    return;
  }
  const appStoreUrl =
    "https://apps.apple.com/vn/app/met-city-social-hubs/id6764364926";
  const playStoreUrl =
    "https://play.google.com/store/apps/details?id=app.met.founders";
  const appUrl = `met:///event-invite/${encodeURIComponent(token)}`;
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
    <title>Event invitation · Met</title>
    <style>
      body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f3;color:#1a2421;font:16px system-ui,sans-serif}
      main{width:min(440px,calc(100% - 40px));padding:30px;border-radius:20px;background:white;box-shadow:0 12px 40px #132a1918;text-align:center}
      h1{font-size:25px;margin:0 0 10px}p{line-height:1.55;color:#58645e}
      a{display:inline-block;margin:8px;padding:12px 18px;border-radius:10px;background:#1a2421;color:white;text-decoration:none;font-weight:700}
      .muted{font-size:13px}
    </style>
  </head>
  <body>
    <main>
      <h1>You’re invited</h1>
      <p>If Met is already installed, tap Continue. Otherwise, install it using the store button for your device, then return to this page and tap Continue to open your invitation.</p>
      <p><a href="${appStoreUrl}">Install from the App Store</a><a href="${playStoreUrl}">Install from Google Play</a></p>
      <p><a href="${appUrl}">Continue to your invitation in Met</a></p>
      <p class="muted">This page will not open the invitation automatically. If you lose this page, open the original invitation link again. Passcode-protected invitations will still ask for their passcode in Met.</p>
    </main>
  </body>
</html>`);
});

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
