const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  BLE_PUSH_RETRY_LIMIT,
  decideBlePushAttempt,
  isBleRetryTerminalStatus,
  planBlePushRetryClaim,
} = require("../lib/blePushRetryPolicy.js");

test("only one overlapping delivery can claim a live retry lease", async () => {
  const now = 1_000_000;
  let record = { status: "pending", attempts: 0 };
  let transactionQueue = Promise.resolve();
  const claimInTransaction = async () => {
    let release;
    const previous = transactionQueue;
    transactionQueue = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      const decision = planBlePushRetryClaim(record, now);
      if (decision.status === "claimed") {
        record = {
          status: "sending",
          attempts: decision.attempts,
          leaseUntilMillis: decision.leaseUntilMillis,
        };
      }
      return decision;
    } finally {
      release();
    }
  };
  const claims = await Promise.all([
    claimInTransaction(),
    claimInTransaction(),
  ]);

  assert.deepEqual(
    claims.map((claim) => claim.status).sort(),
    ["busy", "claimed"],
  );
  assert.equal(claims.filter((claim) => claim.status === "claimed").length, 1);
});

test("an expired lease can be reclaimed without exceeding the retry limit", () => {
  const expiredLease = {
    status: "sending",
    attempts: 1,
    leaseUntilMillis: 500,
  };
  const claim = planBlePushRetryClaim(expiredLease, 500);

  assert.equal(claim.status, "claimed");
  if (claim.status === "claimed") {
    assert.equal(claim.attempts, 2);
    assert.ok(claim.leaseUntilMillis > 500);
  }
});

test("transient failures retry only until the configured cap", () => {
  for (let attempt = 1; attempt < BLE_PUSH_RETRY_LIMIT; attempt += 1) {
    assert.deepEqual(
      decideBlePushAttempt(attempt, {
        status: "retryable",
        reason: "provider_unavailable",
      }),
      {
        status: "pending",
        reason: "provider_unavailable",
        shouldRetry: true,
      },
    );
  }

  assert.deepEqual(
    decideBlePushAttempt(BLE_PUSH_RETRY_LIMIT, {
      status: "retryable",
      reason: "provider_unavailable",
    }),
    {
      status: "exhausted",
      reason: "provider_unavailable",
      shouldRetry: false,
    },
  );
});

test("sent, skipped, and permanent failures are terminal and are not reclaimed", () => {
  const terminalStatuses = [
    ["sent", { status: "sent" }],
    ["skipped", { status: "skipped", reason: "notification_disabled" }],
    [
      "permanent_failure",
      { status: "permanent", reason: "invalid_token" },
    ],
  ];

  for (const [status, result] of terminalStatuses) {
    assert.equal(isBleRetryTerminalStatus(status), true);
    assert.equal(
      planBlePushRetryClaim({ status, attempts: 1 }, 1_000).status,
      "finished",
    );
    assert.equal(decideBlePushAttempt(1, result).status, status);
  }

  assert.deepEqual(decideBlePushAttempt(1, { status: "sent" }), {
    status: "sent",
  });
});

test("exhausted retry records remain terminal", () => {
  const claim = planBlePushRetryClaim(
    { status: "pending", attempts: BLE_PUSH_RETRY_LIMIT },
    1_000,
  );

  assert.deepEqual(claim, { status: "exhausted" });
  assert.equal(isBleRetryTerminalStatus("exhausted"), true);
  assert.deepEqual(
    planBlePushRetryClaim(
      { status: "exhausted", attempts: BLE_PUSH_RETRY_LIMIT },
      2_000,
    ),
    { status: "finished" },
  );
});

test("push retries run on child jobs, not by replaying encounter creation", () => {
  const { onBleDetectionCreated, retryBleDetectionPush } = require("../lib/index.js");
  const encounterTrigger = onBleDetectionCreated.__endpoint.eventTrigger;
  const retryTrigger = retryBleDetectionPush.__endpoint.eventTrigger;

  assert.equal(
    encounterTrigger.eventFilterPathPatterns.document,
    "ble_detections/{id}",
  );
  assert.equal(encounterTrigger.retry, false);
  assert.equal(
    retryTrigger.eventFilterPathPatterns.document,
    "ble_detections/{detectionId}/push_retries/{recipientUid}",
  );
  assert.equal(retryTrigger.retry, true);
});
