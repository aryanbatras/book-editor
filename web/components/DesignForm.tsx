"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Design } from "@/lib/model";

const PRESETS: Record<string, { width: string; height: string; name: string }> = {
  "5x8": { width: "5in", height: "8in", name: "5 × 8 in · pocket" },
  "5.5x8.5": { width: "5.5in", height: "8.5in", name: "5.5 × 8.5 in · digest" },
  "6x9": { width: "6in", height: "9in", name: "6 × 9 in · trade" },
  a5: { width: "148mm", height: "210mm", name: "A5" },
  a4: { width: "210mm", height: "297mm", name: "A4" },
};

function presetOf(design: Design): string {
  const found = Object.entries(PRESETS).find(
    ([, preset]) => preset.width === design.trim.width && preset.height === design.trim.height,
  );
  return found ? found[0] : "custom";
}

export function DesignForm({ slug, design }: { slug: string; design: Design }) {
  const router = useRouter();
  const [preset, setPreset] = useState(presetOf(design));
  const [form, setForm] = useState({
    width: design.trim.width,
    height: design.trim.height,
    bodyFont: design.typography.body_font,
    displayFont: design.typography.display_font,
    bodySize: String(design.typography.body_size),
    leading: String(design.typography.body_leading),
    poemSize: String(design.typography.poem_size),
    opening: design.typography.chapter_opening,
    basename: design.basename,
    dedication: design.front_matter.dedication,
    copyright: design.front_matter.copyright,
    copyrightText: design.front_matter.copyright_text,
    contents: design.front_matter.contents,
    titlePage: design.front_matter.title_page,
    top: design.margins.top,
    bottom: design.margins.bottom,
    inside: design.margins.inside,
    outside: design.margins.outside,
    gutter: design.margins.gutter,
  });
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]): void {
    setForm((current) => ({ ...current, [key]: value }));
    setStatus(null);
  }

  function choosePreset(key: string): void {
    setPreset(key);
    const chosen = PRESETS[key];
    if (chosen) {
      setForm((current) => ({ ...current, width: chosen.width, height: chosen.height }));
    }
  }

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setStatus(null);
    const changes: Partial<Design> = {
      trim: { width: form.width, height: form.height },
      margins: {
        top: form.top,
        bottom: form.bottom,
        inside: form.inside,
        outside: form.outside,
        gutter: form.gutter,
      },
      typography: {
        body_font: form.bodyFont,
        display_font: form.displayFont,
        body_size: Number(form.bodySize) || 9,
        body_leading: Number(form.leading) || 0.975,
        poem_size: Number(form.poemSize) || 9.2,
        chapter_opening: form.opening === "ornament" ? "ornament" : "plain",
        first_line_indent: design.typography.first_line_indent,
      },
      front_matter: {
        title_page: form.titlePage,
        copyright: form.copyright,
        copyright_text: form.copyrightText,
        dedication: form.dedication,
        contents: form.contents,
      },
      basename: form.basename,
    };
    try {
      const response = await fetch(`/api/books/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design: changes }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The design was not saved.");
      setStatus({ text: "Design saved. Build again to see it.", error: false });
      router.refresh();
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "The design was not saved.", error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="panel" onSubmit={save}>
      <div className="panel-head">
        <div>
          <h2>Print design</h2>
          <p className="hint">Every value writes to book.yaml before the build. Nothing is hidden in the app.</p>
        </div>
      </div>

      <label className="field">
        <span>Page size</span>
        <select value={preset} onChange={(event) => choosePreset(event.target.value)}>
          {Object.entries(PRESETS).map(([key, value]) => (
            <option key={key} value={key}>
              {value.name}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
      </label>

      <div className="field-row">
        <label className="field">
          <span>Trim width</span>
          <input type="text" value={form.width} onChange={(event) => set("width", event.target.value)} required />
        </label>
        <label className="field">
          <span>Trim height</span>
          <input type="text" value={form.height} onChange={(event) => set("height", event.target.value)} required />
        </label>
      </div>

      <div className="field-row">
        <label className="field">
          <span>Body font</span>
          <input type="text" value={form.bodyFont} onChange={(event) => set("bodyFont", event.target.value)} required />
        </label>
        <label className="field">
          <span>Display font</span>
          <input
            type="text"
            value={form.displayFont}
            onChange={(event) => set("displayFont", event.target.value)}
            required
          />
        </label>
      </div>

      <div className="field-row three">
        <label className="field">
          <span>Body size (pt)</span>
          <input type="text" inputMode="decimal" value={form.bodySize} onChange={(event) => set("bodySize", event.target.value)} />
        </label>
        <label className="field">
          <span>Leading</span>
          <input type="text" inputMode="decimal" value={form.leading} onChange={(event) => set("leading", event.target.value)} />
        </label>
        <label className="field">
          <span>Poem size (pt)</span>
          <input type="text" inputMode="decimal" value={form.poemSize} onChange={(event) => set("poemSize", event.target.value)} />
        </label>
      </div>

      <div className="field-row">
        <label className="field">
          <span>Chapter opening</span>
          <select value={form.opening} onChange={(event) => set("opening", event.target.value as "plain" | "ornament")}>
            <option value="plain">Plain</option>
            <option value="ornament">Ornament</option>
          </select>
        </label>
        <label className="field">
          <span>Output name</span>
          <input type="text" value={form.basename} onChange={(event) => set("basename", event.target.value)} required />
        </label>
      </div>

      <details className="fold">
        <summary>Margins</summary>
        <div className="field-row three">
          <label className="field">
            <span>Top</span>
            <input type="text" value={form.top} onChange={(event) => set("top", event.target.value)} />
          </label>
          <label className="field">
            <span>Bottom</span>
            <input type="text" value={form.bottom} onChange={(event) => set("bottom", event.target.value)} />
          </label>
          <label className="field">
            <span>Gutter</span>
            <input type="text" value={form.gutter} onChange={(event) => set("gutter", event.target.value)} />
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span>Inside</span>
            <input type="text" value={form.inside} onChange={(event) => set("inside", event.target.value)} />
          </label>
          <label className="field">
            <span>Outside</span>
            <input type="text" value={form.outside} onChange={(event) => set("outside", event.target.value)} />
          </label>
        </div>
      </details>

      <details className="fold">
        <summary>Front matter</summary>
        <div className="check-row">
          <label className="check">
            <input type="checkbox" checked={form.titlePage} onChange={(event) => set("titlePage", event.target.checked)} />
            Title page
          </label>
          <label className="check">
            <input type="checkbox" checked={form.copyright} onChange={(event) => set("copyright", event.target.checked)} />
            Copyright page
          </label>
          <label className="check">
            <input type="checkbox" checked={form.contents} onChange={(event) => set("contents", event.target.checked)} />
            Contents
          </label>
        </div>
        <label className="field">
          <span>Copyright text</span>
          <textarea
            rows={3}
            value={form.copyrightText}
            onChange={(event) => set("copyrightText", event.target.value)}
            placeholder="Leave empty for a default line"
          />
        </label>
        <label className="field">
          <span>Dedication</span>
          <input type="text" value={form.dedication} onChange={(event) => set("dedication", event.target.value)} />
        </label>
      </details>

      <div className="panel-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save design"}
        </button>
        <p className={`status ${status?.error ? "status-error" : status ? "status-ok" : ""}`} role="status">
          {status?.text}
        </p>
      </div>
    </form>
  );
}
