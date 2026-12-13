import { errorResponse } from "@/lib/http";
import type { Book } from "@/lib/model";
import { loadBook, saveBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

/** Find and replace across every part and every block. Case follows the flag. */
export async function POST(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const find = String(body.find ?? "");
    const replace = String(body.replace ?? "");
    const matchCase = Boolean(body.matchCase);
    if (!find) {
      return Response.json({ error: { message: "Type the text to find." } }, { status: 400 });
    }
    const book = await loadBook(slug);
    const needle = matchCase ? find : find.toLowerCase();
    let count = 0;

    const swap = (text: string): string => {
      if (!text) return text;
      if (matchCase) {
        const parts = text.split(find);
        count += parts.length - 1;
        return parts.join(replace);
      }
      let out = "";
      let rest = text;
      for (;;) {
        const at = rest.toLowerCase().indexOf(needle);
        if (at < 0) break;
        out += rest.slice(0, at) + replace;
        rest = rest.slice(at + find.length);
        count += 1;
      }
      return out + rest;
    };

    const next: Book = {
      ...book,
      sections: book.sections.map((section) => ({
        ...section,
        title: swap(section.title),
        subtitle: swap(section.subtitle),
        label: swap(section.label),
        epigraph: swap(section.epigraph),
        blocks: section.blocks.map((block) => ({ ...block, text: swap(block.text) })),
      })),
    };

    if (!count) return Response.json({ book, count: 0 });
    const saved = await saveBook(slug, next);
    return Response.json({ book: saved, count });
  } catch (error) {
    return errorResponse(error);
  }
}
