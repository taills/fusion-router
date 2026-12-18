import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { createDefaultAppConfig } from "@ccr/core/config/default-config.ts";
import { serializeJsonBody } from "@ccr/core/gateway/http/body.ts";
import { fetchUpstreamWithFallback } from "@ccr/core/gateway/upstream/executor.ts";
import { resetSessionFallbackAffinityForTest } from "@ccr/core/gateway/upstream/session-fallback-affinity.ts";

const path = "/v1/chat/completions";

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function close(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

function successBody(model) {
  return {
    id: "chat_test",
    object: "chat.completion",
    model,
    choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
  };
}

function testConfig(baseUrl) {
  const config = createDefaultAppConfig();
  config.Providers = [{
    api_base_url: baseUrl,
    api_key: "test-key",
    models: ["primary", "backup", "backup-two"],
    name: "Provider",
    type: "openai_chat_completions"
  }];
  config.Router.fallback = { mode: "model-chain", models: ["Provider/backup", "Provider/backup-two"], retryCount: 0 };
  config.Router.builtInRules = { "claude-code": { enabled: false }, codex: { enabled: false } };
  config.profile.enabled = false;
  config.profile.profiles = [];
  return config;
}

async function withUpstream(run) {
  const available = new Map([
    ["primary", true],
    ["backup", true],
    ["backup-two", true]
  ]);
  const calls = [];
  const upstream = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text || "{}");
    const model = String(body.model ?? "");
    const name = model.includes("backup-two") ? "backup-two" : model.includes("backup") ? "backup" : "primary";
    calls.push(name);
    if (!available.get(name)) {
      response.writeHead(529, { "content-type": "application/json", "retry-after": "0.001" });
      response.end(JSON.stringify({ error: { message: "overloaded" } }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(successBody(model)));
  });
  const baseUrl = await listen(upstream);
  try {
    await run({ available, baseUrl, calls });
  } finally {
    await close(upstream);
  }
}

function call(config, baseUrl, sessionId) {
  return fetchUpstreamWithFallback({
    body: serializeJsonBody({ messages: [{ role: "user", content: "hi" }], model: "Provider/primary" }),
    config,
    coreAuthToken: "auth",
    fallback: config.Router.fallback,
    headers: { "content-type": "application/json", "session-id": sessionId },
    method: "POST",
    path,
    routedModel: "Provider/primary",
    upstreamUrl: `${baseUrl}${path}`
  });
}

test("a session that fell back keeps using the fallback model", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream(async ({ available, baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    available.set("primary", false);

    const first = await call(config, baseUrl, "session-a");
    assert.equal(first.response.status, 200);
    assert.deepEqual(calls, ["primary", "backup"]);
    assert.match(String(first.attempt.model), /backup/);

    calls.length = 0;
    const second = await call(config, baseUrl, "session-a");
    assert.equal(second.response.status, 200);
    assert.deepEqual(calls, ["backup"], "the rate-limited primary model must not be retried");

    calls.length = 0;
    const otherSession = await call(config, baseUrl, "session-b");
    assert.equal(otherSession.response.status, 200);
    assert.deepEqual(calls, ["primary", "backup"], "other sessions keep their own stickiness");
  });
  resetSessionFallbackAffinityForTest();
});

test("the session moves on only when the sticky model becomes unavailable again", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream(async ({ available, baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    available.set("primary", false);

    await call(config, baseUrl, "session-c");
    assert.deepEqual(calls, ["primary", "backup"]);

    calls.length = 0;
    available.set("backup", false);
    const next = await call(config, baseUrl, "session-c");
    assert.equal(next.response.status, 200);
    assert.deepEqual(calls, ["backup", "backup-two"], "the sticky model fails, then the chain continues");
    assert.match(String(next.attempt.model), /backup-two/);

    calls.length = 0;
    const sticky = await call(config, baseUrl, "session-c");
    assert.equal(sticky.response.status, 200);
    assert.deepEqual(calls, ["backup-two"]);
  });
  resetSessionFallbackAffinityForTest();
});

test("the original model is retried last and stickiness resets after every candidate fails", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream(async ({ available, baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    available.set("primary", false);
    available.set("backup", false);
    available.set("backup-two", false);

    const failed = await call(config, baseUrl, "session-d");
    assert.equal(failed.response.status, 529);
    assert.deepEqual(calls, ["primary", "backup", "backup-two"]);

    calls.length = 0;
    available.set("primary", true);
    available.set("backup", true);
    available.set("backup-two", true);
    const recovered = await call(config, baseUrl, "session-d");
    assert.equal(recovered.response.status, 200);
    assert.deepEqual(calls, ["primary"], "stickiness is dropped once the whole chain failed");
  });
  resetSessionFallbackAffinityForTest();
});

test("stickiness is not applied without a session identity or outside model-chain fallbacks", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream(async ({ available, baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    available.set("primary", false);

    const first = await fetchUpstreamWithFallback({
      body: serializeJsonBody({ messages: [{ role: "user", content: "hi" }], model: "Provider/primary" }),
      config,
      coreAuthToken: "auth",
      fallback: config.Router.fallback,
      headers: { "content-type": "application/json" },
      method: "POST",
      path,
      routedModel: "Provider/primary",
      upstreamUrl: `${baseUrl}${path}`
    });
    assert.equal(first.response.status, 200);
    assert.deepEqual(calls, ["primary", "backup"]);

    calls.length = 0;
    await fetchUpstreamWithFallback({
      body: serializeJsonBody({ messages: [{ role: "user", content: "hi" }], model: "Provider/primary" }),
      config,
      coreAuthToken: "auth",
      fallback: config.Router.fallback,
      headers: { "content-type": "application/json" },
      method: "POST",
      path,
      routedModel: "Provider/primary",
      upstreamUrl: `${baseUrl}${path}`
    });
    assert.deepEqual(calls, ["primary", "backup"], "without a session id every request starts from the primary model");
  });
  resetSessionFallbackAffinityForTest();
});
