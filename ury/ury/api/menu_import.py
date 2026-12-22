"""Protected CSV import/export of the items on a restaurant's active menu."""

import frappe
from frappe import _

from ury.ury.api.public_menu_admin import get_manageable_restaurant
from ury.ury.public_menu.importers.csv_commit import (
	commit_items,
	export_rows,
	get_restaurant_currency,
	preview_items,
)
from ury.ury.public_menu.importers.csv_items import (
	CsvFormatError,
	group_rows,
	parse_menu_csv,
	render_csv,
	template_rows,
	validate_rows,
)


@frappe.whitelist()
def get_menu_import_template():
	return {"file_name": "menu-items-template.csv", "csv": render_csv(template_rows())}


@frappe.whitelist()
def export_menu_items_csv(restaurant):
	restaurant_doc = get_manageable_restaurant(restaurant, "read")
	if not frappe.has_permission("URY Menu", "read"):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	return {
		"file_name": f"{frappe.scrub(restaurant)}-menu-items.csv",
		"csv": render_csv(export_rows(restaurant_doc)),
	}


@frappe.whitelist(methods=["POST"])
def preview_menu_csv_import(restaurant, csv_content):
	restaurant_doc = get_manageable_restaurant(restaurant, "write")
	parsed = _parse_and_validate(restaurant_doc, csv_content)
	if parsed["errors"]:
		return {
			"valid": False,
			"source": parsed["source"],
			"row_count": parsed["row_count"],
			"errors": parsed["errors"],
		}
	preview = preview_items(restaurant_doc, parsed["items"])
	return {
		"valid": True,
		"source": parsed["source"],
		"row_count": parsed["row_count"],
		"errors": [],
		**preview,
	}


@frappe.whitelist(methods=["POST"])
def commit_menu_csv_import(restaurant, csv_content):
	restaurant_doc = get_manageable_restaurant(restaurant, "write")
	parsed = _parse_and_validate(restaurant_doc, csv_content)
	if parsed["errors"]:
		frappe.throw(
			_("The CSV contains invalid rows. Preview the file and fix them before importing."),
			frappe.ValidationError,
		)
	result = commit_items(restaurant_doc, parsed["items"])
	return {"source": parsed["source"], "row_count": parsed["row_count"], **result}


def _parse_and_validate(restaurant_doc, csv_content):
	"""Re-parse the file on every call; the client's preview is never trusted."""
	try:
		rows, source = parse_menu_csv(csv_content)
	except CsvFormatError as exc:
		frappe.throw(_file_error_message(exc), frappe.ValidationError)

	valid_rows, errors = validate_rows(rows, get_restaurant_currency(restaurant_doc))
	return {
		"source": source,
		"row_count": len(rows),
		"items": group_rows(valid_rows),
		"errors": [
			{
				"row": error["row"],
				"errors": [
					{"code": code, "message": _row_error_message(code)} for code in error["errors"]
				],
			}
			for error in errors
		],
	}


def _file_error_message(error):
	code = error.code
	if code == "empty_file":
		return _("The CSV file is empty.")
	if code == "file_too_large":
		return _("The CSV file is too large.")
	if code == "too_many_rows":
		return _("The CSV may contain no more than {0} rows.").format(error.context["limit"])
	if code == "missing_columns":
		return _("The CSV must contain at least the name and price columns.")
	if code == "invalid_encoding":
		return _("The CSV must be UTF-8 encoded.")
	return _("The CSV could not be read.")


def _row_error_message(code):
	messages = {
		"name_required": _("Name is required."),
		"name_invalid": _("Name is too long or contains unsupported characters."),
		"variant_invalid": _("Variant is too long or contains unsupported characters."),
		"category_invalid": _("Category is too long or contains unsupported characters."),
		"external_id_invalid": _("External ID is too long or contains unsupported characters."),
		"description_invalid": _("Description is too long."),
		"price_required": _("Price is required."),
		"price_invalid": _("Price must be a non-negative number."),
		"currency_invalid": _("Currency must be a three-letter code."),
		"currency_mismatch": _("Currency does not match the restaurant's currency."),
		"image_invalid": _("Image must be an https URL."),
	}
	return messages.get(code, _("Invalid value."))
