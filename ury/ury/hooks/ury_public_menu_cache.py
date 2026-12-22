"""Invalidate public menu payloads after source documents commit."""

import frappe

from ury.ury.public_menu.cache import invalidate_public_menu_cache


def on_item_change(doc, method=None):
	invalidate_public_menu_cache(_restaurants_for_items([doc.name]))


def on_bom_change(doc, method=None):
	if doc.item:
		invalidate_public_menu_cache(_restaurants_for_items([doc.item]))


def on_menu_change(doc, method=None):
	invalidate_public_menu_cache(_restaurant_names_for_menus([doc.name]))


def on_course_change(doc, method=None):
	menu_rows = frappe.get_all(
		"URY Menu Item",
		filters={"course": doc.course, "parenttype": "URY Menu"},
		fields=["parent"],
	)
	invalidate_public_menu_cache(_restaurant_names_for_menus([row.parent for row in menu_rows]))


def on_translation_change(doc, method=None):
	if getattr(frappe.flags, "skip_public_menu_translation_cache_hook", False):
		return

	if doc.reference_doctype == "URY Restaurant":
		restaurants = [doc.reference_name]
	elif doc.reference_doctype == "URY Menu Course":
		menu_rows = frappe.get_all(
			"URY Menu Item",
			filters={"course": doc.reference_name, "parenttype": "URY Menu"},
			fields=["parent"],
		)
		restaurants = _restaurant_names_for_menus([row.parent for row in menu_rows])
	elif doc.reference_doctype == "Item":
		restaurants = _restaurants_for_items([doc.reference_name])
	else:
		restaurants = []
	invalidate_public_menu_cache(restaurants)


def on_theme_change(doc, method=None):
	if doc.restaurant:
		invalidate_public_menu_cache([doc.restaurant])
		return

	menu_rows = frappe.get_all(
		"URY Public Menu",
		filters={"status": "Published"},
		fields=[
			"name",
			"restaurant",
			"published_font_theme",
			"published_color_theme",
		],
	)
	menu_names = [
		row.name
		for row in menu_rows
		if doc.theme_name in (row.published_font_theme, row.published_color_theme)
	]
	if menu_names:
		restaurants = frappe.get_all(
			"URY Restaurant",
			filters={"active_public_menu": ["in", menu_names]},
			fields=["name"],
		)
		invalidate_public_menu_cache([row.name for row in restaurants])


def on_public_menu_change(doc, method=None):
	invalidate_public_menu_cache([doc.restaurant])


def on_restaurant_change(doc, method=None):
	invalidate_public_menu_cache([doc.name])


def on_address_change(doc, method=None):
	restaurants = frappe.get_all(
		"URY Restaurant",
		filters={"address": doc.name},
		fields=["name"],
	)
	invalidate_public_menu_cache([row.name for row in restaurants])


def on_operating_schedule_change(doc, method=None):
	restaurants = frappe.get_all(
		"URY Restaurant",
		filters={"branch": doc.branch},
		fields=["name"],
	)
	invalidate_public_menu_cache([row.name for row in restaurants])


def _restaurants_for_items(item_codes):
	item_codes = list(dict.fromkeys(code for code in item_codes if code))
	if not item_codes:
		return []

	related_codes = set(item_codes)
	bom_items = frappe.get_all(
		"BOM Item",
		filters={"item_code": ["in", item_codes], "parenttype": "BOM"},
		fields=["parent"],
	)
	bom_names = list(dict.fromkeys(row.parent for row in bom_items if row.parent))
	if bom_names:
		boms = frappe.get_all(
			"BOM",
			filters={"name": ["in", bom_names]},
			fields=["item"],
		)
		related_codes.update(bom.item for bom in boms if bom.item)

	menu_rows = frappe.get_all(
		"URY Menu Item",
		filters={
			"item": ["in", list(related_codes)],
			"parenttype": "URY Menu",
		},
		fields=["parent"],
	)
	return _restaurant_names_for_menus([row.parent for row in menu_rows if row.parent])


def _restaurant_names_for_menus(menu_names):
	menu_names = list(dict.fromkeys(name for name in menu_names if name))
	if not menu_names:
		return []
	restaurants = frappe.get_all(
		"URY Restaurant",
		filters={"active_menu": ["in", menu_names]},
		fields=["name"],
	)
	return [restaurant.name for restaurant in restaurants]
