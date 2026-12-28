import json
import uuid

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.api import public_menu_catalog
from ury.ury.public_menu.catalog import build_menu_catalog
from ury.ury.tests.factories import make_branch


class TestPublicMenuCatalog(FrappeTestCase):
	def setUp(self):
		self.original_user = frappe.session.user
		frappe.set_user("Administrator")
		suffix = uuid.uuid4().hex[:8]
		branch = make_branch(branch=f"MENU-GRID-{suffix}")
		room = frappe.get_doc(
			{"doctype": "URY Room", "name": f"MENU-GRID-ROOM-{suffix}", "branch": branch.name}
		).insert(ignore_permissions=True)
		self.restaurant = frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": f"MENU-GRID-{suffix}",
				"company": frappe.db.get_value("Company", {}, "name"),
				"branch": branch.name,
				"invoice_series_prefix": f"MG{suffix[:5]}",
				"default_room": room.name,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.item = frappe.get_doc(
			{
				"doctype": "Item",
				"item_code": f"GRID-SOUP-{suffix}",
				"item_name": f"Soup {suffix}",
				"item_group": "All Item Groups",
				"stock_uom": "Nos",
				"is_stock_item": 0,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		menu = frappe.get_doc(
			{
				"doctype": "URY Menu",
				"name": f"MENU-GRID-{suffix}",
				"restaurant": self.restaurant.name,
				"branch": branch.name,
				"enabled": 1,
				"items": [{"item": self.item.name, "rate": 1000}],
			}
		)
		menu.insert(ignore_permissions=True, ignore_mandatory=True)
		self.menu = menu.name
		self.restaurant.db_set("active_menu", self.menu)
		self.cashier = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"menu-grid-{suffix}@example.test",
				"first_name": "Menu Grid Waiter",
				"send_welcome_email": 0,
			}
		).insert(ignore_permissions=True)
		self.cashier.add_roles("URY Captain")

	def tearDown(self):
		frappe.set_user(self.original_user)

	def test_administrator_edits_price_and_name_through_the_documents(self):
		listed = public_menu_catalog.list_public_menu_items(self.restaurant.name)
		# ERPNext copies the name into an empty description; the grid leaves it blank.
		self.assertEqual(listed["items"][0]["description"], "")

		result = public_menu_catalog.update_public_menu_items(
			self.restaurant.name,
			json.dumps([{"item_code": self.item.name, "name": "Tom yum", "rate": 1500}]),
		)

		row = result["items"][0]
		self.assertEqual((row["name"], row["rate"]), ("Tom yum", 1500))
		self.assertEqual(frappe.db.get_value("Item", self.item.name, "item_name"), "Tom yum")
		price_list = frappe.db.get_value("Price List", {"restaurant_menu": self.menu})
		self.assertEqual(
			frappe.db.get_value(
				"Item Price", {"price_list": price_list, "item_code": self.item.name}, "price_list_rate"
			),
			1500,
		)

	def test_item_hidden_from_qr_menu_stays_on_the_pos_menu(self):
		result = public_menu_catalog.update_public_menu_items(
			self.restaurant.name,
			json.dumps([{"item_code": self.item.name, "hide_in_public_menu": True}]),
		)

		self.assertEqual(result["items"][0]["hide_in_public_menu"], 1)
		self.assertEqual(
			frappe.db.get_value(
				"URY Menu Item", {"parent": self.menu, "item": self.item.name}, "disabled"
			),
			0,
		)
		catalog, *_ = build_menu_catalog(self.menu)
		self.assertNotIn(self.item.name, [item["item_code"] for item in catalog["items"]])

	def test_items_outside_the_menu_and_bad_prices_are_rejected(self):
		for changes in (
			[{"item_code": "NOT-ON-MENU", "rate": 1}],
			[{"item_code": self.item.name, "rate": -1}],
			[{"item_code": self.item.name, "owner": "x"}],
		):
			with self.assertRaises(frappe.ValidationError):
				public_menu_catalog.update_public_menu_items(self.restaurant.name, json.dumps(changes))

	def test_user_without_menu_permissions_cannot_edit(self):
		frappe.set_user(self.cashier.name)

		with self.assertRaises(frappe.PermissionError):
			public_menu_catalog.update_public_menu_items(
				self.restaurant.name, json.dumps([{"item_code": self.item.name, "rate": 1}])
			)
