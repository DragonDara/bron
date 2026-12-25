"""Write the sections guests used to get automatically into existing menu layouts.

Public menus now show only the blocks placed in the layout. Without this backfill,
layouts that relied on automatic sections would lose them for guests.
"""

import hashlib
import json

import frappe

from ury.ury.public_menu.cache import invalidate_public_menu_cache
from ury.ury.public_menu.catalog import build_menu_catalog

MARKER = "explicitSections"


def execute():
	menus = frappe.get_all(
		"URY Public Menu",
		filters={"snapshot_version": 2},
		fields=["name", "restaurant", "serial_data", "published_data"],
	)
	catalogs = {}
	changed_restaurants = set()

	for menu in menus:
		if menu.restaurant not in catalogs:
			active_menu = frappe.db.get_value("URY Restaurant", menu.restaurant, "active_menu")
			catalogs[menu.restaurant] = build_menu_catalog(active_menu)[0]

		updates = {}
		for fieldname in ("serial_data", "published_data"):
			layout = materialize_sections(menu.get(fieldname), catalogs[menu.restaurant])
			if layout:
				updates[fieldname] = layout
		if updates:
			frappe.db.set_value("URY Public Menu", menu.name, updates, update_modified=False)
			changed_restaurants.add(menu.restaurant)

	if changed_restaurants:
		invalidate_public_menu_cache(sorted(changed_restaurants))


def materialize_sections(value, catalog):
	"""Return the updated layout JSON, or None when there is nothing to change."""
	try:
		layout = json.loads(value or "")
	except (TypeError, ValueError):
		return None
	root = layout.get("ROOT") if isinstance(layout, dict) else None
	if not isinstance(root, dict) or _resolved_name(root) != "ContainerBlock":
		return None
	root_props = root.get("props") or {}
	if root_props.get(MARKER):
		return None

	placed_courses = set()
	placed_items = set()
	has_header = False
	for node in layout.values():
		props = node.get("props") or {}
		name = _resolved_name(node)
		if name == "HeaderBlock":
			has_header = True
		elif name == "CategoryBlock" and isinstance(props.get("course"), str):
			placed_courses.add(props["course"])
		elif name == "ItemBlock" and isinstance(props.get("item_code"), str):
			placed_items.add(props["item_code"])

	children = list(root.get("nodes") or [])
	if not has_header:
		children.insert(0, _add_block(layout, "HeaderBlock", _header_props()))
	for course in catalog["courses"]:
		if course["name"] not in placed_courses:
			children.append(_add_block(layout, "CategoryBlock", {"course": course["name"]}))
	course_names = {course["name"] for course in catalog["courses"]}
	for item in catalog["items"]:
		if item["course"] not in course_names and item["item_code"] not in placed_items:
			children.append(_add_block(layout, "ItemBlock", {"item_code": item["item_code"]}))

	root["nodes"] = children
	root["props"] = {**root_props, MARKER: True}
	return json.dumps(layout, ensure_ascii=False, separators=(",", ":"))


def _header_props():
	return {"showLogo": True, "showBanner": True, "showAddress": True, "showSocialMedia": True}


def _add_block(layout, name, props):
	# Derived from content so the draft and published copies get the same IDs
	# and do not look different after the backfill.
	key = json.dumps([name, props], sort_keys=True)
	node_id = f"auto-{hashlib.sha1(key.encode()).hexdigest()[:10]}"
	layout[node_id] = {
		"type": {"resolvedName": name},
		"isCanvas": False,
		"props": props,
		"displayName": name,
		"custom": {},
		"parent": "ROOT",
		"hidden": False,
		"nodes": [],
		"linkedNodes": {},
	}
	return node_id


def _resolved_name(node):
	node_type = node.get("type") if isinstance(node, dict) else None
	return node_type.get("resolvedName") if isinstance(node_type, dict) else None
