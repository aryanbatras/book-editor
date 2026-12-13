import type { Metadata } from "next";
import Link from "next/link";

import { IconCloud, IconFile, IconGrid, IconSettings } from "@/components/icons";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Book Editor", template: "%s · Book Editor" },
  description: "A local-first editor for books: write, structure, design, and build a print-ready PDF.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="app-header">
          <div className="app-header-inner">
            <Link href="/" className="wordmark">
              <span className="wordmark-mark" aria-hidden>
                B
              </span>
              <span className="wordmark-text">Book Editor</span>
            </Link>
            <nav className="app-nav" aria-label="Main">
              <Link href="/">
                <IconGrid size={15} />
                <span>Library</span>
              </Link>
              <Link href="/guide">
                <IconFile size={15} />
                <span>AI guide</span>
              </Link>
              <Link href="/settings">
                <IconSettings size={15} />
                <span>Settings</span>
              </Link>
            </nav>
            <span className="app-badge" title="Books are stored on this machine">
              <IconCloud size={14} />
              Local first
            </span>
          </div>
        </header>
        <main className="app-main">{children}</main>
      </body>
    </html>
  );
}
