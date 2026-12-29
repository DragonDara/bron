"""Edit the catalog behind a public menu from its editor.

Prices, categories and availability live on the restaurant's active `URY Menu`
(which also feeds the POS price list); names, descriptions and allergens live on
`Item`. Every write goes through the documents, under the caller's permissions.
"""

import json

import frappe
from frappe import _
from frappe.utils import cint, flt

from ury.ury.api.public_menu_admin import assert_public_menu_permission, get_manageable_restaurant
from ury.ury.public_menu.catalog import public_description

MAX_CHANGES = 500
MENU_FIELDS = {"rate", "course", "disabled", "special_dish", "hide_in_public_menu"}
ITEM_FIELDS = {"name": "item_name", "description": "description", "allergens": "custom_allergens"}


@frappe.whitelist()
def list_public_menu_items(restaurant):
	assert_public_menu_permission("URY Public Menu", "read")
	restaurant_doc = get_manageable_restaurant(restaurant, "read")
	menu_name = _active_menu_name(restaurant_doc)
	assert_public_menu_permission("URY Menu", "read", frappe.get_doc("URY Menu", menu_name))
	assert_public_menu_permission("Item", "read")

	rows = _menu_rows(menu_name)
	codes = [row.item for row in rows]
	items = {item.name: item for item in _get_items(codes)}
	rates = {row.item: flt(row.rate) for row in rows}
	variants = _variant_codes(codes)
	variant_codes = {code for codes_ in variants.values() for code in codes_}

	result = []
	for row in rows:
		item = items.get(row.item)
		if not item or row.item in variant_codes:
			continue
		result.append(
			{
				"item_code": row.item,
				"name": item.item_name,
				"description": public_description(item) or "",
				"allergens": item.get("custom_allergens") or "",
				"course": row.course or "",
				"rate": flt(row.rate),
				"disabled": cint(row.disabled),
				"special_dish": cint(row.special_dish),
				"hide_in_public_menu": cint(row.hide_in_public_menu),
				"variants": [
					{"item_code": code, "name": items[code].item_name, "rate": rates[code]}
					for code in variants.get(row.item, [])
					if code in items
				],
			}
		)

	return {
		"can_edit_menu": bool(frappe.has_permission("URY Menu", "write", menu_name)),
		"can_edit_items": bool(frappe.has_permission("Item", "write")),
		"courses": frappe.get_all("URY Menu Course", pluck="name", order_by="name asc"),
		"items": result,
	}


@frappe.whitelist(methods=["POST"])
def update_public_menu_items(restaurant, changes):
	assert_public_menu_permission("URY Public Menu", "write")
	restaurant_doc = get_manageable_restaurant(restaurant, "read")
	menu_name = _active_menu_name(restaurant_doc)
	rows = {row.item: row for row in _menu_rows(menu_name)}
	variants = _variant_codes(list(rows))
	items = {item.name: item for item in _get_items(list(rows))}

	item_updates = {}
	menu_updates = {}
	for change in _parse_changes(changes):
		code = change.pop("item_code", None)
		if code not in rows:
			frappe.throw(_("Item {0} is not on the restaurant's menu.").format(code), frappe.ValidationError)
		for variant in change.pop("variants", []):
			variant_code = variant.pop("item_code", None)
			if variant_code not in variants.get(code, []) or variant_code not in rows:
				frappe.throw(_("Unknown item variant."), frappe.ValidationError)
			_collect(variant_code, variant, items, item_updates, menu_updates, rows)
		_collect(code, change, items, item_updates, menu_updates, rows)

	# Items first: saving an Item rewrites menu row names, so the menu is loaded afterwards.
	for code, values in item_updates.items():
		item = frappe.get_doc("Item", code)
		assert_public_menu_permission("Item", "write", item)
		item.update(values)
		item.save()

	if menu_updates:
		menu = frappe.get_doc("URY Menu", menu_name)
		assert_public_menu_permission("URY Menu", "write", menu)
		for row in menu.items:
			if row.item in menu_updates:
				row.update(menu_updates[row.item])
		menu.save()

	return list_public_menu_items(restaurant_doc.name)


def _collect(code, change, items, item_updates, menu_updates, rows):
	"""Validate one row's changes and keep only the values that differ."""
	unknown = set(change) - MENU_FIELDS - set(ITEM_FIELDS)
	if unknown:
		frappe.throw(
			_("Unsupported item fields: {0}").format(", ".join(sorted(unknown))), frappe.ValidationError
		)

	for key, fieldname in ITEM_FIELDS.items():
		if key not in change:
			continue
		value = change[key]
		if not isinstance(value, str):
			frappe.throw(_("Item text must be text."), frappe.ValidationError)
		value = value.strip()
		if key == "name" and (not value or len(value) > 140):
			frappe.throw(_("Item name must contain 1 to 140 characters."), frappe.ValidationError)
		if len(value) > 2000:
			frappe.throw(_("Item text is too long."), frappe.ValidationError)
		if value != (items[code].get(fieldname) or ""):
			item_updates.setdefault(code, {})[fieldname] = value

	row = rows[code]
	for key in MENU_FIELDS & set(change):
		value = change[key]
		if key == "rate":
			if isinstance(value, bool) or not isinstance(value, int | float) or value < 0 or value != value:
				frappe.throw(_("Price must be a positive number."), frappe.ValidationError)
			value = flt(value)
			current = flt(row.rate)
		elif key == "course":
			if value and not frappe.db.exists("URY Menu Course", value):
				frappe.throw(_("Unknown menu section."), frappe.ValidationError)
			value, current = value or None, row.course or None
		else:
			value, current = cint(bool(value)), cint(row.get(key))
		if value != current:
			menu_updates.setdefault(code, {})[key] = value


def _parse_changes(changes):
	if isinstance(changes, str):
		try:
			changes = json.loads(changes)
		except ValueError:
			frappe.throw(_("Changes must be a JSON list."), frappe.ValidationError)
	if (
		not isinstance(changes, list)
		or len(changes) > MAX_CHANGES
		or not all(isinstance(change, dict) for change in changes)
	):
		frappe.throw(_("Changes must be a JSON list."), frappe.ValidationError)
	for change in changes:
		variants = change.get("variants", [])
		if not isinstance(variants, list) or not all(isinstance(entry, dict) for entry in variants):
			frappe.throw(_("Changes must be a JSON list."), frappe.ValidationError)
	return changes


def _active_menu_name(restaurant_doc):
	if not restaurant_doc.active_menu:
		frappe.throw(_("The restaurant has no active menu."), frappe.ValidationError)
	return restaurant_doc.active_menu


def _menu_rows(menu_name):
	return frappe.get_all(
		"URY Menu Item",
		filters={"parent": menu_name, "parenttype": "URY Menu"},
		fields=["item", "rate", "course", "disabled", "special_dish", "hide_in_public_menu"],
		order_by="idx asc",
	)


def _get_items(codes):
	fields = ["name", "item_name", "description"]
	if frappe.get_meta("Item").has_field("custom_allergens"):
		fields.append("custom_allergens")
	return frappe.get_all("Item", filters={"name": ["in", codes or [""]]}, fields=fields)


def _variant_codes(codes):
	variants = {}
	for link in frappe.get_all(
		"POS Item Variants",
		filters={"parent": ["in", codes or [""]], "parenttype": "Item"},
		fields=["parent", "item"],
		order_by="idx asc",
	):
		if link.item in codes:
			variants.setdefault(link.parent, []).append(link.item)
	return variants
