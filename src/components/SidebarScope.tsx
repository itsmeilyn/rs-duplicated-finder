import React, { useState } from "react";
import {
  ChevronDown,
  Download,
  FileAudio,
  FileText,
  Film,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Monitor,
  PanelLeftClose,
  Play,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import { formatBytes } from "../format";
import type {
  DriveInfo,
  FileCategory,
  HashAlgorithm,
  KnownFolderInfo,
} from "../types";
import type { TranslationKey } from "../i18n";

interface SidebarScopeProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  dark: boolean;
  knownFolders: KnownFolderInfo[];
  drives: DriveInfo[];
  selectedRoots: string[];
  onToggleRoot: (path: string) => void;
  onAddCustomFolder: () => void;
  onRemoveRoot: (path: string) => void;
  onClearRoots: () => void;
  hasResults: boolean;
  category: FileCategory;
  onChangeCategory: (cat: FileCategory) => void;
  algorithm: HashAlgorithm;
  onChangeAlgorithm: (algo: HashAlgorithm) => void;
  minSizeBytes: number;
  onChangeMinSize: (bytes: number) => void;
  includeHidden: boolean;
  onToggleIncludeHidden: () => void;
  customExclusionsCount: number;
  onOpenExclusions: () => void;
  isScanning: boolean;
  onStartScan: () => void;
  onCancelScan: () => void;
  onCloseSidebar: () => void;
}

const KNOWN_ICONS: Record<string, React.FC<{ className?: string }>> = {
  pictures: ImageIcon,
  videos: Film,
  documents: FileText,
  music: FileAudio,
  downloads: Download,
  desktop: Monitor,
};

export const SidebarScope: React.FC<SidebarScopeProps> = ({
  t,
  dark,
  knownFolders,
  drives,
  selectedRoots,
  onToggleRoot,
  onAddCustomFolder,
  onRemoveRoot,
  onClearRoots,
  hasResults,
  category,
  onChangeCategory,
  algorithm,
  onChangeAlgorithm,
  minSizeBytes,
  onChangeMinSize,
  includeHidden,
  onToggleIncludeHidden,
  customExclusionsCount,
  onOpenExclusions,
  isScanning,
  onStartScan,
  onCancelScan,
  onCloseSidebar,
}) => {
  const [drivesOpen, setDrivesOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const isRootSelected = (p: string) =>
    selectedRoots.some((r) => r.toLowerCase() === p.toLowerCase());

  const selectedDrivesCount = drives.filter((d) => isRootSelected(d.path)).length;

  const customOnlyRoots = selectedRoots.filter(
    (r) =>
      !knownFolders.some((kf) => kf.path.toLowerCase() === r.toLowerCase()) &&
      !drives.some((d) => d.path.toLowerCase() === r.toLowerCase()),
  );

  const categories: { id: FileCategory; label: string; icon: React.FC<{ className?: string }> }[] =
    [
      { id: "all", label: t("catAll"), icon: Layers },
      { id: "images", label: t("catImages"), icon: ImageIcon },
      { id: "videos", label: t("catVideos"), icon: Film },
      { id: "documents", label: t("catDocuments"), icon: FileText },
      { id: "audio", label: t("catAudio"), icon: FileAudio },
    ];

  return (
    <aside
      className={`w-80 max-w-[85vw] h-full shrink-0 flex flex-col border-r overflow-hidden ${
        dark
          ? "bg-neutral-900 border-neutral-800 text-neutral-200"
          : "bg-white border-neutral-200 text-neutral-800"
      }`}
    >
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Scan Scope */}
        <section>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              {t("scanScope")}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isScanning}
                onClick={onAddCustomFolder}
                className={`flex items-center gap-1 text-xs font-medium disabled:opacity-50 cursor-pointer ${
                  dark
                    ? "text-emerald-400 hover:text-emerald-300"
                    : "text-emerald-600 hover:text-emerald-500"
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {t("addFolder")}
              </button>
              <button
                type="button"
                onClick={onCloseSidebar}
                title={t("hideSidebar")}
                aria-label={t("hideSidebar")}
                className={`p-1 rounded-md transition cursor-pointer ${
                  dark
                    ? "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
                    : "text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100"
                }`}
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          </div>

          {selectedRoots.length === 0 && (
            <p className="text-[11px] text-neutral-400 italic mb-2">{t("noScopeSelected")}</p>
          )}

          {/* Custom Selected Folders */}
          {customOnlyRoots.length > 0 && (
            <div className="space-y-1 mb-3">
              <div className="text-[11px] font-medium text-neutral-400">{t("selectedFolders")}</div>
              {customOnlyRoots.map((folder) => (
                <div
                  key={folder}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                    dark
                      ? "bg-emerald-950/60 border-emerald-700/70 text-emerald-300"
                      : "bg-emerald-50 border-emerald-300 text-emerald-800"
                  }`}
                >
                  <span className="truncate" title={folder}>
                    {folder}
                  </span>
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => onRemoveRoot(folder)}
                    className="p-0.5 hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Quick Libraries / Albums */}
          {knownFolders.length > 0 && (
            <div className="mb-3">
              <div className="text-[11px] font-medium text-neutral-400 mb-1.5">
                {t("quickAlbums")}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {knownFolders.map((kf) => {
                  const Icon = KNOWN_ICONS[kf.id] ?? Folder;
                  const active = isRootSelected(kf.path);
                  return (
                    <button
                      key={kf.id}
                      type="button"
                      disabled={isScanning}
                      onClick={() => onToggleRoot(kf.path)}
                      title={kf.path}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition cursor-pointer disabled:opacity-50 ${
                        active
                          ? dark
                            ? "bg-emerald-950/70 border-emerald-700 text-emerald-300"
                            : "bg-emerald-50 border-emerald-400 text-emerald-700"
                          : dark
                            ? "bg-neutral-800/80 border-neutral-700/70 hover:bg-neutral-800 text-neutral-300"
                            : "bg-neutral-50 border-neutral-200 hover:bg-neutral-100 text-neutral-700"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{kf.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Drives (Collapsible Dropdown with Animation) */}
          {drives.length > 0 && (
            <div className="mb-3">
              <button
                type="button"
                onClick={() => setDrivesOpen((v) => !v)}
                aria-expanded={drivesOpen}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer mb-1 ${
                  dark
                    ? "text-neutral-300 hover:bg-neutral-800/80"
                    : "text-neutral-600 hover:bg-neutral-100"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <HardDrive
                    className={`w-3.5 h-3.5 ${dark ? "text-emerald-500" : "text-emerald-500"}`}
                  />
                  <span>{t("drives")}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                      dark
                        ? "bg-neutral-800 text-neutral-400"
                        : "bg-neutral-200/80 text-neutral-600"
                    }`}
                  >
                    {drives.length}
                  </span>
                  {selectedDrivesCount > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
                        dark
                          ? "bg-emerald-950 text-emerald-400 border border-emerald-800/70"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {selectedDrivesCount} {t("filesSelected")}
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ease-out ${
                    drivesOpen ? "rotate-0" : "-rotate-90"
                  }`}
                />
              </button>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                  drivesOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="space-y-1.5 pt-0.5">
                    {drives.map((d) => {
                      const active = isRootSelected(d.path);
                      const usedBytes = Math.max(0, d.totalBytes - d.freeBytes);
                      const usedPct =
                        d.totalBytes > 0 ? Math.round((usedBytes / d.totalBytes) * 100) : 0;
                      return (
                        <button
                          key={d.path}
                          type="button"
                          disabled={isScanning}
                          onClick={() => onToggleRoot(d.path)}
                          className={`w-full p-2.5 rounded-lg border text-left transition cursor-pointer disabled:opacity-50 ${
                            active
                              ? dark
                                ? "bg-emerald-950/70 border-emerald-700"
                                : "bg-emerald-50 border-emerald-400"
                              : dark
                                ? "bg-neutral-800/80 border-neutral-700/70 hover:bg-neutral-800"
                                : "bg-neutral-50 border-neutral-200 hover:bg-neutral-100"
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-medium mb-1">
                            <span className="flex items-center gap-1.5 truncate">
                              <HardDrive
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  dark ? "text-emerald-500" : "text-emerald-500"
                                }`}
                              />
                              <span>{d.label ? `${d.label} (${d.path})` : d.path}</span>
                            </span>
                            <span className="text-[10px] text-neutral-400 shrink-0">
                              {d.driveType}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-neutral-400/25 overflow-hidden mb-1">
                            <div
                              className={`h-full rounded-full ${
                                usedPct > 85
                                  ? "bg-amber-500"
                                  : dark
                                    ? "bg-emerald-600"
                                    : "bg-emerald-400"
                              }`}
                              style={{ width: `${usedPct}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-neutral-400">
                            {formatBytes(d.freeBytes)} {t("freeOf")} {formatBytes(d.totalBytes)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}


        </section>

        {/* File Type Filter */}
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
            {t("fileFilters")}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={isScanning}
                  onClick={() => onChangeCategory(cat.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer disabled:opacity-50 ${
                    active
                      ? dark
                        ? "bg-emerald-700 border-emerald-600 text-white shadow-sm"
                        : "bg-emerald-500 border-emerald-400 text-white shadow-sm"
                      : dark
                        ? "bg-neutral-800/80 border-neutral-700/70 hover:bg-neutral-800 text-neutral-300"
                        : "bg-neutral-50 border-neutral-200 hover:bg-neutral-100 text-neutral-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Scan Options */}
        <section>
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            aria-expanded={advancedOpen}
            className="w-full flex items-center justify-between cursor-pointer"
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              {t("scanOptions")}
            </h2>
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ease-out ${
                advancedOpen ? "rotate-0" : "-rotate-90"
              }`}
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
              advancedOpen ? "grid-rows-[1fr] opacity-100 mt-2" : "grid-rows-[0fr] opacity-0"
            }`}
          >
          <div className="overflow-hidden">
          <div className="space-y-3">
          <div>
            <label className="block text-[11px] text-neutral-400 mb-1">{t("hashAlgo")}</label>
            <select
              disabled={isScanning}
              value={algorithm}
              onChange={(e) => onChangeAlgorithm(e.target.value as HashAlgorithm)}
              className={`w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none ${
                dark
                  ? "bg-neutral-800 border-neutral-700 text-neutral-100"
                  : "bg-white border-neutral-300 text-neutral-900"
              }`}
            >
              <option value="blake3">BLAKE3 (Fastest + Exact)</option>
              <option value="sha256">SHA-256 (Standard Cryptographic)</option>
              <option value="md5">MD5 (Legacy Fast)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-neutral-400 mb-1">{t("minFileSize")}</label>
            <select
              disabled={isScanning}
              value={minSizeBytes}
              onChange={(e) => onChangeMinSize(Number(e.target.value))}
              className={`w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none ${
                dark
                  ? "bg-neutral-800 border-neutral-700 text-neutral-100"
                  : "bg-white border-neutral-300 text-neutral-900"
              }`}
            >
              <option value={1}>{t("skipEmpty")}</option>
              <option value={0}>{t("includeEmpty")}</option>
              <option value={10 * 1024}>≥ 10 KB</option>
              <option value={1024 * 1024}>≥ 1 MB</option>
              <option value={10 * 1024 * 1024}>≥ 10 MB</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={isScanning}
              checked={includeHidden}
              onChange={onToggleIncludeHidden}
              className="rounded border-neutral-600 accent-emerald-600"
            />
            <span>{t("includeHidden")}</span>
          </label>

        {/* System Folder Exclusion Status */}
        <div
          className={`p-3 rounded-xl border ${
            dark
              ? "bg-emerald-950/50 border-emerald-800/70"
              : "bg-emerald-50 border-emerald-200"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  dark ? "text-emerald-500" : "text-emerald-600"
                }`}
              />
              <div>
                <div
                  className={`text-xs font-semibold ${
                    dark ? "text-emerald-400" : "text-emerald-700"
                  }`}
                >
                  {t("systemProtection")}
                </div>
                <div className="text-[11px] text-neutral-400 mt-0.5">
                  {t("systemProtectionActive")}
                  {customExclusionsCount > 0 ? ` (+${customExclusionsCount})` : ""}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenExclusions}
              className={`text-[11px] font-semibold hover:underline shrink-0 cursor-pointer ${
                dark ? "text-emerald-400" : "text-emerald-600"
              }`}
            >
              {t("viewExclusions")}
            </button>
          </div>
        </div>
          </div>
          </div>
          </div>
        </section>
      </div>

      {/* Bottom CTA */}
      <div
        className={`p-4 border-t ${
          dark ? "border-neutral-800 bg-neutral-900" : "border-neutral-200 bg-white"
        }`}
      >
        {isScanning ? (
          <button
            type="button"
            onClick={onCancelScan}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
          >
            <Square className="w-4 h-4 fill-current" />
            {t("cancelScan")}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedRoots.length === 0}
              onClick={onStartScan}
              className={`w-1/2 py-2.5 px-3 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer disabled:cursor-not-allowed ${
                dark
                  ? "bg-emerald-700 hover:bg-emerald-600 disabled:bg-neutral-800 disabled:text-neutral-500 shadow-emerald-950/40"
                  : "bg-emerald-500 hover:bg-emerald-400 disabled:bg-neutral-200 disabled:text-neutral-400 shadow-emerald-500/20"
              }`}
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span className="truncate">{t("startScan")}</span>
            </button>
            <button
              type="button"
              disabled={selectedRoots.length === 0 && !hasResults}
              onClick={onClearRoots}
              className={`flex-1 py-2.5 px-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                dark
                  ? "border-rose-900/60 bg-rose-950/30 text-rose-400 hover:bg-rose-950/60 hover:text-rose-300"
                  : "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700"
              }`}
            >
              <X className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {t("clearAll")}
                {selectedRoots.length > 0 ? ` (${selectedRoots.length})` : ""}
              </span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
