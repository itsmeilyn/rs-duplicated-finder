import React from "react";
import { HardDrive, Languages, Moon, PanelLeftClose, PanelLeftOpen, Sun } from "lucide-react";
import appIcon from "../assets/app-icon.png";
import { formatBytes } from "../format";
import type { Language } from "../types";
import type { TranslationKey } from "../i18n";

interface TopStatusBarProps {
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  lang: Language;
  onToggleLang: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  selectedCount: number;
  selectedBytes: number;
  sessionReclaimedBytes: number;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

export const TopStatusBar: React.FC<TopStatusBarProps> = React.memo(({
  t,
  lang,
  onToggleLang,
  dark,
  onToggleTheme,
  selectedCount,
  selectedBytes,
  sessionReclaimedBytes,
  sidebarOpen,
  onToggleSidebar,
}) => {
  return (
    <header
      className={`h-14 shrink-0 px-3 sm:px-4 flex items-center justify-between gap-2 border-b ${
        dark
          ? "bg-neutral-900 border-neutral-800 text-neutral-100"
          : "bg-white border-neutral-200 text-neutral-900"
      }`}
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className={`p-1.5 rounded-lg border transition cursor-pointer shrink-0 ${
            dark
              ? "bg-neutral-800 border-neutral-700 hover:bg-neutral-700 text-neutral-300"
              : "bg-white border-neutral-200 hover:bg-neutral-100 text-neutral-700"
          }`}
          title={sidebarOpen ? t("hideSidebar") : t("showSidebar")}
          aria-label={sidebarOpen ? t("hideSidebar") : t("showSidebar")}
        >
          {sidebarOpen ? (
            <PanelLeftClose className="w-4 h-4" />
          ) : (
            <PanelLeftOpen className="w-4 h-4" />
          )}
        </button>
        <img
          src={appIcon}
          alt={t("appTitle")}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shadow-sm object-cover shrink-0"
        />
        <div className="min-w-0">
          <div className="font-semibold text-sm leading-tight tracking-tight truncate">
            {t("appTitle")}
          </div>
          <div
            className={`hidden md:block text-[11px] truncate ${
              dark ? "text-neutral-400" : "text-neutral-500"
            }`}
          >
            {t("appSubtitle")}
          </div>
        </div>
      </div>

      {/* Space Saved Indicator */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {sessionReclaimedBytes > 0 && (
          <div
            className={`hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
              dark
                ? "bg-emerald-950/70 border-emerald-700/60 text-emerald-300"
                : "bg-emerald-50 border-emerald-300 text-emerald-700"
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>
              {t("sessionReclaimed")}: <strong>{formatBytes(sessionReclaimedBytes)}</strong>
            </span>
          </div>
        )}

        <div
          className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-xs font-medium border transition ${
            selectedCount > 0
              ? dark
                ? "bg-emerald-950/70 border-emerald-700/70 text-emerald-300"
                : "bg-emerald-50 border-emerald-300 text-emerald-700"
              : dark
                ? "bg-neutral-800 border-neutral-700 text-neutral-400"
                : "bg-neutral-100 border-neutral-200 text-neutral-500"
          }`}
        >
          <span className="hidden sm:inline">{t("reclaimableSpace")}:</span>
          <strong className="text-xs sm:text-sm font-bold tabular-nums">
            {formatBytes(selectedBytes)}
          </strong>
          <span className="opacity-75 hidden sm:inline">
            ({selectedCount} {t("filesSelected")})
          </span>
          <span className="opacity-75 sm:hidden">({selectedCount})</span>
        </div>

        <button
          type="button"
          onClick={onToggleLang}
          className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            dark
              ? "bg-neutral-800 border-neutral-700 hover:bg-neutral-700 text-neutral-200"
              : "bg-white border-neutral-200 hover:bg-neutral-100 text-neutral-700"
          }`}
          title="Switch Language (TH / EN)"
        >
          <Languages className="w-3.5 h-3.5" />
          <span className="hidden xs:inline sm:inline">{lang === "th" ? "TH" : "EN"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className={`p-1.5 rounded-lg border transition cursor-pointer ${
            dark
              ? "bg-neutral-800 border-neutral-700 hover:bg-neutral-700 text-emerald-400"
              : "bg-white border-neutral-200 hover:bg-emerald-50 text-emerald-600"
          }`}
          title="Toggle Dark / Light theme"
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
});

TopStatusBar.displayName = "TopStatusBar";
