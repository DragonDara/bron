"""Resolve public menu themes within the owning restaurant's scope."""

import json
import re

import frappe
from frappe import _


FONT_FIELD_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9 -]{0,79}")
COLOR_VALUE_PATTERN = re.compile(r"#[0-9A-Fa-f]{6}")


def get_public_menu_theme_values(font_theme, color_theme, restaurant_name):
	selected = {"FONT": font_theme, "COLOR": color_theme}
	theme_names = list(dict.fromkeys(name for name in selected.values() if name))
	if not theme_names:
		return {"font": None, "color": None}

	rows = frappe.get_all(
		"URY Menu Theme",
		filters={
			"theme_name": ["in", theme_names],
			"theme_type": ["in", list(selected)],
		},
		fields=["theme_name", "theme_type", "restaurant", "theme_json"],
		order_by="modified desc",
	)
	themes = {}
	for theme_type, theme_name in selected.items():
		key = "font" if theme_type == "FONT" else "color"
		if not theme_name:
			themes[key] = None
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
		themes[key] = (
			{"name": theme.theme_name, "value": json.loads(theme.theme_json)}
			if theme
			else None
		)
	return themes


def validate_public_menu_theme(theme_type, theme_json):
	if theme_type not in ("FONT", "COLOR"):
		frappe.throw(_("Theme type must be FONT or COLOR."), frappe.ValidationError)
	if isinstance(theme_json, str):
		if len(theme_json.encode("utf-8")) > 16 * 1024:
			frappe.throw(_("Theme data cannot exceed 16 KiB."), frappe.ValidationError)
		try:
			theme_json = json.loads(theme_json)
		except (TypeError, ValueError):
			frappe.throw(_("Theme data must contain valid JSON."), frappe.ValidationError)
	if not isinstance(theme_json, dict):
		frappe.throw(_("Theme data must be a JSON object."), frappe.ValidationError)

	if theme_type == "FONT":
		fields = ("fontDisplay", "fontText")
		pattern = FONT_FIELD_PATTERN
		error = _("Font names must contain only letters, numbers, spaces, and hyphens.")
	else:
		fields = ("surfaceColor", "brandColor", "accentColor", "textColor", "mutedColor")
		pattern = COLOR_VALUE_PATTERN
		error = _("Theme colors must use six-digit hexadecimal values.")

	for fieldname in fields:
		value = theme_json.get(fieldname)
		if not isinstance(value, str) or not pattern.fullmatch(value):
			frappe.throw(error, frappe.ValidationError)
	if len(json.dumps(theme_json, ensure_ascii=False).encode("utf-8")) > 16 * 1024:
		frappe.throw(_("Theme data cannot exceed 16 KiB."), frappe.ValidationError)
	return theme_json
