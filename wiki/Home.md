# Fusion Router Fork Wiki

欢迎来到 `taills/fusion-router` 的 Wiki。本仓库是 [musistudio/claude-code-router](https://github.com/musistudio/claude-code-router) 的 MIT 许可 Fork，原作者版权与 MIT 许可完整保留。

## 这个 Fork 增加了什么

- **Fusion 虚拟模型组**：在 Fusion 中配置「基础模型 + 有序备用模型」，无需挂载任何工具即可创建纯模型组，模型列表可见，基础模型失败时按顺序回退（`model-chain`）。
- **Node.js 路由脚本降级**：路由脚本能力参考与示例（脚本在隔离 Worker 中执行，支持 `api.fetch` / `api.fs` / `api.env` / `api.hash` 与 `fallback` 配置）。
- **上游修复与功能合并**：合入了 23 个上游 PR（虚拟模型上下文窗口、客户端断开检测、响应 model 改写、用量/日志修复、管理端认证、依赖升级等）。
- **文档修改**：基于本仓库 MIT 许可文档与 ccrdesk.top 内容改编，加入 Fork 说明。

## Wiki 页面

- [文档首页（修改版）](Docs-Index)
- [Fusion 虚拟模型组](Fusion-Virtual-Model-Groups)
- [路由脚本与降级](Route-Script-Fallback)
- [上游 PR 合并说明](Upstream-PR-Merges)
- [许可与署名](License-and-Attribution)

## 仓库内参考

- [README_zh.md](https://github.com/taills/fusion-router/blob/main/README_zh.md) / [README.md](https://github.com/taills/fusion-router/blob/main/README.md)
- [Fusion 文档（中文）](https://github.com/taills/fusion-router/blob/main/docs/src/content/docs/zh/configuration/fusion.md)
- [上游 PR 审查报告](https://github.com/taills/fusion-router/blob/main/UPSTREAM_PR_REVIEW.md)
- 脚本与指南：`scripts/ccr-route-script-guide.md`、`scripts/fallback-3-models.js`、`scripts/opus-group-fallback.js`、`scripts/install-virtual-model.py`

## 快速开始

本项目使用 npm workspaces，官方安装方式为：

```bash
npm ci
```

UI 组件测试需要安装 workspace 依赖（包含 `@musistudio/lucide-morph-react`）：

```bash
npm ci --ignore-scripts
node build/test.mjs ui --scope component
```
