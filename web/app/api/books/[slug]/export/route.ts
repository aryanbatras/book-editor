import fs from "node:fs/promises";

import { epubBook, exportDocument, type ExportFormat, type ExportKind } from "@/lib/compile";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "section" ? "section" : "book";
    const format = url.searchParams.get("format");
    const formats = ["md", "engine", "annotations", "txt", "json", "epub"];
    if (!format || !formats.includes(format)) {
      return Response.json(
        { error: { message: "format must be md, engine, annotations, txt, json, or epub." } },
        { status: 400 },
      );
    }
    if (format === "epub") {
      const { file, name } = await epubBook(slug);
      const data = await fs.readFile(file);
      return new Response(new Uint8Array(data), {
        headers: {
          "Content-Type": "application/epub+zip",
          "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"`,
          "Cache-Control": "no-store",
        },
      });
    }
    const { filename, type, content } = await exportDocument(
      slug,
      kind as ExportKind,
      format as ExportFormat,
      url.searchParams.get("id") ?? undefined,
    );
    return new Response(content, {
      headers: {
        "Content-Type": `${type}; charset=utf-8`,
        "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
