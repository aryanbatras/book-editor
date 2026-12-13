import {
  deleteFromTrash,
  duplicateSection,
  insertSection,
  moveSection,
  placeSection,
  placeSections,
  removeSection,
  restoreSection,
  trashSection,
} from "@/lib/edit";
import { errorResponse } from "@/lib/http";
import { SECTION_KINDS, type SectionKind } from "@/lib/model";
import { loadBook, saveBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const book = await loadBook(slug);
    const action = String(input.action ?? "");
    let next = book;
    let sectionId = "";

    if (action === "add") {
      const kind = String(input.kind ?? "chapter") as SectionKind;
      if (!SECTION_KINDS[kind]) {
        return Response.json({ error: { message: "That section kind does not exist." } }, { status: 400 });
      }
      const result = insertSection(book, kind, typeof input.afterId === "string" ? input.afterId : undefined);
      next = result.book;
      sectionId = result.sectionId;
    } else if (action === "move") {
      const direction = input.direction === "up" ? "up" : "down";
      next = moveSection(book, String(input.id ?? ""), direction);
    } else if (action === "duplicate") {
      const result = duplicateSection(book, String(input.id ?? ""));
      next = result.book;
      sectionId = result.sectionId;
    } else if (action === "remove") {
      next = removeSection(book, String(input.id ?? ""));
    } else if (action === "trash") {
      next = trashSection(book, String(input.id ?? ""));
    } else if (action === "restore") {
      next = restoreSection(
        book,
        String(input.id ?? ""),
        typeof input.afterId === "string" ? input.afterId : undefined,
      );
      sectionId = String(input.id ?? "");
    } else if (action === "purge") {
      next = deleteFromTrash(book, String(input.id ?? ""));
    } else if (action === "place") {
      const afterId = typeof input.afterId === "string" ? input.afterId : null;
      const ids = Array.isArray(input.ids) ? input.ids.map(String) : [String(input.id ?? "")];
      next = ids.length > 1 ? placeSections(book, ids, afterId) : placeSection(book, ids[0], afterId);
    } else {
      return Response.json({ error: { message: "Unknown action." } }, { status: 400 });
    }

    const saved = await saveBook(slug, next);
    return Response.json({ book: saved, sectionId: sectionId || undefined });
  } catch (error) {
    return errorResponse(error);
  }
}
