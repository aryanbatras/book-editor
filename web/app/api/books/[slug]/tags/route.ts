import { editTags } from "@/lib/books";
import { errorResponse, parseIndex } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

function clean(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "").map((tag) => tag.trim());
}

export async function POST(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const index = parseIndex(input.index);
    if (index === null) {
      return Response.json({ error: { message: "index is required." } }, { status: 400 });
    }
    const source = await editTags(slug, index, { add: clean(input.add), remove: clean(input.remove) });
    return Response.json(source);
  } catch (error) {
    return errorResponse(error);
  }
}
