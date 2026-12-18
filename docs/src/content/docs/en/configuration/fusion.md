---
title: Fusion models
pageTitle: Fusion models
eyebrow: Fusion
lead: Combine a base model with capability models or tools, turning a stable text model into an enhanced model that can see images, search the web, or call tools.
---

## How Fusion works

Fusion keeps the base model's reasoning, writing, and coding behavior, then adds the missing capability layer. When needed, Fusion Router calls the vision, search, or MCP tool, organizes the result into context, and lets the base model produce the final answer.

After saving, a Fusion model appears in routing and Agent Profiles like a normal model. Treat it as a reusable new model: upgrade a strong text model into a vision model, a stable coding model into a web-search model, or an Agent model into one that can call internal tools.

## Capabilities

- **[Built-in vision](/en/fusion/vision/)**: give a non-multimodal model visual ability, for example `GLM-5.2 + GLM-5V-Turbo = GLM-5.2V`.
- **[Built-in web search](/en/fusion/web-search/)**: give a model live retrieval capability and bring fresh information into context.
- **[Image generation tool](/en/fusion/image-generation/)**: let a Fusion model generate images or edit local image inputs.
- **[Video generation tool](/en/fusion/video-generation/)**: let a Fusion model submit text-to-video, image-to-video, or reference-to-video jobs.
- **[Custom MCP tool](/en/fusion/mcp-tool/)**: wrap local scripts, internal systems, or remote services as model-callable tools.

## Composition examples

Use names that make the capability source obvious:

- `GLM-5.2 + GLM-5V-Turbo = GLM-5.2V`
- `Coding model + Web Search = coding model with live retrieval`
- `General model + image/video generation tools = Agent model that can produce media assets`
- `General model + custom MCP tool = Agent model that can access internal systems`

## Virtual model groups (fork enhancement)

This fork adds virtual model group configuration to Fusion:

- Configure an ordered **Fallback models** list under **Base model** in the Fusion dialog; it is stored as `baseModel.fallbackModels`.
- You may leave all tools empty and create a pure model group (`tools: []`); attaching a vision/search/MCP tool is no longer required.
- The model discovery list exposes it as `Fusion/<alias>`; when the virtual model fails (network error, 4xx/5xx), the gateway tries `fallbackModels` in order using `model-chain`.
- A pure model group (no tools, no extra instructions, no Fusion capability metadata) is routed by Fusion Router straight to its base model while keeping the alias as the client-visible model name and the fallback chain; only Fusion models with tools or instructions enter the virtual model runtime.
- Fallback is session-sticky: once a session has been served by a fallback model, later requests keep using it and only move on when it becomes unavailable again. The session returns to the original model only after the whole chain failed.
- Configuration example:

```json
{
  "baseModel": {
    "fixedModel": "Primary/primary",
    "fallbackModels": ["Primary/backup-one", "Primary/backup-two"],
    "mode": "fixed"
  },
  "tools": [],
  "match": { "exactAliases": ["opus-group"], "prefixes": [], "suffixes": [] }
}
```

> Upstream MIT copyright and license are preserved. See the repository `wiki/` directory for adapted documentation.
