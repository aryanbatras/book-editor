import fs from "node:fs/promises";
import path from "node:path";
import Link from "next/link";

import { BuildPanel } from "@/components/BuildPanel";
import { DesignForm } from "@/components/DesignForm";
import { doctor, loadBook, type Doctor } from "@/lib/books";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export default async function BuildPage({ params }: Props) {
  const { slug } = await params;
  const { entry, data } = await loadBook(slug);
  const basename = data.book.config.output.basename;
  const out = path.join(entry.root, "out");

  const [pdf, docx, health] = await Promise.all([
    exists(path.join(out, `${basename}.pdf`)),
    exists(path.join(out, `${basename}.docx`)),
    doctor().then((value): { ok: true; value: Doctor } => ({ ok: true, value })).catch((error: unknown) => ({
      ok: false as const,
      message: error instanceof Error ? error.message : "The engine did not answer.",
    })),
  ]);

  const config = data.book.config;

  return (
    <div className="shell">
      <header className="page-head">
        <div>
          <p className="eyebrow">Build</p>
          <h1>{data.book.title}</h1>
          <p className="lede">The compiler lays out the interior. It never changes the text.</p>
        </div>
        <div className="actions">
          <Link className="button secondary small" href={`/books/${slug}`}>
            Back to the book
          </Link>
        </div>
      </header>

      <div className="build-grid">
        <section>
          <h2 className="eyebrow" style={{ marginBottom: "0.75rem" }}>Build the interior</h2>
          <BuildPanel slug={slug} existing={{ docx, pdf }} />
          <div style={{ marginTop: "1.75rem" }}>
            <DesignForm slug={slug} config={config} />
          </div>
        </section>

        <aside className="panel">
          <h2>This machine</h2>
          {health.ok ? (
            <>
              <ul className="doctor-list">
                <li>
                  <span>LibreOffice</span>
                  <span className="value">{health.value.libreoffice ?? "Not found"}</span>
                </li>
                <li>
                  <span>Python</span>
                  <span className="value">{health.value.python}</span>
                </li>
                {Object.entries(health.value.fonts).map(([name, status]) => (
                  <li key={name}>
                    <span>{name}</span>
                    <span className="value">{status === "unknown" ? "not checked" : status}</span>
                  </li>
                ))}
              </ul>
              {!health.value.libreoffice && (
                <p className="warn">
                  PDF builds need LibreOffice. Install it and restart the app; DOCX builds still work.
                </p>
              )}
            </>
          ) : (
            <p className="warn">{health.message}</p>
          )}
          <p className="note">Fonts must be installed on this machine. The build never downloads one.</p>
        </aside>
      </div>
    </div>
  );
}
