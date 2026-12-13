// A book cover is type on a colour field. No image, no gradient gloss.

const PALETTES: { bg: string; ink: string }[] = [
  { bg: "#c8332b", ink: "#fff6f2" },
  { bg: "#1f2933", ink: "#f4efe6" },
  { bg: "#d9c8a9", ink: "#211c16" },
  { bg: "#4b5b45", ink: "#f1ede2" },
  { bg: "#33415c", ink: "#eef1f6" },
  { bg: "#7b3f52", ink: "#fbeeef" },
  { bg: "#e6dfd2", ink: "#26221c" },
  { bg: "#20201f", ink: "#e8e3d8" },
  { bg: "#b5651d", ink: "#fff3e4" },
  { bg: "#5d6d7e", ink: "#f5f7f9" },
];

export function coverPalette(seed: string): { bg: string; ink: string } {
  if (!seed) return PALETTES[0];
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 100003;
  }
  return PALETTES[hash % PALETTES.length];
}

export function randomSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}
