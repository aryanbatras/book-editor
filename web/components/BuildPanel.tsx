"use client";

import { useState } from "react";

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

  async function build(format: "docx" | "pdf" | "both") {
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
    <>
      <div className="build-actions">
        <button className="button" type="button" onClick={() => void build("both")} disabled={pending !== null}>
          {pending === "both" ? "Building…" : "Build DOCX and PDF"}
        </button>
        <button className="button secondary" type="button" onClick={() => void build("docx")} disabled={pending !== null}>
          {pending === "docx" ? "Building…" : "DOCX only"}
        </button>
      </div>
      <p className="status" role="status">
        {error ? <span className="error">{error}</span> : pending ? "Typesetting the interior and converting the PDF…" : timing ?? "Outputs land in the book's out/ folder."}
      </p>

      {(result || hasDocx || hasPdf) && (
        <div className="result" aria-live="polite">
          <h3>Built</h3>
          {result?.pages ? <p className="section-count">{result.pages} pages</p> : null}
          {result?.warnings.map((warning) => (
            <p className="warn" key={warning}>
              {warning}
            </p>
          ))}
          <div className="downloads">
            {hasDocx && (
              <a className="button secondary small" href={`/api/books/${slug}/download?format=docx`}>
                Download DOCX
              </a>
            )}
            {hasPdf && (
              <a className="button small" href={`/api/books/${slug}/download?format=pdf`}>
                Download PDF
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
