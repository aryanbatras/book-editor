import shutil
import tempfile
import unittest
import zipfile
from pathlib import Path

from book_engine.layout import build, soffice_path
from book_engine.project import load_project


EXAMPLES = Path(__file__).resolve().parent.parent.parent / "examples" / "the-book-of-examples"


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "book"
        shutil.copytree(EXAMPLES, self.root)
        for output in (self.root / "out").glob("*"):
            output.unlink()

    def tearDown(self):
        self.tmp.cleanup()

    def test_docx_contains_the_manuscript(self):
        project = load_project(self.root)
        result = build(project, formats="docx")
        docx = Path(result["docx"])
        self.assertTrue(docx.exists())
        with zipfile.ZipFile(docx) as archive:
            xml = archive.read("word/document.xml").decode("utf-8")
        self.assertIn("The world and the self", xml)
        self.assertIn("Lists and columns", xml)
        self.assertIsNone(result["pdf"])

    @unittest.skipUnless(soffice_path(), "LibreOffice is not installed")
    def test_pdf_pages_and_trim(self):
        import pymupdf

        project = load_project(self.root)
        result = build(project, formats="pdf")
        pdf = Path(result["pdf"])
        self.assertTrue(pdf.exists())
        document = pymupdf.open(pdf)
        try:
            self.assertGreater(document.page_count, 4)
            self.assertEqual(document[0].rect.width, 360.0)
            self.assertEqual(document[0].rect.height, 576.0)
            contents = document[3].get_text()
            self.assertTrue(contents.strip().startswith("Contents"))
            self.assertIn("Chapter One", contents)
            body = document[4].get_text()
            self.assertIn("Beginnings", body)
        finally:
            document.close()


if __name__ == "__main__":
    unittest.main()
