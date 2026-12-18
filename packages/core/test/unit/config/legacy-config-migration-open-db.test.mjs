import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import test from "node:test";
test("importing legacy configuration replaces an already-open new config database", async () => {
  const base = path.join(process.env.CCR_INTERNAL_HOME_DIR, `legacy-migration-open-${process.pid}-${Date.now()}`);
  process.env.CCR_INTERNAL_HOME_DIR = path.join(base, "home");
  process.env.CCR_INTERNAL_APP_DATA_DIR = path.join(base, "app-data");
  process.env.CCR_INTERNAL_USER_DATA_DIR = path.join(base, "user-data");
  const { CONFIGDIR } = await import("@ccr/core/config/constants.ts");
  const { configRepository } = await import("@ccr/core/config/config-repository.ts");
  const { ConfigRepository } = await import("@ccr/core/config/config-repository.ts");
  const legacyDir = path.join(process.env.CCR_INTERNAL_HOME_DIR, ".claude-code-router");
  mkdirSync(legacyDir, { recursive: true });
  const legacyRepository = new ConfigRepository(path.join(legacyDir, "config.sqlite"));
  await legacyRepository.replaceAppConfig({ Providers: [{ name: "Legacy Provider", models: ["legacy-model"] }] });
  legacyRepository.close();

  // Open the fresh new database first, simulating a startup that read defaults.
  mkdirSync(CONFIGDIR, { recursive: true });
  assert.equal(await configRepository.readAppConfig(), undefined);

  const { completeLegacyConfigImport } = await import("@ccr/core/config/legacy-config-migration.ts");
  const result = await completeLegacyConfigImport("import");
  assert.equal(result.choice, "import");
  const imported = await configRepository.readAppConfig();
  assert.deepEqual(imported, { Providers: [{ name: "Legacy Provider", models: ["legacy-model"] }] });
  configRepository.close();
  rmSync(base, { recursive: true, force: true });
});
