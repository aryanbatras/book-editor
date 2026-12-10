import { NotFound } from "./books";
import { EngineError } from "./engine";

export function errorResponse(error: unknown): Response {
  const status = error instanceof NotFound ? 404 : 400;
  return Response.json(
    {
      error: {
        message: error instanceof Error ? error.message : "Unexpected error.",
        code: error instanceof EngineError ? error.code : undefined,
        line: error instanceof EngineError ? error.line : undefined,
        path: error instanceof EngineError ? error.path : undefined,
      },
    },
    { status },
  );
}

export function parseIndex(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number.parseInt(String(value), 10);
  return Number.isInteger(number) && number >= 0 ? number : null;
}
