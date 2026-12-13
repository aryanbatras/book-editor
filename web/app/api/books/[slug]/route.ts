import { patchBook } from "@/lib/edit";
import { errorResponse } from "@/lib/http";
import { loadBook, saveBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    return Response.json({ book: await loadBook(slug) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const book = await loadBook(slug);
    const next = patchBook(book, body as Record<string, unknown>);
    const saved = await saveBook(slug, next);
    return Response.json({ book: saved });
  } catch (error) {
    return errorResponse(error);
  }
}
