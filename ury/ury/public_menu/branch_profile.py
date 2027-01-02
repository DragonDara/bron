"""Keep the public menu profile (URY Restaurant) in step with its Branch.

Restaurant settings live on Branch. The public QR menu still keeps its own
data (slug, contacts, published layout) on URY Restaurant, so the record stays
as the branch's public profile and follows the active menu chosen on Branch.
"""

import frappe

from ury.ury.public_menu.cache import invalidate_public_menu_cache


def on_branch_change(doc, method=None):
	before = doc.get_doc_before_save()
	menu = doc.get("custom_active_menu")
	if before and before.get("custom_active_menu") == menu:
		return
	sync_public_profile(doc.name, menu)


def sync_public_profile(branch, menu):
	"""Point the branch's public profiles at ``menu``; create the first one."""
	restaurants = frappe.get_all("URY Restaurant", filters={"branch": branch}, pluck="name")
	if not restaurants:
		if menu:
			_create_public_profile(branch, menu)
		return
	for restaurant in restaurants:
		frappe.db.set_value("URY Restaurant", restaurant, "active_menu", menu)
	invalidate_public_menu_cache(restaurants)


def _create_public_profile(branch, menu):
	name = f"{branch} Restaurant"
	if frappe.db.exists("URY Restaurant", name) or not frappe.has_permission("URY Restaurant", "create"):
		return
	settings = frappe.db.get_value(
		"Branch",
		branch,
		["company", "custom_invoice_series_prefix", "custom_default_room"],
		as_dict=True,
	)
	restaurant = frappe.new_doc("URY Restaurant")
	restaurant.update(
		{
			"branch": branch,
			"company": settings.company,
			"invoice_series_prefix": settings.custom_invoice_series_prefix,
			"default_room": settings.custom_default_room,
			"active_menu": menu,
		}
	)
	restaurant.name = name
	# The mandatory fields are settings that now live on Branch and may be empty there.
	restaurant.flags.ignore_mandatory = True
	restaurant.insert()
