import fs from "node:fs/promises";
import path from "node:path";

import { patchBook } from "@/lib/edit";
import { errorResponse } from "@/lib/http";
import type { Book } from "@/lib/model";
import { bookRoot, loadBook, normaliseBook, saveBook } from "@/lib/store";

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
    // A replaced or removed photo should not stay behind in the folder.
    if (book.coverFile && book.coverFile !== saved.coverFile) {
      const root = await bookRoot(slug);
      await fs.rm(path.join(root, path.basename(book.coverFile)), { force: true });
    }
    return Response.json({ book: saved });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Replace the whole book. Undo and version restores use this. */
export async function PUT(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const raw = body.book ?? body;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return Response.json({ error: { message: "A book object is required." } }, { status: 400 });
    }
    const book = normaliseBook(raw as Partial<Book>);
    if (!book.sections.length) {
      return Response.json({ error: { message: "A book needs one section." } }, { status: 400 });
    }
    return Response.json({ book: await saveBook(slug, book) });
  } catch (error) {
    return errorResponse(error);
  }
}
