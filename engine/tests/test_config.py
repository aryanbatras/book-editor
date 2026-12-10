import tempfile
import unittest
from pathlib import Path

from book_engine.config import ConfigError, dimension_inches, normalise_config


class DimensionTests(unittest.TestCase):
    def test_inches(self):
        self.assertAlmostEqual(dimension_inches("5in"), 5.0)
        self.assertAlmostEqual(dimension_inches("0.75 in"), 0.75)

    def test_metric(self):
        self.assertAlmostEqual(dimension_inches("2.54cm"), 1.0)
        self.assertAlmostEqual(dimension_inches("25.4mm"), 1.0)
        self.assertAlmostEqual(dimension_inches("72pt"), 1.0)

    def test_bad_unit(self):
        with self.assertRaises(ConfigError):
            dimension_inches("5furlongs")


class ConfigTests(unittest.TestCase):
    def test_defaults(self):
        config = normalise_config({"title": "A Book"})
        self.assertEqual(config["trim"]["width"], "5in")
        self.assertEqual(config["format"], "markdown")
        self.assertEqual(config["typography"]["body_font"], "Charter")

    def test_preset(self):
        config = normalise_config({"title": "A", "trim_preset": "a5"})
        self.assertEqual(config["trim"], {"width": "148mm", "height": "210mm"})

    def test_string_trim_preset(self):
        config = normalise_config({"title": "A", "trim": "6x9"})
        self.assertEqual(config["trim"]["width"], "6in")

    def test_bad_leading(self):
        with self.assertRaises(ConfigError):
            normalise_config({"typography": {"body_leading": 0}})

    def test_bad_basename(self):
        with self.assertRaises(ConfigError):
            normalise_config({"output": {"basename": "../escape"}})

    def test_unknown_format(self):
        with self.assertRaises(ConfigError):
            normalise_config({"format": "docx"})


if __name__ == "__main__":
    unittest.main()
