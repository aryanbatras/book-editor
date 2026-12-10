import Link from "next/link";

import { Editor } from "@/components/Editor";
import { TagEditor } from "@/components/TagEditor";
import { loadBook, readSource, type Section } from "@/lib/books";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ index?: string }>;
};

function sectionName(section: Section): string {
  if (section.label && section.title) return `${section.label} · ${section.title}`;
  return section.title || section.label || section.kind;
}

function kindName(kind: string): string {
  return kind === "front_matter" ? "front matter" : kind.replace("_", " ");
}

export default async function WorkspacePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  const { data } = await loadBook(slug);
  const sections = data.book.sections;
  const annotations = data.format === "annotations";

  const requested = query.index !== undefined ? Number.parseInt(query.index, 10) : Number.NaN;
  const fallback = sections.findIndex((section) => section.kind !== "front_matter");
  const index = Number.isInteger(requested) && requested >= 0 && requested < sections.length
    ? requested
    : fallback >= 0
      ? fallback
      : 0;

  const { source } = await readSource(slug, annotations ? null : index);
  const current = sections[index];

  return (
    <div className="shell">
      <header className="page-head">
        <div>
          <p className="eyebrow">{annotations ? "@@ annotations" : "Markdown blocks"}</p>
          <h1>{data.book.title}</h1>
          <p className="lede">
            {data.book.author || "No author set"} · {data.stats.chapters}{" "}
            {data.stats.chapters === 1 ? "chapter" : "chapters"} ·{" "}
            {data.stats.words.toLocaleString("en-GB")} words
          </p>
        </div>
        <div className="actions">
          <Link className="button secondary small" href="/">
            Library
          </Link>
          <Link className="button small" href={`/books/${slug}/build`}>
            Build
          </Link>
        </div>
      </header>

      <div className="workspace">
        <nav className="tree" aria-label="Book tree">
          <h2>Book tree</h2>
          <ul className="tree-list">
            {annotations && (
              <li className="tree-item">
                <Link href={`/books/${slug}`} aria-current="true">
                  <span className="kind">annotations</span>
                  Whole manuscript
                </Link>
              </li>
            )}
            {sections.map((section, position) => {
              const content = (
                <>
                  <span className="kind">{kindName(section.kind)}</span>
                  {sectionName(section)}
                </>
              );
              return (
                <li className="tree-item" key={`${section.source}-${position}`}>
                  {annotations ? (
                    <span>{content}</span>
                  ) : (
                    <Link
                      href={`/books/${slug}?index=${position}`}
                      aria-current={position === index ? "true" : undefined}
                    >
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div>
          <Editor
            key={`${slug}-${annotations ? "whole" : index}`}
            slug={slug}
            index={annotations ? null : index}
            initialText={source.text}
            whole={source.whole}
            path={source.path}
            format={data.format}
          />
        </div>

        <aside className="meta-panel" aria-label="Section details">
          <h2>Details</h2>
          <dl>
            <div>
              <dt>Section</dt>
              <dd>{current ? sectionName(current) : "—"}</dd>
            </div>
            <div>
              <dt>Kind</dt>
              <dd>{current ? kindName(current.kind) : "—"}</dd>
            </div>
            <div>
              <dt>File</dt>
              <dd className="mono">{source.path}</dd>
            </div>
            <div>
              <dt>Tags</dt>
              <dd>
                {annotations ? (
                  data.stats.tags.length ? (
                    <ul className="tag-list">
                      {data.stats.tags.map((tag) => (
                        <li key={tag}>{tag}</li>
                      ))}
                    </ul>
                  ) : (
                    "No tags yet."
                  )
                ) : current ? (
                  <TagEditor slug={slug} index={index} tags={current.tags} />
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt>Trim</dt>
              <dd>
                {data.book.config.trim.width} × {data.book.config.trim.height}
              </dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>
                {data.book.config.typography.body_font},{" "}
                {data.book.config.typography.body_size} pt, leading{" "}
                {data.book.config.typography.body_leading}
              </dd>
            </div>
          </dl>
          <p className="note">Saves are explicit. Cmd or Ctrl + S also saves.</p>
        </aside>
      </div>
    </div>
  );
}
