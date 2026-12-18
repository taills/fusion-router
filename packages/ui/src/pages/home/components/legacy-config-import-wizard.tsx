import { useState } from "react";
import type { LegacyConfigImportChoice, LegacyConfigImportResult, LegacyConfigImportStatus } from "@ccr/core/contracts/app";

export function LegacyConfigImportWizard({
  language,
  onResolved,
  status
}: {
  language: "en" | "zh";
  onResolved: (result: LegacyConfigImportResult) => void;
  status: LegacyConfigImportStatus;
}) {
  const zh = language === "zh";
  const [busy, setBusy] = useState<LegacyConfigImportChoice | null>(null);
  const [error, setError] = useState("");

  async function choose(choice: LegacyConfigImportChoice) {
    if (busy) {
      return;
    }
    setBusy(choice);
    setError("");
    try {
      const api = window.ccr;
      if (!api?.completeLegacyConfigImport) {
        throw new Error(zh ? "当前环境不支持旧配置导入。" : "Legacy configuration import is not available in this environment.");
      }
      const result = await api.completeLegacyConfigImport(choice);
      onResolved(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div
        aria-labelledby="legacy-config-import-title"
        aria-modal="true"
        className="w-full max-w-[520px] rounded-xl border border-border bg-background p-6 text-foreground shadow-2xl"
        role="dialog"
      >
        <h2 className="text-[18px] font-semibold" id="legacy-config-import-title">
          {zh ? "发现 Fusion Router 旧版本配置" : "Previous Fusion Router configuration found"}
        </h2>
        <p className="mt-3 text-[13px] leading-6 text-muted-foreground">
          {zh
            ? "Fusion Router 已改用新的配置目录，不再使用 .claude-code-router。检测到旧目录中有配置和数据，是否导入到新目录？"
            : "Fusion Router now uses a new configuration directory instead of .claude-code-router. Configuration and data were found in the previous directory. Import them into the new directory?"}
        </p>
        <div className="mt-4 space-y-2 rounded-lg border border-border/70 bg-muted/30 p-3 font-mono text-[11px] leading-5">
          {status.legacyDir ? (
            <div className="break-all">
              <span className="text-muted-foreground">{zh ? "旧目录：" : "Old directory: "}</span>
              {status.legacyDir}
            </div>
          ) : null}
          <div className="break-all">
            <span className="text-muted-foreground">{zh ? "新目录：" : "New directory: "}</span>
            {status.targetDir}
          </div>
          <div>
            <span className="text-muted-foreground">{zh ? "可导入项目：" : "Entries available: "}</span>
            {status.legacyEntryCount}
          </div>
        </div>
        <p className="mt-3 text-[12px] leading-5 text-muted-foreground">
          {zh
            ? "选择「导入」会复制旧目录的配置、数据库、用量和请求日志等数据到新目录；选择「不导入」会使用全新配置，旧目录保持原样。"
            : "Choose Import to copy configuration, databases, usage, request logs, and related data into the new directory. Choose Skip to start with fresh configuration; the old directory is left untouched."}
        </p>
        {error ? (
          <div className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">{error}</div>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-4 text-[13px] font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
            disabled={Boolean(busy)}
            onClick={() => void choose("skip")}
            type="button"
          >
            {busy === "skip" ? (zh ? "处理中..." : "Working...") : (zh ? "不导入，使用新配置" : "Skip and start fresh")}
          </button>
          <button
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
            disabled={Boolean(busy)}
            onClick={() => void choose("import")}
            type="button"
          >
            {busy === "import" ? (zh ? "导入中..." : "Importing...") : (zh ? "导入旧配置和数据" : "Import old configuration and data")}
          </button>
        </div>
      </div>
    </div>
  );
}
