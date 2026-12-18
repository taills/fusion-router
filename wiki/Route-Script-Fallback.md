# Node.js 路由脚本与降级

Fusion Router 路由规则支持「Node.js 脚本」类型：脚本在复用 Worker 中异步执行，读取完整请求并通过受控 `api` 访问网络、文件系统和环境变量，最后返回是否命中、目标模型、请求改写和失败处理。

## 基本形态

脚本在路由规则编辑器的 **Node.js 路由脚本** 输入框中直接填写，源码保存在配置中。脚本是异步函数体，直接使用注入的 `input`、`api` 和 `return`：

```js
if (input.model !== "供应商/原模型") return null;

return {
  model: "供应商/目标模型",
  fallback: {
    mode: "model-chain",
    models: ["供应商/备用1", "供应商/备用2", "供应商/备用3"],
    retryCount: 0
  }
};
```

- 直接在路由规则编辑器输入框中填写并保存，无需选择本地脚本文件
- 保存后在配置中保存 `source` 源码；已有 `file` 规则仍兼容
- 超时 10–30000 ms（默认 2000 ms）
- 脚本环境只暴露 `input`、`api`、`return` 和顶层 `await`

## `input`

常用字段：`body`、`headers`、`method`、`url`、`model`、`tokenCount`、`sessionId`、`apiKeyId`、`builtInSubagentModel`，以及 `summary.lastUserText` / `systemText` / `messageCount` / `toolNames` / `hasImage`。

`input.body` 超过 2 MiB 时会替换为 `{ __ccrBodyTruncated: true, model }`，详细规则请先检查该标记。

## `api`

- `api.env(name)`：读取环境变量
- `api.fetch(url, options)`：仅 http/https，不跟随重定向，请求体 ≤256 KiB，响应体 ≤1 MiB，返回 `{ ok, status, statusText, url, headers, body, redirected }`
- `api.fs`：`exists` / `readText` / `readJson` / `list` / `stat` / `writeText` / `writeJson`，路径支持绝对、相对、`~/...`，单次读写 ≤1 MiB
- `api.hash(value)`：稳定 32 位无符号哈希，用于灰度分桶

## 返回值语义

| 返回值 | 行为 |
| --- | --- |
| `null` / `undefined` / `false` / `{ match: false }` | 不命中，继续下一条规则 |
| `true` | 命中，沿用规则级或全局回退 |
| `{ match?, model?, rewrites?, fallback? }` | 命中并使用动态决策 |

- `model` 必须是 Fusion Router 中已配置的模型选择器
- 返回值 ≤64 KiB，必须可 JSON 序列化
- 脚本异常/超时/返回值无效会 fail-open，继续下一条规则

## `rewrites`

```js
{ key: "request.body.temperature", operation: "set", value: 0.2 }
```

操作支持 `set`、`delete`、`array-append`、`array-prepend`、`array-remove`、`array-replace`；最多 32 条；禁止修改鉴权、Cookie、Host、Content-Length、`x-auth-*`、`x-ccr-*` 等受保护 Header。

## `fallback`

```js
{
  mode: "model-chain", // off | retry | model-chain
  models: ["供应商/备用模型1", "供应商/备用模型2"],
  retryCount: 0
}
```

- `model-chain`：主模型失败后按顺序尝试 `models`
- `retry`：当前模型失败后重试 `retryCount` 次
- 触发条件：网络错误、4xx/5xx（`retry` 模式为 408/409/429/5xx）

## 虚拟模型名

如果想让客户端请求的虚拟模型名（例如 `opus-group`）不出现在模型列表，只通过脚本拦截：

```js
const virtualModel = "opus-group";
if (!input.model || input.model.toLowerCase().replace(/^fusion\//, "") !== virtualModel) {
  return null;
}
return {
  model: "供应商/主模型",
  fallback: {
    mode: "model-chain",
    models: ["供应商/备用1", "供应商/备用2", "供应商/备用3"],
    retryCount: 0
  }
};
```

如果希望虚拟模型出现在模型列表，请使用 [Fusion 虚拟模型组](Fusion-Virtual-Model-Groups)。

## 仓库脚本

- `scripts/ccr-route-script-guide.md`：完整脚本 API 指南
- `scripts/fallback-3-models.js`：主模型 + 3 个顺序备用模型
- `scripts/opus-group-fallback.js`：虚拟名 `opus-group`（兼容 `Fusion/opus-group`）+ 3 个备用模型
- `scripts/install-virtual-model.py`：向配置数据库写入 `tools: []` 虚拟模型配置
