import type { Metadata } from "next";
import Link from "next/link";

import { ThemeToggle } from "@/components/ThemeToggle";
import { IconCloud, IconGrid, IconSettings } from "@/components/icons";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Book Editor", template: "%s · Book Editor" },
  description: "A local-first editor for books: write, structure, design, and build a print-ready PDF.",
};

const themeScript = `(() => {
  try {
    const stored = localStorage.getItem("book-editor:theme");
    document.documentElement.dataset.theme = stored === "dark" ? "dark" : "light";
  } catch {
    document.documentElement.dataset.theme = "light";
  }
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <header className="app-header">
          <div className="app-header-inner">
            <Link href="/" className="wordmark">
              <span className="wordmark-mark" aria-hidden />
              <span>Book Editor</span>
            </Link>
            <nav className="app-nav" aria-label="Main">
              <Link href="/">
                <IconGrid size={14} />
                <span>Library</span>
              </Link>
              <Link href="/guide">
                <IconCloud size={14} />
                <span>AI guide</span>
              </Link>
              <Link href="/settings">
                <IconSettings size={14} />
                <span>Settings</span>
              </Link>
            </nav>
            <ThemeToggle />
          </div>
        </header>
        <main className="app-main">{children}</main>
      </body>
    </html>
  );
}
