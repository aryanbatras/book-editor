import tempfile
import unittest
from pathlib import Path

from book_engine.annotations import ParseError
from book_engine.config import ConfigError
from book_engine.project import (
    convert,
    edit_tags,
    ensure_inside,
    load_project,
    new_project,
    read_source,
    update_config,
    write_source,
)


class ProjectTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "book"
        self.project = new_project(self.root, title="A Book", author="A. Writer")

    def tearDown(self):
        self.tmp.cleanup()

    def test_new_project_files(self):
        self.assertTrue((self.root / "book.yaml").exists())
        self.assertTrue((self.root / "manuscript").is_dir())
        self.assertEqual(self.project.book.title, "A Book")
        self.assertEqual(len(self.project.book.sections), 1)

    def test_source_round_trip(self):
        source = read_source(self.project, 0)
        self.assertFalse(source["whole"])
        write_source(self.project, 0, source["text"] + "\n")
        self.assertEqual(read_source(self.project, 0)["text"], source["text"] + "\n")

    def test_invalid_save_leaves_file(self):
        before = read_source(self.project, 0)["text"]
        with self.assertRaises(ParseError):
            write_source(self.project, 0, "::: nonsense\nx\n:::\n")
        self.assertEqual(read_source(self.project, 0)["text"], before)

    def test_convert_both_ways(self):
        original = load_project(self.root)
        convert(original, "annotations")
        self.assertTrue((self.root / "manuscript" / "manuscript.book").exists())
        annotations = load_project(self.root)
        self.assertEqual(annotations.source_format, "annotations")
        self.assertEqual(
            [s.to_dict()["blocks"] for s in annotations.book.sections],
            [s.to_dict()["blocks"] for s in original.book.sections],
        )

        convert(annotations, "markdown")
        back = load_project(self.root)
        self.assertEqual(back.source_format, "markdown")
        self.assertEqual(
            [s.to_dict()["blocks"] for s in back.book.sections],
            [s.to_dict()["blocks"] for s in original.book.sections],
        )

    def test_escape_is_rejected(self):
        with self.assertRaises(ConfigError):
            ensure_inside(self.root, Path("/etc/passwd"))

    def test_whole_source_for_annotations(self):
        convert(self.project, "annotations")
        project = load_project(self.root)
        source = read_source(project)
        self.assertTrue(source["whole"])
        self.assertIn("@@CHAPTER", source["text"])

    def test_update_config_merges_nested_values(self):
        before = load_project(self.root)
        updated = update_config(before, {"trim": {"width": "6in"}, "typography": {"body_size": 10.5}})
        self.assertEqual(updated.config["trim"]["width"], "6in")
        self.assertEqual(updated.config["trim"]["height"], "8in")
        self.assertEqual(updated.config["typography"]["body_size"], 10.5)
        self.assertEqual(updated.config["typography"]["body_font"], "Charter")

    def test_update_config_rejects_bad_values(self):
        with self.assertRaises(ConfigError):
            update_config(self.project, {"trim": {"width": "0in"}})
        self.assertEqual(load_project(self.root).config["trim"]["width"], "5in")

    def test_tags_add_remove_without_touching_body(self):
        before = read_source(self.project, 0)["text"]
        edit_tags(self.project, 0, add=["Love", "Self"])
        project = load_project(self.root)
        self.assertEqual(project.book.sections[0].tags, ["Love", "Self"])
        after = read_source(project, 0)["text"]
        self.assertEqual(after.split("---", 2)[2], before.split("---", 2)[2])
        edit_tags(project, 0, add=["Love"], remove=["Self"])
        self.assertEqual(load_project(self.root).book.sections[0].tags, ["Love"])

    def test_tags_need_markdown(self):
        convert(self.project, "annotations")
        with self.assertRaises(ConfigError):
            edit_tags(load_project(self.root), 0, add=["Love"])


if __name__ == "__main__":
    unittest.main()
