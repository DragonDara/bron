"""Resolve public menu themes within the owning restaurant's scope."""

import json
import re
import unicodedata

import frappe
from frappe import _

FONT_FIELD_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9 -]{0,79}")
COLOR_VALUE_PATTERN = re.compile(r"#[0-9A-Fa-f]{6}")


def get_public_menu_theme_values(font_theme, color_theme, restaurant_name):
	selected = {"FONT": font_theme, "COLOR": color_theme}
	if not any(selected.values()):
		return {"font": None, "color": None}

	rows = frappe.get_all(
		"URY Menu Theme",
		filters={"theme_type": ["in", list(selected)]},
		fields=["theme_name", "theme_type", "restaurant", "theme_json"],
		order_by="modified desc",
	)
	themes = {}
	for theme_type, theme_name in selected.items():
		key = "font" if theme_type == "FONT" else "color"
		theme = _find_public_menu_theme(rows, theme_name, theme_type, restaurant_name)
		themes[key] = (
			{"name": theme.theme_name, "value": json.loads(theme.theme_json)}
			if theme
			else None
		)
	return themes


def resolve_public_menu_theme(
	theme_name: str | None, theme_type: str, restaurant_name: str
) -> frappe._dict | None:
	if not isinstance(theme_name, str) or not theme_name:
		return None

	rows = frappe.get_all(
		"URY Menu Theme",
		filters={"theme_type": theme_type},
		fields=["theme_name", "theme_type", "restaurant", "theme_json"],
		order_by="modified desc",
	)
	return _find_public_menu_theme(rows, theme_name, theme_type, restaurant_name)


def _find_public_menu_theme(
	rows: list[frappe._dict],
	theme_name: str | None,
	theme_type: str,
	restaurant_name: str,
) -> frappe._dict | None:
	if not isinstance(theme_name, str) or not theme_name:
		return None

	available = [
		row for row in rows if row.restaurant in (restaurant_name, None, "")
	]
	for scope in (restaurant_name, None, ""):
		scoped = [row for row in available if row.restaurant == scope]
		theme = next((row for row in scoped if row.theme_name == theme_name), None)
		if theme:
			return theme

	legacy_name = _legacy_theme_name(theme_name, theme_type)
	normalized_name = _normalize_theme_name(legacy_name)
	for scope in (restaurant_name, None, ""):
		scoped = [row for row in available if row.restaurant == scope]
		theme = next(
			(
				row
				for row in scoped
				if _normalize_theme_name(row.theme_name) == normalized_name
			),
			None,
		)
		if theme:
			return theme

	# Biztro layouts reference custom themes by the id stored inside the theme JSON.
	for scope in (restaurant_name, None, ""):
		scoped = [row for row in available if row.restaurant == scope]
		theme = next((row for row in scoped if theme_json_id(row.theme_json) == theme_name), None)
		if theme:
			return theme
	return None


def theme_json_id(theme_json) -> str | None:
	try:
		value = json.loads(theme_json)
	except (TypeError, ValueError):
		return None
	theme_id = value.get("id") if isinstance(value, dict) else None
	return theme_id if isinstance(theme_id, str) and theme_id else None


def _legacy_theme_name(theme_name: str, theme_type: str) -> str:
	if theme_type != "COLOR":
		return theme_name

	match = re.fullmatch(r"(.+)_(LIGHT|DARK)", theme_name, re.IGNORECASE)
	if not match:
		return theme_name
	if match.group(2).upper() == "DARK":
		return f"{match.group(1)} OSCURO"
	return match.group(1)


def _normalize_theme_name(theme_name: str) -> str:
	normalized = unicodedata.normalize("NFKD", theme_name)
	without_marks = "".join(char for char in normalized if not unicodedata.combining(char))
	return re.sub(r"[^a-z0-9]", "", without_marks.casefold())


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
