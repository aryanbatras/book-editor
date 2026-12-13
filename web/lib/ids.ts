import type { Block, BlockKind } from "./model";

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";

/** A short random id. Not a security token; only a key inside one book. */
export function newId(prefix = ""): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return prefix ? `${prefix}_${out}` : out;
}

export function newBlock(kind: BlockKind = "prose", text = "", language = ""): Block {
  return language ? { id: newId("b"), kind, text, language } : { id: newId("b"), kind, text };
}

export function slugify(value: string, fallback = "book"): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}
