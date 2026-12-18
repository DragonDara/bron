"""Kami menu export support for the CSV item importer (port of kami-menu-csv.ts)."""

import re
from urllib.parse import urlparse

KAMI_THUMBNAIL_BASE_URL = (
	"https://kamigroup.fra1.cdn.digitaloceanspaces.com/kami/prod/menuItemThumbnails/"
)
KAMI_REQUIRED_HEADERS = ("item_id", "item_ru", "price_kzt")
_SAFE_FILENAME = re.compile(r"^[a-zA-Z0-9._-]+$")


def normalize_header(value):
	return (value or "").lstrip("\ufeff").strip().lower()


def is_kami_csv(fields):
	"""Identify Kami exports by their provider-specific core columns."""
	headers = {normalize_header(field) for field in fields or []}
	return all(header in headers for header in KAMI_REQUIRED_HEADERS)


def build_kami_thumbnail_url(value):
	"""Turn a Kami image filename into its public thumbnail URL.

	Absolute URLs and unrecognised values are returned unchanged so the
	canonical validation reports them.
	"""
	image = (value or "").strip()
	if not image:
		return None
	if urlparse(image).scheme:
		return image

	stem, dot, extension = image.rpartition(".")
	if not dot or not stem or not extension or not _SAFE_FILENAME.match(image):
		return image
	return f"{KAMI_THUMBNAIL_BASE_URL}{stem}_thumb.{extension}"


def normalize_kami_row(row):
	"""Map a Kami export row to the canonical item CSV fields."""
	kami = {normalize_header(key): value for key, value in row.items() if key is not None}

	def text(key):
		return (kami.get(key) or "").strip() or None

	return {
		"name": text("item_ru"),
		"description": text("description_ru"),
		"price": text("price_kzt"),
		"category": text("category_ru"),
		"currency": "KZT",
		"image": build_kami_thumbnail_url(kami.get("image")),
		"external_id": text("item_id"),
	}
