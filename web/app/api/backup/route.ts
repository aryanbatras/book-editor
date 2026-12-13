import fs from "node:fs/promises";
import path from "node:path";

import { errorResponse } from "@/lib/http";
import { bookRoot, createBook, listBooks, loadBook, saveBook } from "@/lib/store";
import type { Book } from "@/lib/model";

export const dynamic = "force-dynamic";

type CoverData = { name: string; type: string; data: string };

type Backup = {
  schemaVersion: number;
  exportedAt: string;
  books: (Book & { slug?: string })[];
  covers?: Record<string, CoverData>;
};

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET() {
  try {
    const summaries = await listBooks();
    const books: (Book & { slug?: string })[] = [];
    const covers: Record<string, CoverData> = {};
    for (const summary of summaries) {
      const book = await loadBook(summary.slug);
      books.push({ ...book, slug: summary.slug });
      if (book.coverFile) {
        const root = await bookRoot(summary.slug);
        const file = path.join(root, path.basename(book.coverFile));
        const data = await fs.readFile(file).catch(() => null);
        if (data) {
          const ext = path.extname(file).slice(1).toLowerCase();
          covers[summary.slug] = {
            name: path.basename(book.coverFile),
            type: TYPES[ext] ?? "image/jpeg",
            data: data.toString("base64"),
          };
        }
      }
    }
    const data: Backup = { schemaVersion: 2, exportedAt: new Date().toISOString(), books, covers };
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
      const book = entry as Book & { slug?: string };
      if (typeof book.title !== "string" || !Array.isArray(book.sections)) continue;
      const slug = await createBook({
        title: book.title,
        author: book.author,
        subtitle: book.subtitle,
        sections: book.sections,
      });
      const created = await loadBook(slug);
      const cover = book.slug ? payload.covers?.[book.slug] : undefined;
      let coverFile = "";
      if (cover?.data) {
        const root = await bookRoot(slug);
        const name = `cover${path.extname(cover.name) || ".jpg"}`;
        await fs.writeFile(path.join(root, name), Buffer.from(cover.data, "base64"));
        coverFile = name;
      }
      await saveBook(slug, {
        ...created,
        ...book,
        trash: Array.isArray(book.trash) ? book.trash : created.trash,
        coverFile: coverFile || book.coverFile || "",
        design: book.design ?? created.design,
      });
      restored.push(slug);
    }
    return Response.json({ restored });
  } catch (error) {
    return errorResponse(error);
  }
}
