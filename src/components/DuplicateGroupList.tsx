import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckSquare,
  ExternalLink,
  Eye,
  FolderOpen,
  Hash,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { formatBytes, formatDateTime, formatDuration } from "../format";
import { FileThumbnail } from "./FileThumbnail";
import type {
  AutoSelectStrategy,
  DuplicateGroup,
  FileEntry,
  Language,
  ScanStats,
  SortOption,
} from "../types";
import type { TranslationKey } from "../i18n";

interface DuplicateGroupListProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  lang: Language;
  dark: boolean;
  groups: DuplicateGroup[];
  stats: ScanStats;
  selectedPaths: Set<string>;
  onToggleFile: (path: string) => void;
  onAutoSelect: (strategy: AutoSelectStrategy) => void;
  onClearSelection: () => void;
  onPreview: (group: DuplicateGroup, file: FileEntry) => void;
  onReveal: (path: string) => void;
  onOpenFile: (path: string) => void;
  selectedCount: number;
  selectedBytes: number;
  onRequestDelete: () => void;
}

const PAGE_SIZE = 40;

export const DuplicateGroupList: React.FC<DuplicateGroupListProps> = React.memo(({
  t,
  lang,
  dark,
  groups,
  stats,
  selectedPaths,
  onToggleFile,
  onAutoSelect,
  onClearSelection,
  onPreview,
  onReveal,
  onOpenFile,
  selectedCount,
  selectedBytes,
  onRequestDelete,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("wastedDesc");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = q
      ? groups.filter((g) =>
          g.files.some(
            (f) =>
              f.fileName.toLowerCase().includes(q) ||
              f.parentDir.toLowerCase().includes(q) ||
              g.hash.toLowerCase().includes(q),
          ),
        )
      : [...groups];

    if (sortBy === "wastedDesc") {
      list.sort((a, b) => b.wastedBytes - a.wastedBytes);
    } else if (sortBy === "sizeDesc") {
      list.sort((a, b) => b.size - a.size);
    } else if (sortBy === "copiesDesc") {
      list.sort((a, b) => b.files.length - a.files.length);
    }
    return list;
  }, [groups, searchQuery, sortBy]);

  const displayedGroups = filteredGroups.slice(0, visibleLimit);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* KPI Strip */}
      <div
        className={`px-3 sm:px-5 py-2.5 sm:py-3 border-b grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 shrink-0 ${
          dark ? "border-neutral-800 bg-neutral-900/50" : "border-neutral-200 bg-white"
        }`}
      >
        <div
          className={`px-3.5 py-2.5 rounded-xl border ${
            dark ? "bg-neutral-800/70 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
          }`}
        >
          <div className="text-[11px] text-neutral-400">{t("groupsFound")}</div>
          <div className="text-lg font-bold tabular-nums">{groups.length.toLocaleString()}</div>
        </div>
        <div
          className={`px-3.5 py-2.5 rounded-xl border ${
            dark ? "bg-neutral-800/70 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
          }`}
        >
          <div className="text-[11px] text-neutral-400">{t("duplicateFiles")}</div>
          <div className="text-lg font-bold tabular-nums">
            {groups.reduce((acc, g) => acc + g.files.length, 0).toLocaleString()}
          </div>
        </div>
        <div
          className={`px-3.5 py-2.5 rounded-xl border ${
            dark ? "bg-neutral-800/70 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
          }`}
        >
          <div className="text-[11px] text-neutral-400">{t("wastedSpace")}</div>
          <div className="text-lg font-bold text-amber-400 tabular-nums">
            {formatBytes(groups.reduce((acc, g) => acc + g.wastedBytes, 0))}
          </div>
        </div>
        <div
          className={`px-3.5 py-2.5 rounded-xl border ${
            dark ? "bg-neutral-800/70 border-neutral-700/60" : "bg-neutral-50 border-neutral-200"
          }`}
        >
          <div className="text-[11px] text-neutral-400">{t("scanTime")}</div>
          <div className="text-lg font-bold tabular-nums">
            {formatDuration(stats.durationMs)}
            <span className="text-xs font-normal text-neutral-400 ml-1.5">
              ({stats.totalFilesScanned.toLocaleString()})
            </span>
          </div>
        </div>
      </div>

      {/* Auto-Select & Filter Toolbar */}
      <div
        className={`px-3 sm:px-5 py-2.5 sm:py-3 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${
          dark ? "border-neutral-800 bg-neutral-900/30" : "border-neutral-200 bg-neutral-50"
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-neutral-400 mr-1 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            {t("autoSelect")}:
          </span>
          <button
            type="button"
            onClick={() => onAutoSelect("keepOldest")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 cursor-pointer transition ${
              dark
                ? "bg-emerald-950/70 hover:bg-emerald-900/80 border-emerald-700/70 text-emerald-300"
                : "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-700"
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            {t("keepOldest")}
          </button>
          <button
            type="button"
            onClick={() => onAutoSelect("keepNewest")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 cursor-pointer transition ${
              dark
                ? "bg-emerald-950/70 hover:bg-emerald-900/80 border-emerald-700/70 text-emerald-300"
                : "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-700"
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {t("keepNewest")}
          </button>
          <button
            type="button"
            onClick={() => onAutoSelect("keepShortestPath")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition ${
              dark
                ? "bg-neutral-800 border-neutral-700 hover:bg-neutral-700 text-neutral-200"
                : "bg-white border-neutral-300 hover:bg-neutral-100 text-neutral-700"
            }`}
          >
            {t("keepShortestPath")}
          </button>
          {selectedCount > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-rose-400 flex items-center gap-1 cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              {t("clearSelection")}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder={t("searchPlaceholder")}
              className={`pl-8 pr-3 py-1.5 rounded-lg text-xs border outline-none w-full sm:w-52 ${
                dark
                  ? "bg-neutral-800 border-neutral-700 text-neutral-100 placeholder:text-neutral-500 focus:border-emerald-600"
                  : "bg-white border-neutral-300 text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-500"
              }`}
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className={`px-2.5 py-1.5 rounded-lg text-xs border outline-none ${
              dark
                ? "bg-neutral-800 border-neutral-700 text-neutral-100"
                : "bg-white border-neutral-300 text-neutral-900"
            }`}
          >
            <option value="wastedDesc">{t("sortWasted")}</option>
            <option value="sizeDesc">{t("sortSize")}</option>
            <option value="copiesDesc">{t("sortCopies")}</option>
          </select>
        </div>
      </div>

      {/* Duplicate Group Cards */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 sm:space-y-4">
        {displayedGroups.map((group) => {
          const selectedInGroup = group.files.filter((f) => selectedPaths.has(f.path)).length;
          const allSelected = selectedInGroup === group.files.length;

          return (
            <div
              key={group.groupId}
              className={`rounded-2xl border overflow-hidden transition ${
                allSelected
                  ? "border-amber-500/70 ring-1 ring-amber-500/30"
                  : dark
                    ? "border-neutral-800 bg-neutral-900/70"
                    : "border-neutral-200 bg-white shadow-xs"
              }`}
            >
              {/* Group Header */}
              <div
                className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b ${
                  dark ? "bg-neutral-800/60 border-neutral-800" : "bg-neutral-50 border-neutral-200"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                      dark
                        ? "bg-emerald-950 text-emerald-400 border border-emerald-800/70"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {group.files.length} {t("copies")}
                  </span>
                  <span className="text-xs font-semibold tabular-nums">
                    {formatBytes(group.size)}
                  </span>
                  <span className="text-xs text-amber-400 font-medium tabular-nums">
                    • {formatBytes(group.wastedBytes)} {t("wasted")}
                  </span>
                </div>
                <div
                  className="flex items-center gap-1 text-[11px] font-mono text-neutral-400"
                  title={group.hash}
                >
                  <Hash className="w-3 h-3" />
                  <span>{group.hash.slice(0, 14)}…</span>
                </div>
              </div>

              {allSelected && (
                <div className="px-4 py-1.5 bg-amber-500/15 text-amber-400 text-xs flex items-center gap-1.5 border-b border-amber-500/30">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t("allSelectedWarning")}</span>
                </div>
              )}

              {/* File Rows */}
              <div className={`divide-y ${dark ? "divide-neutral-800/80" : "divide-neutral-100"}`}>
                {group.files.map((file) => {
                  const checked = selectedPaths.has(file.path);
                  return (
                    <div
                      key={file.path}
                      className={`px-3 sm:px-4 py-2.5 flex items-center gap-2 sm:gap-3 transition ${
                        checked
                          ? dark
                            ? "bg-rose-500/10"
                            : "bg-rose-50/70"
                          : dark
                            ? "hover:bg-neutral-800/50"
                            : "hover:bg-neutral-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleFile(file.path)}
                        className="w-4 h-4 rounded accent-rose-500 cursor-pointer shrink-0"
                      />

                      <FileThumbnail
                        path={file.path}
                        mediaKind={file.mediaKind}
                        size="md"
                        onClick={() => onPreview(group, file)}
                      />

                      {/* Filename & Path */}
                      <div
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => onPreview(group, file)}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{file.fileName}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              checked
                                ? "bg-rose-500/20 text-rose-400"
                                : dark
                                  ? "bg-emerald-950 text-emerald-400 border border-emerald-800/60"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {checked ? t("deleteBadge") : t("keepBadge")}
                          </span>
                        </div>
                        <div
                          className="text-xs text-neutral-400 truncate mt-0.5"
                          title={file.parentDir}
                        >
                          {file.parentDir}
                        </div>
                      </div>

                      {/* Dates */}
                      <div className="hidden xl:grid grid-cols-2 gap-4 text-[11px] text-neutral-400 shrink-0 w-64">
                        <div>
                          <div className="text-[10px] opacity-70">{t("colCreated")}</div>
                          <div className="tabular-nums">{formatDateTime(file.createdMs, lang)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] opacity-70">{t("colModified")}</div>
                          <div className="tabular-nums">
                            {formatDateTime(file.modifiedMs, lang)}
                          </div>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPreview(group, file)}
                          title={t("preview")}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            dark
                              ? "hover:bg-neutral-700 text-neutral-300"
                              : "hover:bg-neutral-200 text-neutral-600"
                          }`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onReveal(file.path)}
                          title={t("revealInExplorer")}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            dark
                              ? "hover:bg-neutral-700 text-neutral-300"
                              : "hover:bg-neutral-200 text-neutral-600"
                          }`}
                        >
                          <FolderOpen className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenFile(file.path)}
                          title={t("openFile")}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            dark
                              ? "hover:bg-neutral-700 text-neutral-300"
                              : "hover:bg-neutral-200 text-neutral-600"
                          }`}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {filteredGroups.length > visibleLimit && (
          <div className="flex flex-col items-center gap-2 py-3">
            <span className="text-xs text-neutral-400">
              {t("showingGroups", {
                shown: displayedGroups.length,
                total: filteredGroups.length,
              })}
            </span>
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer ${
                dark
                  ? "bg-emerald-700 hover:bg-emerald-600"
                  : "bg-emerald-500 hover:bg-emerald-400"
              }`}
            >
              {t("showMoreGroups")}
            </button>
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div
        className={`px-3 sm:px-5 py-2.5 sm:py-3 border-t flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0 ${
          dark
            ? "bg-neutral-900 border-neutral-800 text-neutral-100"
            : "bg-white border-neutral-200 text-neutral-900"
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm">
          <span className="text-neutral-400">
            <strong className={dark ? "text-white" : "text-neutral-900"}>{selectedCount}</strong>{" "}
            {t("filesSelected")}
          </span>
          <span className="text-neutral-500">•</span>
          <span>
            <span className="hidden sm:inline">{t("reclaimableSpace")}: </span>
            <strong className="text-emerald-500 font-bold tabular-nums">
              {formatBytes(selectedBytes)}
            </strong>
          </span>
        </div>

        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onRequestDelete}
          className={`px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 shadow-md shadow-rose-600/20 transition cursor-pointer disabled:cursor-not-allowed ${
            dark
              ? "disabled:bg-neutral-800 disabled:text-neutral-500"
              : "disabled:bg-neutral-500 disabled:text-white"
          }`}
        >
          <Trash2 className="w-4 h-4" />
          {t("moveToTrash")}
          {selectedCount > 0 && ` (${formatBytes(selectedBytes)})`}
        </button>
      </div>
    </div>
  );
});

DuplicateGroupList.displayName = "DuplicateGroupList";
