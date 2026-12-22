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
	assert_user_can_manage_shared_content(course_names=[course_name])


def assert_user_can_manage_shared_item(item_name):
	"""Prevent scoped managers from changing a translation used by other restaurants."""
	assert_user_can_manage_shared_content(item_names=[item_name])


def assert_user_can_manage_shared_content(item_names=(), course_names=()):
	"""Authorize global item/course content against every restaurant using it."""
	item_names = {name for name in item_names if name}
	course_names = {name for name in course_names if name}
	scope_cache = getattr(frappe.local, "_public_menu_translation_scope_cache", {})
	if not isinstance(scope_cache, dict):
		scope_cache = {}
	cached_restaurants = set()
	for item_name in item_names:
		cached_restaurants.update(
			scope_cache.get((frappe.session.user, "Item", item_name), ())
		)
	for course_name in course_names:
		cached_restaurants.update(
			scope_cache.get((frappe.session.user, "URY Menu Course", course_name), ())
		)
	item_names = {
		item_name
		for item_name in item_names
		if (frappe.session.user, "Item", item_name) not in scope_cache
	}
	course_names = {
		course_name
		for course_name in course_names
		if (frappe.session.user, "URY Menu Course", course_name) not in scope_cache
	}
	if not item_names and not course_names:
		return sorted(cached_restaurants)

	menu_names_by_entity = {}
	if item_names:
		item_rows = frappe.get_all(
			"URY Menu Item",
			filters={
				"item": ["in", list(item_names)],
				"parenttype": "URY Menu",
			},
			fields=["parent", "item"],
		)
		for row in item_rows:
			menu_names_by_entity.setdefault(("Item", row.item), set()).add(row.parent)
	if course_names:
		course_rows = frappe.get_all(
			"URY Menu Item",
			filters={
				"course": ["in", list(course_names)],
				"parenttype": "URY Menu",
			},
			fields=["parent", "course"],
		)
		for row in course_rows:
			menu_names_by_entity.setdefault(("URY Menu Course", row.course), set()).add(
				row.parent
			)

	found_items = {
		name for doctype, name in menu_names_by_entity if doctype == "Item"
	}
	found_courses = {
		name for doctype, name in menu_names_by_entity if doctype == "URY Menu Course"
	}
	missing = item_names.difference(found_items) | course_names.difference(found_courses)
	if missing:
		frappe.throw(
			_("Menu content is not used by an active restaurant menu."),
			frappe.PermissionError,
		)

	all_menu_names = set().union(*menu_names_by_entity.values()) if menu_names_by_entity else set()
	restaurants_by_menu = {}
	if all_menu_names:
		restaurants = frappe.get_all(
			"URY Restaurant",
			filters={"active_menu": ["in", list(all_menu_names)]},
			fields=["name", "active_menu"],
		)
		for restaurant in restaurants:
			restaurants_by_menu.setdefault(restaurant.active_menu, []).append(restaurant.name)

	entity_restaurants = {}
	for entity, used_menus in menu_names_by_entity.items():
		restaurant_names = {
			restaurant_name
			for menu_name in used_menus
			for restaurant_name in restaurants_by_menu.get(menu_name, [])
		}
		if not restaurant_names:
			label = _("section") if entity[0] == "URY Menu Course" else _("item")
			frappe.throw(
				_("This {0} is not used by an active restaurant menu.").format(label),
				frappe.PermissionError,
			)
		entity_restaurants[entity] = restaurant_names

	all_restaurant_names = set().union(*entity_restaurants.values()) if entity_restaurants else set()
	for restaurant_name in all_restaurant_names:
		restaurant = frappe.get_doc("URY Restaurant", restaurant_name)
		if not frappe.has_permission("URY Restaurant", "write", doc=restaurant):
			frappe.throw(
				_("This menu content is shared with restaurants you cannot manage."),
				frappe.PermissionError,
			)

	for (doctype, name), restaurant_names in entity_restaurants.items():
		scope_cache[(frappe.session.user, doctype, name)] = restaurant_names
	frappe.local._public_menu_translation_scope_cache = scope_cache
	return sorted(cached_restaurants.union(all_restaurant_names))
