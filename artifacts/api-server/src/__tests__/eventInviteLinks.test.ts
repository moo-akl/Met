import { createHash, createHmac } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";

import {
  createEventInviteLinkFields,
  decryptEventInviteToken,
  buildEventInviteUrl,
  createCompactEventInviteToken,
  verifyCompactEventInviteToken,
  hashEventInviteToken,
  verifyEventInvitePasscode,
} from "../lib/eventInviteLinks";

beforeAll(() => {
  process.env["SESSION_SECRET"] ??= "test-event-invite-session-secret";
});

describe("event invite link credentials", () => {
  it("defaults shareable event invite links to Met's canonical domain", () => {
    const previousBaseUrl = process.env["APP_BASE_URL"];
    delete process.env["APP_BASE_URL"];
    try {
      expect(buildEventInviteUrl("invite_token-123")).toBe(
        "https://met-app.org/i/invite_token-123",
      );
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env["APP_BASE_URL"];
      } else {
        process.env["APP_BASE_URL"] = previousBaseUrl;
      }
    }
  });

  it("stores only a token digest and authenticated ciphertext", () => {
    const fields = createEventInviteLinkFields();
    const token = decryptEventInviteToken(fields.inviteTokenEncrypted);

    expect(token).toMatch(/^[A-Za-z0-9_-]{32,64}$/);
    expect(fields.inviteTokenHash).toBe(hashEventInviteToken(token));
    expect(fields.inviteTokenEncrypted).not.toContain(token);
    expect(fields.invitePasscodeSalt).toBeNull();
    expect(fields.invitePasscodeHash).toBeNull();
  });

  it("creates short signed links that stay valid only for the current event token", () => {
    const token = "a".repeat(43);
    const hash = hashEventInviteToken(token);
    const compact = createCompactEventInviteToken("member", 12345, hash);

    expect(compact.length).toBeGreaterThanOrEqual(32);
    expect(compact.length).toBeLessThan(43);
    expect(compact).toMatch(/^[A-Za-z0-9_-]{22,64}$/);
    expect(
      verifyCompactEventInviteToken(compact, "member", 12345, hash),
    ).toBe(true);
    expect(
      verifyCompactEventInviteToken(compact, "venue", 12345, hash),
    ).toBe(false);
    expect(
      verifyCompactEventInviteToken(
        compact,
        "member",
        12345,
        hashEventInviteToken("rotated-token"),
      ),
    ).toBe(false);
    expect(buildEventInviteUrl(token, { eventType: "member", eventId: 12345 }))
      .toBe(`https://met-app.org/i/${compact}`);
  });

  it("continues to resolve compact links created with the earlier signature length", () => {
    const token = "b".repeat(43);
    const hash = hashEventInviteToken(token);
    const sessionSecret = process.env["SESSION_SECRET"];
    if (!sessionSecret) throw new Error("Test SESSION_SECRET was not initialized.");
    const legacySignature = createHmac(
      "sha256",
      createHash("sha256").update(sessionSecret).digest(),
    )
      .update(`member:12345:${hash}`)
      .digest("base64url")
      .slice(0, 18);
    const legacyCompact = `sm_${(12345).toString(36)}_${legacySignature}`;

    expect(legacyCompact.length).toBeLessThan(32);
    expect(
      verifyCompactEventInviteToken(legacyCompact, "member", 12345, hash),
    ).toBe(true);
  });

  it("hashes optional passcodes and checks them without storing plaintext", () => {
    const fields = createEventInviteLinkFields("secret7");

    expect(fields.invitePasscodeHash).toBeTruthy();
    expect(fields.invitePasscodeHash).not.toBe("secret7");
    expect(
      verifyEventInvitePasscode(
        "secret7",
        fields.invitePasscodeSalt,
        fields.invitePasscodeHash,
      ),
    ).toBe(true);
    expect(
      verifyEventInvitePasscode(
        "incorrect",
        fields.invitePasscodeSalt,
        fields.invitePasscodeHash,
      ),
    ).toBe(false);
  });
});
