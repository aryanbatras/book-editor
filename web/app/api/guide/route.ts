import { errorResponse } from "@/lib/http";
import { readGuide } from "@/lib/guide";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const part = new URL(request.url).searchParams.get("part") ?? "full";
    const guide = await readGuide();
    const content = part === "prompt" ? guide.prompt : guide.full;
    if (!content) {
      return Response.json({ error: { message: "That part of the guide is empty." } }, { status: 404 });
    }
    const name = part === "prompt" ? "book-editor-ai-prompt.txt" : "book-editor-ai-guide.md";
    return new Response(content, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
