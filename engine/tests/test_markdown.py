import unittest

from book_engine.annotations import ParseError
from book_engine.markdown import parse_section_text, render_section


TEXT = """---
kind: chapter
label: Chapter One
title: The world
order: 2
tags: [Self]
topics: [Seeing]
---

::: intro
An opening line.
:::

::: prose
A paragraph.

A second paragraph.
:::

::: poem
A line
another line
:::
"""


class MarkdownTests(unittest.TestCase):
    def test_fields_and_blocks(self):
        section = parse_section_text(TEXT)
        self.assertEqual(section.kind, "chapter")
        self.assertEqual(section.label, "Chapter One")
        self.assertEqual(section.order, 2.0)
        self.assertEqual(section.tags, ["Self"])
        self.assertEqual(section.topics, ["Seeing"])
        self.assertEqual(section.intro, "An opening line.")
        self.assertEqual([b.kind for b in section.blocks], ["prose", "poem"])
        self.assertIn("A second paragraph.", section.blocks[0].text)

    def test_unknown_block(self):
        text = "---\nkind: chapter\n---\n\n::: nonsense\nx\n:::\n"
        with self.assertRaises(ParseError) as caught:
            parse_section_text(text)
        self.assertIn("nonsense", caught.exception.message)

    def test_missing_close(self):
        text = "---\nkind: chapter\n---\n\n::: prose\nx\n"
        with self.assertRaises(ParseError) as caught:
            parse_section_text(text)
        self.assertIn("closing", caught.exception.message)

    def test_missing_frontmatter(self):
        with self.assertRaises(ParseError):
            parse_section_text("::: prose\nx\n:::\n")

    def test_round_trip(self):
        section = parse_section_text(TEXT)
        again = parse_section_text(render_section(section, section.order))
        self.assertEqual(section.to_dict()["blocks"], again.to_dict()["blocks"])
        self.assertEqual(again.label, section.label)
        self.assertEqual(again.title, section.title)
        self.assertEqual(again.intro, section.intro)


if __name__ == "__main__":
    unittest.main()
