import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Book Editor", template: "%s · Book Editor" },
  description: "A local compiler for typeset books.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="shell">
            <Link className="wordmark" href="/">
              Book Editor<span>.</span>
            </Link>
            <nav className="site-nav" aria-label="Main">
              <Link href="/">Library</Link>
              <Link href="/settings">Settings</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="shell">
            <span>Files stay on this machine. No account, no cloud.</span>
            <span>Version 0.1</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
