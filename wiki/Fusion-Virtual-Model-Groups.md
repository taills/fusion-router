# Fusion 虚拟模型组

本 Fork 为 Fusion 增加了 **虚拟模型组（Virtual Model Group）** 配置：用一个虚拟模型名组织「主模型 + 有序备用模型」，主模型不可用时自动按顺序降级。

## 配置方式（UI）

1. 打开 **Fusion** 页面，点击 **Add** 创建虚拟模型。
2. 填写 **New model**（别名，例如 `opus-group`）。
3. 在 **Base model** 选择主模型。
4. 在 **Fallback models** 选择备用模型并点击 **Add**，按添加顺序作为降级顺序（可随时移除）。
5. **Tools** 可以留空（不再强制要求挂载工具/MCP）。
6. 保存后模型列表出现 `Fusion/opus-group`。

保存后的 profile 结构：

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

## 运行行为

- 请求 `Fusion/opus-group`（或裸 `opus-group`）命中虚拟模型。
- 首次尝试使用虚拟模型（内部基础模型为 `baseModel.fixedModel`）。
- 当请求失败（网络错误、4xx/5xx）时，按 `baseModel.fallbackModels` 顺序执行 `model-chain` 回退。
- 回退模型必须是 Fusion Router 中已配置的模型；未配置、重复或与主模型相同的条目会被忽略。
- 支持 Fusion 工具循环：挂载工具时仍按 Fusion 配置执行；不挂载工具时为纯模型组。

## 与脚本路由方案的区别

| 方案 | 模型列表可见 | 需要配置 Fusion | 回退配置 |
| --- | --- | --- | --- |
| Fusion 虚拟模型组 | 是（`Fusion/<alias>`） | 是 | `baseModel.fallbackModels` |
| Node.js 路由脚本 | 否（需客户端手动指定模型名） | 否 | 脚本返回值 `fallback` |

两者可以组合使用：Fusion 提供模型列表条目，路由脚本按需动态改写模型与回退链。详见 [路由脚本与降级](Route-Script-Fallback)。

## 代码位置

- `packages/core/src/contracts/app.ts`：`VirtualModelBaseModelConfig.fallbackModels`
- `packages/core/src/routing/virtual-model-group.ts`：虚拟模型组解析
- `packages/core/src/gateway/claude-code-router-plugin.ts`：路由决策中生成 `model-chain`
- `packages/ui/src/pages/home/shared/virtual-models.ts`、`components/virtual-models.tsx`：Fusion UI 配置与校验
