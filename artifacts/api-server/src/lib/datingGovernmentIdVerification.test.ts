import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const updateChain = {
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(undefined),
  };
  return {
    updateChain,
    update: vi.fn(),
    deleteFile: vi.fn(),
    file: { delete: vi.fn() },
  };
});

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: { update: mocks.update },
  };
});

vi.mock("./firebaseAdmin", () => ({
  adminStorage: () => ({
    bucket: () => ({
      file: () => mocks.file,
    }),
  }),
}));

import {
  createDatingGovernmentIdProfileFingerprint,
  deleteDatingGovernmentIdEvidence,
} from "./datingGovernmentIdVerification";

describe("Dating government-ID verification helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockReturnValue(mocks.updateChain);
    mocks.file.delete.mockImplementation(mocks.deleteFile);
  });

  it("creates a stable profile fingerprint that changes with the photo set or birth date", () => {
    const original = createDatingGovernmentIdProfileFingerprint(
      "photo-hash",
      "1992-04-13",
    );

    expect(original).toMatch(/^[a-f0-9]{64}$/);
    expect(
      createDatingGovernmentIdProfileFingerprint("photo-hash", "1992-04-13"),
    ).toBe(original);
    expect(
      createDatingGovernmentIdProfileFingerprint("new-photo-hash", "1992-04-13"),
    ).not.toBe(original);
    expect(
      createDatingGovernmentIdProfileFingerprint("photo-hash", "1992-04-14"),
    ).not.toBe(original);
  });

  it("rejects evidence paths outside the private government-ID directory", async () => {
    await expect(
      deleteDatingGovernmentIdEvidence(1, "dating-profile-photos/uid/id.jpg"),
    ).rejects.toThrow("Invalid government-ID evidence path");
    expect(mocks.file.delete).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("treats an already-missing private image as deleted and clears its database path", async () => {
    mocks.file.delete.mockRejectedValue({ code: 404 });

    await deleteDatingGovernmentIdEvidence(
      8,
      "dating-government-id-verification/user%2Fid/request.jpg",
    );

    expect(mocks.file.delete).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.updateChain.set).toHaveBeenCalledWith(
      expect.objectContaining({
        evidenceObjectPath: null,
        evidenceDeletedAt: expect.any(Date),
      }),
    );
    expect(mocks.updateChain.where).toHaveBeenCalledTimes(1);
  });
});
