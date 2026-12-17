# Fusion Router 文档（Fork 修改版首页）

> 本页基于上游 MIT 许可的 Fusion Router 文档首页（<https://github.com/taills/fusion-router/wiki/Docs-Index>）与仓库内 `docs/src/content/docs/zh/index.md` 修改而成，保留原作者版权与 MIT 许可。Fork 修改点：加入 Fork 说明、虚拟模型组与上游合并说明。

## Fusion Router 能帮你做什么

Fusion Router 是运行在本地（或你自己的服务器上）的模型网关：接收 Claude Code、Codex 等 Agent 发出的请求，按你的路由配置转发给任意供应商，并记录完整日志。核心能力：

- **接入任意供应商**：OpenRouter、DeepSeek、Z.AI，或任何兼容 OpenAI / Anthropic / Gemini 协议的服务，支持多 Key 轮换和用量展示。
- **智能路由**：用条件规则选择模型，支持请求改写、失败重试和回退；Claude Code 的 Subagent / Workflow 可以自动选用不同模型。
- **Fusion 组合模型与虚拟模型组**：把文本模型与视觉、联网搜索、生图、生视频或自定义 MCP 工具组合成新模型。本 Fork 增加无工具的虚拟模型组（`baseModel.fixedModel` + 有序 `baseModel.fallbackModels`），模型列表可见，失败时按顺序回退。
- **ToolHub**：把多个 MCP server 收束成一个动态工具检索入口。
- **AgentClaw**：把本机 Agent 变成可从 Slack、Discord、微信等 IM 平台使用的 Bot。
- **日志与可观测性**：请求日志记录每条请求的供应商、模型、耗时、token 和成本；观测面板展示 Agent 的执行链路。

## Fork 新增能力

### Fusion 虚拟模型组

在 Fusion 弹窗填写「New model = Base model + Tools」，在 Base model 下配置 **Fallback models** 有序备用模型。可以不选择任何工具（`tools: []`）创建纯模型组，模型列表中出现 `Fusion/<别名>`；当基础模型失败（网络错误、4xx/5xx）时，按 `fallbackModels` 顺序执行 `model-chain` 回退。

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

### Node.js 路由脚本降级

路由脚本是异步函数体，可直接使用注入的 `input`、`api` 和 `return`，返回 `model`、`rewrites` 与 `fallback`（支持 `off` / `retry` / `model-chain`）。示例见 [路由脚本与降级](Route-Script-Fallback)。

## 文档结构

| 分类 | 内容 |
| --- | --- |
| 文档 | Fusion Router 能力、文档结构和阅读路径 |
| 快速开始 | 桌面版、CLI、Docker 的安装部署，供应商和 Agent 配置的接入流程；侧边「详细配置」分组覆盖每个设置页面 |
| Fusion | 把基础模型与视觉、联网搜索、MCP 工具、生图或生视频组合成新的可选模型；Fork 增加虚拟模型组 |
| ToolHub | 将多个 MCP server 收束成一个动态工具检索入口 |
| 智能路由 | 通过内置路由、条件规则、请求改写、失败重试和回退控制每次请求 |
| 一键导入 | 通过供应商深度链接（deeplink）、Manifest 或网页按钮快速导入供应商 |
| 扩展 | 创建 wrapper plugin 和 core gateway plugin，扩展本地路由、供应商和网关能力 |
| AgentClaw | 为本机 Agent 提供 IM 接入，接口风格与 OpenClaw 一致，可配置 IM Bot、接力模式、Project/Session 命令和平台凭据 |

## 阅读路径

1. 安装并启动 Fusion Router：在桌面版、npm CLI 和 Docker 之间选择。
2. 在「供应商」页面配置供应商与模型。
3. 在「路由」页面配置规则、回退策略或 Node.js 脚本规则。
4. 在「Fusion」页面创建增强模型或虚拟模型组。
5. 在「请求日志」确认 request model / resolved provider / resolved model / fallback 信息。

## 许可与来源

本文档改编自 `taills/fusion-router` 仓库 `docs/` 目录下的 MIT 许可文档，原项目版权归 musistudio 及贡献者所有。修改版内容与上游文档的差异仅用于说明本 Fork 新增能力，不代表上游项目官方立场。
