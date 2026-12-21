"""Add POS Invoice ``custom_apply_service_charge`` for Manual service charge mode."""

from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

from ury.setup_customizations import get_custom_fields


def execute():
	wanted = {"custom_apply_service_charge"}
	fields = [
		field
		for field in get_custom_fields().get("POS Invoice") or []
		if field.get("fieldname") in wanted
	]
	if not fields:
		return
	create_custom_fields({"POS Invoice": fields}, update=True)
