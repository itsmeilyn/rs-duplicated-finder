import React from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Hash,
  X,
} from "lucide-react";
import { formatBytes, formatDateTime } from "../format";
import { FileThumbnail } from "./FileThumbnail";
import type { DuplicateGroup, FileEntry, Language } from "../types";
import type { TranslationKey } from "../i18n";

interface PreviewDrawerProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  lang: Language;
  dark: boolean;
  file: FileEntry;
  group: DuplicateGroup;
  onKeepOnlyThis: (group: DuplicateGroup, keepPath: string) => void;
  onReveal: (path: string) => void;
  onOpenFile: (path: string) => void;
  onClose: () => void;
}

export const PreviewDrawer: React.FC<PreviewDrawerProps> = ({
  t,
  lang,
  dark,
  file,
  group,
  onKeepOnlyThis,
  onReveal,
  onOpenFile,
  onClose,
}) => {
  const assetUrl = convertFileSrc(file.path);

  return (
    <div
      className={`fixed inset-y-0 right-0 z-40 w-full max-w-md flex flex-col border-l shadow-2xl transition-transform ${
        dark
          ? "bg-neutral-900 border-neutral-800 text-neutral-100"
          : "bg-white border-neutral-200 text-neutral-900"
      }`}
    >
      <div
        className={`px-5 py-4 border-b flex items-center justify-between ${
          dark ? "border-neutral-800" : "border-neutral-200"
        }`}
      >
        <h3 className="font-semibold text-sm truncate pr-3">{t("previewTitle")}</h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-neutral-700/30 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Media Preview Stage */}
        <div
          className={`rounded-xl border overflow-hidden flex items-center justify-center min-h-56 max-h-80 ${
            dark ? "bg-neutral-950 border-neutral-800" : "bg-neutral-100 border-neutral-200"
          }`}
        >
          {file.mediaKind === "image" ? (
            <img
              src={assetUrl}
              alt={file.fileName}
              className="max-h-80 w-auto object-contain"
            />
          ) : file.mediaKind === "video" ? (
            <video
              key={file.path}
              src={assetUrl}
              controls
              preload="metadata"
              className="max-h-80 w-full bg-black"
            />
          ) : file.mediaKind === "audio" ? (
            <div className="w-full p-6 flex flex-col items-center gap-4">
              <FileThumbnail path={file.path} mediaKind={file.mediaKind} size="lg" />
              <audio key={file.path} src={assetUrl} controls className="w-full" />
            </div>
          ) : (
            <div className="p-6 flex flex-col items-center gap-3 text-center">
              <FileThumbnail path={file.path} mediaKind={file.mediaKind} size="lg" />
              <p className="text-xs text-neutral-400">{t("noPreviewAvailable")}</p>
            </div>
          )}
        </div>

        {/* File Name & Quick Keep Action */}
        <div>
          <div className="font-semibold text-base break-all">{file.fileName}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onKeepOnlyThis(group, file.path)}
              className={`flex-1 py-2 px-3 rounded-lg text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                dark
                  ? "bg-emerald-700 hover:bg-emerald-600"
                  : "bg-emerald-500 hover:bg-emerald-400"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t("keepThisSelectOthers")}
            </button>
            <button
              type="button"
              onClick={() => onReveal(file.path)}
              className={`py-2 px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                dark
                  ? "bg-neutral-800 border-neutral-700 hover:bg-neutral-700"
                  : "bg-neutral-100 border-neutral-200 hover:bg-neutral-200"
              }`}
              title={t("revealInExplorer")}
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenFile(file.path)}
              className={`py-2 px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                dark
                  ? "bg-neutral-800 border-neutral-700 hover:bg-neutral-700"
                  : "bg-neutral-100 border-neutral-200 hover:bg-neutral-200"
              }`}
              title={t("openFile")}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Metadata Table */}
        <div
          className={`rounded-xl border divide-y text-xs ${
            dark
              ? "bg-neutral-800/50 border-neutral-800 divide-neutral-800"
              : "bg-neutral-50 border-neutral-200 divide-neutral-200"
          }`}
        >
          <div className="p-3">
            <div className="text-[11px] text-neutral-400 mb-0.5">{t("fullPath")}</div>
            <div className="font-mono break-all text-[11px]">{file.path}</div>
          </div>
          <div className="p-3 grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] text-neutral-400 mb-0.5">{t("fileSize")}</div>
              <div className="font-semibold">
                {formatBytes(file.size)}{" "}
                <span className="text-[10px] text-neutral-400 font-normal">
                  ({file.size.toLocaleString()} B)
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-400 mb-0.5">{t("copies")}</div>
              <div className="font-semibold">{group.files.length}</div>
            </div>
          </div>
          <div className="p-3 grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] text-neutral-400 mb-0.5">{t("createdAt")}</div>
              <div>{formatDateTime(file.createdMs, lang)}</div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-400 mb-0.5">{t("modifiedAt")}</div>
              <div>{formatDateTime(file.modifiedMs, lang)}</div>
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] text-neutral-400 mb-0.5 flex items-center gap-1">
              <Hash className="w-3 h-3" />
              {t("exactHash")}
            </div>
            <div
              className={`font-mono text-[11px] break-all ${
                dark ? "text-emerald-400" : "text-emerald-600"
              }`}
            >
              {group.hash}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
