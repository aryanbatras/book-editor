// Shared document model. No Node imports here: the browser uses this too.

export type BlockKind =
  | "prose"
  | "poem"
  | "quote"
  | "heading"
  | "list"
  | "numbered"
  | "stanzas"
  | "voice"
  | "twocol"
  | "code";

export type Block = {
  id: string;
  kind: BlockKind;
  text: string;
  language?: string;
};

export type SectionKind =
  | "dedication"
  | "epigraph"
  | "foreword"
  | "preface"
  | "acknowledgements"
  | "introduction"
  | "prologue"
  | "part"
  | "chapter"
  | "piece"
  | "practice"
  | "section"
  | "subhead"
  | "versepart"
  | "epilogue"
  | "afterword"
  | "appendix"
  | "note"
  | "glossary"
  | "bibliography"
  | "index"
  | "about_author";

export type SectionGroup = "front" | "body" | "back";

export type TrashedSection = {
  section: Section;
  deletedAt: string;
};

export type Section = {
  id: string;
  kind: SectionKind;
  label: string;
  title: string;
  subtitle: string;
  epigraph: string;
  epigraphSource: string;
  topics: string[];
  tags: string[];
  blocks: Block[];
  createdAt: string;
  updatedAt: string;
};

export type Typography = {
  body_font: string;
  display_font: string;
  body_size: number;
  body_leading: number;
  poem_size: number;
  chapter_opening: "plain" | "ornament";
  first_line_indent: string;
};

export type FrontMatter = {
  title_page: boolean;
  copyright: boolean;
  copyright_text: string;
  dedication: string;
  contents: boolean;
};

export type Design = {
  trim: { width: string; height: string };
  margins: { top: string; bottom: string; inside: string; outside: string; gutter: string };
  typography: Typography;
  front_matter: FrontMatter;
  basename: string;
};

export type Book = {
  schemaVersion: 1;
  title: string;
  subtitle: string;
  author: string;
  edition: string;
  language: string;
  description: string;
  coverSeed: string;
  coverPreset: string;
  coverFile: string;
  design: Design;
  sections: Section[];
  trash: TrashedSection[];
  createdAt: string;
  updatedAt: string;
};

export type BookSummary = {
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  description: string;
  coverSeed: string;
  coverPreset: string;
  coverFile: string;
  sections: number;
  chapters: number;
  words: number;
  trash: number;
  updatedAt: string;
  error?: string;
};

export type SectionInfo = {
  kind: SectionKind;
  group: SectionGroup;
  label: string;
  hint: string;
  engine: string;
};

export const SECTION_KINDS: Record<SectionKind, SectionInfo> = {
  dedication: { kind: "dedication", group: "front", label: "Dedication", hint: "A short page, for one person or many.", engine: "chapter" },
  epigraph: { kind: "epigraph", group: "front", label: "Epigraph", hint: "A line that opens the book.", engine: "chapter" },
  foreword: { kind: "foreword", group: "front", label: "Foreword", hint: "Words from someone else about the book.", engine: "chapter" },
  preface: { kind: "preface", group: "front", label: "Preface", hint: "Why the book exists, in the author's voice.", engine: "chapter" },
  acknowledgements: { kind: "acknowledgements", group: "front", label: "Acknowledgements", hint: "Thanks to the people who helped.", engine: "chapter" },
  introduction: { kind: "introduction", group: "front", label: "Introduction", hint: "What the reader is about to read.", engine: "chapter" },
  prologue: { kind: "prologue", group: "front", label: "Prologue", hint: "The scene before the story starts.", engine: "prologue" },
  part: { kind: "part", group: "body", label: "Part", hint: "A divider that groups chapters.", engine: "part" },
  chapter: { kind: "chapter", group: "body", label: "Chapter", hint: "The main unit of the book.", engine: "chapter" },
  piece: { kind: "piece", group: "body", label: "Piece", hint: "A short work inside a chapter.", engine: "piece" },
  practice: { kind: "practice", group: "body", label: "Practice", hint: "A page of instruction or exercise.", engine: "practice" },
  section: { kind: "section", group: "body", label: "Section", hint: "A smaller head inside the flow.", engine: "section" },
  subhead: { kind: "subhead", group: "body", label: "Subhead", hint: "A small in-line heading.", engine: "subhead" },
  versepart: { kind: "versepart", group: "body", label: "Verse part", hint: "A titled group of poems.", engine: "versepart" },
  epilogue: { kind: "epilogue", group: "back", label: "Epilogue", hint: "The scene after the story ends.", engine: "chapter" },
  afterword: { kind: "afterword", group: "back", label: "Afterword", hint: "Closing words about the book.", engine: "chapter" },
  appendix: { kind: "appendix", group: "back", label: "Appendix", hint: "Extra material after the text.", engine: "chapter" },
  note: { kind: "note", group: "back", label: "Note", hint: "A remark set apart from the text.", engine: "note" },
  glossary: { kind: "glossary", group: "back", label: "Glossary", hint: "Terms and their meanings.", engine: "chapter" },
  bibliography: { kind: "bibliography", group: "back", label: "Bibliography", hint: "The works you used.", engine: "chapter" },
  index: { kind: "index", group: "back", label: "Index", hint: "An alphabetical list of names and ideas.", engine: "chapter" },
  about_author: { kind: "about_author", group: "back", label: "About the author", hint: "A short note on you.", engine: "chapter" },
};

export const GROUP_LABELS: Record<SectionGroup, string> = {
  front: "Front matter",
  body: "The book",
  back: "Back matter",
};

export const GROUP_ORDER: SectionGroup[] = ["front", "body", "back"];

export function sectionInfo(kind: SectionKind): SectionInfo {
  return SECTION_KINDS[kind] ?? SECTION_KINDS.chapter;
}

export function groupOf(kind: SectionKind): SectionGroup {
  return sectionInfo(kind).group;
}

export const BLOCK_KINDS: { kind: BlockKind; label: string }[] = [
  { kind: "prose", label: "Prose" },
  { kind: "poem", label: "Poem" },
  { kind: "quote", label: "Quote" },
  { kind: "heading", label: "Heading" },
  { kind: "list", label: "List" },
  { kind: "numbered", label: "Numbered" },
  { kind: "stanzas", label: "Stanzas" },
  { kind: "voice", label: "Voice" },
  { kind: "twocol", label: "Two columns" },
  { kind: "code", label: "Code" },
];

export function sectionName(section: Section): string {
  if (section.label && section.title) return `${section.label} · ${section.title}`;
  return section.title || section.label || sectionInfo(section.kind).label;
}

export function sectionWords(section: Section): number {
  const head = `${section.title} ${section.subtitle} ${section.epigraph} ${section.topics.join(" ")}`;
  const body = section.blocks.map((block) => block.text).join(" ");
  return countWords(`${head} ${body}`);
}

export function bookWords(book: Book): number {
  return book.sections.reduce((total, section) => total + sectionWords(section), 0);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function defaultDesign(title: string): Design {
  return {
    trim: { width: "5in", height: "8in" },
    margins: { top: "0.76in", bottom: "0.76in", inside: "0.76in", outside: "0.6in", gutter: "0.14in" },
    typography: {
      body_font: "Charter",
      display_font: "Baskerville",
      body_size: 9,
      body_leading: 0.975,
      poem_size: 9.2,
      chapter_opening: "plain",
      first_line_indent: "0.18in",
    },
    front_matter: {
      title_page: true,
      copyright: true,
      copyright_text: "",
      dedication: "",
      contents: true,
    },
    basename: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "book",
  };
}
