"""Framework-neutral parsing and grouping for the menu items CSV import.

Port of biztro's `menu-items-csv.ts` plus the grouping rules of
`bulkCreateItems`. Nothing here touches Frappe: validation returns error codes
that the API layer translates, so the rules can be unit-tested directly.
"""

import csv
import io
import re
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse

from ury.ury.public_menu.importers.kami_csv import (
	is_kami_csv,
	normalize_header,
	normalize_kami_row,
)

MAX_CSV_BYTES = 2 * 1024 * 1024
MAX_CSV_ROWS = 1000
MAX_NAME_LENGTH = 140
MAX_DESCRIPTION_LENGTH = 2000
MAX_PRICE = Decimal("999999999")
DEFAULT_VARIANT_NAME = "Regular"

CANONICAL_COLUMNS = (
	"name",
	"variant",
	"description",
	"price",
	"category",
	"currency",
	"image",
	"external_id",
)
TEMPLATE_COLUMNS = {
	"name": "name",
	"variant": "variant",
	"description": "description",
	"price": "price",
	"category": "category",
	"currency": "currency",
	"image": "image",
	"external_id": "external_id",
}

# Accepted header spellings (English, Russian and the legacy Spanish biztro ones).
HEADER_ALIASES = {
	"name": ("name", "название", "nombre"),
	"variant": ("variant", "вариант", "variante"),
	"description": ("description", "описание", "descripcion", "descripción"),
	"price": ("price", "цена", "precio"),
	"category": ("category", "категория", "categoria", "categoría"),
	"currency": ("currency", "валюта", "moneda"),
	"image": ("image", "изображение", "imagen", "foto", "photo"),
	"external_id": (
		"external_id",
		"external id",
		"externalid",
		"sku",
		"внешний ид",
		"id externo",
	),
}
_HEADER_LOOKUP = {
	normalize_header(alias): field
	for field, aliases in HEADER_ALIASES.items()
	for alias in aliases
}
_TEXT_FIELDS = ("name", "variant", "description", "category", "external_id")
_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_CURRENCY_CODE = re.compile(r"^[A-Z]{3}$")


class CsvFormatError(ValueError):
	"""Raised for a file-level problem; `code` is translated by the API layer."""

	def __init__(self, code, **context):
		super().__init__(code)
		self.code = code
		self.context = context


def parse_menu_csv(content):
	"""Parse CSV text into canonical rows.

	Returns `(rows, source)` where each row is
	`{"row": <1-based data row>, "fields": {...canonical, str or None}}`
	and `source` is `"kami"` or `"standard"`.
	"""
	text = _decode(content)
	dialect = _detect_dialect(text)
	reader = csv.reader(io.StringIO(text, newline=""), dialect)
	try:
		header = next(reader)
	except StopIteration:
		raise CsvFormatError("empty_file") from None
	header = [normalize_header(cell) for cell in header]
	source = "kami" if is_kami_csv(header) else "standard"
	if source == "standard" and not {"name", "price"}.issubset(_known(header)):
		raise CsvFormatError("missing_columns")

	rows = []
	try:
		for values in reader:
			if not any((value or "").strip() for value in values):
				continue
			if len(rows) >= MAX_CSV_ROWS:
				raise CsvFormatError("too_many_rows", limit=MAX_CSV_ROWS)
			raw = dict(zip(header, values, strict=False))
			fields = normalize_kami_row(raw) if source == "kami" else _normalize_row(raw)
			rows.append({"row": len(rows) + 1, "fields": _clean_fields(fields)})
	except csv.Error as exc:
		raise CsvFormatError("parse_error", message=str(exc)) from exc

	if not rows:
		raise CsvFormatError("empty_file")
	return rows, source


def validate_row(fields, allowed_currency=None):
	"""Return a list of error codes for one canonical row."""
	errors = []
	name = fields.get("name")
	if not name:
		errors.append("name_required")
	elif len(name) > MAX_NAME_LENGTH or _CONTROL_CHARS.search(name):
		errors.append("name_invalid")

	for field in ("variant", "category", "external_id"):
		value = fields.get(field)
		if value and (len(value) > MAX_NAME_LENGTH or _CONTROL_CHARS.search(value)):
			errors.append(f"{field}_invalid")
	description = fields.get("description")
	if description and len(description) > MAX_DESCRIPTION_LENGTH:
		errors.append("description_invalid")

	if not fields.get("price"):
		errors.append("price_required")
	elif parse_price(fields["price"]) is None:
		errors.append("price_invalid")

	currency = (fields.get("currency") or "").upper()
	if currency:
		if not _CURRENCY_CODE.match(currency):
			errors.append("currency_invalid")
		elif allowed_currency and currency != allowed_currency.upper():
			errors.append("currency_mismatch")

	image = fields.get("image")
	if image and not _is_https_url(image):
		errors.append("image_invalid")
	return errors


def parse_price(value):
	"""Parse a price such as `1 250,50` or `1,250.50`; return None when invalid."""
	text = (value or "").replace("\u00a0", "").replace(" ", "").strip()
	if not text:
		return None
	if "," in text and "." in text:
		text = text.replace(",", "")
	elif "," in text:
		text = text.replace(",", ".")
	try:
		number = Decimal(text)
		if not number.is_finite() or number < 0 or number > MAX_PRICE:
			return None
		return float(number.quantize(Decimal("0.01")))
	except InvalidOperation:
		return None


def validate_rows(rows, allowed_currency=None):
	"""Return `(valid_rows, errors)`; errors are `{"row": n, "errors": [codes]}`."""
	valid, errors = [], []
	for row in rows:
		codes = validate_row(row["fields"], allowed_currency)
		if codes:
			errors.append({"row": row["row"], "errors": codes})
		else:
			valid.append(row)
	return valid, errors


def group_rows(rows):
	"""Group validated rows into items; rows of one item become its variants."""
	groups = {}
	for row in rows:
		fields = row["fields"]
		name = fields["name"]
		key = ("ext", fields["external_id"].lower()) if fields.get("external_id") else ("name", name.lower())
		price = parse_price(fields["price"])
		group = groups.get(key)
		if group is None:
			group = groups[key] = {
				"name": name,
				"description": None,
				"category": None,
				"currency": None,
				"image": None,
				"external_id": fields.get("external_id"),
				"variants": [],
				"rows": [],
			}
		group["rows"].append(row["row"])
		for field in ("description", "category", "currency", "image"):
			if not group[field] and fields.get(field):
				group[field] = fields[field].upper() if field == "currency" else fields[field]
		group["variants"].append(
			{"name": _variant_name(fields.get("variant"), group["variants"]), "price": price}
		)
	return list(groups.values())


def render_csv(rows):
	"""Render canonical rows as UTF-8 CSV with a BOM so Excel reads Cyrillic."""
	output = io.StringIO(newline="")
	writer = csv.DictWriter(
		output,
		fieldnames=[TEMPLATE_COLUMNS[column] for column in CANONICAL_COLUMNS],
		lineterminator="\n",
	)
	writer.writeheader()
	for row in rows:
		writer.writerow(
			{
				TEMPLATE_COLUMNS[column]: _escape_cell(row.get(column), column)
				for column in CANONICAL_COLUMNS
			}
		)
	return "\ufeff" + output.getvalue()


def template_rows():
	return [
		{
			"name": "Caesar salad",
			"variant": "Regular",
			"description": "Romaine, parmesan, croutons",
			"price": "2500.00",
			"category": "Salads",
			"currency": "KZT",
			"external_id": "SALAD-001",
		},
		{
			"name": "Caesar salad",
			"variant": "Large",
			"description": "Romaine, parmesan, croutons",
			"price": "3200.00",
			"category": "Salads",
			"currency": "KZT",
			"external_id": "SALAD-001",
		},
	]


def _decode(content):
	if isinstance(content, bytes):
		if len(content) > MAX_CSV_BYTES:
			raise CsvFormatError("file_too_large")
		try:
			content = content.decode("utf-8-sig")
		except UnicodeDecodeError:
			raise CsvFormatError("invalid_encoding") from None
	elif not isinstance(content, str):
		raise CsvFormatError("empty_file")
	elif len(content.encode("utf-8")) > MAX_CSV_BYTES:
		raise CsvFormatError("file_too_large")
	return content.lstrip("\ufeff")


def _detect_dialect(text):
	first_line = text.split("\n", 1)[0]
	delimiter = max(",;\t", key=first_line.count)
	if not first_line.count(delimiter):
		delimiter = ","

	class _Dialect(csv.excel):
		pass

	_Dialect.delimiter = delimiter
	return _Dialect


def _known(header):
	return [_HEADER_LOOKUP[cell] for cell in header if cell in _HEADER_LOOKUP]


def _normalize_row(raw):
	fields = {}
	for header, value in raw.items():
		field = _HEADER_LOOKUP.get(header)
		if field:
			fields[field] = value
	return fields


def _clean_fields(fields):
	cleaned = {}
	for column in CANONICAL_COLUMNS:
		value = fields.get(column)
		value = value.strip() if isinstance(value, str) else None
		if value and column in _TEXT_FIELDS:
			value = _unescape_cell(value)
		cleaned[column] = value or None
	return cleaned


def _variant_name(raw, existing):
	base = raw or (DEFAULT_VARIANT_NAME if not existing else f"Variant {len(existing) + 1}")
	taken = {variant["name"].lower() for variant in existing}
	return f"{base} {len(existing) + 1}" if base.lower() in taken else base


def _escape_cell(value, column):
	if value is None:
		return ""
	text = str(value)
	if column in _TEXT_FIELDS and text.startswith(_FORMULA_PREFIXES):
		return "'" + text
	return text


def _unescape_cell(value):
	if value.startswith("'") and value[1:].startswith(_FORMULA_PREFIXES):
		return value[1:]
	return value


def _is_https_url(value):
	try:
		parsed = urlparse(value)
	except ValueError:
		return False
	return parsed.scheme == "https" and bool(parsed.netloc)
