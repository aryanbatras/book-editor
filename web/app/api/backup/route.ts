import { errorResponse } from "@/lib/http";
import { createBook, listBooks, loadBook, saveBook } from "@/lib/store";
import type { Book } from "@/lib/model";

export const dynamic = "force-dynamic";

type Backup = {
  schemaVersion: number;
  exportedAt: string;
  books: Book[];
};

export async function GET() {
  try {
    const summaries = await listBooks();
    const books: Book[] = [];
    for (const summary of summaries) {
      books.push(await loadBook(summary.slug));
    }
    const data: Backup = { schemaVersion: 1, exportedAt: new Date().toISOString(), books };
    return new Response(JSON.stringify(data, null, 2) + "\n", {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="book-editor-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) {
      return Response.json({ error: { message: "A backup file is required." } }, { status: 400 });
    }
    const payload = body as Partial<Backup>;
    if (!Array.isArray(payload.books)) {
      return Response.json({ error: { message: "This file is not a Book Editor backup." } }, { status: 400 });
    }
    const restored: string[] = [];
    for (const entry of payload.books) {
      const book = entry as Book;
      if (typeof book.title !== "string" || !Array.isArray(book.sections)) continue;
      const slug = await createBook({
        title: book.title,
        author: book.author,
        subtitle: book.subtitle,
        sections: book.sections,
      });
      const created = await loadBook(slug);
      await saveBook(slug, {
        ...created,
        ...book,
        sections: book.sections,
        design: book.design ?? created.design,
      });
      restored.push(slug);
    }
    return Response.json({ restored });
  } catch (error) {
    return errorResponse(error);
  }
}
