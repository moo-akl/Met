import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  createCompactEventInviteToken,
  hashEventInviteToken,
} from "../lib/eventInviteLinks";

const mocks = vi.hoisted(() => ({
  chain: {
    select: vi.fn().mockReturnThis(), from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(), limit: vi.fn(),
  },
}));
vi.mock("@workspace/db", () => ({
  db: mocks.chain,
  communityEventsTable: {
    id: "communityId",
    inviteTokenHash: "communityInviteTokenHash",
    title: "communityTitle",
    description: "communityDescription",
    startsAt: "communityStartsAt",
    location: "communityLocation",
    imageUrl: "communityImageUrl",
    galleryPhotos: "communityGalleryPhotos",
    invitePasscodeHash: "communityInvitePasscodeHash",
    visibility: "communityVisibility",
    joinApprovalRequired: "communityJoinApprovalRequired",
    verifiedExplorersOnly: "communityVerifiedExplorersOnly",
    isHidden: "communityIsHidden",
  },
  venueOwnerProfilesTable: { placeId: "place", isApproved: "approved", applicationStatus: "status" },
  venueEventsTable: {
    id: "eventId",
    title: "eventTitle",
    startsAt: "eventStartsAt",
    imageUrl: "eventImageUrl",
    placeId: "eventPlaceId",
    isPublished: "eventIsPublished",
    isHidden: "eventIsHidden",
    visibility: "eventVisibility",
  },
}));
import legalRouter from "./legal";
const app = express();
app.use(legalRouter);
const venue = {
  placeName: "River & Park", tagline: "A place to visit",
  qrToken: "test-token", coverPhotoUrl: null,
};
beforeEach(() => { mocks.chain.limit.mockResolvedValue([venue]); });

describe("hotspot installation handoff page", () => {
  it.each([
    ["iPhone", "https://apps.apple.com/vn/app/met-city-social-hubs/id6764364926"],
    ["iPad", "https://apps.apple.com/vn/app/met-city-social-hubs/id6764364926"],
    ["Android", "https://play.google.com/store/apps/details?id=app.met.founders"],
  ])("sends %s visitors directly to the matching app store", async (ua, storeUrl) => {
    const res = await request(app).get("/v/place-123?t=test-token").set("User-Agent", ua);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(storeUrl);
    expect(res.headers["cache-control"]).toContain("no-store");
  });

  it("keeps the check-in context for desktop visitors", async () => {
    const res = await request(app).get("/v/place-123?t=test-token").set("User-Agent", "Desktop");

    expect(res.status).toBe(200);
    expect(res.headers.location).toBeUndefined();
    expect(res.text).toContain("River &amp; Park");
    expect(res.text).toContain("met:///v/place-123?t=test-token");
    expect(res.text).toContain("Return to this browser page");
    expect(res.text).toContain("Installing alone does not check you in");
    expect(res.text).toContain("apps.apple.com");
    expect(res.text).toContain("play.google.com");
  });
  it("rejects a rotated QR without claiming a check-in", async () => {
    const res = await request(app).get("/v/place-123?t=old-token");
    expect(res.status).toBe(400);
    expect(res.text).toContain("Invalid check-in link");
  });
  it("does not render venue-controlled HTML", async () => {
    mocks.chain.limit.mockResolvedValue([{ ...venue, placeName: "<script>alert(1)</script>" }]);
    const res = await request(app).get("/v/place-123?t=test-token");
    expect(res.text).not.toContain("<script>alert(1)</script>");
    expect(res.text).toContain("&lt;script&gt;");
  });
});

describe("event invitation installation handoff page", () => {
  const token = "a".repeat(43);

  it("keeps the explicit app and store actions available on desktop", async () => {
    const res = await request(app).get(`/event-invite/${token}`);

    expect(res.status).toBe(200);
    expect(res.headers.location).toBeUndefined();
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.text).toContain(
      `<a href="met:///event-invite/${token}">Open invitation in Met</a>`,
    );
    expect(res.text).toContain("Get Met on the App Store");
    expect(res.text).toContain("Get Met on Google Play");
    expect(res.text).toContain('<meta name="referrer" content="no-referrer" />');
    expect(res.text).not.toContain(`referrer=${token}`);
    expect(res.text).toContain("return here and tap");
    expect(res.text).toContain(
      "Passcode-protected invitations will still ask for their passcode in the app.",
    );
    expect(res.text).not.toContain("window.location");
    expect(res.text).not.toContain("<meta http-equiv=\"refresh\"");
  });

  it.each([
    [
      "iPhone",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
      "https://apps.apple.com/app/id6764364926",
    ],
    [
      "Android",
      "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36",
      "https://play.google.com/store/apps/details?id=app.met.founders",
    ],
  ])("hands mobile %s visitors to Met or the matching store", async (_label, userAgent, storeUrl) => {
    const res = await request(app)
      .get(`/i/${token}`)
      .set("User-Agent", userAgent);

    expect(res.status).toBe(200);
    expect(res.headers.location).toBeUndefined();
    expect(res.text).toContain(`var appUrl = "met:///event-invite/${token}"`);
    expect(res.text).toContain(`var storeUrl = "${storeUrl}"`);
    expect(res.text).toContain("window.location.href = appUrl");
    expect(res.text).toContain("window.location.href = storeUrl");
    expect(res.text).toContain('<meta property="og:title" content="You’re invited to Met" />');
  });

  it("does not run the handoff script for social preview crawlers", async () => {
    const res = await request(app)
      .get(`/i/${token}`)
      .set("User-Agent", "facebookexternalhit/1.1 (iPhone; CPU iPhone OS 18_0)");

    expect(res.status).toBe(200);
    expect(res.text).toContain('<meta property="og:image"');
    expect(res.text).not.toContain("window.location.href");
  });

  it("shows a rich preview for public activities shared to social platforms", async () => {
    const token = "b".repeat(43);
    mocks.chain.limit.mockResolvedValueOnce([{
      title: "Sunday in the Park",
      description: "Coffee and a relaxed walk.",
      startsAt: new Date("2030-06-02T12:00:00.000Z"),
      location: "Lumphini Park",
      imageUrl: "https://cdn.example.test/hangout.jpg",
      galleryPhotos: [],
      visibility: "public",
      joinApprovalRequired: true,
    }]);

    const res = await request(app).get(`/i/${token}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain(
      '<meta property="og:title" content="Sunday in the Park" />',
    );
    expect(res.text).toContain("Lumphini Park");
    expect(res.text).toContain("https://cdn.example.test/hangout.jpg");
    expect(res.text).toContain("host still approves every request");
    expect(res.text).toContain(
      `<meta property="og:url" content="https://met-app.org/i/${token}" />`,
    );
  });

  it("resolves a compact invitation URL and places the title before its image", async () => {
    process.env["SESSION_SECRET"] ??= "test-event-invite-session-secret";
    const rawToken = "c".repeat(22);
    const inviteTokenHash = hashEventInviteToken(rawToken);
    const compactToken = createCompactEventInviteToken(
      "member",
      77,
      inviteTokenHash,
    );
    mocks.chain.limit.mockResolvedValueOnce([{
      id: 77,
      inviteTokenHash,
      title: "Dinner with friends",
      description: "A relaxed evening.",
      startsAt: new Date("2030-06-02T12:00:00.000Z"),
      location: "Bangkok",
      imageUrl: "https://cdn.example.test/dinner.jpg",
      galleryPhotos: [],
      visibility: "public",
      joinApprovalRequired: false,
    }]);

    const res = await request(app).get(`/i/${compactToken}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain('<meta property="og:title" content="Dinner with friends" />');
    expect(res.text.indexOf("<h1>Dinner with friends</h1>"))
      .toBeLessThan(res.text.indexOf('src="https://cdn.example.test/dinner.jpg"'));
  });

  it("previews public direct-RSVP activities without claiming host approval", async () => {
    const token = "e".repeat(43);
    mocks.chain.limit.mockResolvedValueOnce([{
      title: "Riverside Picnic",
      description: "Bring a blanket.",
      startsAt: new Date("2030-06-02T12:00:00.000Z"),
      location: "Riverside Park",
      imageUrl: "https://cdn.example.test/picnic.jpg",
      galleryPhotos: [],
      visibility: "public",
      joinApprovalRequired: false,
    }]);

    const res = await request(app).get(`/i/${token}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain("Riverside Picnic");
    expect(res.text).toContain("https://cdn.example.test/picnic.jpg");
    expect(res.text).toContain("Open Met to respond to the invitation.");
    expect(res.text).not.toContain("host still approves every request");
  });

  it("keeps private Plan details out of link previews", async () => {
    mocks.chain.limit.mockResolvedValueOnce([]);

    const res = await request(app).get(`/event-invite/${"c".repeat(43)}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain('<meta property="og:title" content="You’re invited to Met" />');
    expect(res.text).toContain("Open your invitation in Met to see the details.");
    expect(res.text).not.toContain("private dinner address");
  });

  it("shows a private Plan title and cover without exposing its details", async () => {
    mocks.chain.limit.mockResolvedValueOnce([{
      title: "A quiet garden dinner",
      description: "Bring the secret dessert.",
      startsAt: new Date("2030-06-02T12:00:00.000Z"),
      location: "Private dinner address",
      imageUrl: null,
      galleryPhotos: ["https://cdn.example.test/garden.jpg"],
      visibility: "invite_only",
    }]);

    const res = await request(app).get(`/event-invite/${"d".repeat(43)}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain(
      '<meta property="og:title" content="A quiet garden dinner" />',
    );
    expect(res.text).toContain("https://cdn.example.test/garden.jpg");
    expect(res.text).toContain("Open this private plan in Met to see the details.");
    expect(res.text).not.toContain("Bring the secret dessert.");
    expect(res.text).not.toContain("Private dinner address");
    expect(res.text).not.toContain("June 2");
  });

  it("rejects malformed invitation tokens without rendering a continue link", async () => {
    const res = await request(app).get("/event-invite/not-a-valid-token");

    expect(res.status).toBe(404);
    expect(res.text).toContain("Invitation not found.");
    expect(res.text).not.toContain("met:///event-invite/");
  });
});

describe("public privacy policy", () => {
  it("serves the canonical policy with current location and service-provider disclosures", async () => {
    const res = await request(app).get("/privacy");

    expect(res.status).toBe(200);
    expect(res.headers.location).toBeUndefined();
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("Nearby visibility is optional.");
    expect(res.text).toContain("Privacy Policy for Met: Plans, Hangouts & Events");
    expect(res.text).toContain("may detect your device through Bluetooth");
    expect(res.text).toContain("do not display your raw current GPS coordinates to other users");
    expect(res.text).toContain("does not build a continuous GPS route history");
    expect(res.text).toContain("15 minutes without an update");
    expect(res.text).toContain("may include the coordinates supplied when the check-in is recorded");
    expect(res.text).toContain("approved venue owners and managers may see guest profile details");
    expect(res.text).toContain("request IP addresses and account identifiers for temporary rate limits");
    expect(res.text).toContain("up to one hour for some endpoints");
    expect(res.text).toContain("Turning visibility off does not erase past encounters");
    expect(res.text).toContain("Plans, Hangouts, and Events");
    expect(res.text).toContain("Networks</strong>: if you create or join a Network");
    expect(res.text).toContain("Guestbook entries do not automatically expire");
    expect(res.text).toContain("Photon by Komoot");
    expect(res.text).toContain("Apple or Android geocoder");
    expect(res.text).toContain("OpenStreetMap Nominatim");
    expect(res.text).toContain("Google Places may receive coordinates");
    expect(res.text).toContain("approval is not a security or privacy guarantee.");
    expect(res.text).not.toContain("military-grade");
  });
});

describe("public terms", () => {
  it("matches the current age, location, subscription, and deletion flows", async () => {
    const res = await request(app).get("/terms");

    expect(res.status).toBe(200);
    expect(res.text).toContain("Last updated December 23, 2026");
    expect(res.text).toContain("at least 18 years old");
    expect(res.text).toContain("Some features use foreground location access");
    expect(res.text).toContain("coordinates supplied when the check-in is recorded");
    expect(res.text).toContain("Met Plus and Met Pro subscriptions");
    expect(res.text).toContain("does not cancel a subscription purchased through Apple or Google");
    expect(res.text).toContain("A Network record you created is not automatically deleted with your account");
    expect(res.text).not.toContain("Always-On Location Access");
    expect(res.text).not.toContain("MetApp Founders");
  });
});

describe("venue event detail links", () => {
  it("includes event and invite paths in iOS universal-link association", async () => {
    const res = await request(app).get("/.well-known/apple-app-site-association");

    expect(res.status).toBe(200);
    expect(res.body.applinks.details[0].paths).toContain("/connect/*");
    expect(res.body.applinks.details[0].paths).toContain("/event-details/*");
    expect(res.body.applinks.details[0].paths).toContain("/event-invite/*");
    expect(res.body.applinks.details[0].paths).toContain("/i/*");
    expect(res.body.applinks.details[0].paths).toContain("/event-check-in/*");
  });

  it("routes a shared event URL to the event, not the venue check-in", async () => {
    mocks.chain.where.mockClear();
    mocks.chain.limit.mockResolvedValueOnce([{
      title: "Lantern Dinner",
      startsAt: new Date("2026-01-03T08:00:00.000Z"),
      imageUrl: "https://cdn.example.test/lantern-dinner.jpg",
      venueName: "River & Park",
    }]);

    const res = await request(app).get("/event-details/venue/123");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain('<meta property="og:title" content="Lantern Dinner" />');
    expect(res.text).toContain('<meta property="og:url" content="https://met-app.org/event-details/venue/123" />');
    expect(res.text).toContain("Sat, Jan 3, 2026, 8:00 AM UTC · River &amp; Park");
    expect(res.text).toContain('<meta property="og:image" content="https://cdn.example.test/lantern-dinner.jpg" />');
    expect(res.text).toContain('<meta name="twitter:image" content="https://cdn.example.test/lantern-dinner.jpg" />');
    expect(res.text).toContain("Open this event in Met to RSVP.");
    expect(res.text).toContain("met:///event-details/venue/123");
    expect(res.text).not.toContain("met:///v/");

    const [whereExpression] = mocks.chain.where.mock.calls[0] ?? [];
    const query = new PgDialect().sqlToQuery(whereExpression);
    expect(query.params).toEqual(
      expect.arrayContaining([123, true, false, "public", "approved"]),
    );
  });

  it("serves fresh metadata at each versioned share URL and preserves the cache key", async () => {
    mocks.chain.limit
      .mockResolvedValueOnce([{
        title: "Old Event Name",
        startsAt: new Date("2026-01-03T08:00:00.000Z"),
        imageUrl: "https://cdn.example.test/old-image.jpg",
        venueName: "River & Park",
      }])
      .mockResolvedValueOnce([{
        title: "Updated Event Name",
        startsAt: new Date("2026-02-04T10:30:00.000Z"),
        imageUrl: "https://cdn.example.test/new-image.jpg",
        venueName: "Harbor Hall",
      }]);

    const oldPreview = await request(app).get(
      "/event-details/venue/123?preview=1700000000000",
    );
    const updatedPreview = await request(app).get(
      "/event-details/venue/123?preview=1700000000001",
    );

    expect(oldPreview.text).toContain('content="Old Event Name"');
    expect(oldPreview.text).toContain("old-image.jpg");
    expect(updatedPreview.text).toContain(
      '<meta property="og:url" content="https://met-app.org/event-details/venue/123?preview=1700000000001" />',
    );
    expect(updatedPreview.text).toContain('content="Updated Event Name"');
    expect(updatedPreview.text).toContain(
      "Wed, Feb 4, 2026, 10:30 AM UTC · Harbor Hall",
    );
    expect(updatedPreview.text).toContain("new-image.jpg");
    expect(updatedPreview.headers["cache-control"]).toContain("no-store");
  });

  it("escapes event copy and falls back from an unsafe event image URL", async () => {
    mocks.chain.limit.mockResolvedValueOnce([{
      title: "<script>Party</script>",
      startsAt: new Date("2026-01-03T08:00:00.000Z"),
      imageUrl: "javascript:alert(1)",
      venueName: "River & Park",
    }]);

    const res = await request(app).get("/event-details/venue/123");

    expect(res.status).toBe(200);
    expect(res.text).toContain("&lt;script&gt;Party&lt;/script&gt;");
    expect(res.text).not.toContain("<script>Party</script>");
    expect(res.text).toContain("https://met-app.org/opengraph.jpg");
    expect(res.text).not.toContain("javascript:alert(1)");
  });

  it("does not expose preview metadata for a missing, deleted, or ineligible event", async () => {
    mocks.chain.limit.mockResolvedValueOnce([]);

    const res = await request(app).get("/event-details/venue/123");

    expect(res.status).toBe(404);
    expect(res.text).toContain("Event unavailable");
    expect(res.text).not.toContain("og:title");
    expect(res.text).not.toContain("og:image");
  });

  it.each(["member", "venue", "other"])("rejects unsupported or malformed event path %s", async (eventType) => {
    const path = eventType === "venue"
      ? "/event-details/venue/not-an-id"
      : `/event-details/${eventType}/123`;
    const res = await request(app).get(path);

    expect(res.status).toBe(404);
  });
});

describe("public child safety standards", () => {
  it("serves accessible standards that name Met and prohibit CSAE", async () => {
    const res = await request(app).get("/child-safety");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("Met: Plans, Hangouts & Events");
    expect(res.text).toContain("zero tolerance for child sexual abuse and exploitation (CSAE)");
    expect(res.text).toContain("sexual extortion");
    expect(res.text).toContain("CSAM");
    expect(res.text).toContain("Settings → About Met → Send feedback");
    expect(res.text).toContain("Child safety / CSAM");
    expect(res.text).toContain("within 24 hours");
    expect(res.text).toContain("metapp.contact@gmail.com");
    expect(res.text).toContain('href="/child-safety"');
  });
});

describe("public support page", () => {
  it("points child-safety reporters to the correct in-app category", async () => {
    const res = await request(app).get("/support");

    expect(res.status).toBe(200);
    expect(res.text).toContain("Settings → About Met → Send feedback");
    expect(res.text).toContain("Child safety / CSAM");
    expect(res.text).toContain("within 24 hours");
  });
});

describe("public Met terms", () => {
  it("serves the general terms alongside the other met-app.org policies", async () => {
    const res = await request(app).get("/terms");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("Terms &amp; Conditions for Met: Plans, Hangouts & Events");
    expect(res.text).toContain("Met: Plans, Hangouts & Events mobile application");
    expect(res.text).toContain("Child sexual abuse and exploitation (CSAE)");
    expect(res.text).toContain("Met reviews and takes action on reports within 24 hours");
    expect(res.text).toContain("metapp.contact@gmail.com");
    expect(res.text).toContain('href="/privacy"');
    expect(res.text).toContain('href="/child-safety"');
  });
});

describe("venue manager policy drafts", () => {
  it("updates the terms draft date without mentioning an unregistered legal entity", async () => {
    const res = await request(app).get("/venue-manager-terms");

    expect(res.status).toBe(200);
    expect(res.text).toContain("Venue Manager Terms");
    expect(res.text).toContain("Last updated December 23, 2026");
    expect(res.text).toContain("10 genuine guest check-ins");
    expect(res.text).not.toContain("legal entity");
    expect(res.text).not.toContain("governing jurisdiction");
  });

  it("describes guest information available to venue teams and links the main privacy policy", async () => {
    const res = await request(app).get("/venue-manager-privacy");

    expect(res.status).toBe(200);
    expect(res.text).toContain("Last updated December 23, 2026");
    expect(res.text).toContain("top-visitor counts");
    expect(res.text).toContain("last check-in time");
    expect(res.text).toContain("do not show visitors’ raw GPS coordinates");
    expect(res.text).toContain('href="/privacy"');
    expect(res.text).not.toContain("legal entity");
    expect(res.text).not.toContain("governing jurisdiction");
  });
});

describe("event invitation link associations", () => {
  it("serves the Android app association for Met", async () => {
    const res = await request(app).get("/.well-known/assetlinks.json");

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "app.met.founders",
      },
    });
  });
});
