import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultAppConfig } from "@ccr/core/config/default-config.ts";
import { createGatewayPlugin } from "@ccr/core/gateway/core-runtime/router-plugin.ts";
import {
  ccrRouteFallbackHeader,
  ccrRoutedModelHeader,
  decodeCcrRouteFallbackHeader
} from "@ccr/core/gateway/core-runtime/router-plugin-contract.ts";

test("pure Fusion virtual model group serves its base model with ordered fallback models", async () => {
  const config = createDefaultAppConfig();
  config.Providers = [
    { models: ["primary", "backup-one", "backup-two", "unused"], name: "Primary", type: "openai_chat_completions" }
  ];
  config.virtualModelProfiles = [{
    id: "opus-group",
    key: "opus-group",
    displayName: "opus-group",
    enabled: true,
    baseModel: {
      fallbackModels: ["Primary/backup-one", "Primary/unconfigured", "Primary/backup-two", "Primary/primary"],
      fixedModel: "Primary/primary",
      mode: "fixed"
    },
    match: { exactAliases: ["opus-group"], prefixes: [], suffixes: [] },
    materialization: { enabled: true, includeInGatewayModels: true },
    execution: { clientToolsPolicy: "allow", mode: "tool_loop", streamMode: "optimistic" },
    tools: []
  }];

  const plugin = await createGatewayPlugin({ plugin: { config: { appConfig: config } } });

  for (const model of ["Fusion/opus-group", "opus-group"]) {
    const transformed = await plugin.requestTransforms[0].transform({
      request: { headers: {}, method: "POST", url: "/v1/chat/completions" },
      requestBody: { messages: [{ role: "user", content: "hello" }], model },
      route: { method: "POST", url: "/v1/chat/completions" }
    });

    assert.ok(transformed);
    assert.equal(transformed.requestBody.model, "Primary/primary");
    assert.equal(transformed.headers[ccrRoutedModelHeader], "Primary/primary");
    assert.deepEqual(decodeCcrRouteFallbackHeader(transformed.headers[ccrRouteFallbackHeader]), {
      mode: "model-chain",
      models: ["Primary/backup-one", "Primary/backup-two"],
      retryCount: config.Router.fallback.retryCount
    });
  }
});


test("Fusion virtual model group with virtual tools keeps the virtual model runtime", async () => {
  const config = createDefaultAppConfig();
  config.Providers = [
    { models: ["primary", "backup-one"], name: "Primary", type: "openai_chat_completions" }
  ];
  config.virtualModelProfiles = [{
    id: "tooled-group",
    key: "tooled-group",
    displayName: "tooled-group",
    enabled: true,
    baseModel: {
      fallbackModels: ["Primary/backup-one"],
      fixedModel: "Primary/primary",
      mode: "fixed"
    },
    match: { exactAliases: ["tooled-group"], prefixes: [], suffixes: [] },
    materialization: { enabled: true, includeInGatewayModels: true },
    execution: { clientToolsPolicy: "allow", mode: "tool_loop", streamMode: "optimistic" },
    tools: [{ name: "vision_understand", visibility: "internal" }]
  }];

  const plugin = await createGatewayPlugin({ plugin: { config: { appConfig: config } } });
  const transformed = await plugin.requestTransforms[0].transform({
    request: { headers: {}, method: "POST", url: "/v1/chat/completions" },
    requestBody: { messages: [{ role: "user", content: "hello" }], model: "Fusion/tooled-group" },
    route: { method: "POST", url: "/v1/chat/completions" }
  });

  assert.ok(transformed);
  assert.equal(transformed.requestBody.model, "Fusion/tooled-group");
  assert.equal(transformed.headers[ccrRoutedModelHeader], "Fusion/tooled-group");
});


test("Fusion virtual model group inherits the global same-model retry threshold", async () => {
  const config = createDefaultAppConfig();
  config.Providers = [
    { models: ["primary", "backup-one"], name: "Primary", type: "openai_chat_completions" }
  ];
  config.Router.fallback = { mode: "model-chain", models: [], retryCount: 2 };
  config.virtualModelProfiles = [{
    id: "retry-group",
    key: "retry-group",
    displayName: "retry-group",
    enabled: true,
    baseModel: { fallbackModels: ["Primary/backup-one"], fixedModel: "Primary/primary", mode: "fixed" },
    match: { exactAliases: ["retry-group"], prefixes: [], suffixes: [] },
    materialization: { enabled: true, includeInGatewayModels: true },
    execution: { clientToolsPolicy: "allow", mode: "tool_loop", streamMode: "optimistic" },
    tools: []
  }];

  const plugin = await createGatewayPlugin({ plugin: { config: { appConfig: config } } });
  const transformed = await plugin.requestTransforms[0].transform({
    request: { headers: {}, method: "POST", url: "/v1/chat/completions" },
    requestBody: { messages: [{ role: "user", content: "hello" }], model: "Fusion/retry-group" },
    route: { method: "POST", url: "/v1/chat/completions" }
  });

  assert.ok(transformed);
  assert.deepEqual(decodeCcrRouteFallbackHeader(transformed.headers[ccrRouteFallbackHeader]), {
    mode: "model-chain",
    models: ["Primary/backup-one"],
    retryCount: 2
  });
});
