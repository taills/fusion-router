#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawVersion = process.argv[2] ?? JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8")).version;
const version = String(rawVersion).trim().replace(/^v/, "");
const semverPattern = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
if (!semverPattern.test(version)) {
  console.error(`Invalid release version: ${rawVersion}`);
  process.exit(1);
}
const versionPattern = "\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.-]+)?";
const releaseDownloadVersion = new RegExp(`releases/download/v${versionPattern}`, "g");
const releaseTagVersion = new RegExp(`releases/tag/v${versionPattern}`, "g");
const assetVersion = /Fusion-Router_\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.]+)?(?=\.(?:exe|AppImage|dmg|zip)\b|-mac-)/g;
const boldVersion = new RegExp(`\\*\\*v${versionPattern}\\*\\*`, "g");
const readmeFiles = new Set([path.join(repoRoot, "README.md"), path.join(repoRoot, "README_zh.md")]);
const skippedDirectories = new Set([".git", "node_modules", "dist", ".test-dist", "release", "release-local", ".tmp", "coverage"]);

const files = new Set();
for (const file of readmeFiles) {
  if (existsSync(file)) files.add(file);
}
function collectFiles(directory, accepts) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (skippedDirectories.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, accepts);
    } else if (entry.isFile() && accepts(fullPath, entry.name)) {
      files.add(fullPath);
    }
  }
}
const markdownFile = (_file, name) => name.toLowerCase().endsWith(".md");
collectFiles(path.join(repoRoot, "wiki"), markdownFile);
collectFiles(path.join(repoRoot, "docs", "src"), (_file, name) => /\.(?:md|mdx|astro)$/i.test(name));
collectFiles(path.join(repoRoot, "packages"), (_file, name) => /^README.*\.md$/i.test(name));

let updatedCount = 0;
for (const file of [...files].sort()) {
  if (statSync(file).size > 2_000_000) continue;
  const original = readFileSync(file, "utf8");
  let next = original
    .replace(releaseDownloadVersion, `releases/download/v${version}`)
    .replace(releaseTagVersion, `releases/tag/v${version}`)
    .replace(assetVersion, `Fusion-Router_${version}`);
  if (readmeFiles.has(file)) {
    next = next.replace(boldVersion, `**v${version}**`);
  }
  if (next !== original) {
    writeFileSync(file, next, "utf8");
    updatedCount += 1;
    console.log(`Updated ${path.relative(repoRoot, file)}`);
  }
}
console.log(`Release links synchronized to v${version} (${updatedCount} file${updatedCount === 1 ? "" : "s"} updated).`);
