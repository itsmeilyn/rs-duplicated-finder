import React from "react";
import { FolderPlus, ShieldCheck, Trash2, X } from "lucide-react";
import type { TranslationKey } from "../i18n";

interface ExclusionsModalProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  dark: boolean;
  defaultExclusions: string[];
  customExclusions: string[];
  onAddCustomExclusion: () => void;
  onRemoveCustomExclusion: (path: string) => void;
  onClose: () => void;
}

export const ExclusionsModal: React.FC<ExclusionsModalProps> = ({
  t,
  dark,
  defaultExclusions,
  customExclusions,
  onAddCustomExclusion,
  onRemoveCustomExclusion,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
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
            <ShieldCheck className={`w-5 h-5 ${dark ? "text-emerald-500" : "text-emerald-500"}`} />
            <h3 className="font-semibold text-base">{t("systemProtection")}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-neutral-700/30 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
              {t("protectedSystemList")}
            </div>
            <ul className="space-y-1.5">
              {defaultExclusions.map((item) => (
                <li
                  key={item}
                  className={`text-xs px-3 py-2 rounded-lg border ${
                    dark
                      ? "bg-neutral-800/80 border-neutral-700/60 text-neutral-300"
                      : "bg-neutral-50 border-neutral-200 text-neutral-700"
                  }`}
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                {t("customExclusions")}
              </div>
              <button
                type="button"
                onClick={onAddCustomExclusion}
                className={`flex items-center gap-1 text-xs font-medium cursor-pointer ${
                  dark ? "text-emerald-400 hover:text-emerald-300" : "text-emerald-600 hover:text-emerald-500"
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {t("addExclusion")}
              </button>
            </div>
            {customExclusions.length === 0 ? (
              <p className="text-xs text-neutral-400 italic">—</p>
            ) : (
              <div className="space-y-1.5">
                {customExclusions.map((p) => (
                  <div
                    key={p}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs border ${
                      dark
                        ? "bg-neutral-800 border-neutral-700 text-neutral-200"
                        : "bg-neutral-50 border-neutral-200 text-neutral-800"
                    }`}
                  >
                    <span className="truncate">{p}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveCustomExclusion(p)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className={`px-5 py-3 border-t flex justify-end ${
            dark ? "border-neutral-800" : "border-neutral-200"
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer ${
              dark
                ? "bg-emerald-700 hover:bg-emerald-600"
                : "bg-emerald-500 hover:bg-emerald-400"
            }`}
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
};
