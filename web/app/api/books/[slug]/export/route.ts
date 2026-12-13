import { exportDocument, type ExportFormat, type ExportKind } from "@/lib/compile";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "section" ? "section" : "book";
    const format = url.searchParams.get("format");
    const formats = ["md", "engine", "annotations", "txt", "json"];
    if (!format || !formats.includes(format)) {
      return Response.json(
        { error: { message: "format must be md, engine, annotations, txt, or json." } },
        { status: 400 },
      );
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
