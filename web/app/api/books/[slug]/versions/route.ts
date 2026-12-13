import { errorResponse } from "@/lib/http";
import { listVersions, restoreVersion } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    return Response.json({ versions: await listVersions(slug) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const book = await restoreVersion(slug, String(body.name ?? ""));
    return Response.json({ book });
  } catch (error) {
    return errorResponse(error);
  }
}
