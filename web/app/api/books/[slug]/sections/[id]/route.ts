import { patchSection } from "@/lib/edit";
import { errorResponse } from "@/lib/http";
import { loadBook, saveBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string; id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const { slug, id } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const book = await loadBook(slug);
    const changes = body as Record<string, unknown>;
    const expect = changes.expectUpdatedAt;
    if (typeof expect === "string" && expect) {
      const current = book.sections.find((section) => section.id === id);
      if (current && current.updatedAt !== expect) {
        return Response.json(
          {
            error: { message: "This part changed in another window.", code: "conflict" },
            conflict: true,
            section: current,
          },
          { status: 409 },
        );
      }
    }
    delete changes.expectUpdatedAt;
    const next = patchSection(book, id, changes);
    if (next === book) {
      return Response.json({ error: { message: "That section does not exist." } }, { status: 404 });
    }
    const saved = await saveBook(slug, next);
    return Response.json({
      book: saved,
      savedAt: saved.sections.find((section) => section.id === id)?.updatedAt ?? "",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
