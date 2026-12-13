"use client";

import { useState } from "react";

import { IconDownload } from "./icons";

type BuildResult = {
  docx: string;
  pdf: string | null;
  pages: number | null;
  warnings: string[];
};

export function BuildPanel({ slug, existing }: { slug: string; existing: { docx: boolean; pdf: boolean } }) {
  const [result, setResult] = useState<BuildResult | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timing, setTiming] = useState<string | null>(null);

  async function build(format: "docx" | "pdf" | "both"): Promise<void> {
    setPending(format);
    setError(null);
    setTiming(null);
    const started = performance.now();
    try {
      const response = await fetch(`/api/books/${slug}/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The build failed.");
      setResult(payload as BuildResult);
      setTiming(`${((performance.now() - started) / 1000).toFixed(1)} s`);
    } catch (buildError) {
      setError(buildError instanceof Error ? buildError.message : "The build failed.");
    } finally {
      setPending(null);
    }
  }

  const hasDocx = Boolean(result?.docx ?? existing.docx);
  const hasPdf = Boolean(result?.pdf ?? existing.pdf);

  return (
    <section className="panel build-panel">
      <div className="panel-head">
        <div>
          <h2>Interior files</h2>
          <p className="hint">The compiler lays out the pages. It never rewrites your text.</p>
        </div>
      </div>

      <div className="build-actions">
        <button className="btn btn-primary" type="button" onClick={() => void build("both")} disabled={pending !== null}>
          {pending === "both" ? "Building…" : "Build DOCX and PDF"}
        </button>
        <button className="btn btn-quiet" type="button" onClick={() => void build("docx")} disabled={pending !== null}>
          {pending === "docx" ? "Building…" : "DOCX only"}
        </button>
        <button className="btn btn-quiet" type="button" onClick={() => void build("pdf")} disabled={pending !== null}>
          {pending === "pdf" ? "Building…" : "PDF only"}
        </button>
      </div>

      <p className="status" role="status">
        {error ? (
          <span className="status-error">{error}</span>
        ) : pending ? (
          "Typesetting the interior and converting the PDF…"
        ) : (
          timing ?? "Files land in the book's out/ folder."
        )}
      </p>

      {(result || hasDocx || hasPdf) && (
        <div className="build-result" aria-live="polite">
          <div className="build-result-head">
            <h3>{result?.pages ? `${result.pages} pages` : "Built files"}</h3>
            {result && !result.pdf && <span className="pill">DOCX only</span>}
          </div>
          {result?.warnings.map((warning) => (
            <p className="warn" key={warning}>
              {warning}
            </p>
          ))}
          <div className="downloads">
            {hasDocx && (
              <a className="btn btn-quiet btn-sm" href={`/api/books/${slug}/download?format=docx`}>
                <IconDownload size={15} /> DOCX
              </a>
            )}
            {hasPdf && (
              <a className="btn btn-primary btn-sm" href={`/api/books/${slug}/download?format=pdf`}>
                <IconDownload size={15} /> PDF
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
