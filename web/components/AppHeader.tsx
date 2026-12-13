"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { IconCloud, IconDownload, IconGrid, IconSettings } from "./icons";
import { ThemeToggle } from "./ThemeToggle";

/** The site header. A book keeps its own bar, so the header steps out of the way. */
export function AppHeader() {
  const pathname = usePathname() ?? "";
  const studio = pathname.startsWith("/books/");

  useEffect(() => {
    document.documentElement.dataset.studio = studio ? "true" : "false";
  }, [studio]);

  if (studio) return null;

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link href="/" className="wordmark">
          Book Editor
        </Link>
        <nav className="app-nav" aria-label="Main">
          <Link href="/">
            <IconGrid size={14} />
            <span>Library</span>
          </Link>
          <Link href="/?import=1">
            <IconDownload size={14} />
            <span>Import</span>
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
  );
}
