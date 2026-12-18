---
title: Fusion 组合模型
pageTitle: Fusion 组合模型
eyebrow: Fusion
lead: 把基础模型和能力模型组合成新的可选模型，让你已经稳定使用的文本模型升级为会看图、能搜索、可调用工具的增强版。
---

## 工作方式

Fusion 的价值在于保留基础模型的手感，同时补齐它缺少的能力。基础模型继续负责推理、写作和代码生成；Fusion Router 在需要时调用图像、搜索或 MCP 工具，把结果整理进上下文，再交给基础模型完成回答。

保存后的 Fusion 模型会像普通模型一样出现在路由和配置中。保存结果是一个可复用的新模型：把强文本模型升级成视觉模型，把稳定代码模型升级成可联网模型，也可以把 Agent 模型接入团队内部工具。

## 适用能力

- **[内置图像能力](/fusion/vision/)**：让不支持多模态的模型拥有视觉能力，例如 `GLM-5.2 + GLM-5V-Turbo = GLM-5.2V`。
- **[内置联网搜索](/fusion/web-search/)**：让模型获得实时检索能力，把最新信息带入上下文。
- **[生图工具](/fusion/image-generation/)**：让 Fusion 模型生成图片，或基于本地图片进行编辑。
- **[生视频工具](/fusion/video-generation/)**：让 Fusion 模型提交文本生视频、图生视频或参考图生视频任务。
- **[自定义 MCP 工具](/fusion/mcp-tool/)**：把本地脚本、内部系统或远程服务包装成模型可调用的工具。

## 组合示例

用组合命名能让团队一眼看懂模型能力来源：

- `GLM-5.2 + GLM-5V-Turbo = GLM-5.2V`
- `代码模型 + Web Search = 可检索最新资料的代码模型`
- `通用模型 + 生图/生视频工具 = 可产出媒体素材的 Agent 模型`
- `通用模型 + 自定义 MCP 工具 = 可访问内部系统的 Agent 模型`

## 虚拟模型组（Fork 增强）

本分支的 Fusion 增加了虚拟模型组配置：

- 在 Fusion 弹窗的 **Base model** 下方配置有序的 **Fallback models**，保存到 `baseModel.fallbackModels`。
- 可以清空全部工具，只创建纯模型组（`tools: []`），不再强制要求挂载视觉/搜索/MCP 工具。
- 模型列表中显示为 `Fusion/<别名>`；当请求的虚拟模型失败（网络错误、4xx/5xx）时，按 `fallbackModels` 顺序执行 `model-chain` 回退。
- 纯模型组（无工具、无附加指令、无 Fusion 能力元数据）由 Fusion Router 直接路由到基础模型，并保留别名作为对外模型名与回退链；只有带工具或指令的 Fusion 模型才进入虚拟模型运行时。
- 回退具备会话粘性：某个会话回退到备用模型后，后续请求会继续使用该模型，只有它再次不可用时才继续往后切换；整条回退链都失败后会话才会回到原模型。
- 配置示例：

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

> 本分支保留上游 MIT 许可与版权，完整文档另见本仓库 `wiki/` 目录。
