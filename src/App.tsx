import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import { CheckCircle2, Loader2, ShieldCheck, X } from "lucide-react";
import appIcon from "./assets/app-icon.png";

import { TopStatusBar } from "./components/TopStatusBar";
import { SidebarScope } from "./components/SidebarScope";
import { DuplicateGroupList } from "./components/DuplicateGroupList";
import { PreviewDrawer } from "./components/PreviewDrawer";
import { DeleteConfirmModal } from "./components/DeleteConfirmModal";
import { ExclusionsModal } from "./components/ExclusionsModal";
import { formatBytes } from "./format";
import { getTranslator } from "./i18n";
import type {
  AutoSelectStrategy,
  DeleteResult,
  DuplicateGroup,
  FileCategory,
  FileEntry,
  HashAlgorithm,
  Language,
  ScanProgress,
  ScanResult,
  ScanSources,
} from "./types";

function detectInitialLang(): Language {
  if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("th")) {
    return "th";
  }
  return "en";
}

export default function App() {
  const [lang, setLang] = useState<Language>(detectInitialLang);
  const [dark, setDark] = useState(true);
  const t = useMemo(() => getTranslator(lang), [lang]);

  // Sources & config
  const [sources, setSources] = useState<ScanSources>({
    drives: [],
    knownFolders: [],
    defaultExclusions: [],
  });
  const [selectedRoots, setSelectedRoots] = useState<string[]>([]);
  const [category, setCategory] = useState<FileCategory>("all");
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>("blake3");
  const [minSizeBytes, setMinSizeBytes] = useState<number>(1);
  const [includeHidden, setIncludeHidden] = useState<boolean>(false);
  const [customExclusions, setCustomExclusions] = useState<string[]>([]);

  // Scan state
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Selection & UI state
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [previewTarget, setPreviewTarget] = useState<{
    group: DuplicateGroup;
    file: FileEntry;
  } | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showExclusionsModal, setShowExclusionsModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sessionReclaimedBytes, setSessionReclaimedBytes] = useState(0);
  const [bannerMsg, setBannerMsg] = useState<{ kind: "success" | "warn"; text: string } | null>(
    null,
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 500 : true,
  );
  const wasWideRef = useRef<boolean>(
    typeof window !== "undefined" ? window.innerWidth >= 500 : true,
  );

  // Sync html class for scrollbar/color-scheme
  useEffect(() => {
    document.documentElement.classList.toggle("light", !dark);
  }, [dark]);

  // Auto-collapse/expand sidebar when crossing 500px breakpoint
  useEffect(() => {
    const onResize = () => {
      const isWide = window.innerWidth >= 500;
      if (isWide !== wasWideRef.current) {
        wasWideRef.current = isWide;
        setSidebarOpen(isWide);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Load Windows drives & known folders on mount
  useEffect(() => {
    invoke<ScanSources>("get_scan_sources")
      .then((res) => setSources(res))
      .catch((err) => setErrorMsg(String(err)));
  }, []);

  // Listen to real-time scan progress events
  useEffect(() => {
    const unlistenPromise = listen<ScanProgress>("scan-progress", (event) => {
      setProgress(event.payload);
    });
    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  // Derived selection metrics
  const { selectedCount, selectedBytes, zeroKeptGroupsCount } = useMemo(() => {
    if (!scanResult) {
      return { selectedCount: 0, selectedBytes: 0, zeroKeptGroupsCount: 0 };
    }
    let count = 0;
    let bytes = 0;
    let zeroKept = 0;

    for (const g of scanResult.groups) {
      let groupSelected = 0;
      for (const f of g.files) {
        if (selectedPaths.has(f.path)) {
          count += 1;
          bytes += f.size;
          groupSelected += 1;
        }
      }
      if (groupSelected === g.files.length && g.files.length > 0) {
        zeroKept += 1;
      }
    }
    return { selectedCount: count, selectedBytes: bytes, zeroKeptGroupsCount: zeroKept };
  }, [scanResult, selectedPaths]);

  const handleToggleRoot = (path: string) => {
    setSelectedRoots((prev) => {
      const exists = prev.some((r) => r.toLowerCase() === path.toLowerCase());
      if (exists) {
        return prev.filter((r) => r.toLowerCase() !== path.toLowerCase());
      }
      return [...prev, path];
    });
  };

  const handleAddCustomFolder = async () => {
    try {
      const picked = await open({ directory: true, multiple: true });
      if (!picked) return;
      const list = Array.isArray(picked) ? picked : [picked];
      setSelectedRoots((prev) => {
        const next = [...prev];
        for (const p of list) {
          if (!next.some((r) => r.toLowerCase() === p.toLowerCase())) {
            next.push(p);
          }
        }
        return next;
      });
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const handleAddCustomExclusion = async () => {
    try {
      const picked = await open({ directory: true, multiple: true });
      if (!picked) return;
      const list = Array.isArray(picked) ? picked : [picked];
      setCustomExclusions((prev) => {
        const next = [...prev];
        for (const p of list) {
          if (!next.some((r) => r.toLowerCase() === p.toLowerCase())) {
            next.push(p);
          }
        }
        return next;
      });
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const handleStartScan = async () => {
    if (selectedRoots.length === 0) return;
    if (typeof window !== "undefined" && window.innerWidth < 500) {
      setSidebarOpen(false);
    }
    setErrorMsg(null);
    setBannerMsg(null);
    setIsScanning(true);
    setPreviewTarget(null);
    setSelectedPaths(new Set());
    setProgress({
      phase: "walking",
      filesScanned: 0,
      candidatesCount: 0,
      hashedCount: 0,
      totalToHash: 0,
      bytesProcessed: 0,
      currentPath: "",
    });

    try {
      const result = await invoke<ScanResult>("start_scan", {
        config: {
          roots: selectedRoots,
          category,
          algorithm,
          minSizeBytes,
          includeHidden,
          customExclusions,
        },
      });
      setScanResult(result);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsScanning(false);
    }
  };

  const handleClearAll = () => {
    setSelectedRoots([]);
    setScanResult(null);
    setSelectedPaths(new Set());
    setPreviewTarget(null);
    setProgress(null);
    setErrorMsg(null);
    setBannerMsg(null);
  };

  const handleCancelScan = async () => {
    try {
      await invoke("cancel_scan");
    } catch {
      // Ignore cancel race
    }
  };

  const handleToggleFile = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  // 1-Click Auto-Select: ALWAYS guarantees 1 file remains unselected (kept) per group
  const handleAutoSelect = (strategy: AutoSelectStrategy) => {
    if (!scanResult) return;
    const next = new Set<string>();

    for (const group of scanResult.groups) {
      if (group.files.length < 2) continue;
      const sorted = [...group.files];
      if (strategy === "keepOldest") {
        sorted.sort(
          (a, b) =>
            (a.createdMs || a.modifiedMs) - (b.createdMs || b.modifiedMs) ||
            a.modifiedMs - b.modifiedMs ||
            a.path.length - b.path.length,
        );
      } else if (strategy === "keepNewest") {
        sorted.sort(
          (a, b) =>
            (b.modifiedMs || b.createdMs) - (a.modifiedMs || a.createdMs) ||
            b.createdMs - a.createdMs ||
            a.path.length - b.path.length,
        );
      } else if (strategy === "keepShortestPath") {
        sorted.sort(
          (a, b) => a.path.length - b.path.length || a.createdMs - b.createdMs,
        );
      }

      // Keep index 0, select index 1..N-1 for deletion
      for (let i = 1; i < sorted.length; i++) {
        next.add(sorted[i].path);
      }
    }
    setSelectedPaths(next);
  };

  const handleKeepOnlyThis = (group: DuplicateGroup, keepPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      for (const f of group.files) {
        if (f.path === keepPath) {
          next.delete(f.path);
        } else {
          next.add(f.path);
        }
      }
      return next;
    });
  };

  const handleConfirmDelete = async (permanent: boolean) => {
    const targets = Array.from(selectedPaths);
    if (targets.length === 0) return;

    setIsDeleting(true);
    setErrorMsg(null);

    try {
      const res = await invoke<DeleteResult>("delete_files", {
        request: { paths: targets, permanent },
      });

      const deletedSet = new Set(res.deletedPaths);
      setSessionReclaimedBytes((prev) => prev + res.freedBytes);

      // Update groups: remove deleted files and drop resolved groups (< 2 copies left)
      setScanResult((prev) => {
        if (!prev) return prev;
        const updatedGroups = prev.groups
          .map((g) => {
            const remaining = g.files.filter((f) => !deletedSet.has(f.path));
            return {
              ...g,
              files: remaining,
              wastedBytes:
                remaining.length >= 2 ? g.size * (remaining.length - 1) : 0,
            };
          })
          .filter((g) => g.files.length >= 2);

        return {
          ...prev,
          groups: updatedGroups,
        };
      });

      setSelectedPaths((prev) => {
        const next = new Set(prev);
        for (const p of res.deletedPaths) {
          next.delete(p);
        }
        return next;
      });

      if (previewTarget && deletedSet.has(previewTarget.file.path)) {
        setPreviewTarget(null);
      }

      const successText = t(
        permanent ? "deletePermSuccessBanner" : "deleteSuccessBanner",
        {
          count: res.deletedPaths.length,
          size: formatBytes(res.freedBytes),
        },
      );
      if (res.failed.length > 0) {
        setBannerMsg({
          kind: "warn",
          text: `${successText} ${t("deletePartialError", { failed: res.failed.length })}`,
        });
      } else if (res.deletedPaths.length > 0) {
        setBannerMsg({ kind: "success", text: successText });
      }
      setShowDeleteModal(false);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReveal = async (path: string) => {
    try {
      await invoke("reveal_in_explorer", { path });
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const handleOpenFile = async (path: string) => {
    try {
      await openPath(path);
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const phaseLabel =
    progress?.phase === "partial_hashing"
      ? t("phasePartial")
      : progress?.phase === "full_hashing"
        ? t("phaseFull")
        : t("phaseWalking");

  const progressPct =
    progress && progress.totalToHash > 0
      ? Math.min(100, Math.round((progress.hashedCount / progress.totalToHash) * 100))
      : null;

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        dark ? "bg-neutral-950 text-neutral-100" : "bg-neutral-50 text-neutral-900"
      }`}
    >
      <TopStatusBar
        t={t}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === "en" ? "th" : "en"))}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        selectedCount={selectedCount}
        selectedBytes={selectedBytes}
        sessionReclaimedBytes={sessionReclaimedBytes}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {sidebarOpen && (
          <>
            {/* Backdrop for small-screen overlay drawer (< 500px) */}
            <div
              className="fixed inset-0 top-14 z-20 bg-black/50 min-[500px]:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <div className="fixed min-[500px]:static inset-y-0 top-14 left-0 z-30 h-[calc(100vh-3.5rem)] min-[500px]:h-full shadow-2xl min-[500px]:shadow-none">
              <SidebarScope
          t={t}
          dark={dark}
          knownFolders={sources.knownFolders}
          drives={sources.drives}
          selectedRoots={selectedRoots}
          onToggleRoot={handleToggleRoot}
          onAddCustomFolder={handleAddCustomFolder}
          onClearRoots={handleClearAll}
          hasResults={scanResult !== null}
        onRemoveRoot={(p) =>
            setSelectedRoots((prev) => prev.filter((r) => r.toLowerCase() !== p.toLowerCase()))
          }
          category={category}
          onChangeCategory={setCategory}
          algorithm={algorithm}
          onChangeAlgorithm={setAlgorithm}
          minSizeBytes={minSizeBytes}
          onChangeMinSize={setMinSizeBytes}
          includeHidden={includeHidden}
          onToggleIncludeHidden={() => setIncludeHidden((v) => !v)}
          customExclusionsCount={customExclusions.length}
          onOpenExclusions={() => setShowExclusionsModal(true)}
          isScanning={isScanning}
          onStartScan={handleStartScan}
          onCancelScan={handleCancelScan}
          onCloseSidebar={() => setSidebarOpen(false)}
        />
            </div>
          </>
        )}

        {/* Main Center Workspace */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {/* Notification Banners */}
          {bannerMsg && (
            <div
              className={`px-5 py-2.5 text-xs font-medium flex items-center justify-between border-b shrink-0 ${
                bannerMsg.kind === "success"
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                  : "bg-amber-500/15 border-amber-500/30 text-amber-300"
              }`}
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {bannerMsg.text}
              </span>
              <button
                type="button"
                onClick={() => setBannerMsg(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="px-5 py-2.5 text-xs font-medium bg-rose-500/15 border-b border-rose-500/30 text-rose-300 flex items-center justify-between shrink-0">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Scanning Progress State */}
          {isScanning && progress ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <div
                className={`w-full max-w-lg p-6 rounded-2xl border space-y-5 ${
                  dark
                    ? "bg-neutral-900 border-neutral-800"
                    : "bg-white border-neutral-200 shadow-sm"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Loader2
                    className={`w-6 h-6 animate-spin shrink-0 ${
                      dark ? "text-emerald-500" : "text-emerald-500"
                    }`}
                  />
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
          ) : scanResult && scanResult.groups.length > 0 ? (
            <DuplicateGroupList
              t={t}
              lang={lang}
              dark={dark}
              groups={scanResult.groups}
              stats={scanResult.stats}
              selectedPaths={selectedPaths}
              onToggleFile={handleToggleFile}
              onAutoSelect={handleAutoSelect}
              onClearSelection={() => setSelectedPaths(new Set())}
              onPreview={(group, file) => setPreviewTarget({ group, file })}
              onReveal={handleReveal}
              onOpenFile={handleOpenFile}
              selectedCount={selectedCount}
              selectedBytes={selectedBytes}
              onRequestDelete={() => setShowDeleteModal(true)}
            />
          ) : scanResult && scanResult.groups.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <ShieldCheck className="w-7 h-7 text-emerald-400" />
                </div>
                <h2 className="text-lg font-semibold">
                  {scanResult.stats.cancelled ? t("scanCancelled") : t("noDuplicatesTitle")}
                </h2>
                <p className="text-sm text-slate-400">{t("noDuplicatesDesc")}</p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-3">
                <img
                  src={appIcon}
                  alt={t("appTitle")}
                  className="w-16 h-16 mx-auto rounded-2xl shadow-md"
                />
                <h2 className="text-lg font-semibold">{t("readyTitle")}</h2>
                <p className="text-sm text-neutral-400 leading-relaxed">{t("readyDesc")}</p>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Preview Drawer */}
      {previewTarget && (
        <PreviewDrawer
          t={t}
          lang={lang}
          dark={dark}
          file={previewTarget.file}
          group={previewTarget.group}
          onKeepOnlyThis={handleKeepOnlyThis}
          onReveal={handleReveal}
          onOpenFile={handleOpenFile}
          onClose={() => setPreviewTarget(null)}
        />
      )}

      {/* Confirm Delete Modal */}
      {showDeleteModal && (
        <DeleteConfirmModal
          t={t}
          dark={dark}
          selectedCount={selectedCount}
          selectedBytes={selectedBytes}
          zeroKeptGroupsCount={zeroKeptGroupsCount}
          isDeleting={isDeleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setShowDeleteModal(false)}
        />
      )}

      {/* System Exclusions Modal */}
      {showExclusionsModal && (
        <ExclusionsModal
          t={t}
          dark={dark}
          defaultExclusions={sources.defaultExclusions}
          customExclusions={customExclusions}
          onAddCustomExclusion={handleAddCustomExclusion}
          onRemoveCustomExclusion={(p) =>
            setCustomExclusions((prev) => prev.filter((x) => x !== p))
          }
          onClose={() => setShowExclusionsModal(false)}
        />
      )}
    </div>
  );
}

