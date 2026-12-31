import unittest
from unittest.mock import patch

import frappe

from ury.ury.public_menu.catalog import (
	_get_course_sections,
	build_menu_catalog,
	public_description,
)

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
				item_group="Rolls",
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
			patch(
				f"{MODULE}._get_course_sections",
				return_value={"Mains": {"name": "Kitchen", "title": "Kitchen", "image": None}},
			) as get_sections,
		):
			get_meta.return_value.has_field.return_value = True
			catalog, item_codes, course_names, ingredient_codes = build_menu_catalog("MENU")

		self.assertEqual(catalog["courses"][0]["name"], "Mains")
		self.assertEqual(catalog["courses"][0]["section"]["name"], "Kitchen")
		get_sections.assert_called_once_with([("Mains", "Rolls")])
		self.assertNotIn("item_group", catalog["items"][0])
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


class TestCourseSections(unittest.TestCase):
	def sections(self, course_groups):
		groups = [
			("All Item Groups", None, None),
			("Products", "All Item Groups", None),
			("BAR MENU", "All Item Groups", "/files/bar.jpg"),
			("Bar", "BAR MENU", None),
			("Martini", "Bar", None),
			("Hookah", "All Item Groups", "/private/files/hookah.jpg"),
		]
		rows = [
			frappe._dict(name=name, item_group_name=name, parent_item_group=parent, image=image)
			for name, parent, image in groups
		]
		with patch(f"{MODULE}.frappe.get_all", return_value=rows):
			return _get_course_sections(course_groups)

	def test_course_goes_under_the_top_item_group_of_its_dishes(self):
		sections = self.sections([("Cocktails", "Martini"), ("Smoke", "Hookah")])

		self.assertEqual(
			sections["Cocktails"],
			{"name": "BAR MENU", "title": "BAR MENU", "image": "/files/bar.jpg"},
		)
		self.assertEqual(sections["Smoke"]["name"], "Hookah")
		self.assertIsNone(sections["Smoke"]["image"])

	def test_most_dishes_decide_between_two_groups(self):
		sections = self.sections([("Mix", "Hookah"), ("Mix", "Martini"), ("Mix", "Bar")])

		self.assertEqual(sections["Mix"]["name"], "BAR MENU")

	def test_standard_groups_fall_back_to_the_group_named_like_the_course(self):
		sections = self.sections(
			[("Martini", "Products"), ("Soups", "Products"), ("Tea", "All Item Groups"), ("Pie", None)]
		)

		self.assertEqual(
			{name: section["name"] for name, section in sections.items()}, {"Martini": "BAR MENU"}
		)
