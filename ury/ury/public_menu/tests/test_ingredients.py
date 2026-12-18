import unittest
from unittest.mock import patch

import frappe

from ury.ury.public_menu.ingredients import resolve_item_ingredients

MODULE = "ury.ury.public_menu.ingredients"


class TestResolveItemIngredients(unittest.TestCase):
	def test_uses_only_valid_default_boms_and_manual_fallback(self):
		items = [
			frappe._dict(
				name="MEAL",
				default_bom="BOM-MEAL",
				custom_ingredients="manual meal",
			),
			frappe._dict(
				name="INVALID",
				default_bom="BOM-DRAFT",
				custom_ingredients="manual invalid",
			),
			frappe._dict(
				name="MANUAL",
				default_bom=None,
				custom_ingredients="salt and pepper",
			),
			frappe._dict(
				name="EMPTY",
				default_bom=None,
				custom_ingredients=None,
			),
		]
		bom_items = [
			frappe._dict(parent="BOM-MEAL", item_code="RICE", idx=1),
			frappe._dict(parent="BOM-MEAL", item_code="SALT", idx=2),
			frappe._dict(parent="BOM-MEAL", item_code="RICE", idx=3),
			frappe._dict(parent="BOM-DEFAULT", item_code="ONION", idx=1),
		]
		all_rows = [
			items,
			[
				frappe._dict(
					name="BOM-MEAL",
					item="MEAL",
					docstatus=1,
					is_active=1,
				),
				frappe._dict(
					name="BOM-DRAFT",
					item="INVALID",
					docstatus=0,
					is_active=1,
				),
			],
			[
				frappe._dict(name="BOM-DEFAULT", item="INVALID"),
			],
			bom_items,
			[
				frappe._dict(name="RICE", item_name="Rice"),
				frappe._dict(name="SALT", item_name="Salt"),
				frappe._dict(name="ONION", item_name="Onion"),
			],
		]

		with (
			patch(f"{MODULE}.frappe.get_meta") as get_meta,
			patch(f"{MODULE}.frappe.get_all", side_effect=all_rows) as get_all,
		):
			get_meta.return_value.has_field.return_value = True
			ingredients, ingredient_codes = resolve_item_ingredients(["MEAL", "INVALID", "MANUAL", "EMPTY"])

		self.assertEqual(ingredients["MEAL"], ["Rice", "Salt"])
		self.assertEqual(ingredients["INVALID"], ["Onion"])
		self.assertEqual(ingredients["MANUAL"], ["salt and pepper"])
		self.assertEqual(ingredients["EMPTY"], [])
		self.assertEqual(ingredient_codes, {"RICE", "SALT", "ONION"})
		bom_item_fields = get_all.call_args_list[3].kwargs["fields"]
		self.assertEqual(bom_item_fields, ["parent", "item_code", "idx"])
