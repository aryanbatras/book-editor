import fs from "node:fs/promises";

import { outputFile } from "@/lib/compile";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  epub: "application/epub+zip",
};

export async function GET(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const url = new URL(request.url);
    const format = url.searchParams.get("format");
    if (format !== "pdf" && format !== "docx" && format !== "epub") {
      return Response.json({ error: { message: "format must be pdf, docx, or epub." } }, { status: 400 });
    }
    const { file, name } = await outputFile(slug, format, url.searchParams.get("build") ?? undefined);
    const data = await fs.readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": TYPES[format],
        "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
