import { doctor, type Doctor } from "@/lib/compile";
import { errorResponse } from "@/lib/http";
import { loadBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export type Check = { level: "error" | "warn" | "ok"; text: string };

/** Things worth knowing before a build, in plain words. */
export async function GET(_request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const book = await loadBook(slug);
    const checks: Check[] = [];

    if (!book.sections.length) {
      checks.push({ level: "error", text: "The book has no parts yet." });
    }
    if (!book.title.trim()) checks.push({ level: "error", text: "The book has no title." });

    const empty = book.sections.filter(
      (section) =>
        !section.title.trim() &&
        !section.subtitle.trim() &&
        section.blocks.every((block) => !block.text.trim()),
    );
    if (empty.length) {
      const names = empty.slice(0, 3).map((section) => section.label || "Untitled");
      checks.push({
        level: "warn",
        text: `${empty.length} empty part${empty.length === 1 ? "" : "s"}: ${names.join(", ")}${
          empty.length > 3 ? "…" : ""
        }`,
      });
    }

    if (!book.author.trim()) checks.push({ level: "warn", text: "No author name. The title page will be bare." });
    if (!book.coverPreset && !book.coverFile) {
      checks.push({ level: "warn", text: "The cover is a plain colour. Pick a picture in the library." });
    }

    let health: Doctor | null = null;
    try {
      health = await doctor();
    } catch {
      checks.push({ level: "error", text: "The compiler did not answer. Check Settings." });
    }
    if (health) {
      if (!health.libreoffice) {
        checks.push({ level: "warn", text: "LibreOffice is missing, so no PDF. DOCX still builds." });
      }
      const missing = Object.entries(health.fonts)
        .filter(([, status]) => /missing|not found|absent/i.test(String(status)))
        .map(([name]) => name);
      if (missing.length) {
        checks.push({
          level: "warn",
          text: `Font not on this machine: ${missing.join(", ")}. The build will use a fallback.`,
        });
      }
    }

    if (!checks.some((check) => check.level !== "ok")) {
      checks.push({ level: "ok", text: "Ready to build." });
    }
    return Response.json({ checks });
  } catch (error) {
    return errorResponse(error);
  }
}
