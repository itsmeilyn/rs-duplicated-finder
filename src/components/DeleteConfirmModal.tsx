import React, { useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { formatBytes } from "../format";
import type { TranslationKey } from "../i18n";

interface DeleteConfirmModalProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  dark: boolean;
  selectedCount: number;
  selectedBytes: number;
  zeroKeptGroupsCount: number;
  isDeleting: boolean;
  onConfirm: (permanent: boolean) => void;
  onClose: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  t,
  dark,
  selectedCount,
  selectedBytes,
  zeroKeptGroupsCount,
  isDeleting,
  onConfirm,
  onClose,
}) => {
  const [permanent, setPermanent] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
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
          <div className="flex items-center gap-2">
            <Trash2
              className={`w-5 h-5 ${
                permanent ? "text-rose-500" : dark ? "text-emerald-500" : "text-emerald-500"
              }`}
            />
            <h3 className="font-semibold text-base">{t("deleteModalTitle")}</h3>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-neutral-700/30 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className={`text-sm ${dark ? "text-neutral-300" : "text-neutral-600"}`}>
            {t("deleteModalDesc")}
          </p>

          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between ${
              dark
                ? "bg-neutral-800/80 border-neutral-700"
                : "bg-neutral-50 border-neutral-200"
            }`}
          >
            <div>
              <div className="text-xs text-neutral-400">{t("filesSelected")}</div>
              <div className="text-lg font-bold tabular-nums">{selectedCount}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-neutral-400">{t("reclaimableSpace")}</div>
              <div className="text-lg font-bold text-emerald-500 tabular-nums">
                {formatBytes(selectedBytes)}
              </div>
            </div>
          </div>

          {zeroKeptGroupsCount > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>{t("deleteModalZeroKeepWarn", { count: zeroKeptGroupsCount })}</span>
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              disabled={isDeleting}
              checked={permanent}
              onChange={(e) => setPermanent(e.target.checked)}
              className="mt-0.5 accent-rose-600"
            />
            <span className={permanent ? "text-rose-400 font-medium" : "text-neutral-400"}>
              {t("permanentCheckbox")}
            </span>
          </label>
        </div>

        <div
          className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${
            dark ? "border-neutral-800 bg-neutral-900/60" : "border-neutral-200 bg-neutral-50"
          }`}
        >
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
              dark
                ? "border-neutral-700 hover:bg-neutral-800 text-neutral-300"
                : "border-neutral-300 hover:bg-neutral-200 text-neutral-700"
            }`}
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => onConfirm(permanent)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 ${
              permanent
                ? "bg-rose-600 hover:bg-rose-500"
                : dark
                  ? "bg-emerald-700 hover:bg-emerald-600"
                  : "bg-emerald-500 hover:bg-emerald-400"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isDeleting
              ? t("deleting")
              : permanent
                ? t("confirmPermanentDelete")
                : t("confirmMoveToTrash")}
          </button>
        </div>
      </div>
    </div>
  );
};
