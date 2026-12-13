import fs from "node:fs/promises";
import path from "node:path";

import { repoRoot } from "./engine";

export type GuideSection = {
  id: string;
  title: string;
  body: string;
};

export type Guide = {
  intro: string;
  sections: GuideSection[];
  prompt: string;
  full: string;
};

function anchor(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The first fenced block with `text` as its language, from one section. */
function promptOf(sections: GuideSection[]): string {
  const section = sections.find((item) => /prompt/i.test(item.title));
  if (!section) return "";
  const match = section.body.match(/```text\n([\s\S]*?)\n```/);
  return match ? match[1].trim() + "\n" : "";
}

export async function readGuide(): Promise<Guide> {
  const file = path.join(repoRoot(), "docs", "ai-guide.md");
  const full = await fs.readFile(file, "utf8");
  const parts = full.split(/^## /m);
  const intro = parts[0].replace(/^# .*\n/, "").trim();
  const sections: GuideSection[] = [];
  for (const part of parts.slice(1)) {
    const newline = part.indexOf("\n");
    const title = part.slice(0, newline).trim();
    sections.push({
      id: anchor(title),
      title,
      body: part.slice(newline + 1).trim(),
    });
  }
  return { intro, sections, prompt: promptOf(sections), full };
}
