import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { CONFIGDIR, LEGACY_CONFIGDIR } from "@ccr/core/config/constants";
import { configRepository } from "@ccr/core/config/config-repository";
import { resolveRuntimeAppPath } from "@ccr/core/runtime/app-paths";

export type LegacyConfigImportChoice = "import" | "skip";

export type LegacyConfigImportStatus = {
  needed: boolean;
  legacyDir?: string;
  legacyEntryCount: number;
  targetDir: string;
  decision?: LegacyConfigImportChoice;
};

export type LegacyConfigImportResult = {
  choice: LegacyConfigImportChoice;
  completedAt: string;
  legacyDir?: string;
  targetDir: string;
  importedEntries: number;
};

type MigrationListener = (result: LegacyConfigImportResult) => void | Promise<void>;

const decisionFileName = ".legacy-config-import.json";
const decisionFile = path.join(CONFIGDIR, decisionFileName);
const listeners = new Set<MigrationListener>();

function legacyConfigDirCandidates(): string[] {
  const candidates = [LEGACY_CONFIGDIR];
  if (process.platform === "win32") {
    const appData = resolveRuntimeAppPath("appData");
    candidates.unshift(
      path.join(appData, "claude-code-router"),
      path.join(appData, "Claude Code Router")
    );
  }
  return [...new Set(candidates)];
}

function existingLegacyDir(): string | undefined {
  for (const candidate of legacyConfigDirCandidates()) {
    try {
      if (!existsSync(candidate) || !statSync(candidate).isDirectory()) {
        continue;
      }
      if (readdirSync(candidate).length > 0) {
        return candidate;
      }
    } catch {
      // Ignore unreadable legacy paths and keep looking.
    }
  }
  return undefined;
}

function readDecision(): { choice: LegacyConfigImportChoice; completedAt?: string } | undefined {
  try {
    if (!existsSync(decisionFile)) {
      return undefined;
    }
    const parsed = JSON.parse(readFileSync(decisionFile, "utf8")) as Record<string, unknown>;
    return parsed.choice === "import" || parsed.choice === "skip"
      ? { choice: parsed.choice, ...(typeof parsed.completedAt === "string" ? { completedAt: parsed.completedAt } : {}) }
      : undefined;
  } catch {
    return undefined;
  }
}

export function getLegacyConfigImportStatus(): LegacyConfigImportStatus {
  const legacyDir = existingLegacyDir();
  const decision = readDecision();
  const legacyEntryCount = legacyDir ? readdirSync(legacyDir).length : 0;
  return {
    ...(decision ? { decision: decision.choice } : {}),
    ...(legacyDir ? { legacyDir } : {}),
    legacyEntryCount,
    needed: Boolean(legacyDir) && !decision,
    targetDir: CONFIGDIR
  };
}

export async function completeLegacyConfigImport(choice: unknown): Promise<LegacyConfigImportResult> {
  const normalizedChoice = choice === "import" || choice === "skip" ? choice : undefined;
  if (!normalizedChoice) {
    throw new Error('Legacy configuration import choice must be "import" or "skip".');
  }
  const existing = readDecision();
  if (existing) {
    return {
      choice: existing.choice,
      completedAt: existing.completedAt ?? new Date().toISOString(),
      ...(existingLegacyDir() ? { legacyDir: existingLegacyDir() } : {}),
      targetDir: CONFIGDIR,
      importedEntries: 0
    };
  }
  const legacyDir = existingLegacyDir();
  if (normalizedChoice === "import" && !legacyDir) {
    throw new Error("No legacy .claude-code-router configuration directory was found to import.");
  }

  mkdirSync(CONFIGDIR, { recursive: true, mode: 0o700 });
  let importedEntries = 0;
  if (normalizedChoice === "import" && legacyDir) {
    // Release any open database handle before replacing config.sqlite so the
    // next read opens the freshly imported file instead of the old inode.
    configRepository.close();
    for (const entry of readdirSync(legacyDir)) {
      if (entry === decisionFileName) {
        continue;
      }
      const source = path.join(legacyDir, entry);
      const destination = path.join(CONFIGDIR, entry);
      // Replace each top-level entry completely so stale SQLite -wal/-shm
      // sidecars or other files from a previous new-directory launch cannot
      // corrupt the imported database when it is opened.
      rmSync(destination, { recursive: true, force: true });
      if (entry.endsWith(".sqlite")) {
        // Remove stale SQLite sidecars from the destination as well; leaving an
        // old -wal behind can replay a blank database over the imported file.
        rmSync(`${destination}-wal`, { force: true });
        rmSync(`${destination}-shm`, { force: true });
      }
      cpSync(source, destination, { dereference: false, errorOnExist: false, force: true, recursive: true });
      importedEntries += 1;
    }
  }

  const completedAt = new Date().toISOString();
  const result: LegacyConfigImportResult = {
    choice: normalizedChoice,
    completedAt,
    ...(legacyDir ? { legacyDir } : {}),
    targetDir: CONFIGDIR,
    importedEntries
  };
  writeFileSync(decisionFile, `${JSON.stringify(result, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  for (const listener of [...listeners]) {
    try {
      await listener(result);
    } catch (error) {
      console.error(`[config] Legacy import completion listener failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return result;
}

export function onLegacyConfigImportCompleted(listener: MigrationListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
