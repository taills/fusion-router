import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

test("legacy configuration migration imports or skips .claude-code-router and persists the decision", async () => {
  const base = path.join(process.env.CCR_INTERNAL_HOME_DIR, `legacy-migration-${process.pid}-${Date.now()}`);
  process.env.CCR_INTERNAL_HOME_DIR = path.join(base, "home");
  process.env.CCR_INTERNAL_APP_DATA_DIR = path.join(base, "app-data");
  process.env.CCR_INTERNAL_USER_DATA_DIR = path.join(base, "user-data");

  const { CONFIGDIR } = await import("@ccr/core/config/constants.ts");
  const {
    completeLegacyConfigImport,
    getLegacyConfigImportStatus
  } = await import("@ccr/core/config/legacy-config-migration.ts");

  const legacyDir = path.join(process.env.CCR_INTERNAL_HOME_DIR, ".claude-code-router");
  mkdirSync(path.join(legacyDir, "app-data"), { recursive: true });
  mkdirSync(path.join(legacyDir, "profiles"), { recursive: true });
  writeFileSync(path.join(legacyDir, "config.sqlite"), "legacy-config");
  writeFileSync(path.join(legacyDir, "app-data", "usage.sqlite"), "legacy-usage");
  writeFileSync(path.join(legacyDir, "profiles", "profile.json"), "legacy-profile");

  assert.equal(CONFIGDIR.endsWith(".fusion-router"), true);
  let status = getLegacyConfigImportStatus();
  assert.equal(status.needed, true);
  assert.equal(status.legacyDir, legacyDir);
  assert.equal(status.targetDir, CONFIGDIR);
  assert.equal(status.legacyEntryCount, 3);

  const imported = await completeLegacyConfigImport("import");
  assert.equal(imported.choice, "import");
  assert.equal(imported.importedEntries, 3);
  assert.equal(readFileSync(path.join(CONFIGDIR, "config.sqlite"), "utf8"), "legacy-config");
  assert.equal(readFileSync(path.join(CONFIGDIR, "app-data", "usage.sqlite"), "utf8"), "legacy-usage");
  assert.equal(readFileSync(path.join(CONFIGDIR, "profiles", "profile.json"), "utf8"), "legacy-profile");
  assert.equal(existsSync(path.join(legacyDir, "config.sqlite")), true);
  assert.equal(existsSync(path.join(CONFIGDIR, ".legacy-config-import.json")), true);
  assert.equal(getLegacyConfigImportStatus().needed, false);
  assert.equal(getLegacyConfigImportStatus().decision, "import");

  // Reset the new directory to verify the skip choice leaves legacy data untouched
  // and prevents the wizard from appearing again.
  rmSync(CONFIGDIR, { recursive: true, force: true });
  status = getLegacyConfigImportStatus();
  assert.equal(status.needed, true);
  const skipped = await completeLegacyConfigImport("skip");
  assert.equal(skipped.choice, "skip");
  assert.equal(skipped.importedEntries, 0);
  assert.equal(existsSync(path.join(CONFIGDIR, "config.sqlite")), false);
  assert.equal(existsSync(path.join(legacyDir, "config.sqlite")), true);
  assert.equal(getLegacyConfigImportStatus().needed, false);
  assert.equal(getLegacyConfigImportStatus().decision, "skip");
  rmSync(base, { recursive: true, force: true });
});
