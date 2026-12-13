import { createBook, duplicateBook, importBook, listBooks } from "@/lib/store";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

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

    if (input.action === "new") {
      const slug = await createBook({
        title: String(input.title ?? ""),
        author: String(input.author ?? ""),
        subtitle: String(input.subtitle ?? ""),
      });
      return Response.json({ slug });
    }

    if (input.action === "import") {
      const result = await importBook({
        source: typeof input.source === "string" ? input.source : "",
        text: typeof input.text === "string" ? input.text : undefined,
        title: typeof input.title === "string" ? input.title : "",
        author: typeof input.author === "string" ? input.author : "",
      });
      return Response.json(result);
    }

    if (input.action === "duplicate") {
      const slug = await duplicateBook(String(input.slug ?? ""));
      return Response.json({ slug });
    }

    return Response.json({ error: { message: "Unknown action." } }, { status: 400 });
  } catch (error) {
    return errorResponse(error);
  }
}
