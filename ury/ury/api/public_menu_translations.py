"""Scoped translation management and CSV import/export for public menus."""

import csv
import io
import json

import frappe
from frappe import _

from ury.ury.api.public_menu_admin import (
	assert_public_menu_permission,
	get_manageable_restaurant,
)
from ury.ury.public_menu.cache import invalidate_public_menu_cache
from ury.ury.public_menu.sections import assert_user_can_manage_shared_content
from ury.ury.public_menu.translations import (
	SUPPORTED_LOCALES,
	get_menu_translation_sources,
)
from ury.ury.public_menu.translations import upsert_public_menu_translation as save_translation

CSV_COLUMNS = (
	"type",
	"id",
	"source_name",
	"source_description",
	"translated_name",
	"translated_description",
)
CSV_TYPES = {"item", "variant", "category"}
CSV_ALIASES = {
	"type": ("type", "тип", "tipo"),
	"id": ("id",),
	"source_name": (
		"source_name",
		"source name",
		"sourcename",
		"исходное название",
		"nombre original",
	),
	"source_description": (
		"source_description",
		"source description",
		"sourcedescription",
		"исходное описание",
		"descripción original",
		"descripcion original",
	),
	"translated_name": (
		"translated_name",
		"translated name",
		"translatedname",
		"перевод названия",
		"nombre traducido",
	),
	"translated_description": (
		"translated_description",
		"translated description",
		"translateddescription",
		"перевод описания",
		"descripción traducida",
		"descripcion traducida",
	),
}
MAX_CSV_BYTES = 2 * 1024 * 1024
MAX_CSV_ROWS = 5000
FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
TRANSLATED_COLUMNS = ("translated_name", "translated_description")


def _escape_cell(value):
	text = "" if value is None else str(value)
	# A leading apostrophe stops spreadsheets from evaluating the cell as a formula.
	return "'" + text if text.startswith(FORMULA_PREFIXES) else text


def _unescape_cell(value):
	if isinstance(value, str) and value.startswith("'") and value[1:].startswith(FORMULA_PREFIXES):
		return value[1:]
	return value


@frappe.whitelist()
def list_public_menu_translations(restaurant):
	assert_public_menu_permission("URY Public Menu", "read")
	restaurant_doc = get_manageable_restaurant(restaurant, "read")
	return get_menu_translation_sources(restaurant_doc.active_menu)


@frappe.whitelist(methods=["POST"])
def upsert_public_menu_translation(restaurant, entity_type, entity_id, locale, translation):
	assert_public_menu_permission("URY Public Menu", "write")
	restaurant_doc = get_manageable_restaurant(restaurant, "write")
	locale = _validate_locale(locale)
	source = _find_source(
		get_menu_translation_sources(restaurant_doc.active_menu),
		entity_type,
		entity_id,
	)
	values = _parse_translation(translation, entity_type)
	_assert_shared_source_access(entity_type, entity_id)
	save_translation(
		_reference_doctype(entity_type),
		entity_id,
		locale,
		values["name_text"],
		values["description_text"],
	)
	return _with_translation(source, locale, values)


@frappe.whitelist()
def export_public_menu_translations(restaurant, locale):
	assert_public_menu_permission("URY Public Menu", "read")
	restaurant_doc = get_manageable_restaurant(restaurant, "read")
	locale = _validate_locale(locale)
	rows = get_menu_translation_sources(restaurant_doc.active_menu)
	output = io.StringIO(newline="")
	writer = csv.DictWriter(output, fieldnames=CSV_COLUMNS, lineterminator="\n")
	writer.writeheader()
	for row in rows:
		translated = row["translations"].get(locale, {})
		writer.writerow(
			{
				"type": row["type"],
				"id": row["id"],
				"source_name": _escape_cell(row["source_name"]),
				"source_description": _escape_cell(row["source_description"]),
				"translated_name": _escape_cell(translated.get("name", "")),
				"translated_description": _escape_cell(translated.get("description", "")),
			}
		)
	return {"file_name": f"{frappe.scrub(restaurant)}-{locale}-translations.csv", "csv": "\ufeff" + output.getvalue()}


@frappe.whitelist(methods=["POST"])
def import_public_menu_translations(restaurant, locale, csv_content):
	assert_public_menu_permission("URY Public Menu", "write")
	restaurant_doc = get_manageable_restaurant(restaurant, "write")
	locale = _validate_locale(locale)
	rows = _parse_csv(csv_content)
	sources = get_menu_translation_sources(restaurant_doc.active_menu)
	sources_by_key = {(row["type"], row["id"]): row for row in sources}
	valid_rows = []
	failed_rows = []

	for row_number, raw_row in enumerate(rows, start=1):
		row = _normalize_csv_row(raw_row)
		translated_name = (row.get("translated_name") or "").strip()
		if not translated_name:
			continue

		entity_type = (row.get("type") or "").strip().lower()
		entity_id = (row.get("id") or "").strip()
		if entity_type not in CSV_TYPES:
			failed_rows.append(_failed_row(row_number, entity_type, entity_id, _("Unknown translation type.")))
			continue
		if not entity_id:
			failed_rows.append(_failed_row(row_number, entity_type, entity_id, _("Translation ID is required.")))
			continue
		if (entity_type, entity_id) not in sources_by_key:
			failed_rows.append(
				_failed_row(
					row_number,
					entity_type,
					entity_id,
					_("This item or section is not in the restaurant's active menu."),
				)
			)
			continue

		valid_rows.append(
			{
				"type": entity_type,
				"id": entity_id,
				"name_text": translated_name,
				"description_text": (row.get("translated_description") or "").strip() or None,
			}
		)

	if len(rows) > MAX_CSV_ROWS:
		frappe.throw(
			_("CSV may contain no more than {0} rows.").format(MAX_CSV_ROWS),
			frappe.ValidationError,
		)

	if valid_rows:
		affected_restaurants = assert_user_can_manage_shared_content(
			item_names={
				row["id"] for row in valid_rows if row["type"] in {"item", "variant"}
			},
			course_names={row["id"] for row in valid_rows if row["type"] == "category"},
		)
		previous_skip = getattr(
			frappe.flags,
			"skip_public_menu_translation_cache_hook",
			False,
		)
		frappe.flags.skip_public_menu_translation_cache_hook = True
		try:
			for row in valid_rows:
				if row["type"] == "category":
					row["description_text"] = None
				save_translation(
					_reference_doctype(row["type"]),
					row["id"],
					locale,
					row["name_text"],
					row["description_text"],
				)
		finally:
			frappe.flags.skip_public_menu_translation_cache_hook = previous_skip
		invalidate_public_menu_cache(affected_restaurants)

	counts = {
		entity_type: sum(1 for row in valid_rows if row["type"] == entity_type)
		for entity_type in CSV_TYPES
	}
	return {
		"success": {
			"locale": locale,
			"count": len(valid_rows),
			"item_count": counts["item"],
			"variant_count": counts["variant"],
			"category_count": counts["category"],
		},
		"failed_rows": failed_rows,
	}


def _validate_locale(locale):
	if locale not in SUPPORTED_LOCALES:
		frappe.throw(_("Unsupported public menu locale."), frappe.ValidationError)
	return locale


def _parse_translation(translation, entity_type):
	if isinstance(translation, str):
		try:
			translation = json.loads(translation)
		except (TypeError, ValueError):
			frappe.throw(_("Translation must be a JSON object."), frappe.ValidationError)
	if not isinstance(translation, dict):
		frappe.throw(_("Translation must be a JSON object."), frappe.ValidationError)

	allowed_fields = {"name_text", "description_text"}
	unknown_fields = set(translation).difference(allowed_fields)
	if unknown_fields:
		frappe.throw(
			_("Unsupported translation fields: {0}").format(", ".join(sorted(unknown_fields))),
			frappe.ValidationError,
		)
	values = {}
	for fieldname in allowed_fields:
		value = translation.get(fieldname)
		if value is not None and not isinstance(value, str):
			frappe.throw(_("Translation fields must be text."), frappe.ValidationError)
		values[fieldname] = value.strip() or None if isinstance(value, str) else None
	if entity_type == "category" and values["description_text"]:
		frappe.throw(_("Sections support translated names only."), frappe.ValidationError)
	return values


def _find_source(sources, entity_type, entity_id):
	if not isinstance(entity_type, str) or entity_type not in CSV_TYPES:
		frappe.throw(_("Unknown translation type."), frappe.ValidationError)
	if not isinstance(entity_id, str) or not entity_id:
		frappe.throw(_("Translation ID is required."), frappe.ValidationError)
	source = next(
		(row for row in sources if row["type"] == entity_type and row["id"] == entity_id),
		None,
	)
	if not source:
		frappe.throw(
			_("This item or section is not in the restaurant's active menu."),
			frappe.PermissionError,
		)
	return source


def _assert_shared_source_access(entity_type, entity_id):
	if entity_type == "category":
		assert_user_can_manage_shared_content(course_names=[entity_id])
	else:
		assert_user_can_manage_shared_content(item_names=[entity_id])


def _reference_doctype(entity_type):
	return "URY Menu Course" if entity_type == "category" else "Item"


def _with_translation(source, locale, values):
	result = dict(source)
	translations = dict(source["translations"])
	entry = {}
	if values["name_text"]:
		entry["name"] = values["name_text"]
	if values["description_text"]:
		entry["description"] = values["description_text"]
	translations[locale] = entry
	result["translations"] = translations
	return result


def _parse_csv(csv_content):
	if not isinstance(csv_content, str):
		frappe.throw(_("CSV content must be text."), frappe.ValidationError)
	if len(csv_content.encode("utf-8")) > MAX_CSV_BYTES:
		frappe.throw(_("CSV file is too large."), frappe.ValidationError)
	try:
		reader = csv.DictReader(io.StringIO(csv_content.lstrip("\ufeff")))
		if not reader.fieldnames:
			frappe.throw(_("CSV must include a header row."), frappe.ValidationError)
		rows = [row for row in reader if any(value for value in row.values() if value)]
	except csv.Error:
		frappe.throw(_("CSV could not be parsed."), frappe.ValidationError)
	if len(rows) > MAX_CSV_ROWS:
		frappe.throw(
			_("CSV may contain no more than {0} rows.").format(MAX_CSV_ROWS),
			frappe.ValidationError,
		)
	return rows


def _normalize_csv_row(raw_row):
	aliases = {
		alias.strip().casefold(): canonical
		for canonical, names in CSV_ALIASES.items()
		for alias in names
	}
	row = {}
	for header, value in raw_row.items():
		if isinstance(header, str):
			canonical = aliases.get(header.strip().lstrip("\ufeff").casefold())
			if canonical and value is not None:
				row[canonical] = _unescape_cell(value) if canonical in TRANSLATED_COLUMNS else value
	return row


def _failed_row(row_number, entity_type, entity_id, reason):
	return {
		"row": row_number,
		"type": entity_type,
		"id": entity_id,
		"reason": reason,
	}
