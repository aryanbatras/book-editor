import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Workspace } from "@/components/Workspace";
import { loadBook } from "@/lib/store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const book = await loadBook(slug);
    return { title: book.title };
  } catch {
    return { title: "Book not found" };
  }
}

export default async function BookPage({ params }: Props) {
  const { slug } = await params;
  try {
    const book = await loadBook(slug);
    return <Workspace slug={slug} initialBook={book} />;
  } catch {
    notFound();
  }
}
