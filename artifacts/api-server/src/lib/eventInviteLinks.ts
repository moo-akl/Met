import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "crypto";

const PASSCODE_KEY_LENGTH = 32;
const PASSCODE_SCRYPT_OPTIONS = {
  N: 16_384,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
};
const COMPACT_INVITE_SIGNATURE_LENGTH = 27;
const LEGACY_COMPACT_INVITE_SIGNATURE_LENGTH = 18;
// Raw tokens and signed compact references share this URL-safe format. Retain
// the previous 43-character raw tokens so already-shared invitations keep working.
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22,64}$/;

export type EventInviteLinkFields = {
  inviteTokenHash: string;
  inviteTokenEncrypted: string;
  invitePasscodeSalt: string | null;
  invitePasscodeHash: string | null;
};

export type EventInviteTokenFields = Pick<
  EventInviteLinkFields,
  "inviteTokenHash" | "inviteTokenEncrypted"
>;

export type EventInviteType = "member" | "venue";

export type CompactEventInviteReference = {
  eventType: EventInviteType;
  eventId: number;
  signature: string;
};

function getEncryptionKey(): Buffer {
  const sessionSecret = process.env["SESSION_SECRET"];
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET is required to protect event invitation links.");
  }
  return createHash("sha256").update(sessionSecret).digest();
}

export function isValidEventInviteToken(token: string): boolean {
  return INVITE_TOKEN_PATTERN.test(token);
}

export function hashEventInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createCompactEventInviteToken(
  eventType: EventInviteType,
  eventId: number,
  inviteTokenHash: string,
): string {
  if (!Number.isSafeInteger(eventId) || eventId < 1) {
    throw new Error("A valid event id is required for a compact invitation link.");
  }
  const typeCode = eventType === "member" ? "m" : "v";
  const signature = createCompactEventInviteSignature(
    eventType,
    eventId,
    inviteTokenHash,
  );
  return `s${typeCode}_${eventId.toString(36)}_${signature}`;
}

function createCompactEventInviteSignature(
  eventType: EventInviteType,
  eventId: number,
  inviteTokenHash: string,
  signatureLength = COMPACT_INVITE_SIGNATURE_LENGTH,
): string {
  return createHmac("sha256", getEncryptionKey())
    .update(`${eventType}:${eventId}:${inviteTokenHash}`)
    .digest("base64url")
    .slice(0, signatureLength);
}

export function parseCompactEventInviteToken(
  token: string,
): CompactEventInviteReference | null {
  const match = new RegExp(
    `^s([mv])_([0-9a-z]+)_([A-Za-z0-9_-]{${LEGACY_COMPACT_INVITE_SIGNATURE_LENGTH}}|[A-Za-z0-9_-]{${COMPACT_INVITE_SIGNATURE_LENGTH}})$`,
  ).exec(token);
  if (!match) return null;
  const eventId = Number.parseInt(match[2]!, 36);
  if (
    !Number.isSafeInteger(eventId) ||
    eventId < 1 ||
    eventId.toString(36) !== match[2]
  ) {
    return null;
  }
  return {
    eventType: match[1] === "m" ? "member" : "venue",
    eventId,
    signature: match[3]!,
  };
}

export function verifyCompactEventInviteToken(
  token: string,
  eventType: EventInviteType,
  eventId: number,
  inviteTokenHash: string | null,
): boolean {
  if (!inviteTokenHash) return false;
  const parsed = parseCompactEventInviteToken(token);
  if (
    !parsed ||
    parsed.eventType !== eventType ||
    parsed.eventId !== eventId
  ) {
    return false;
  }
  const expected = Buffer.from(
    createCompactEventInviteSignature(
      eventType,
      eventId,
      inviteTokenHash,
      parsed.signature.length,
    ),
    "utf8",
  );
  const supplied = Buffer.from(parsed.signature, "utf8");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function encryptEventInviteToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptEventInviteToken(value: string): string {
  const [encodedIv, encodedTag, encodedCiphertext, extra] = value.split(".");
  if (!encodedIv || !encodedTag || !encodedCiphertext || extra) {
    throw new Error("Stored event invitation link is invalid.");
  }
  const iv = Buffer.from(encodedIv, "base64url");
  const tag = Buffer.from(encodedTag, "base64url");
  const ciphertext = Buffer.from(encodedCiphertext, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Stored event invitation link is invalid.");
  }
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  const token = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
  if (!isValidEventInviteToken(token)) {
    throw new Error("Stored event invitation link is invalid.");
  }
  return token;
}

function hashPasscode(passcode: string, salt: Buffer): Buffer {
  return scryptSync(passcode, salt, PASSCODE_KEY_LENGTH, PASSCODE_SCRYPT_OPTIONS);
}

export function createEventInviteLinkFields(
  passcode?: string | null,
): EventInviteLinkFields {
  const tokenFields = createEventInviteTokenFields();
  const normalizedPasscode = passcode?.trim() || null;
  if (
    normalizedPasscode &&
    (normalizedPasscode.length < 6 || normalizedPasscode.length > 64)
  ) {
    throw new Error("Passcodes must be between 6 and 64 characters.");
  }
  const passcodeSalt = normalizedPasscode ? randomBytes(16) : null;
  return {
    ...tokenFields,
    invitePasscodeSalt: passcodeSalt?.toString("hex") ?? null,
    invitePasscodeHash: passcodeSalt && normalizedPasscode
      ? hashPasscode(normalizedPasscode, passcodeSalt).toString("hex")
      : null,
  };
}

export function createEventInviteTokenFields(): EventInviteTokenFields {
  const token = randomBytes(32).toString("base64url");
  return {
    inviteTokenHash: hashEventInviteToken(token),
    inviteTokenEncrypted: encryptEventInviteToken(token),
  };
}

export function createEventInvitePasscodeFields(
  passcode: string,
): Pick<EventInviteLinkFields, "invitePasscodeSalt" | "invitePasscodeHash"> {
  const normalizedPasscode = passcode.trim();
  if (normalizedPasscode.length < 6 || normalizedPasscode.length > 64) {
    throw new Error("Passcodes must be between 6 and 64 characters.");
  }
  const salt = randomBytes(16);
  return {
    invitePasscodeSalt: salt.toString("hex"),
    invitePasscodeHash: hashPasscode(normalizedPasscode, salt).toString("hex"),
  };
}

export function verifyEventInvitePasscode(
  suppliedPasscode: string | undefined,
  saltHex: string | null,
  hashHex: string | null,
): boolean {
  if (!hashHex) return true;
  if (!saltHex || !suppliedPasscode || suppliedPasscode.length > 64) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length !== PASSCODE_KEY_LENGTH) return false;
  const actual = hashPasscode(suppliedPasscode.trim(), Buffer.from(saltHex, "hex"));
  return timingSafeEqual(expected, actual);
}

export function buildEventInviteUrl(
  token: string,
  reference?: { eventType: EventInviteType; eventId: number },
): string {
  const baseUrl = (process.env["APP_BASE_URL"] ?? "https://met-app.org").replace(
    /\/+$/,
    "",
  );
  const shareToken = reference
    ? createCompactEventInviteToken(
        reference.eventType,
        reference.eventId,
        hashEventInviteToken(token),
      )
    : token;
  return `${baseUrl}/i/${encodeURIComponent(shareToken)}`;
}
