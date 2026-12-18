import assert from "node:assert/strict";
import test from "node:test";
import {
  clearSessionFallbackModel,
  readSessionFallbackModel,
  recordSessionFallbackModel,
  resetSessionFallbackAffinityForTest,
  resolveSessionAffinityKey,
  rotateAttemptsForSessionAffinity
} from "@ccr/core/gateway/upstream/session-fallback-affinity.ts";

test("session affinity key resolves Claude Code, Pi, and metadata session ids", () => {
  assert.equal(resolveSessionAffinityKey({ headers: { "x-claude-code-session-id": "claude-1" } }), "claude-1");
  assert.equal(resolveSessionAffinityKey({ headers: { "X-Claude-Session-Id": "claude-2" } }), "claude-2");
  assert.equal(resolveSessionAffinityKey({ headers: { "session-id": "pi-1" } }), "pi-1");
  assert.equal(resolveSessionAffinityKey({ headers: { session_id: "pi-2" } }), "pi-2");
  assert.equal(
    resolveSessionAffinityKey({ body: { metadata: { user_id: "user_abc_session_meta-1" } } }),
    "meta-1"
  );
  assert.equal(
    resolveSessionAffinityKey({ body: { metadata: { user_id: JSON.stringify({ session_id: "json-1" }) } } }),
    "json-1"
  );
});

test("session affinity key ignores missing and unsafe values", () => {
  assert.equal(resolveSessionAffinityKey({ headers: {} }), undefined);
  assert.equal(resolveSessionAffinityKey({ headers: { "session-id": "   " } }), undefined);
  assert.equal(resolveSessionAffinityKey({ headers: { "session-id": "bad\nvalue" } }), undefined);
  assert.equal(resolveSessionAffinityKey({ headers: { "session-id": "x".repeat(300) } }), undefined);
  assert.equal(resolveSessionAffinityKey({ body: { metadata: { user_id: "no-session-here" } } }), undefined);
});

test("sticky model is remembered per session and cleared on demand", () => {
  resetSessionFallbackAffinityForTest();
  assert.equal(readSessionFallbackModel("s1"), undefined);
  recordSessionFallbackModel("s1", "Provider/backup");
  assert.equal(readSessionFallbackModel("s1"), "Provider/backup");
  assert.equal(readSessionFallbackModel("s2"), undefined);
  recordSessionFallbackModel("s1", "Provider/backup-two");
  assert.equal(readSessionFallbackModel("s1"), "Provider/backup-two");
  clearSessionFallbackModel("s1");
  assert.equal(readSessionFallbackModel("s1"), undefined);
  recordSessionFallbackModel(undefined, "Provider/backup");
  recordSessionFallbackModel("s3", undefined);
  assert.equal(readSessionFallbackModel("s3"), undefined);
  resetSessionFallbackAffinityForTest();
});

test("attempt chain rotates to the sticky model and keeps the original model last", () => {
  const attempts = [
    { model: "Provider/primary" },
    { model: "Provider/backup" },
    { model: "Provider/backup-two" }
  ];

  assert.deepEqual(rotateAttemptsForSessionAffinity(attempts, "Provider/backup"), {
    attempts: [
      { model: "Provider/backup" },
      { model: "Provider/backup-two" },
      { model: "Provider/primary" }
    ],
    rotated: true
  });
  assert.deepEqual(rotateAttemptsForSessionAffinity(attempts, "provider/BACKUP-TWO"), {
    attempts: [
      { model: "Provider/backup-two" },
      { model: "Provider/primary" },
      { model: "Provider/backup" }
    ],
    rotated: true
  });
});

test("attempt chain stays untouched without a usable sticky model", () => {
  const attempts = [{ model: "Provider/primary" }, { model: "Provider/backup" }];

  assert.deepEqual(rotateAttemptsForSessionAffinity(attempts, undefined), { attempts, rotated: false });
  assert.deepEqual(rotateAttemptsForSessionAffinity(attempts, "Provider/missing"), { attempts, rotated: false });
  assert.deepEqual(rotateAttemptsForSessionAffinity(attempts, "Provider/primary"), { attempts, rotated: false });
  assert.deepEqual(rotateAttemptsForSessionAffinity([{ model: "Provider/primary" }], "Provider/primary"), {
    attempts: [{ model: "Provider/primary" }],
    rotated: false
  });
});
