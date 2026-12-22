"""Add the public QR menu fields (allergens, ingredients) to Item.

`create_custom_fields` only runs automatically via `after_install`, which
does not touch existing sites, so this patch applies the Item field
definitions idempotently on `bench migrate`.
"""

from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

from ury.setup_customizations import get_custom_fields


def execute():
	fields = get_custom_fields().get("Item")
	if not fields:
		return
	create_custom_fields({"Item": fields}, update=True)
