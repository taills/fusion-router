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
    models: ["primary", "backup"],
    name: "Provider",
    type: "openai_chat_completions"
  }];
  config.Router.builtInRules = { "claude-code": { enabled: false }, codex: { enabled: false } };
  config.profile.enabled = false;
  config.profile.profiles = [];
  return config;
}

/** `statuses` maps a model name to the status it answers with. */
async function withUpstream(statuses, run) {
  const calls = [];
  const upstream = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text || "{}");
    const model = String(body.model ?? "");
    const name = model.includes("backup") ? "backup" : "primary";
    calls.push(name);
    const status = statuses[name] ?? 200;
    if (status === 200) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(successBody(model)));
      return;
    }
    response.writeHead(status, { "content-type": "application/json", "retry-after": "0.001" });
    response.end(JSON.stringify({ error: { message: `synthetic ${status}` } }));
  });
  const baseUrl = await listen(upstream);
  try {
    await run({ baseUrl, calls });
  } finally {
    await close(upstream);
  }
}

function call(config, baseUrl, retryCount, sessionId) {
  return fetchUpstreamWithFallback({
    body: serializeJsonBody({ messages: [{ role: "user", content: "hi" }], model: "Provider/primary" }),
    config,
    coreAuthToken: "auth",
    fallback: { mode: "model-chain", models: ["Provider/backup"], retryCount },
    headers: {
      "content-type": "application/json",
      ...(sessionId ? { "session-id": sessionId } : {})
    },
    method: "POST",
    path,
    routedModel: "Provider/primary",
    upstreamUrl: `${baseUrl}${path}`
  });
}

test("an unavailable model is retried with a delay before degrading", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream({ primary: 529 }, async ({ baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    const result = await call(config, baseUrl, 2);

    assert.equal(result.response.status, 200);
    assert.deepEqual(calls, ["primary", "primary", "primary", "backup"]);
    assert.match(String(result.attempt.model), /backup/);
    assert.equal(result.failedAttempts.length, 3);
  });
  resetSessionFallbackAffinityForTest();
});

test("a retry that succeeds keeps the request on the same model", async () => {
  resetSessionFallbackAffinityForTest();
  const statuses = { primary: 529 };
  const calls = [];
  const upstream = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text || "{}");
    const model = String(body.model ?? "");
    const name = model.includes("backup") ? "backup" : "primary";
    calls.push(name);
    const attempt = calls.filter((entry) => entry === name).length;
    if (name === "primary" && attempt === 1) {
      response.writeHead(529, { "content-type": "application/json", "retry-after": "0.001" });
      response.end(JSON.stringify({ error: { message: "overloaded" } }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(successBody(model)));
  });
  const baseUrl = await listen(upstream);
  try {
    const config = testConfig(baseUrl);
    const result = await call(config, baseUrl, 2);
    assert.equal(result.response.status, 200);
    assert.deepEqual(calls, ["primary", "primary"]);
    assert.match(String(result.attempt.model), /primary/);
  } finally {
    await close(upstream);
    void statuses;
  }
  resetSessionFallbackAffinityForTest();
});

test("client errors degrade immediately without retrying the same model", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream({ primary: 400 }, async ({ baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    const result = await call(config, baseUrl, 3);

    assert.equal(result.response.status, 200);
    assert.deepEqual(calls, ["primary", "backup"], "a client error must not burn same-model retries");
  });
  resetSessionFallbackAffinityForTest();
});

test("retryCount 0 keeps the immediate degrade behavior", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream({ primary: 529 }, async ({ baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    const result = await call(config, baseUrl, 0);

    assert.equal(result.response.status, 200);
    assert.deepEqual(calls, ["primary", "backup"]);
  });
  resetSessionFallbackAffinityForTest();
});

test("retries and stickiness combine: the session stays on the model that served it", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream({ primary: 529 }, async ({ baseUrl, calls }) => {
    const config = testConfig(baseUrl);

    await call(config, baseUrl, 1, "session-retry");
    assert.deepEqual(calls, ["primary", "primary", "backup"]);

    calls.length = 0;
    await call(config, baseUrl, 1, "session-retry");
    assert.deepEqual(calls, ["backup"], "the sticky model is used first and succeeds");
  });
  resetSessionFallbackAffinityForTest();
});

test("a model that fails every retry still ends on the last candidate", async () => {
  resetSessionFallbackAffinityForTest();
  await withUpstream({ primary: 529, backup: 529 }, async ({ baseUrl, calls }) => {
    const config = testConfig(baseUrl);
    const result = await call(config, baseUrl, 1);

    assert.equal(result.response.status, 529);
    assert.deepEqual(calls, ["primary", "primary", "backup", "backup"]);
  });
  resetSessionFallbackAffinityForTest();
});
