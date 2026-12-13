"use client";

import { useRef, useState } from "react";

import { IconCloud, IconDownload } from "./icons";

export function BackupPanel() {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, setPending] = useState(false);

  async function restore(file: File): Promise<void> {
    setPending(true);
    setStatus(null);
    try {
      const text = await file.text();
      const response = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The backup was not restored.");
      setStatus({ text: `Restored ${payload.restored?.length ?? 0} book(s).`, error: false });
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "The backup was not restored.", error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Backup and sync</h2>
          <p className="hint">
            One file with every book and every word. Keep it in iCloud, Dropbox, or Google Drive to sync across
            machines.
          </p>
        </div>
        <IconCloud size={22} />
      </div>
      <div className="build-actions">
        <a className="btn btn-primary" href="/api/backup">
          <IconDownload size={15} /> Download backup
        </a>
        <button type="button" className="btn btn-quiet" onClick={() => input.current?.click()} disabled={pending}>
          {pending ? "Restoring…" : "Restore a backup"}
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void restore(file);
            event.target.value = "";
          }}
        />
      </div>
      {status && (
        <p className={`status ${status.error ? "status-error" : "status-ok"}`} role="status">
          {status.text}
        </p>
      )}
      <p className="note">
        A backup is plain JSON. It holds no account, and no service can read it until you upload it yourself.
      </p>
    </section>
  );
}
