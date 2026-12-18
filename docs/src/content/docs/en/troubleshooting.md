---
title: Fusion Router Q&A
pageTitle: Q&A
eyebrow: Q&A
lead: Start here when an agent bypasses Fusion Router, a provider returns an error, routing hits the wrong model, Fusion does not call tools, or the Bot stops receiving messages. Issues are grouped by symptom; each answer gives the conclusion first, then the checks to run.
---

## Q&A

### Agent setup and observability

#### Q: The agent does not go through Fusion Router. Where do I check?

A: Four things decide whether requests pass through Fusion Router: service status, how the agent was launched, whether the Agent Config is applied, and its scope. If any of them is wrong, requests bypass Fusion Router. Check in order:

1. Confirm the Fusion Router service is running.
2. Confirm the agent was launched from Fusion Router, not opened directly.
3. On the Agent Config page, confirm the config is applied and its scope covers the current project.

#### Q: The Observability page shows no agent execution trace.

A: The observability switches are off. Open **Settings → Logs & Observability**, enable **Request logs** and **Agent observability**, then start a new agent task. The Observability page only records tasks that run after the switches are on: steps, tool calls, tool results, and duration.

### Connection and authentication errors

#### Q: A provider returns 401 or 403.

A: This is a credential problem, not a routing problem. Check in order:

1. The API Key is correct and the credential is enabled.
2. The Base URL and protocol match what the provider requires.
3. Any extra request headers the provider needs.

Then verify with the model connectivity check on the provider page.

#### Q: Requests fail with `model not found`.

A: The model name routing resolved is not in the provider's model list. A model name appears in three places: the provider model list, the model selected in the routing config, and the model in the Agent Config. Compare all three and fix the one that does not match.

#### Q: One key keeps failing.

A: Filter the request logs by credential first to confirm the failures concentrate on that key. If they do, the problem is the key itself: check its quota, permissions, and account state in the provider's console instead of changing the Fusion Router config.

#### Q: Requests time out.

A: Start with the duration and error in the request logs to see which stage timed out. Upstream latency, Fusion tool execution time, and timeout settings can all cause timeouts. If the time goes to tool calls, raise the corresponding timeout.

### Routing and cost

#### Q: A request hits the wrong model.

A: Compare `request model`, `resolved provider`, and `resolved model` in the request logs to see where routing sent the request. Then check rule order, match conditions, and the fallback rule on the Routing Config page — rules match in order, so a wrong order or condition sends requests to the wrong model.

#### Q: Costs spiked suddenly.

A: Locate it in the request logs instead of guessing. Filter by model, provider, or credential, and look at token composition, request-body size, and the final model used to find which requests account for the increase.

### Fusion and tool calls

#### Q: Fusion does not call any tool.

A: Usually one link in the tool chain is not configured. Check in order:

1. Fusion tools are enabled.
2. The Vision model or search-service key is set.
3. MCP Discover tools returns tools.
4. The timeout is not too short.

### Bot and messages

#### Q: The Bot does not receive messages.

A: Any broken link in the message chain shows up as no messages. Check in order: the Bot switch, message-forwarding settings, platform token, callback configuration, and whether the agent was opened from Fusion Router.

### Configuration directory migration
#### Q: After upgrading from Claude Code Router, how do I import the old configuration?
A: Fusion Router now uses `~/.fusion-router` (`%APPDATA%/fusion-router` on Windows) and checks the legacy `~/.claude-code-router` directory on first launch. The **Configure provider** step of onboarding shows **Import configuration from Claude Code Router** at the top. Importing copies the configuration database, API keys, usage data, request logs, profiles, and scripts from the legacy directory; skipping starts with a fresh configuration. The legacy directory is never deleted, and the decision is recorded in `~/.fusion-router/.legacy-config-import.json`.
#### Q: The legacy configuration exists, but no import entry appears at startup.
A: Visibility depends on two things only: the legacy directory exists, and no import/skip decision file (`.legacy-config-import.json`) exists in the new directory. Even if an empty `config.sqlite` was already created in the new directory, the import entry still appears as long as no decision has been recorded.
#### Q: Import succeeded, but startup still says "No available models" and the providers list is empty.
A: This is caused by SQLite sidecar files. If the new directory was launched before, stale `config.sqlite-wal` / `config.sqlite-shm` files may remain, or the process may already hold an open database connection. Copying only `config.sqlite` lets SQLite replay the old WAL or keeps reading the deleted old file handle, restoring the empty configuration. The fix closes the config database connection before importing, deletes the destination `-wal` / `-shm` files, and copies the legacy entries completely.
#### Q: After the fix, `npm run dev:electron` still shows the old error.
A: The old Electron main process was not fully quit. On macOS the app can keep running in the tray after its window closes; launching again hits the single-instance lock and only focuses the old process, which still holds the old database connection and gateway error state. Quit Fusion Router completely or stop the old `dev:electron` process, then start again. To retest the import flow, quit the app, delete `~/.fusion-router` (the legacy directory is untouched), and launch again.

