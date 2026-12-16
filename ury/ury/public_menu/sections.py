"""Section data for public-menu management."""

from collections import Counter

import frappe
from frappe import _

from ury.ury.public_menu.translations import SUPPORTED_LOCALES, get_public_translations


def get_public_menu_sections(menu_name):
	"""Return courses used by a menu, with counts matching its visible catalog."""
	if not menu_name:
		return []

	menu_rows = frappe.get_all(
		"URY Menu Item",
		filters={"parent": menu_name, "parenttype": "URY Menu"},
		fields=["item", "course", "disabled"],
		order_by="idx asc",
	)
	course_names = list(dict.fromkeys(row.course for row in menu_rows if row.course))
	if not course_names:
		return []

	active_rows = [row for row in menu_rows if not row.disabled]
	item_codes = list(dict.fromkeys(row.item for row in active_rows if row.item))
	enabled_item_codes = set()
	variant_codes = set()
	if item_codes:
		enabled_item_codes = set(
			frappe.get_all(
				"Item",
				filters={"name": ["in", item_codes], "disabled": 0},
				pluck="name",
			)
		)
		variant_links = frappe.get_all(
			"POS Item Variants",
			filters={"parent": ["in", item_codes], "parenttype": "Item"},
			fields=["item"],
		)
		variant_codes = {
			link.item for link in variant_links if link.item in enabled_item_codes
		}

	item_counts = Counter(
		row.course
		for row in active_rows
		if row.course and row.item in enabled_item_codes and row.item not in variant_codes
	)
	courses = frappe.get_all(
		"URY Menu Course",
		filters={"name": ["in", course_names]},
		fields=["name", "course", "public_cover_image", "public_sort_order"],
		order_by="public_sort_order asc, course asc",
	)
	course_translations, _ = get_public_translations([], course_names, None)

	return [
		{
			"name": course.name,
			"course": course.course,
			"cover_image": course.public_cover_image,
			"sort_order": course.public_sort_order or 0,
			"item_count": item_counts.get(course.name, 0),
			"translations": {
				locale: course_translations["courses"]
				.get(course.name, {})
				.get(locale, {})
				.get("name", "")
				for locale in SUPPORTED_LOCALES
			},
		}
		for course in courses
	]


def assert_user_can_manage_shared_course(course_name):
	"""Prevent scoped managers from changing a course used by other restaurants."""
	menu_names = frappe.get_all(
		"URY Menu Item",
		filters={"course": course_name, "parenttype": "URY Menu"},
		pluck="parent",
	)
	if not menu_names:
		frappe.throw(
			_("This section is not used by an active restaurant menu."),
			frappe.PermissionError,
		)

	restaurants = frappe.get_all(
		"URY Restaurant",
		filters={"active_menu": ["in", list(set(menu_names))]},
		pluck="name",
	)
	if not restaurants:
		frappe.throw(
			_("This section is not used by an active restaurant menu."),
			frappe.PermissionError,
		)

	for restaurant_name in restaurants:
		restaurant = frappe.get_doc("URY Restaurant", restaurant_name)
		if not frappe.has_permission("URY Restaurant", "write", doc=restaurant):
			frappe.throw(
				_("This section is shared with restaurants you cannot manage."),
				frappe.PermissionError,
			)
