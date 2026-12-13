import fs from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BuildPanel } from "@/components/BuildPanel";
import { DesignForm } from "@/components/DesignForm";
import { IconArrowLeft, IconDownload } from "@/components/icons";
import { doctor, type Doctor } from "@/lib/compile";
import { bookWords, sectionWords } from "@/lib/model";
import { findEntry, loadBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const book = await loadBook(slug);
    return { title: `Build · ${book.title}` };
  } catch {
    return { title: "Build" };
  }
}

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
  let book;
  let root: string;
  try {
    book = await loadBook(slug);
    root = (await findEntry(slug)).root;
  } catch {
    notFound();
  }

  const base = book.design.basename || "book";
  const out = path.join(root, "out");
  const [pdf, docx, health] = await Promise.all([
    exists(path.join(out, `${base}.pdf`)),
    exists(path.join(out, `${base}.docx`)),
    doctor().then(
      (value): { ok: true; value: Doctor } => ({ ok: true, value }),
      (error: unknown): { ok: false; message: string } => ({
        ok: false,
        message: error instanceof Error ? error.message : "The compiler did not answer.",
      }),
    ),
  ]);

  const words = bookWords(book);

  return (
    <div className="page">
      <header className="build-head">
        <div>
          <Link href={`/books/${slug}`} className="rail-back">
            <IconArrowLeft size={15} /> Back to the book
          </Link>
          <p className="eyebrow">Design &amp; build</p>
          <h1>{book.title}</h1>
          <p className="lede">
            {book.sections.length} parts · {words.toLocaleString("en-GB")} words · {book.design.trim.width} ×{" "}
            {book.design.trim.height}
          </p>
        </div>
        <div className="build-head-actions">
          <a className="btn btn-quiet" href={`/api/books/${slug}/export?kind=book&format=md`}>
            <IconDownload size={15} /> Markdown
          </a>
          <a className="btn btn-quiet" href={`/api/books/${slug}/export?kind=book&format=engine`}>
            <IconDownload size={15} /> Engine
          </a>
          <a className="btn btn-quiet" href={`/api/books/${slug}/export?kind=book&format=annotations`}>
            <IconDownload size={15} /> @@
          </a>
          <a className="btn btn-quiet" href={`/api/books/${slug}/export?kind=book&format=txt`}>
            <IconDownload size={15} /> Text
          </a>
          <a className="btn btn-quiet" href={`/api/books/${slug}/export?kind=book&format=json`}>
            <IconDownload size={15} /> JSON
          </a>
          <a className="btn btn-quiet" href={`/api/books/${slug}/export?kind=book&format=epub`}>
            <IconDownload size={15} /> EPUB
          </a>
        </div>
      </header>

      <div className="build-grid">
        <div className="build-column">
          <BuildPanel slug={slug} existing={{ docx, pdf }} />
          <DesignForm slug={slug} design={book.design} />

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Manuscript</h2>
                <p className="hint">The parts in order, with their word count. Edit them in the studio.</p>
              </div>
            </div>
            <ul className="manuscript-list">
              {book.sections.map((section) => (
                <li key={section.id}>
                  <span className="manuscript-kind">{section.label || section.kind}</span>
                  <span className="manuscript-title">{section.title || "Untitled"}</span>
                  <span className="manuscript-words">{sectionWords(section).toLocaleString("en-GB")}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="build-aside">
          <section className="panel">
            <h2>This machine</h2>
            {health.ok ? (
              <>
                <ul className="spec-list">
                  <li>
                    <span>LibreOffice</span>
                    <span className="value mono">{health.value.libreoffice ?? "Not found"}</span>
                  </li>
                  <li>
                    <span>Python</span>
                    <span className="value mono">{health.value.python}</span>
                  </li>
                  <li>
                    <span>python-docx</span>
                    <span className="value mono">{health.value.docx}</span>
                  </li>
                  <li>
                    <span>PyMuPDF</span>
                    <span className="value mono">{health.value.pymupdf}</span>
                  </li>
                  {Object.entries(health.value.fonts).map(([name, status]) => (
                    <li key={name}>
                      <span>{name}</span>
                      <span className="value mono">{status}</span>
                    </li>
                  ))}
                </ul>
                {!health.value.libreoffice && (
                  <p className="warn">PDF needs LibreOffice. DOCX still builds. Install it, then restart the app.</p>
                )}
              </>
            ) : (
              <p className="warn">{health.message}</p>
            )}
            <p className="note">Fonts must be installed on this machine. The build never downloads one.</p>
          </section>

          <section className="panel">
            <h2>How a book is stored</h2>
            <p className="hint">
              {base}.json is the book. <code>book.yaml</code> and <code>manuscript/</code> are written from it at build
              time, so the compiler stays simple.
            </p>
            <p className="note mono">{root}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
