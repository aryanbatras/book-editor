"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function TagEditor({ slug, index, tags }: { slug: string; index: number; tags: string[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(change: { add?: string[]; remove?: string[] }) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/books/${slug}/tags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index, ...change }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The tag was not saved.");
      setValue("");
      router.refresh();
    } catch (tagError) {
      setError(tagError instanceof Error ? tagError.message : "The tag was not saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {tags.length ? (
        <ul className="tag-list">
          {tags.map((tag) => (
            <li key={tag}>
              {tag}{" "}
              <button
                type="button"
                className="tag-remove"
                aria-label={`Remove ${tag}`}
                disabled={pending}
                onClick={() => void change({ remove: [tag] })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note" style={{ marginTop: 0 }}>
          No tags yet.
        </p>
      )}
      <form
        className="tag-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) void change({ add: [value] });
        }}
      >
        <label className="visually-hidden" htmlFor={`tag-${index}`}>
          Add a tag
        </label>
        <input
          id={`tag-${index}`}
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Add a tag"
          autoComplete="off"
        />
        <button type="submit" disabled={pending || !value.trim()}>
          Add
        </button>
      </form>
      {error && <p className="status error">{error}</p>}
    </div>
  );
}
