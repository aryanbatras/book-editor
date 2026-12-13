import fs from "node:fs/promises";

import { outputFile } from "@/lib/compile";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function GET(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const format = new URL(request.url).searchParams.get("format");
    if (format !== "pdf" && format !== "docx") {
      return Response.json({ error: { message: "format must be pdf or docx." } }, { status: 400 });
    }
    const { file, name } = await outputFile(slug, format);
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
