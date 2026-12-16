import uuid

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.api import menu_import
from ury.ury.tests.factories import make_branch, make_item


class TestMenuCsvImport(FrappeTestCase):
	def setUp(self):
		self.original_user = frappe.session.user
		frappe.set_user("Administrator")
		self.suffix = uuid.uuid4().hex[:10]
		self.branch = make_branch(branch=f"MENU-IMPORT-{self.suffix}")
		self.room = frappe.get_doc(
			{
				"doctype": "URY Room",
				"name": f"MENU-IMPORT-ROOM-{self.suffix}",
				"branch": self.branch.name,
				"room_type": "AC",
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.restaurant = frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": f"MENU-IMPORT-RESTAURANT-{self.suffix}",
				"company": frappe.db.get_value("Company", {}, "name"),
				"invoice_series_prefix": f"MI{self.suffix[:5]}",
				"branch": self.branch.name,
				"default_room": self.room.name,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.existing_item = make_item(
			item_code=f"MENU-IMPORT-BASE-{self.suffix}",
			item_name=f"Menu Import Base {self.suffix}",
			is_stock_item=0,
		)
		self.menu = frappe.get_doc(
			{
				"doctype": "URY Menu",
				"name": f"MENU-IMPORT-MENU-{self.suffix}",
				"branch": self.branch.name,
				"enabled": 1,
				"items": [
					{
						"item": self.existing_item.name,
						"item_name": self.existing_item.item_name,
						"rate": 10,
					}
				],
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.restaurant.active_menu = self.menu.name
		self.restaurant.save(ignore_permissions=True)
		self.currency = frappe.get_cached_value(
			"Company", self.restaurant.company, "default_currency"
		)
		self.csv = (
			"name,variant,description,price,category,currency,external_id\n"
			f"Latte {self.suffix},Small,Milk coffee,15,Coffee {self.suffix},{self.currency},LATTE-{self.suffix}\n"
			f"Latte {self.suffix},Large,,19.5,,{self.currency},LATTE-{self.suffix}\n"
			f"Soup {self.suffix},,,20,Starters {self.suffix},,SOUP-{self.suffix}\n"
		)
		self.admin_user = self._make_user("admin", "System Manager")
		self.cashier = self._make_user("cashier", "URY Cashier")

	def tearDown(self):
		frappe.set_user(self.original_user)

	def _make_user(self, label, role):
		user = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"menu-import-{label}-{self.suffix}@example.test",
				"first_name": f"Menu Import {label.title()}",
				"user_type": "System User",
				"enabled": 1,
				"send_welcome_email": 0,
			}
		).insert(ignore_permissions=True)
		user.add_roles(role)
		return user

	def _menu_rate(self, item_code):
		return frappe.db.get_value(
			"URY Menu Item", {"parent": self.menu.name, "item": item_code}, "rate"
		)

	def test_preview_reports_the_plan_without_writing(self):
		frappe.set_user(self.admin_user.name)

		preview = menu_import.preview_menu_csv_import(self.restaurant.name, self.csv)

		self.assertTrue(preview["valid"])
		self.assertEqual(preview["summary"]["items"], 2)
		self.assertEqual(preview["summary"]["create"], 2)
		self.assertEqual(preview["summary"]["variants"], 2)
		self.assertEqual(preview["summary"]["new_courses"], 2)
		self.assertFalse(frappe.db.exists("Item", {"item_code": f"LATTE-{self.suffix}"}))

	def test_commit_creates_items_variants_courses_and_menu_rows(self):
		frappe.set_user(self.admin_user.name)

		result = menu_import.commit_menu_csv_import(self.restaurant.name, self.csv)

		self.assertEqual(result["summary"]["create"], 2)
		latte = f"LATTE-{self.suffix}"
		small = f"{latte} - Small"
		large = f"{latte} - Large"
		self.assertEqual(self._menu_rate(latte), 15)
		self.assertEqual(self._menu_rate(small), 15)
		self.assertEqual(self._menu_rate(large), 19.5)
		self.assertEqual(self._menu_rate(f"SOUP-{self.suffix}"), 20)
		self.assertEqual(
			frappe.db.get_value("URY Menu Item", {"parent": self.menu.name, "item": latte}, "course"),
			f"Coffee {self.suffix}",
		)
		self.assertEqual(
			set(frappe.get_all("POS Item Variants", filters={"parent": latte}, pluck="item")),
			{small, large},
		)

	def test_committing_the_same_file_again_changes_nothing(self):
		frappe.set_user(self.admin_user.name)
		menu_import.commit_menu_csv_import(self.restaurant.name, self.csv)
		row_count = frappe.db.count("URY Menu Item", {"parent": self.menu.name})

		result = menu_import.commit_menu_csv_import(self.restaurant.name, self.csv)

		self.assertEqual(result["summary"]["create"], 0)
		self.assertEqual(result["summary"]["unchanged"], 2)
		self.assertEqual(frappe.db.count("URY Menu Item", {"parent": self.menu.name}), row_count)

	def test_changed_price_updates_the_menu_row(self):
		frappe.set_user(self.admin_user.name)
		menu_import.commit_menu_csv_import(self.restaurant.name, self.csv)

		result = menu_import.commit_menu_csv_import(
			self.restaurant.name, self.csv.replace(",20,", ",25,")
		)

		self.assertEqual(result["summary"]["update"], 1)
		self.assertEqual(self._menu_rate(f"SOUP-{self.suffix}"), 25)

	def test_invalid_rows_block_the_commit_and_write_nothing(self):
		frappe.set_user(self.admin_user.name)
		bad = self.csv + "Bad,,,not-a-price,,,\n"

		preview = menu_import.preview_menu_csv_import(self.restaurant.name, bad)

		self.assertFalse(preview["valid"])
		self.assertEqual(preview["errors"][0]["row"], 4)
		self.assertEqual(preview["errors"][0]["errors"][0]["code"], "price_invalid")
		with self.assertRaises(frappe.ValidationError):
			menu_import.commit_menu_csv_import(self.restaurant.name, bad)
		self.assertFalse(frappe.db.exists("Item", {"item_code": f"LATTE-{self.suffix}"}))

	def test_export_round_trips_through_import(self):
		frappe.set_user(self.admin_user.name)
		menu_import.commit_menu_csv_import(self.restaurant.name, self.csv)

		exported = menu_import.export_menu_items_csv(self.restaurant.name)["csv"]
		result = menu_import.commit_menu_csv_import(self.restaurant.name, exported)

		self.assertEqual(result["summary"]["create"], 0)
		self.assertEqual(result["summary"]["update"], 0)

	def test_cashier_cannot_preview_or_commit(self):
		frappe.set_user(self.cashier.name)

		with self.assertRaises(frappe.PermissionError):
			menu_import.preview_menu_csv_import(self.restaurant.name, self.csv)
		with self.assertRaises(frappe.PermissionError):
			menu_import.commit_menu_csv_import(self.restaurant.name, self.csv)
		self.assertFalse(frappe.db.exists("Item", {"item_code": f"LATTE-{self.suffix}"}))

	def test_restaurant_without_active_menu_is_rejected(self):
		frappe.set_user("Administrator")
		self.restaurant.db_set("active_menu", None)

		with self.assertRaises(frappe.ValidationError):
			menu_import.preview_menu_csv_import(self.restaurant.name, self.csv)
