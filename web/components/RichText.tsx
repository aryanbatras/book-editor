"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Bubble = { top: number; left: number };

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Turn stored text (Markdown marks and a few inline tags) into editable HTML. */
export function toHtml(value: string): string {
  const safe = escapeHtml(value).replace(/&lt;(\/?)(strong|em|u|s)&gt;/g, "<$1$2>");
  const marked = safe
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  return marked
    .split(/\n{2,}/)
    .map((block) => `<p>${block.split("\n").join("<br>") || "<br>"}</p>`)
    .join("");
}

/** Read the editable DOM back into text the model and the print engine know. */
function serializeNode(node: Node): string {
  let text = "";
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      text += (child.textContent ?? "").replace(/\u00a0/g, " ");
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;
    const el = child as HTMLElement;
    const name = el.tagName.toLowerCase();
    if (name === "br") {
      text += "\n";
      return;
    }
    const inner = serializeNode(el);
    if (name === "strong" || name === "b") text += inner.trim() ? `<strong>${inner}</strong>` : inner;
    else if (name === "em" || name === "i") text += inner.trim() ? `<em>${inner}</em>` : inner;
    else if (name === "u") text += inner.trim() ? `<u>${inner}</u>` : inner;
    else if (name === "s" || name === "strike" || name === "del") text += inner.trim() ? `<s>${inner}</s>` : inner;
    else if (name === "div" || name === "p" || name === "li" || name === "blockquote") text += `${inner}\n\n`;
    else text += inner;
  });
  return text;
}

function clean(value: string): string {
  return value
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

const FORMATS: { command: string; label: string; style: React.CSSProperties; title: string }[] = [
  { command: "bold", label: "B", style: { fontWeight: 700 }, title: "Bold" },
  { command: "italic", label: "I", style: { fontStyle: "italic", fontFamily: "var(--serif)" }, title: "Italic" },
  { command: "underline", label: "U", style: { textDecoration: "underline", textUnderlineOffset: "2px" }, title: "Underline" },
  { command: "strikeThrough", label: "S", style: { textDecoration: "line-through" }, title: "Strikethrough" },
];

export function RichText({
  value,
  onChange,
  className,
  placeholder,
  verse = false,
  dataBlock,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  verse?: boolean;
  dataBlock?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(value);
  const [bubble, setBubble] = useState<Bubble | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (value === last.current && node.innerHTML) return;
    last.current = value;
    node.innerHTML = toHtml(value);
    node.dataset.empty = value.trim() ? "false" : "true";
  }, [value]);

  const emit = useCallback((): void => {
    const node = ref.current;
    if (!node) return;
    const text = clean(serializeNode(node));
    last.current = text;
    node.dataset.empty = text ? "false" : "true";
    onChange(text);
  }, [onChange]);

  const place = useCallback((): void => {
    const node = ref.current;
    const selection = window.getSelection();
    if (!node || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
      setBubble(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!node.contains(range.commonAncestorContainer)) {
      setBubble(null);
      return;
    }
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) {
      setBubble(null);
      return;
    }
    setBubble({
      top: Math.max(8, rect.top - 46),
      left: Math.min(window.innerWidth - 172, Math.max(8, rect.left + rect.width / 2 - 86)),
    });
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", place);
    return () => document.removeEventListener("selectionchange", place);
  }, [place]);

  function format(command: string): void {
    document.execCommand(command);
    emit();
    place();
  }

  return (
    <>
      <div
        ref={ref}
        className={`rich ${className ?? ""}`}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder}
        data-block={dataBlock}
        data-placeholder={placeholder}
        spellCheck
        onInput={emit}
        onBlur={() => {
          emit();
          setBubble(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && verse && !event.shiftKey) {
            event.preventDefault();
            document.execCommand("insertLineBreak");
          }
          if (event.key === "Escape") setBubble(null);
        }}
        onPaste={(event) => {
          event.preventDefault();
          const text = event.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
      />
      {bubble && (
        <div className="format-bubble" style={{ top: bubble.top, left: bubble.left }} role="toolbar" aria-label="Format">
          {FORMATS.map((item) => (
            <button
              key={item.command}
              type="button"
              title={item.title}
              aria-label={item.title}
              style={item.style}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => format(item.command)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
