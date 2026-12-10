import { createBook, importBook, listBooks } from "@/lib/books";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ books: await listBooks() });
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) {
      return Response.json({ error: { message: "A JSON object is required." } }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const format = input.format === "annotations" ? "annotations" : "markdown";

    if (input.action === "new") {
      const slug = await createBook({
        title: String(input.title ?? ""),
        author: String(input.author ?? ""),
        format,
      });
      return Response.json({ slug });
    }

    if (input.action === "import") {
      const slug = await importBook({
        source: String(input.source ?? ""),
        title: String(input.title ?? ""),
        author: String(input.author ?? ""),
        format,
      });
      return Response.json({ slug });
    }

    return Response.json({ error: { message: "Unknown action." } }, { status: 400 });
  } catch (error) {
    return errorResponse(error);
  }
}
