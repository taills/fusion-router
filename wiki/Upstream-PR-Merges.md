# 上游 PR 合并说明

本 Fork 已合并 23 个来自 上游 `musistudio/claude-code-router` 项目的 PR（保留原作者提交与合并历史），并合并了 Fork 的 Fusion 虚拟模型组功能。

## 已合并的上游 PR

- **虚拟模型 / 路由**：#2019（虚拟模型 `/v1/models` 上下文窗口）
- **网关稳定性**：#2026（客户端 FIN 取消检测）、#1901（OpenAI 协议响应 model 改写）、#2001（官方 Anthropic Messages 保留 billing header）、#2004（端口占用错误原因）、#1844（compact handoff 保留 token-limit 字段）、#1784（OpenAI Responses reasoning input 清洗）
- **启动 / UI / 管理端**：#2033、#2031、#2032、#1886、#2017
- **ToolHub / MCP**：#2021、#2020
- **计费 / 用量 / 日志**：#2015、#2005、#1996、#2000、#1939
- **依赖 / 其他**：#1893（better-sqlite3 13，修复 Node 24.19+）、#1639（DeepSeek 请求适配器）、#1960（ToolHub 注入 Claude Desktop）、#1853（Telegram long_polling）

## 冲突处理记录

- `#2031` + `#2032`：合并 catalog-file 缓存复用逻辑，兼容两套测试
- `#2020` + `#2021`：合并 ToolHub 测试用例
- `#1886` + `#2033`：合并 web auth 401 处理（事件 + `WebAuthError`）
- `#2001` 与流指标类型合并
- `#2005` + `#1996`：同时保留两个 ai-gateway patch 并更新 release action/README
- `#2000` 附带的巨大 `models.json` 变更已恢复为基线版本，仅保留 request-log 修复

## 未合并但值得关注

- `#1855`（draft）：同协议虚拟模型流式透传
- `#1759`：200 SSE 内错误触发 fallback（需 rebase，**对模型组降级很关键**）
- `#1752`：Fusion media 增加 MiniMax 图片生成（当前冲突）
- `#1631`、`#1656`、`#1557`、`#1552`：需要 rebase 的稳定性/Profile 功能
- `#1593`：hex 编码 model 导致自定义路由规则失效（需确认副作用）

完整审查报告见仓库根目录 `UPSTREAM_PR_REVIEW.md`。

## 测试验证

- Core 单元测试（含 `virtual-model-group`、`router-plugin`、`discovery-context-window`、`model-catalog-file`、`upstream/executor`、`web-management-server`、`route-script-body-guard`、`deepseek-request-adapter`、`openai-response-model`、`response-model-policy-config`）+ UI `virtual-models`：90/90 通过
- Core 集成：`anthropic-billing-header`、`toolhub-mcp-runtime`：11/11 通过
- UI 组件：`layout`、`web-management-auth`：12/12 通过（需先执行 `npm ci` 安装 workspace 依赖）
