import type { Metadata } from "next";
import Link from "next/link";

import { BackupPanel } from "@/components/BackupPanel";
import { doctor, type Doctor } from "@/lib/compile";
import { engineDir, pythonPath } from "@/lib/engine";
import { projectRoot } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
  description: "Where the books live, what the compiler finds, and how to back up.",
};

export default async function SettingsPage() {
  let health: Doctor | null = null;
  let failure: string | null = null;
  try {
    health = await doctor();
  } catch (error) {
    failure = error instanceof Error ? error.message : "The compiler did not answer.";
  }

  return (
    <div className="page page-narrow">
      <header className="library-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Local by construction.</h1>
          <p className="lede">
            Books are JSON files on this machine. There is no account, no database, no telemetry, and no remote font.
          </p>
        </div>
      </header>

      <div className="settings-stack">
        <BackupPanel />

        <section className="panel">
          <h2>Paths</h2>
          <ul className="spec-list">
            <li>
              <span>Books folder</span>
              <span className="value mono">{projectRoot}</span>
            </li>
            <li>
              <span>Python</span>
              <span className="value mono">{pythonPath()}</span>
            </li>
            <li>
              <span>Compiler</span>
              <span className="value mono">{engineDir()}</span>
            </li>
          </ul>
          <p className="note">
            Set <code>BOOK_EDITOR_HOME</code> or <code>BOOK_ENGINE_PYTHON</code> before you start the app to move
            these.
          </p>
        </section>

        <section className="panel">
          <h2>Compiler</h2>
          {failure || !health ? (
            <p className="warn">{failure}</p>
          ) : (
            <ul className="spec-list">
              <li>
                <span>LibreOffice</span>
                <span className="value mono">{health.libreoffice ?? "Not found"}</span>
              </li>
              <li>
                <span>Python</span>
                <span className="value mono">{health.python}</span>
              </li>
              <li>
                <span>python-docx</span>
                <span className="value mono">{health.docx}</span>
              </li>
              <li>
                <span>PyMuPDF</span>
                <span className="value mono">{health.pymupdf}</span>
              </li>
              {Object.entries(health.fonts).map(([name, status]) => (
                <li key={name}>
                  <span>{name}</span>
                  <span className="value mono">{status}</span>
                </li>
              ))}
            </ul>
          )}
          {health && !health.libreoffice && (
            <p className="warn">PDF needs LibreOffice. DOCX still builds. Install it, then restart the app.</p>
          )}
        </section>

        <section className="panel">
          <h2>Run it yourself</h2>
          <ol className="steps">
            <li>
              <span className="mono">python3 -m venv .venv</span>
            </li>
            <li>
              <span className="mono">.venv/bin/pip install -e engine</span>
            </li>
            <li>
              <span className="mono">npm --prefix web install</span>
            </li>
            <li>
              <span className="mono">npm --prefix web run dev</span>
            </li>
          </ol>
          <p className="note">
            The app opens at <code>http://127.0.0.1:4311</code>. For PDF, install LibreOffice. For the fonts the design
            names, install them in the system font book.
          </p>
          <p className="note">
            Read the <Link href="/">library</Link> or <code>docs/spec.md</code> in the repository.
          </p>
        </section>
      </div>
    </div>
  );
}
