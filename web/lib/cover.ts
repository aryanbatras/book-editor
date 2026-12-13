// A cover is either a picture or type on a colour field. No gradients, no gloss.

export type CoverPreset = {
  key: string;
  label: string;
  image: string;
  /** Colour behind the type when the picture does not load. */
  bg: string;
  /** Colour of the type laid over the picture. */
  ink: string;
};

export const COVER_PRESETS: CoverPreset[] = [
  { key: "press", label: "Risograph", image: "/covers/press.jpg", bg: "#efe3d2", ink: "#fff6ef" },
  { key: "night", label: "Night", image: "/covers/night.jpg", bg: "#152238", ink: "#f4f1e9" },
  { key: "garden", label: "Garden", image: "/covers/garden.jpg", bg: "#2f4436", ink: "#f3f0e6" },
  { key: "land", label: "Land", image: "/covers/land.jpg", bg: "#d9b48f", ink: "#fff8f1" },
];

export function coverPreset(key: string | undefined): CoverPreset | null {
  if (!key) return null;
  return COVER_PRESETS.find((preset) => preset.key === key) ?? null;
}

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

/** The address of an uploaded cover, if the book has one. */
export function coverUrl(slug: string, file: string, version: string): string | null {
  if (!file) return null;
  return `/api/books/${slug}/cover?v=${encodeURIComponent(version)}`;
}
