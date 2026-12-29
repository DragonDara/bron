import unittest
from unittest.mock import patch

import frappe

from ury.ury.public_menu.catalog import build_menu_catalog, public_description

MODULE = "ury.ury.public_menu.catalog"


class TestBuildMenuCatalog(unittest.TestCase):
	def test_description_repeating_the_name_is_not_published(self):
		item = frappe._dict(item_name="Tea", description="<div>Tea</div>")

		self.assertIsNone(public_description(item))

	def test_returns_allowlisted_items_with_menu_priced_variants(self):
		menu_rows = [
			frappe._dict(
				item="BURGER",
				rate=12.5,
				course="Mains",
				special_dish=1,
				idx=1,
			),
			frappe._dict(
				item="BURGER-LARGE",
				rate=15,
				course="Mains",
				special_dish=0,
				idx=2,
			),
		]
		item_docs = [
			frappe._dict(
				name="BURGER",
				item_name="Burger",
				description="House burger",
				image="/files/burger.png",
				disabled=0,
				custom_allergens="gluten",
				valuation_rate=999,
			),
			frappe._dict(
				name="BURGER-LARGE",
				item_name="Large",
				description="Internal variant description",
				image=None,
				disabled=0,
				custom_allergens=None,
				valuation_rate=1000,
			),
		]
		variant_links = [
			frappe._dict(parent="BURGER", item="BURGER-LARGE", idx=1),
		]

		with (
			patch(
				f"{MODULE}.frappe.get_all",
				side_effect=[menu_rows, item_docs, variant_links],
			) as get_all,
			patch(f"{MODULE}.frappe.get_meta") as get_meta,
			patch(
				f"{MODULE}.resolve_item_ingredients",
				return_value=(
					{"BURGER": ["Beef"], "BURGER-LARGE": []},
					{"BEEF"},
				),
			),
			patch(
				f"{MODULE}._get_courses",
				return_value=[
					{
						"name": "Mains",
						"course": "Mains",
						"icon": "Utensils",
						"cover_image": None,
						"sort_order": 1,
					}
				],
			),
		):
			get_meta.return_value.has_field.return_value = True
			catalog, item_codes, course_names, ingredient_codes = build_menu_catalog("MENU")

		self.assertEqual(catalog["courses"][0]["name"], "Mains")
		self.assertEqual(catalog["items"][0]["description"], "House burger")
		self.assertEqual(catalog["items"][0]["price"], 12.5)
		self.assertEqual(catalog["items"][0]["ingredients"], ["Beef"])
		self.assertEqual(
			catalog["items"][0]["variants"],
			[{"item_code": "BURGER-LARGE", "name": "Large", "price": 15.0}],
		)
		self.assertEqual(item_codes, {"BURGER", "BURGER-LARGE", "BEEF"})
		self.assertEqual(course_names, {"Mains"})
		self.assertEqual(ingredient_codes, {"BEEF"})
		self.assertNotIn("valuation_rate", catalog["items"][0])
		self.assertNotIn("description", catalog["items"][0]["variants"][0])
		self.assertEqual(
			get_all.call_args_list[0].kwargs["filters"]["disabled"],
			0,
		)
		self.assertEqual(
			get_all.call_args_list[0].kwargs["filters"]["hide_in_public_menu"],
			0,
		)
		self.assertEqual(
			get_all.call_args_list[1].kwargs["filters"]["disabled"],
			0,
		)
