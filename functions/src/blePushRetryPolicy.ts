export const BLE_PUSH_RETRY_LIMIT = 4;
export const BLE_PUSH_RETRY_LEASE_MS = 2 * 60 * 1000;

export type BleRetryTerminalStatus =
  | "sent"
  | "skipped"
  | "permanent_failure"
  | "exhausted";

export type BlePushRetryClaim =
  | { status: "missing" }
  | { status: "finished" }
  | { status: "busy" }
  | { status: "exhausted" }
  | { status: "claimed"; attempts: number; leaseUntilMillis: number };

export type BlePushAttemptResult =
  | { status: "sent" }
  | { status: "skipped"; reason: string }
  | { status: "permanent"; reason: string }
  | { status: "retryable"; reason: string };

export type BlePushAttemptDisposition =
  | { status: "sent" }
  | { status: "skipped" }
  | { status: "permanent_failure" }
  | { status: "pending"; reason: string; shouldRetry: true }
  | { status: "exhausted"; reason: string; shouldRetry: false };

const TERMINAL_STATUSES: ReadonlySet<string> = new Set([
  "sent",
  "skipped",
  "permanent_failure",
  "exhausted",
]);

export function isBleRetryTerminalStatus(
  status: unknown,
): status is BleRetryTerminalStatus {
  return typeof status === "string" && TERMINAL_STATUSES.has(status);
}

export function planBlePushRetryClaim(
  record:
    | {
        status?: unknown;
        attempts?: unknown;
        leaseUntilMillis?: unknown;
      }
    | null,
  nowMillis: number,
): BlePushRetryClaim {
  if (!record) return { status: "missing" };
  if (isBleRetryTerminalStatus(record.status)) return { status: "finished" };

  if (
    record.status === "sending" &&
    typeof record.leaseUntilMillis === "number" &&
    record.leaseUntilMillis > nowMillis
  ) {
    return { status: "busy" };
  }

  const attempts =
    typeof record.attempts === "number" && Number.isFinite(record.attempts)
      ? record.attempts
      : 0;
  if (attempts >= BLE_PUSH_RETRY_LIMIT) return { status: "exhausted" };

  return {
    status: "claimed",
    attempts: attempts + 1,
    leaseUntilMillis: nowMillis + BLE_PUSH_RETRY_LEASE_MS,
  };
}

export function decideBlePushAttempt(
  attempts: number,
  result: BlePushAttemptResult,
): BlePushAttemptDisposition {
  if (result.status === "sent") return { status: "sent" };
  if (result.status === "skipped") return { status: "skipped" };
  if (result.status === "permanent") return { status: "permanent_failure" };
  if (attempts >= BLE_PUSH_RETRY_LIMIT) {
    return { status: "exhausted", reason: result.reason, shouldRetry: false };
  }
  return { status: "pending", reason: result.reason, shouldRetry: true };
}
