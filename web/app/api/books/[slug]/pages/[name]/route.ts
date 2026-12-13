import fs from "node:fs/promises";
import path from "node:path";

import { errorResponse } from "@/lib/http";
import { bookRoot } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string; name: string }> };

/** A page image from the last build. */
export async function GET(_request: Request, context: Context) {
  try {
    const { slug, name } = await context.params;
    const root = await bookRoot(slug);
    const file = path.join(root, "out", "preview", path.basename(name));
    const data = await fs.readFile(file).catch(() => null);
    if (!data) return new Response("No page", { status: 404 });
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=600" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
