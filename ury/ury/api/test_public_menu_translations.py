import uuid
from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.api import public_menu_translations
from ury.ury.tests.factories import make_branch, make_item


class TestPublicMenuTranslations(FrappeTestCase):
	def test_csv_cells_starting_with_formula_characters_are_escaped_and_restored(self):
		for value in ("=SUM(A1)", "+1", "-1", "@cmd", "\tx"):
			escaped = public_menu_translations._escape_cell(value)
			self.assertEqual(escaped, "'" + value)
			self.assertEqual(public_menu_translations._unescape_cell(escaped), value)
		self.assertEqual(public_menu_translations._escape_cell("Soup"), "Soup")
		self.assertEqual(public_menu_translations._unescape_cell("'quoted"), "'quoted")

	def setUp(self):
		self.original_user = frappe.session.user
		frappe.set_user("Administrator")
		self.suffix = uuid.uuid4().hex[:10]
		self.branch = make_branch(branch=f"PUBLIC-TRANSLATIONS-{self.suffix}")
		self.other_branch = make_branch(branch=f"PUBLIC-TRANSLATIONS-OTHER-{self.suffix}")
		self.room = frappe.get_doc(
			{
				"doctype": "URY Room",
				"name": f"PUBLIC-TRANSLATIONS-ROOM-{self.suffix}",
				"branch": self.branch.name,
				"room_type": "AC",
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.restaurant = frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": f"PUBLIC-TRANSLATIONS-RESTAURANT-{self.suffix}",
				"company": frappe.db.get_value("Company", {}, "name"),
				"invoice_series_prefix": f"PT{self.suffix[:5]}",
				"branch": self.branch.name,
				"default_room": self.room.name,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.course = frappe.get_doc(
			{
				"doctype": "URY Menu Course",
				"course": f"Translation Course {self.suffix}",
			}
		).insert(ignore_permissions=True)
		self.item = make_item(
			item_code=f"PUBLIC-TRANSLATION-ITEM-{self.suffix}",
			item_name=f"Translation Item {self.suffix}",
			is_stock_item=0,
		)
		self.variant = make_item(
			item_code=f"PUBLIC-TRANSLATION-VARIANT-{self.suffix}",
			item_name=f"Translation Variant {self.suffix}",
			is_stock_item=0,
		)
		self.menu = frappe.get_doc(
			{
				"doctype": "URY Menu",
				"name": f"PUBLIC-TRANSLATIONS-MENU-{self.suffix}",
				"branch": self.branch.name,
				"enabled": 1,
				"items": [
					{
						"item": self.item.name,
						"item_name": self.item.item_name,
						"rate": 100,
						"course": self.course.name,
					},
					{
						"item": self.variant.name,
						"item_name": self.variant.item_name,
						"rate": 150,
						"course": self.course.name,
					},
				],
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.restaurant.active_menu = self.menu.name
		self.restaurant.save(ignore_permissions=True)
		self.item.append("custom_pos_item_variants", {"item": self.variant.name})
		self.item.save(ignore_permissions=True)
		self.manager = self._make_user("manager", "URY Public Menu Manager")
		self.cashier = self._make_user("cashier", "URY Cashier")

	def tearDown(self):
		frappe.set_user(self.original_user)

	def _make_user(self, label, role):
		user = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"public-translations-{label}-{self.suffix}@example.test",
				"first_name": f"Public Translations {label.title()}",
				"user_type": "System User",
				"enabled": 1,
				"send_welcome_email": 0,
			}
		).insert(ignore_permissions=True)
		user.add_roles(role)
		return user

	def test_manager_lists_active_entities_and_upserts_translations(self):
		frappe.set_user(self.manager.name)

		sources = public_menu_translations.list_public_menu_translations(
			self.restaurant.name
		)
		self.assertEqual(
			{source["type"] for source in sources},
			{"item", "variant", "category"},
		)
		self.assertEqual(
			{source["id"] for source in sources if source["type"] == "variant"},
			{self.variant.name},
		)

		updated = public_menu_translations.upsert_public_menu_translation(
			self.restaurant.name,
			"item",
			self.item.name,
			"kk",
			{"name_text": "Аударылған тағам", "description_text": "Сипаттама"},
		)
		self.assertEqual(
			updated["translations"]["kk"],
			{"name": "Аударылған тағам", "description": "Сипаттама"},
		)
		self.assertEqual(
			frappe.db.get_value(
				"URY Menu Translation",
				{
					"reference_doctype": "Item",
					"reference_name": self.item.name,
					"locale": "kk",
				},
				"description_text",
			),
			"Сипаттама",
		)

	def test_csv_export_and_import_round_trip_with_row_errors(self):
		frappe.set_user(self.manager.name)
		csv_result = public_menu_translations.export_public_menu_translations(
			self.restaurant.name,
			"ru",
		)
		self.assertTrue(csv_result["csv"].startswith("\ufeff"))
		self.assertIn(self.item.name, csv_result["csv"])

		csv_content = (
			"\ufefftype,id,source_name,source_description,translated_name,"
			"translated_description\n"
			f"item,{self.item.name},Source,,Блюдо,Описание блюда\n"
			f"variant,{self.variant.name},Variant,,Большой,Большая порция\n"
			f"category,{self.course.name},Course,,Основное,\n"
			"item,UNKNOWN-ITEM,Unknown,,Неизвестный,\n"
		)
		with (
			patch(
				"ury.ury.api.public_menu_translations.invalidate_public_menu_cache"
			) as invalidate,
			patch(
				"ury.ury.hooks.ury_public_menu_cache.invalidate_public_menu_cache"
			) as hook_invalidate,
		):
			result = public_menu_translations.import_public_menu_translations(
				self.restaurant.name,
				"ru",
				csv_content,
			)

		self.assertEqual(result["success"]["count"], 3)
		self.assertEqual(result["success"]["item_count"], 1)
		self.assertEqual(result["success"]["variant_count"], 1)
		self.assertEqual(result["success"]["category_count"], 1)
		self.assertEqual(len(result["failed_rows"]), 1)
		self.assertEqual(result["failed_rows"][0]["id"], "UNKNOWN-ITEM")
		invalidate.assert_called_once_with([self.restaurant.name])
		hook_invalidate.assert_not_called()
		self.assertEqual(
			frappe.db.get_value(
				"URY Menu Translation",
				{
					"reference_doctype": "Item",
					"reference_name": self.variant.name,
					"locale": "ru",
				},
				"name_text",
			),
			"Большой",
		)

	def test_cashier_cannot_list_or_update_translations(self):
		frappe.set_user(self.cashier.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_translations.list_public_menu_translations(self.restaurant.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_translations.upsert_public_menu_translation(
				self.restaurant.name,
				"item",
				self.item.name,
				"ru",
				{"name_text": "No access"},
			)

	def test_manager_cannot_update_an_entity_outside_active_menu(self):
		outside_item = make_item(
			item_code=f"PUBLIC-TRANSLATION-OUTSIDE-{self.suffix}",
			item_name=f"Outside Translation Item {self.suffix}",
			is_stock_item=0,
		)
		frappe.set_user(self.manager.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_translations.upsert_public_menu_translation(
				self.restaurant.name,
				"item",
				outside_item.name,
				"ru",
				{"name_text": "Not in active menu"},
			)

	def test_manager_cannot_update_item_translation_shared_with_unmanaged_branch(self):
		other_room = frappe.get_doc(
			{
				"doctype": "URY Room",
				"name": f"PUBLIC-TRANSLATIONS-OTHER-ROOM-{self.suffix}",
				"branch": self.other_branch.name,
				"room_type": "AC",
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		other_restaurant = frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": f"PUBLIC-TRANSLATIONS-OTHER-RESTAURANT-{self.suffix}",
				"company": frappe.db.get_value("Company", {}, "name"),
				"invoice_series_prefix": f"PO{self.suffix[:5]}",
				"branch": self.other_branch.name,
				"default_room": other_room.name,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		other_menu = frappe.get_doc(
			{
				"doctype": "URY Menu",
				"name": f"PUBLIC-TRANSLATIONS-OTHER-MENU-{self.suffix}",
				"branch": self.other_branch.name,
				"enabled": 1,
				"items": [
					{
						"item": self.item.name,
						"item_name": self.item.item_name,
						"rate": 100,
						"course": self.course.name,
					}
				],
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		other_restaurant.active_menu = other_menu.name
		other_restaurant.save(ignore_permissions=True)
		frappe.get_doc(
			{
				"doctype": "User Permission",
				"user": self.manager.name,
				"allow": "Branch",
				"for_value": self.branch.name,
			}
		).insert(ignore_permissions=True)

		frappe.set_user(self.manager.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_translations.upsert_public_menu_translation(
				self.restaurant.name,
				"item",
				self.item.name,
				"ru",
				{"name_text": "Shared item"},
			)
