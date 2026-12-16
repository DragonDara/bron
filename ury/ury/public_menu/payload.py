"""Compose the cached, sanitized payload for a published public menu."""

import json

import frappe
from frappe import _

from ury.ury.public_menu.cache import cache_payload, get_cached_payload
from ury.ury.public_menu.catalog import build_menu_catalog
from ury.ury.public_menu.restaurant_profile import build_restaurant_profile
from ury.ury.public_menu.translations import get_public_translations


def build_public_menu_payload(restaurant_name):
	"""Build the published guest payload using an explicit public-field allowlist."""
	cached = get_cached_payload(restaurant_name)
	if cached is not None:
		return cached

	restaurant = frappe.get_doc("URY Restaurant", restaurant_name)
	if not restaurant.public_menu_enabled or not restaurant.active_public_menu:
		_not_found()

	public_menu = frappe.get_doc("URY Public Menu", restaurant.active_public_menu)
	if (
		public_menu.restaurant != restaurant.name
		or public_menu.status != "Published"
		or not public_menu.published_data
	):
		_not_found()
	if public_menu.snapshot_version != 2:
		frappe.throw(_("This public menu snapshot version is not supported."))

	layout_nodes = json.loads(public_menu.published_data)
	if not isinstance(layout_nodes, dict):
		frappe.throw(_("Published menu layout must be a JSON object."))
	if not layout_nodes:
		_not_found()

	catalog, item_codes, course_names, ingredient_item_codes = build_menu_catalog(restaurant.active_menu)
	item_codes.update(ingredient_item_codes)
	translations, locales = get_public_translations(
		item_codes,
		course_names,
		restaurant.name,
	)

	payload = {
		"restaurant": build_restaurant_profile(restaurant),
		"layout": {
			"title": public_menu.title,
			"version": public_menu.snapshot_version,
			"nodes": layout_nodes,
			"themes": _get_published_themes(public_menu, restaurant.name),
		},
		"catalog": catalog,
		"translations": translations,
		"locales": locales,
	}
	cache_payload(restaurant.name, payload)
	return payload


def _get_published_themes(public_menu, restaurant_name):
	selected = {
		"FONT": public_menu.published_font_theme,
		"COLOR": public_menu.published_color_theme,
	}
	theme_names = list(dict.fromkeys(name for name in selected.values() if name))
	if not theme_names:
		return {"font": None, "color": None}

	rows = frappe.get_all(
		"URY Menu Theme",
		filters={
			"theme_name": ["in", theme_names],
			"theme_type": ["in", list(selected)],
		},
		fields=["theme_name", "theme_type", "restaurant", "scope", "theme_json"],
		order_by="modified desc",
	)
	themes = {}
	for theme_type, theme_name in selected.items():
		if not theme_name:
			themes["font" if theme_type == "FONT" else "color"] = None
			continue

		matches = [
			row
			for row in rows
			if row.theme_type == theme_type
			and row.theme_name == theme_name
			and row.restaurant in (restaurant_name, None, "")
		]
		theme = next(
			(row for row in matches if row.restaurant == restaurant_name),
			None,
		) or next((row for row in matches if not row.restaurant), None)
		key = "font" if theme_type == "FONT" else "color"
		themes[key] = {"name": theme.theme_name, "value": json.loads(theme.theme_json)} if theme else None
	return themes


def _not_found():
	frappe.throw(_("Public menu not found."), frappe.DoesNotExistError)
