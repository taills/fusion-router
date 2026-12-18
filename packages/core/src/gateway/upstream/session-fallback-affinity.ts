/**
 * Session-sticky model fallback.
 *
 * Once a session has been served by a fallback model, later requests from the
 * same session start at that model instead of retrying the original one. The
 * session only moves on when the current model becomes unavailable again, so a
 * rate-limited primary model is not hit on every turn.
 */
import { isRecord, stringValue } from "@ccr/core/gateway/internal/value";

type HeaderValue = string | string[] | undefined;

const sessionHeaderNames = [
  "x-claude-code-session-id",
  "x-claude-session-id",
  "session-id",
  "session_id"
];
const metadataUserIdSessionPattern = /_session_([^_\s]+)$/;
const sessionKeyMaxLength = 256;
const maxEntries = 2048;
const idleTtlMs = 30 * 60 * 1000;

type Entry = { model: string; updatedAt: number };

const entries = new Map<string, Entry>();

export type SessionAffinityInput = {
  headers?: Record<string, HeaderValue>;
  body?: Record<string, unknown> | undefined;
};

/**
 * Stable per-conversation identity: the Claude Code / Pi session headers, or
 * the session id embedded in an Anthropic `metadata.user_id`.
 */
export function resolveSessionAffinityKey(input: SessionAffinityInput): string | undefined {
  for (const name of sessionHeaderNames) {
    const value = sanitizeSessionKey(readHeaderValue(input.headers, name));
    if (value) {
      return value;
    }
  }
  return sanitizeSessionKey(metadataUserIdSessionId(stringValue(isRecord(input.body?.metadata) ? input.body?.metadata.user_id : undefined)));
}

/** Model that last served this session, when it is still remembered. */
export function readSessionFallbackModel(sessionKey: string | undefined): string | undefined {
  if (!sessionKey) {
    return undefined;
  }
  const entry = entries.get(sessionKey);
  if (!entry) {
    return undefined;
  }
  if (Date.now() - entry.updatedAt > idleTtlMs) {
    entries.delete(sessionKey);
    return undefined;
  }
  return entry.model;
}

/** Remembers the model that served this session. */
export function recordSessionFallbackModel(sessionKey: string | undefined, model: string | undefined): void {
  const normalizedModel = model?.trim();
  if (!sessionKey || !normalizedModel) {
    return;
  }
  entries.delete(sessionKey);
  entries.set(sessionKey, { model: normalizedModel, updatedAt: Date.now() });
  evictOverflow();
}

/** Forgets the session, so the next request starts from the original model again. */
export function clearSessionFallbackModel(sessionKey: string | undefined): void {
  if (!sessionKey) {
    return;
  }
  entries.delete(sessionKey);
}

export function resetSessionFallbackAffinityForTest(): void {
  entries.clear();
}

/**
 * Rotates the attempt chain so it starts at the sticky model and keeps the
 * remaining candidates in their original order. The original model therefore
 * stays last and is only retried once the sticky model is unavailable again.
 */
export function rotateAttemptsForSessionAffinity<T extends { model?: string }>(
  attempts: readonly T[],
  stickyModel: string | undefined
): { attempts: T[]; rotated: boolean } {
  const normalizedSticky = stickyModel?.trim().toLowerCase();
  if (!normalizedSticky || attempts.length < 2) {
    return { attempts: [...attempts], rotated: false };
  }
  const index = attempts.findIndex((attempt) => attempt.model?.trim().toLowerCase() === normalizedSticky);
  if (index <= 0) {
    return { attempts: [...attempts], rotated: false };
  }
  return {
    attempts: [...attempts.slice(index), ...attempts.slice(0, index)],
    rotated: true
  };
}

function evictOverflow(): void {
  const now = Date.now();
  for (const [key, entry] of entries) {
    if (now - entry.updatedAt > idleTtlMs) {
      entries.delete(key);
    }
  }
  while (entries.size > maxEntries) {
    const oldest = entries.keys().next();
    if (oldest.done) {
      break;
    }
    entries.delete(oldest.value);
  }
}

function metadataUserIdSessionId(userId: string | undefined): string | undefined {
  if (!userId) {
    return undefined;
  }
  if (userId.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(userId);
      return isRecord(parsed) ? stringValue(parsed.session_id) : undefined;
    } catch {
      return undefined;
    }
  }
  return metadataUserIdSessionPattern.exec(userId)?.[1];
}

function readHeaderValue(headers: Record<string, HeaderValue> | undefined, name: string): string | undefined {
  for (const [headerName, headerValue] of Object.entries(headers ?? {})) {
    if (headerName.trim().toLowerCase() !== name) {
      continue;
    }
    const values = Array.isArray(headerValue) ? headerValue : [headerValue];
    for (const value of values) {
      const normalized = stringValue(value);
      if (normalized) {
        return normalized;
      }
    }
  }
  return undefined;
}

function sanitizeSessionKey(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length > sessionKeyMaxLength) {
    return undefined;
  }
  for (const character of trimmed) {
    const code = character.charCodeAt(0);
    if (code < 0x20 || code > 0x7e) {
      return undefined;
    }
  }
  return trimmed;
}
