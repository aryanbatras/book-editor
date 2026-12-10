import unittest

from book_engine.annotations import ParseError, split_annotations, write_annotations


SOURCE = """@@CHAPTER|CHAPTER ONE|The world|A subtitle
@@INTRO
An opening line.
@@END
@@TOPICS|I. Seeing
@@TOPICS|II. Naming
@@EPIGRAPH|A quotation.|A notebook
@@PIECE|The first piece
@@PROSE
A paragraph.
@@END
@@ECHO|A source line
An echoed line.
@@END
@@POEM
A verse line
another line
@@END
@@CHAPTER|CHAPTER TWO|Lists|
@@PROSE
Second chapter.
@@END
"""


class ParseTests(unittest.TestCase):
    def test_fields(self):
        sections = split_annotations(SOURCE)
        self.assertEqual(len(sections), 3)
        chapter = sections[0]
        self.assertEqual(chapter.kind, "chapter")
        self.assertEqual(chapter.label, "CHAPTER ONE")
        self.assertEqual(chapter.title, "The world")
        self.assertEqual(chapter.subtitle, "A subtitle")
        self.assertEqual(chapter.intro, "An opening line.")
        self.assertEqual(chapter.topics, ["I. Seeing", "II. Naming"])
        self.assertEqual(chapter.epigraph, "A quotation.")
        self.assertEqual(chapter.epigraph_source, "A notebook")
        piece = sections[1]
        self.assertEqual(piece.kind, "piece")
        self.assertEqual(piece.echo_source, "A source line")
        self.assertEqual([b.kind for b in piece.blocks], ["prose", "prose", "poem"])
        self.assertIn("An echoed line.", piece.blocks[1].text)

    def test_error_has_line(self):
        with self.assertRaises(ParseError) as caught:
            split_annotations("@@PROSE\nno end\n")
        self.assertEqual(caught.exception.line, 1)

    def test_unknown_marker(self):
        with self.assertRaises(ParseError) as caught:
            split_annotations("@@NOPE\n")
        self.assertEqual(caught.exception.line, 1)

    def test_round_trip(self):
        sections = split_annotations(SOURCE)
        text = write_annotations(sections)
        again = split_annotations(text)
        self.assertEqual(len(again), len(sections))
        for left, right in zip(sections, again):
            self.assertEqual(left.kind, right.kind)
            self.assertEqual(left.label, right.label)
            self.assertEqual(left.title, right.title)
            self.assertEqual(left.intro, right.intro)
            self.assertEqual(left.topics, right.topics)
            self.assertEqual([b.kind for b in left.blocks], [b.kind for b in right.blocks])
            self.assertEqual([b.text for b in left.blocks], [b.text for b in right.blocks])


if __name__ == "__main__":
    unittest.main()
