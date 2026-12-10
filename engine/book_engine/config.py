"""Read and write book.yaml, validate it, and resolve dimensions."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml
from yaml import YAMLError

from .model import Book


DEFAULTS: dict = {
    "title": "Untitled",
    "subtitle": "",
    "author": "",
    "edition": "",
    "language": "en",
    "format": "markdown",
    "trim": {"width": "5in", "height": "8in"},
    "margins": {
        "top": "0.76in",
        "bottom": "0.76in",
        "inside": "0.76in",
        "outside": "0.6in",
        "gutter": "0.14in",
    },
    "typography": {
        "body_font": "Charter",
        "display_font": "Baskerville",
        "body_size": 9.0,
        "body_leading": 0.975,
        "poem_size": 9.2,
        "chapter_opening": "plain",
        "first_line_indent": "0.18in",
    },
    "front_matter": {
        "title_page": True,
        "copyright": True,
        "copyright_text": "",
        "dedication": "",
        "contents": True,
    },
    "output": {"basename": "book"},
}

TRIM_PRESETS = {
    "5x8": ("5in", "8in"),
    "5.5x8.5": ("5.5in", "8.5in"),
    "6x9": ("6in", "9in"),
    "a5": ("148mm", "210mm"),
    "a4": ("210mm", "297mm"),
}

_UNIT_TO_INCHES = {
    "in": 1.0,
    "cm": 1.0 / 2.54,
    "mm": 1.0 / 25.4,
    "pt": 1.0 / 72.0,
}

_DIMENSION = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*(in|cm|mm|pt)?\s*$")


class ConfigError(ValueError):
    """A book.yaml value is missing or invalid."""


def dimension_inches(value: str | float | int, *, field_name: str = "value") -> float:
    if isinstance(value, (int, float)):
        return float(value)
    match = _DIMENSION.match(str(value))
    if not match:
        raise ConfigError(f"{field_name}: {value!r} is not a dimension like 5in or 12mm")
    number = float(match.group(1))
    unit = match.group(2) or "in"
    return number * _UNIT_TO_INCHES[unit]


def dimension_points(value: str | float | int, *, field_name: str = "value") -> float:
    return dimension_inches(value, field_name=field_name) * 72.0


def _merge(base: dict, override: dict) -> dict:
    result = dict(base)
    for key, value in override.items():
        if key in result and isinstance(result[key], dict) and isinstance(value, dict):
            result[key] = _merge(result[key], value)
        else:
            result[key] = value
    return result


def merge_config(base: dict, changes: dict) -> dict:
    return _merge(base, changes)


def normalise_config(raw: dict) -> dict:
    if not isinstance(raw, dict):
        raise ConfigError("book.yaml must contain a mapping")
    config = _merge(DEFAULTS, raw)

    trim = config.get("trim", {})
    preset = raw.get("trim_preset")
    if preset is None and isinstance(raw.get("trim"), str):
        preset = raw["trim"]
    if preset:
        if preset not in TRIM_PRESETS:
            raise ConfigError(
                f"unknown trim preset {preset!r}; use one of {', '.join(TRIM_PRESETS)}"
            )
        width, height = TRIM_PRESETS[preset]
        trim = {"width": width, "height": height}

    if not isinstance(trim, dict):
        raise ConfigError("trim must be a mapping with width and height")
    for side in ("width", "height"):
        trim[side] = trim.get(side, DEFAULTS["trim"][side])
        if dimension_inches(trim[side], field_name=f"trim.{side}") <= 0:
            raise ConfigError(f"trim.{side} must be positive")
    config["trim"] = trim

    margins = config.get("margins", {})
    if not isinstance(margins, dict):
        raise ConfigError("margins must be a mapping")
    for side, fallback in DEFAULTS["margins"].items():
        margins[side] = margins.get(side, fallback)
        if dimension_inches(margins[side], field_name=f"margins.{side}") < 0:
            raise ConfigError(f"margins.{side} must not be negative")
    config["margins"] = margins

    typography = config.get("typography", {})
    typography["body_size"] = float(typography.get("body_size", 9.0))
    typography["poem_size"] = float(typography.get("poem_size", 9.2))
    typography["body_leading"] = float(typography.get("body_leading", 0.975))
    if typography["body_size"] <= 0 or typography["body_leading"] <= 0:
        raise ConfigError("typography size and leading must be positive")
    if typography.get("chapter_opening") not in ("plain", "ornament"):
        raise ConfigError("typography.chapter_opening must be plain or ornament")
    config["typography"] = typography

    front = config.get("front_matter", {})
    config["front_matter"] = front

    output = config.get("output", {})
    basename = str(output.get("basename") or "book")
    if not re.fullmatch(r"[A-Za-z0-9._ -]+", basename):
        raise ConfigError("output.basename may use letters, numbers, spaces, dots, and dashes")
    output["basename"] = basename
    config["output"] = output

    if config.get("format") not in ("markdown", "annotations"):
        raise ConfigError("format must be markdown or annotations")

    return config


@dataclass
class Project:
    root: Path
    config: dict
    book: Book
    files: list[Path] = field(default_factory=list)

    @property
    def source_format(self) -> str:
        return self.book.source_format

    def to_dict(self) -> dict:
        return {
            "root": str(self.root),
            "format": self.source_format,
            "book": self.book.to_dict(),
            "stats": self.book.stats(),
            "files": [str(p.relative_to(self.root)) for p in self.files],
        }


def read_yaml(path: Path) -> dict:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except YAMLError as error:
        raise ConfigError(f"{path.name}: {error}") from error
    return data or {}


def write_yaml(path: Path, data: dict) -> None:
    # Keep key order and quote nothing that does not need quotes.
    text = yaml.safe_dump(data, sort_keys=False, allow_unicode=True, width=88)
    path.write_text(text, encoding="utf-8")
