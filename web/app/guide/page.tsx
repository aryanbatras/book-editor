import type { Metadata } from "next";

import { GuideView } from "@/components/GuideView";
import { readGuide } from "@/lib/guide";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI guide",
  description: "The @@ annotation guide and a copy-paste prompt for an AI writer.",
};

export default async function GuidePage() {
  try {
    const guide = await readGuide();
    return <GuideView intro={guide.intro} sections={guide.sections} prompt={guide.prompt} />;
  } catch (error) {
    return (
      <div className="page page-narrow">
        <h1>The guide is missing.</h1>
        <p className="lede">
          {error instanceof Error ? error.message : "The file docs/ai-guide.md could not be read."}
        </p>
      </div>
    );
  }
}
