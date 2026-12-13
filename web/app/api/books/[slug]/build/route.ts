import { buildBook } from "@/lib/compile";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body: unknown = await request.json().catch(() => ({}));
    const format = (body as Record<string, unknown> | null)?.format;
    if (format !== "docx" && format !== "pdf" && format !== "both") {
      return Response.json({ error: { message: "format must be docx, pdf, or both." } }, { status: 400 });
    }
    const result = await buildBook(slug, format);
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
