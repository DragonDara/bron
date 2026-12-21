"""Create POS Profile service charge mode / schedule custom fields on existing sites.

``create_custom_fields`` only runs automatically via ``after_install``, which
does not touch existing sites, so this patch applies the new POS Profile field
definitions idempotently on ``bench migrate``.
"""

from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

from ury.setup_customizations import get_custom_fields


def execute():
	wanted = {
		"custom_service_charge_mode",
		"custom_service_charge_start_time",
		"custom_service_charge_end_time",
		# Refresh insert_after so percentage sits after the new schedule fields.
		"custom_service_charge_percentage",
	}
	fields = [
		field
		for field in get_custom_fields().get("POS Profile") or []
		if field.get("fieldname") in wanted
	]
	if not fields:
		return
	create_custom_fields({"POS Profile": fields}, update=True)
