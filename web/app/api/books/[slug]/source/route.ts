import { readSource, saveSource } from "@/lib/books";
import { errorResponse, parseIndex } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const index = parseIndex(new URL(request.url).searchParams.get("index"));
    const { source } = await readSource(slug, index);
    return Response.json(source);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (typeof input.text !== "string") {
      return Response.json({ error: { message: "text must be a string." } }, { status: 400 });
    }
    const source = await saveSource(slug, parseIndex(input.index), input.text);
    return Response.json(source);
  } catch (error) {
    return errorResponse(error);
  }
}
