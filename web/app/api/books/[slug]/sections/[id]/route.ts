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
    const next = patchSection(book, id, body as Record<string, unknown>);
    if (next === book) {
      return Response.json({ error: { message: "That section does not exist." } }, { status: 404 });
    }
    const saved = await saveBook(slug, next);
    return Response.json({ book: saved });
  } catch (error) {
    return errorResponse(error);
  }
}
