"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Config = {
  trim: { width: string; height: string };
  typography: {
    body_font: string;
    display_font: string;
    body_size: number;
    body_leading: number;
    chapter_opening: string;
  };
  front_matter: { dedication?: string };
  output: { basename: string };
};

export function DesignForm({ slug, config }: { slug: string; config: Config }) {
  const router = useRouter();
  const [form, setForm] = useState({
    width: config.trim.width,
    height: config.trim.height,
    bodyFont: config.typography.body_font,
    displayFont: config.typography.display_font,
    bodySize: String(config.typography.body_size),
    bodyLeading: String(config.typography.body_leading),
    chapterOpening: config.typography.chapter_opening,
    basename: config.output.basename,
    dedication: String(config.front_matter.dedication ?? ""),
  });
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setStatus(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setStatus(null);
    const changes = {
      trim: { width: form.width, height: form.height },
      typography: {
        body_font: form.bodyFont,
        display_font: form.displayFont,
        body_size: Number(form.bodySize),
        body_leading: Number(form.bodyLeading),
        chapter_opening: form.chapterOpening,
      },
      front_matter: { dedication: form.dedication },
      output: { basename: form.basename },
    };
    try {
      const response = await fetch(`/api/books/${slug}/config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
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
      <h2>Print design</h2>
      <p className="hint">Every value is written to book.yaml. Nothing is hidden in the app.</p>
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
      <div className="field-row">
        <label className="field">
          <span>Body size (pt)</span>
          <input
            type="text"
            inputMode="decimal"
            value={form.bodySize}
            onChange={(event) => set("bodySize", event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Leading</span>
          <input
            type="text"
            inputMode="decimal"
            value={form.bodyLeading}
            onChange={(event) => set("bodyLeading", event.target.value)}
            required
          />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>Chapter opening</span>
          <select value={form.chapterOpening} onChange={(event) => set("chapterOpening", event.target.value)}>
            <option value="plain">Plain</option>
            <option value="ornament">Ornament</option>
          </select>
        </label>
        <label className="field">
          <span>Output basename</span>
          <input type="text" value={form.basename} onChange={(event) => set("basename", event.target.value)} required />
        </label>
      </div>
      <label className="field">
        <span>Dedication</span>
        <input type="text" value={form.dedication} onChange={(event) => set("dedication", event.target.value)} />
      </label>
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save design"}
      </button>
      <p className={`status ${status?.error ? "error" : status ? "ok" : ""}`} role="status">
        {status?.text}
      </p>
    </form>
  );
}
