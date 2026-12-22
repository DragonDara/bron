"""Build the authorized editor payload for a public menu draft."""

import json

import frappe
from frappe import _

from ury.ury.public_menu.catalog import build_menu_catalog
from ury.ury.public_menu.restaurant_profile import build_restaurant_profile
from ury.ury.public_menu.themes import get_public_menu_theme_values
from ury.ury.public_menu.translations import get_public_translations


def build_public_menu_editor_payload(menu, restaurant):
	"""Return a sanitized live catalog and the menu's editable layout snapshot."""
	layout_source = menu.serial_data or menu.published_data
	layout_nodes = _parse_layout(layout_source) if layout_source else {}
	catalog, item_codes, course_names, ingredient_item_codes = build_menu_catalog(
		restaurant.active_menu
	)
	item_codes.update(ingredient_item_codes)
	translations, locales = get_public_translations(
		item_codes,
		course_names,
		restaurant.name,
	)

	return {
		"restaurant": build_restaurant_profile(restaurant),
		"layout": {
			"title": menu.title,
			"version": menu.snapshot_version,
			"nodes": layout_nodes,
			"themes": get_public_menu_theme_values(
				menu.font_theme,
				menu.color_theme,
				restaurant.name,
			),
		},
		"catalog": catalog,
		"translations": translations,
		"locales": locales,
	}


def _parse_layout(value):
	try:
		layout = json.loads(value)
	except (TypeError, ValueError):
		frappe.throw(_("Draft layout must contain valid JSON."), frappe.ValidationError)
	if not isinstance(layout, dict):
		frappe.throw(_("Draft layout must be a JSON object."), frappe.ValidationError)
	return layout
