import React, { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { File, FileAudio, FileText, Film, Image as ImageIcon } from "lucide-react";
import type { MediaKind } from "../types";

// In-memory cache so scrolling doesn't re-invoke Rust thumbnail extraction
const thumbCache = new Map<string, string | null>();

interface FileThumbnailProps {
  path: string;
  mediaKind: MediaKind;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}

export const FileThumbnail: React.FC<FileThumbnailProps> = ({
  path,
  mediaKind,
  size = "md",
  onClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(path) ?? null);
  const [failed, setFailed] = useState<boolean>(() => thumbCache.get(path) === null);
  const [visible, setVisible] = useState(false);

  const pxSize = size === "lg" ? 256 : size === "md" ? 128 : 96;
  const dimClass =
    size === "lg"
      ? "w-20 h-20 rounded-xl"
      : size === "md"
        ? "w-12 h-12 rounded-lg"
        : "w-9 h-9 rounded-md";

  useEffect(() => {
    const cached = thumbCache.get(path);
    if (cached !== undefined) {
      setSrc(cached);
      setFailed(cached === null);
      return;
    }
    setSrc(null);
    setFailed(false);

    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [path]);

  useEffect(() => {
    if (!visible || thumbCache.has(path)) return;
    let active = true;

    invoke<string>("get_thumbnail", { path, size: pxSize })
      .then((cachedPngPath) => {
        const assetUrl = convertFileSrc(cachedPngPath);
        thumbCache.set(path, assetUrl);
        if (active) setSrc(assetUrl);
      })
      .catch(() => {
        thumbCache.set(path, null);
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [visible, path, pxSize]);

  const FallbackIcon =
    mediaKind === "image"
      ? ImageIcon
      : mediaKind === "video"
        ? Film
        : mediaKind === "audio"
          ? FileAudio
          : mediaKind === "document"
            ? FileText
            : File;

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={`${dimClass} relative shrink-0 overflow-hidden border border-neutral-300/70 dark:border-neutral-700/70 bg-neutral-200/60 dark:bg-neutral-800/80 flex items-center justify-center ${
        onClick ? "cursor-pointer hover:ring-2 hover:ring-emerald-500/70 transition" : ""
      }`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => {
            thumbCache.set(path, null);
            setFailed(true);
          }}
          className="w-full h-full object-cover"
        />
      ) : (
        <FallbackIcon className="w-5 h-5 text-slate-400" />
      )}
      {mediaKind === "video" && src && !failed && (
        <span className="absolute bottom-0.5 right-0.5 bg-black/70 text-white text-[9px] font-semibold px-1 rounded">
          VID
        </span>
      )}
    </div>
  );
};
