import fs from "node:fs/promises";
import path from "node:path";

import { errorResponse } from "@/lib/http";
import { bookRoot, loadBook, saveBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX = 12 * 1024 * 1024;

function safeName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "");
}

export async function GET(_request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const book = await loadBook(slug);
    if (!book.coverFile) return new Response("No cover", { status: 404 });
    const file = path.join(await bookRoot(slug), safeName(book.coverFile));
    const data = await fs.readFile(file).catch(() => null);
    if (!data) return new Response("No cover", { status: 404 });
    const ext = path.extname(file).slice(1).toLowerCase();
    const type = Object.entries(TYPES).find(([, value]) => value === ext)?.[0] ?? "image/jpeg";
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return Response.json({ error: { message: "Choose a picture file." } }, { status: 400 });
    }
    if (!TYPES[file.type]) {
      return Response.json({ error: { message: "Use a JPG, PNG, WebP or GIF picture." } }, { status: 400 });
    }
    if (file.size > MAX) {
      return Response.json({ error: { message: "That picture is larger than 12 MB." } }, { status: 400 });
    }
    const root = await bookRoot(slug);
    const book = await loadBook(slug);
    const name = `cover-${Date.now()}.${TYPES[file.type]}`;
    await fs.writeFile(path.join(root, name), new Uint8Array(await file.arrayBuffer()));
    if (book.coverFile && book.coverFile !== name) {
      await fs.rm(path.join(root, safeName(book.coverFile)), { force: true });
    }
    const saved = await saveBook(slug, { ...book, coverFile: name, coverPreset: "" });
    return Response.json({ book: saved, url: `/api/books/${slug}/cover?v=${Date.now()}` });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const root = await bookRoot(slug);
    const book = await loadBook(slug);
    if (book.coverFile) {
      await fs.rm(path.join(root, safeName(book.coverFile)), { force: true });
    }
    const saved = await saveBook(slug, { ...book, coverFile: "", coverPreset: "" });
    return Response.json({ book: saved });
  } catch (error) {
    return errorResponse(error);
  }
}
