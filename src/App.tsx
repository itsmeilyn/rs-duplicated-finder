import {useCallback, useEffect, useMemo, useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {open} from "@tauri-apps/plugin-dialog";
import {openPath} from "@tauri-apps/plugin-opener";
import {CheckCircle2, ShieldCheck, X} from "lucide-react";
import appIcon from "./assets/app-icon.png";

import {TopStatusBar} from "./components/TopStatusBar";
import {SidebarScope} from "./components/SidebarScope";
import {DuplicateGroupList} from "./components/DuplicateGroupList";
import {ScanProgressCard} from "./components/ScanProgressCard";
import {PreviewDrawer} from "./components/PreviewDrawer";
import {DeleteConfirmModal} from "./components/DeleteConfirmModal";
import {ExclusionsModal} from "./components/ExclusionsModal";
import {formatBytes} from "./format";
import {getTranslator} from "./i18n";
import type {
  AutoSelectStrategy,
  DeleteResult,
  DuplicateGroup,
  FileCategory,
  FileEntry,
  HashAlgorithm,
  Language,
  ScanResult,
  ScanSources,
} from "./types";

const SIDEBAR_MEDIA_QUERY = "(min-width: 500px)";

function detectInitialLang(): Language {
  if (
    typeof navigator !== "undefined" &&
    navigator.language.toLowerCase().startsWith("th")
  ) {
    return "th";
  }
  return "en";
}

function mergeUniquePaths(prev: string[], incoming: string[]): string[] {
  if (incoming.length === 0) return prev;
  const seen = new Set<string>();
  for (let i = 0; i < prev.length; i++) {
    seen.add(prev[i].toLowerCase());
  }
  let next: string[] | null = null;
  for (let i = 0; i < incoming.length; i++) {
    const p = incoming[i];
    const key = p.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      if (next === null) {
        next = [...prev];
      }
      next.push(p);
    }
  }
  return next ?? prev;
}

function compareFilesForStrategy(
  a: FileEntry,
  b: FileEntry,
  strategy: AutoSelectStrategy,
): number {
  if (strategy === "keepOldest") {
    return (
      (a.createdMs || a.modifiedMs) - (b.createdMs || b.modifiedMs) ||
      a.modifiedMs - b.modifiedMs ||
      a.path.length - b.path.length
    );
  }
  if (strategy === "keepNewest") {
    return (
      (b.modifiedMs || b.createdMs) - (a.modifiedMs || a.createdMs) ||
      b.createdMs - a.createdMs ||
      a.path.length - b.path.length
    );
  }
  return a.path.length - b.path.length || a.createdMs - b.createdMs;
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
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Selection & UI state
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [previewRef, setPreviewRef] = useState<{
    groupId: string;
    filePath: string;
  } | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showExclusionsModal, setShowExclusionsModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sessionReclaimedBytes, setSessionReclaimedBytes] = useState(0);
  const [bannerMsg, setBannerMsg] = useState<{
    kind: "success" | "warn";
    text: string;
  } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia(SIDEBAR_MEDIA_QUERY).matches
      : true,
  );

  // Sync html class for scrollbar/color-scheme
  useEffect(() => {
    document.documentElement.classList.toggle("light", !dark);
  }, [dark]);

  // Auto-collapse/expand sidebar only when crossing 500px breakpoint
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia(SIDEBAR_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => {
      setSidebarOpen(e.matches);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  // Load Windows drives & known folders on mount
  useEffect(() => {
    invoke<ScanSources>("get_scan_sources")
      .then((res) => setSources(res))
      .catch((err) => setErrorMsg(String(err)));
  }, []);

  // Fast path -> { size, groupIndex } lookup built once per scanResult change
  const fileIndex = useMemo(() => {
    const map = new Map<string, {size: number; groupIndex: number}>();
    if (!scanResult) return map;
    const {groups} = scanResult;
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const {files} = groups[groupIndex];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        map.set(f.path, {size: f.size, groupIndex});
      }
    }
    return map;
  }, [scanResult]);

  // Derived live preview target from scanResult so partial/full deletions never show stale group state
  const previewTarget = useMemo(() => {
    if (!previewRef || !scanResult) return null;
    const indexed = fileIndex.get(previewRef.filePath);
    if (!indexed) return null;
    const group = scanResult.groups[indexed.groupIndex];
    if (!group || group.groupId !== previewRef.groupId) return null;
    const file = group.files.find((f) => f.path === previewRef.filePath);
    return file ? {group, file} : null;
  }, [previewRef, scanResult, fileIndex]);

  useEffect(() => {
    if (previewRef && !previewTarget) {
      setPreviewRef(null);
    }
  }, [previewRef, previewTarget]);

  // Derived selection metrics in O(selected)
  const {selectedCount, selectedBytes, zeroKeptGroupsCount} = useMemo(() => {
    if (!scanResult || selectedPaths.size === 0) {
      return {selectedCount: 0, selectedBytes: 0, zeroKeptGroupsCount: 0};
    }
    let count = 0;
    let bytes = 0;
    let zeroKept = 0;
    const groupSelectedCounts = new Map<number, number>();
    const {groups} = scanResult;

    for (const path of selectedPaths) {
      const entry = fileIndex.get(path);
      if (!entry) continue;
      count += 1;
      bytes += entry.size;
      const nextGroupCount =
        (groupSelectedCounts.get(entry.groupIndex) ?? 0) + 1;
      groupSelectedCounts.set(entry.groupIndex, nextGroupCount);
      if (nextGroupCount === groups[entry.groupIndex].files.length) {
        zeroKept += 1;
      }
    }
    return {
      selectedCount: count,
      selectedBytes: bytes,
      zeroKeptGroupsCount: zeroKept,
    };
  }, [scanResult, fileIndex, selectedPaths]);

  const handleToggleLang = useCallback(() => {
    setLang((l) => (l === "en" ? "th" : "en"));
  }, []);

  const handleToggleTheme = useCallback(() => {
    setDark((d) => !d);
  }, []);

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen((v) => !v);
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  const handleToggleRoot = useCallback((path: string) => {
    const lower = path.toLowerCase();
    setSelectedRoots((prev) => {
      const exists = prev.some((r) => r.toLowerCase() === lower);
      if (exists) {
        return prev.filter((r) => r.toLowerCase() !== lower);
      }
      return [...prev, path];
    });
  }, []);

  const handleRemoveRoot = useCallback((path: string) => {
    const lower = path.toLowerCase();
    setSelectedRoots((prev) => prev.filter((r) => r.toLowerCase() !== lower));
  }, []);

  const handleAddCustomFolder = useCallback(async () => {
    try {
      const picked = await open({directory: true, multiple: true});
      if (!picked) return;
      const list = Array.isArray(picked) ? picked : [picked];
      setSelectedRoots((prev) => mergeUniquePaths(prev, list));
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, []);

  const handleAddCustomExclusion = useCallback(async () => {
    try {
      const picked = await open({directory: true, multiple: true});
      if (!picked) return;
      const list = Array.isArray(picked) ? picked : [picked];
      setCustomExclusions((prev) => mergeUniquePaths(prev, list));
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, []);

  const handleRemoveCustomExclusion = useCallback((path: string) => {
    setCustomExclusions((prev) => prev.filter((x) => x !== path));
  }, []);

  const handleToggleIncludeHidden = useCallback(() => {
    setIncludeHidden((v) => !v);
  }, []);

  const handleOpenExclusions = useCallback(() => {
    setShowExclusionsModal(true);
  }, []);

  const handleCloseExclusions = useCallback(() => {
    setShowExclusionsModal(false);
  }, []);

  const handleStartScan = useCallback(async () => {
    if (selectedRoots.length === 0) return;
    if (
      typeof window !== "undefined" &&
      !window.matchMedia(SIDEBAR_MEDIA_QUERY).matches
    ) {
      setSidebarOpen(false);
    }
    setErrorMsg(null);
    setBannerMsg(null);
    setIsScanning(true);
    setPreviewRef(null);
    setSelectedPaths(new Set());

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
  }, [
    selectedRoots,
    category,
    algorithm,
    minSizeBytes,
    includeHidden,
    customExclusions,
  ]);

  const handleClearAll = useCallback(() => {
    setSelectedRoots([]);
    setScanResult(null);
    setSelectedPaths(new Set());
    setPreviewRef(null);
    setErrorMsg(null);
    setBannerMsg(null);
  }, []);

  const handleCancelScan = useCallback(async () => {
    try {
      await invoke("cancel_scan");
    } catch {
      // Ignore cancel race
    }
  }, []);

  const handleToggleFile = useCallback((path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedPaths(new Set());
  }, []);

  const handlePreview = useCallback(
    (group: DuplicateGroup, file: FileEntry) => {
      setPreviewRef({groupId: group.groupId, filePath: file.path});
    },
    [],
  );

  const handleClosePreview = useCallback(() => {
    setPreviewRef(null);
  }, []);

  const handleRequestDelete = useCallback(() => {
    setShowDeleteModal(true);
  }, []);

  const handleCloseDeleteModal = useCallback(() => {
    setShowDeleteModal(false);
  }, []);

  // 1-Click Auto-Select: single linear pass per group, guarantees 1 file remains unselected (kept)
  const handleAutoSelect = useCallback(
    (strategy: AutoSelectStrategy) => {
      if (!scanResult) return;
      const next = new Set<string>();

      for (const group of scanResult.groups) {
        const {files} = group;
        if (files.length < 2) continue;

        let keepFile = files[0];
        for (let i = 1; i < files.length; i++) {
          const candidate = files[i];
          if (compareFilesForStrategy(candidate, keepFile, strategy) < 0) {
            next.add(keepFile.path);
            keepFile = candidate;
          } else {
            next.add(candidate.path);
          }
        }
      }
      setSelectedPaths(next);
    },
    [scanResult],
  );

  const handleKeepOnlyThis = useCallback(
    (group: DuplicateGroup, keepPath: string) => {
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
    },
    [],
  );

  const handleConfirmDelete = useCallback(
    async (permanent: boolean) => {
      const targets = Array.from(selectedPaths);
      if (targets.length === 0) return;

      setIsDeleting(true);
      setErrorMsg(null);

      try {
        const res = await invoke<DeleteResult>("delete_files", {
          request: {paths: targets, permanent},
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

        setPreviewRef((prev) =>
          prev && deletedSet.has(prev.filePath) ? null : prev,
        );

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
            text: `${successText} ${t("deletePartialError", {failed: res.failed.length})}`,
          });
        } else if (res.deletedPaths.length > 0) {
          setBannerMsg({kind: "success", text: successText});
        }
        setShowDeleteModal(false);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsDeleting(false);
      }
    },
    [selectedPaths, t],
  );

  const handleReveal = useCallback(async (path: string) => {
    try {
      await invoke("reveal_in_explorer", {path});
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, []);

  const handleOpenFile = useCallback(async (path: string) => {
    try {
      await openPath(path);
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, []);

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        dark
          ? "bg-neutral-950 text-neutral-100"
          : "bg-neutral-50 text-neutral-900"
      }`}
    >
      <TopStatusBar
        t={t}
        lang={lang}
        onToggleLang={handleToggleLang}
        dark={dark}
        onToggleTheme={handleToggleTheme}
        selectedCount={selectedCount}
        selectedBytes={selectedBytes}
        sessionReclaimedBytes={sessionReclaimedBytes}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={handleToggleSidebar}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {sidebarOpen && (
          <>
            {/* Backdrop for small-screen overlay drawer (< 500px) */}
            <div
              className="fixed inset-0 top-14 z-20 bg-black/50 min-[500px]:hidden"
              onClick={handleCloseSidebar}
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
                onRemoveRoot={handleRemoveRoot}
                category={category}
                onChangeCategory={setCategory}
                algorithm={algorithm}
                onChangeAlgorithm={setAlgorithm}
                minSizeBytes={minSizeBytes}
                onChangeMinSize={setMinSizeBytes}
                includeHidden={includeHidden}
                onToggleIncludeHidden={handleToggleIncludeHidden}
                customExclusionsCount={customExclusions.length}
                onOpenExclusions={handleOpenExclusions}
                isScanning={isScanning}
                onStartScan={handleStartScan}
                onCancelScan={handleCancelScan}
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
          {isScanning ? (
            <ScanProgressCard t={t} dark={dark} />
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
              onClearSelection={handleClearSelection}
              onPreview={handlePreview}
              onReveal={handleReveal}
              onOpenFile={handleOpenFile}
              selectedCount={selectedCount}
              selectedBytes={selectedBytes}
              onRequestDelete={handleRequestDelete}
            />
          ) : scanResult && scanResult.groups.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="max-w-md space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <ShieldCheck className="w-7 h-7 text-emerald-400" />
                </div>
                <h2 className="text-lg font-semibold">
                  {scanResult.stats.cancelled
                    ? t("scanCancelled")
                    : t("noDuplicatesTitle")}
                </h2>
                <p className="text-sm text-slate-400">
                  {t("noDuplicatesDesc")}
                </p>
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
                <p className="text-sm text-neutral-400 leading-relaxed">
                  {t("readyDesc")}
                </p>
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
          onClose={handleClosePreview}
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
          onClose={handleCloseDeleteModal}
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
          onRemoveCustomExclusion={handleRemoveCustomExclusion}
          onClose={handleCloseExclusions}
        />
      )}
    </div>
  );
}
