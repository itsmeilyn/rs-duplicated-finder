import React, { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Loader2 } from "lucide-react";
import type { TranslationKey } from "../i18n";
import type { ScanProgress } from "../types";

interface ScanProgressCardProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  dark: boolean;
}

const INITIAL_PROGRESS: ScanProgress = {
  phase: "walking",
  filesScanned: 0,
  candidatesCount: 0,
  hashedCount: 0,
  totalToHash: 0,
  bytesProcessed: 0,
  currentPath: "",
};

export const ScanProgressCard: React.FC<ScanProgressCardProps> = React.memo(({ t, dark }) => {
  const [progress, setProgress] = useState<ScanProgress>(INITIAL_PROGRESS);

  useEffect(() => {
    let cancelled = false;
    let rafId: number | null = null;
    let latestPayload: ScanProgress | null = null;

    const unlistenPromise = listen<ScanProgress>("scan-progress", (event) => {
      if (cancelled) return;
      latestPayload = event.payload;
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (!cancelled && latestPayload !== null) {
            setProgress(latestPayload);
          }
        });
      }
    });

    return () => {
      cancelled = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const phaseLabel =
    progress.phase === "partial_hashing"
      ? t("phasePartial")
      : progress.phase === "full_hashing"
        ? t("phaseFull")
        : t("phaseWalking");

  const progressPct =
    progress.totalToHash > 0
      ? Math.min(100, Math.round((progress.hashedCount / progress.totalToHash) * 100))
      : null;

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div
        className={`w-full max-w-lg p-6 rounded-2xl border space-y-5 ${
          dark
            ? "bg-neutral-900 border-neutral-800"
            : "bg-white border-neutral-200 shadow-sm"
        }`}
      >
        <div className="flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin shrink-0 text-emerald-500" />
          <div>
            <div className="font-semibold text-base">{t("scanning")}</div>
            <div className="text-xs text-neutral-400">{phaseLabel}</div>
          </div>
        </div>

        <div className="w-full h-2.5 rounded-full bg-neutral-400/25 overflow-hidden">
          {progressPct !== null ? (
            <div
              className={`h-full transition-all duration-150 ${
                dark
                  ? "bg-gradient-to-r from-emerald-700 to-emerald-500"
                  : "bg-gradient-to-r from-emerald-400 to-emerald-500"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          ) : (
            <div
              className={`h-full w-1/3 animate-pulse rounded-full ${
                dark ? "bg-emerald-600" : "bg-emerald-400"
              }`}
            />
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div
            className={`p-2.5 rounded-xl border ${
              dark ? "bg-neutral-800/80 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
            }`}
          >
            <div className="text-[11px] text-neutral-400">{t("filesScanned")}</div>
            <div className="text-sm font-bold tabular-nums">
              {progress.filesScanned.toLocaleString()}
            </div>
          </div>
          <div
            className={`p-2.5 rounded-xl border ${
              dark ? "bg-neutral-800/80 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
            }`}
          >
            <div className="text-[11px] text-neutral-400">{t("candidates")}</div>
            <div className="text-sm font-bold tabular-nums">
              {progress.candidatesCount.toLocaleString()}
            </div>
          </div>
          <div
            className={`p-2.5 rounded-xl border ${
              dark ? "bg-neutral-800/80 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
            }`}
          >
            <div className="text-[11px] text-neutral-400">{t("hashed")}</div>
            <div className="text-sm font-bold tabular-nums">
              {progress.hashedCount.toLocaleString()}
              {progress.totalToHash > 0 ? ` / ${progress.totalToHash.toLocaleString()}` : ""}
            </div>
          </div>
        </div>

        {progress.currentPath && (
          <div className="text-[11px] font-mono text-neutral-400 truncate">
            {progress.currentPath}
          </div>
        )}
      </div>
    </div>
  );
});

ScanProgressCard.displayName = "ScanProgressCard";
