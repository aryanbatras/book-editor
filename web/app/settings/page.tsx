import Link from "next/link";

import { doctor } from "@/lib/books";
import { engineDir, pythonPath } from "@/lib/engine";
import { projectRoot } from "@/lib/registry";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  let health: Awaited<ReturnType<typeof doctor>> | null = null;
  let failure: string | null = null;
  try {
    health = await doctor();
  } catch (error) {
    failure = error instanceof Error ? error.message : "The engine did not answer.";
  }

  return (
    <div className="shell">
      <header className="page-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Local by construction.</h1>
          <p className="lede">
            The app reads and writes files on this machine. There is no database, account, telemetry, or remote
            font.
          </p>
        </div>
      </header>

      <section className="settings-block">
        <h2>Paths</h2>
        <ul className="spec-list">
          <li>
            <span>Project root</span>
            <span className="value mono">{projectRoot}</span>
          </li>
          <li>
            <span>Python</span>
            <span className="value mono">{pythonPath()}</span>
          </li>
          <li>
            <span>Engine</span>
            <span className="value mono">{engineDir()}</span>
          </li>
        </ul>
        <p className="note">
          Set <code>BOOK_EDITOR_HOME</code> or <code>BOOK_ENGINE_PYTHON</code> before starting the app to move
          these.
        </p>
      </section>

      <section className="settings-block">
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
          <p className="warn">
            PDF needs LibreOffice. DOCX still builds. Install LibreOffice, then restart the dev server.
          </p>
        )}
      </section>

      <section className="settings-block">
        <h2>First run</h2>
        <p>From the repository root:</p>
        <ol className="spec-list" style={{ marginTop: "0.75rem" }}>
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
          The app opens at <code>http://127.0.0.1:4311</code>. For PDF, install LibreOffice. For the fonts the
          config names, install them in the system font book.
        </p>
        <p className="note">
          Read the <Link href="/">library</Link> or the <code>docs/spec.md</code> file in the repository.
        </p>
      </section>
    </div>
  );
}
