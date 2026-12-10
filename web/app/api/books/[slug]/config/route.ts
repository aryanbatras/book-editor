import { updateConfig } from "@/lib/books";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function PUT(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const data = await updateConfig(slug, body as Record<string, unknown>);
    return Response.json({ config: data.book.config, title: data.book.title });
  } catch (error) {
    return errorResponse(error);
  }
}
