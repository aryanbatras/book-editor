import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export type EngineFailure = {
  code: string;
  message: string;
  path?: string;
  line?: number;
  detail?: string;
};

export class EngineError extends Error {
  code: string;
  path?: string;
  line?: number;
  detail?: string;

  constructor(failure: EngineFailure) {
    super(failure.message);
    this.name = "EngineError";
    this.code = failure.code;
    this.path = failure.path;
    this.line = failure.line;
    this.detail = failure.detail;
  }
}

export function repoRoot(): string {
  const cwd = process.cwd();
  if (existsSync(path.join(cwd, "engine", "book_engine", "__init__.py"))) return cwd;
  return path.resolve(cwd, "..");
}

export function engineDir(): string {
  return path.join(repoRoot(), "engine");
}

export function pythonPath(): string {
  if (process.env.BOOK_ENGINE_PYTHON) return process.env.BOOK_ENGINE_PYTHON;
  const venv = path.join(repoRoot(), ".venv", "bin", "python");
  return existsSync(venv) ? venv : "python3";
}

async function run(args: string[], input?: string): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonPath(), ["-m", "book_engine", ...args, "--json"], {
      cwd: engineDir(),
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const limit = 32 * 1024 * 1024;

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (stdout.length > limit) child.kill();
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
      if (stderr.length > limit) child.kill();
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ stdout, stderr, code: code ?? 1 }));
    child.stdin.end(input ?? "");
  });
}

export async function engineJson<T>(args: string[], input?: string): Promise<T> {
  const result = await run(args, input);
  let payload: unknown;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    throw new EngineError({
      code: "engine_output",
      message: "The book engine did not return JSON.",
      detail: (result.stderr || result.stdout).trim().slice(-600),
    });
  }
  if (typeof payload !== "object" || payload === null) {
    throw new EngineError({ code: "engine_output", message: "The book engine returned an empty result." });
  }
  const data = payload as { ok?: boolean; error?: EngineFailure } & Record<string, unknown>;
  if (data.ok === false) {
    throw new EngineError(
      data.error ?? { code: "engine_failed", message: "The book engine reported an error." },
    );
  }
  return data as T;
}
