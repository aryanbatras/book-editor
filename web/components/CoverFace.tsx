"use client";

import { coverPalette, coverPreset, coverUrl } from "@/lib/cover";

export type CoverSource = {
  title: string;
  subtitle?: string;
  author?: string;
  seed?: string;
  preset?: string;
  file?: string;
  slug?: string;
  version?: string;
};

/** The book cover: a picture if the book has one, else type on a colour field. */
export function CoverFace({ source, className = "" }: { source: CoverSource; className?: string }) {
  const preset = coverPreset(source.preset);
  const uploaded =
    source.slug && source.file ? coverUrl(source.slug, source.file, source.version ?? source.file) : null;
  const src = uploaded ?? preset?.image ?? null;
  const palette = coverPalette(source.seed || `${source.title}${source.author ?? ""}`);

  return (
    <div
      className={`cover-face ${src ? "cover-face-image" : ""} ${className}`.trim()}
      style={{ background: src ? preset?.bg ?? "#20201f" : palette.bg, color: src ? "#fffaf3" : palette.ink }}
    >
      {src && <img className="cover-face-img" src={src} alt="" draggable={false} />}
      <div className="cover-face-type">
        <span className="cover-face-title">{source.title || "Untitled"}</span>
        {source.subtitle ? <span className="cover-face-subtitle">{source.subtitle}</span> : null}
        <span className="cover-face-author">{source.author || ""}</span>
      </div>
    </div>
  );
}
