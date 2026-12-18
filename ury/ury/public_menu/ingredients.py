"""Resolve public ingredient names without exposing BOM costing data."""

import frappe


def resolve_item_ingredients(item_codes):
	"""Return item-code -> public ingredient names and referenced ingredient codes."""
	item_codes = list(dict.fromkeys(code for code in item_codes if code))
	if not item_codes:
		return {}, set()

	item_fields = ["name", "default_bom"]
	if frappe.get_meta("Item").has_field("custom_ingredients"):
		item_fields.append("custom_ingredients")

	items = frappe.get_all(
		"Item",
		filters={"name": ["in", item_codes]},
		fields=item_fields,
	)
	items_by_code = {item.name: item for item in items}

	default_bom_names = list(dict.fromkeys(item.default_bom for item in items if item.get("default_bom")))
	boms_by_name = {}
	if default_bom_names:
		default_boms = frappe.get_all(
			"BOM",
			filters={"name": ["in", default_bom_names]},
			fields=["name", "item", "docstatus", "is_active"],
		)
		boms_by_name = {bom.name: bom for bom in default_boms}

	selected_boms = {}
	for item in items:
		bom = boms_by_name.get(item.get("default_bom"))
		if bom and bom.item == item.name and bom.docstatus == 1 and bom.is_active:
			selected_boms[item.name] = bom.name

	items_without_valid_default = [code for code in item_codes if code not in selected_boms]
	if items_without_valid_default:
		fallback_boms = frappe.get_all(
			"BOM",
			filters={
				"item": ["in", items_without_valid_default],
				"is_active": 1,
				"is_default": 1,
				"docstatus": 1,
			},
			fields=["name", "item"],
			order_by="modified desc",
		)
		for bom in fallback_boms:
			selected_boms.setdefault(bom.item, bom.name)

	bom_names = list(dict.fromkeys(selected_boms.values()))
	rows_by_bom = {}
	ingredient_codes = set()
	if bom_names:
		bom_items = frappe.get_all(
			"BOM Item",
			filters={"parent": ["in", bom_names], "parenttype": "BOM"},
			fields=["parent", "item_code", "idx"],
			order_by="parent asc, idx asc",
		)
		for row in bom_items:
			if row.item_code:
				rows_by_bom.setdefault(row.parent, []).append(row.item_code)
				ingredient_codes.add(row.item_code)

	ingredient_names = {}
	if ingredient_codes:
		ingredient_items = frappe.get_all(
			"Item",
			filters={"name": ["in", list(ingredient_codes)]},
			fields=["name", "item_name"],
		)
		ingredient_names = {item.name: item.item_name for item in ingredient_items if item.item_name}

	ingredients_by_item = {}
	for item_code in item_codes:
		bom_name = selected_boms.get(item_code)
		if bom_name:
			names = []
			seen_names = set()
			for ingredient_code in rows_by_bom.get(bom_name, []):
				name = ingredient_names.get(ingredient_code)
				if name and name not in seen_names:
					names.append(name)
					seen_names.add(name)
			ingredients_by_item[item_code] = names
			continue

		manual_ingredients = items_by_code.get(item_code)
		manual_text = manual_ingredients.get("custom_ingredients") if manual_ingredients else None
		ingredients_by_item[item_code] = [manual_text.strip()] if manual_text and manual_text.strip() else []

	return ingredients_by_item, ingredient_codes
