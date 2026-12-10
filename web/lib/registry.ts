import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type ProjectEntry = {
  slug: string;
  root: string;
  added: string;
};

const home = process.env.BOOK_EDITOR_HOME || path.join(os.homedir(), ".book-editor");
export const projectRoot = path.join(home, "projects");
const registryPath = path.join(home, "projects.json");

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "book";
}

async function ensureHome(): Promise<void> {
  await fs.mkdir(projectRoot, { recursive: true });
}

export async function readRegistry(): Promise<ProjectEntry[]> {
  await ensureHome();
  try {
    const text = await fs.readFile(registryPath, "utf8");
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ProjectEntry =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as ProjectEntry).slug === "string" &&
        typeof (item as ProjectEntry).root === "string",
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeRegistry(entries: ProjectEntry[]): Promise<void> {
  await ensureHome();
  const temporary = `${registryPath}.${process.pid}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(entries, null, 2) + "\n", "utf8");
  await fs.rename(temporary, registryPath);
}

export async function addProject(root: string): Promise<ProjectEntry> {
  const entries = await readRegistry();
  const absolute = path.resolve(root);
  const existing = entries.find((entry) => entry.root === absolute);
  if (existing) return existing;

  const base = slugify(path.basename(absolute));
  let slug = base;
  let counter = 2;
  while (entries.some((entry) => entry.slug === slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }
  const entry: ProjectEntry = { slug, root: absolute, added: new Date().toISOString() };
  await writeRegistry([...entries, entry]);
  return entry;
}

export async function findProject(slug: string): Promise<ProjectEntry | null> {
  const entries = await readRegistry();
  return entries.find((entry) => entry.slug === slug) ?? null;
}

export async function uniqueSlug(title: string): Promise<string> {
  const entries = await readRegistry();
  const base = slugify(title);
  let slug = base;
  let counter = 2;
  while (entries.some((entry) => entry.slug === slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }
  return slug;
}
