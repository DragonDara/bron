"""Backfill immutable theme values for menus already published."""

import json

import frappe


def execute():
	menus = frappe.get_all(
		"URY Public Menu",
		filters={"status": "Published"},
		fields=[
			"name",
			"restaurant",
			"published_font_theme",
			"published_color_theme",
			"published_font_theme_json",
			"published_color_theme_json",
		],
	)
	theme_names = sorted(
		{
			name
			for menu in menus
			for name in (menu.published_font_theme, menu.published_color_theme)
			if name
		}
	)
	if not theme_names:
		return

	rows = frappe.get_all(
		"URY Menu Theme",
		filters={
			"theme_name": ["in", theme_names],
			"theme_type": ["in", ["FONT", "COLOR"]],
		},
		fields=["theme_name", "theme_type", "restaurant", "theme_json"],
		order_by="modified desc",
	)
	themes_by_key = {}
	for row in rows:
		themes_by_key.setdefault((row.theme_type, row.theme_name), []).append(row)

	for menu in menus:
		updates = {}
		for theme_type, theme_name, snapshot_field in (
			("FONT", menu.published_font_theme, "published_font_theme_json"),
			("COLOR", menu.published_color_theme, "published_color_theme_json"),
		):
			if not theme_name or menu.get(snapshot_field):
				continue
			matches = themes_by_key.get((theme_type, theme_name), [])
			theme = next(
				(row for row in matches if row.restaurant == menu.restaurant),
				None,
			) or next((row for row in matches if row.restaurant in (None, "")), None)
			if theme:
				updates[snapshot_field] = json.dumps(
					json.loads(theme.theme_json),
					ensure_ascii=False,
					separators=(",", ":"),
				)
		if updates:
			frappe.db.set_value(
				"URY Public Menu",
				menu.name,
				updates,
				update_modified=False,
			)
