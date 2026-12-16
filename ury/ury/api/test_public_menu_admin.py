import json
import uuid

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.api import public_menu_admin
from ury.ury.tests.factories import make_branch


class TestPublicMenuAdmin(FrappeTestCase):
	def setUp(self):
		self.original_user = frappe.session.user
		frappe.set_user("Administrator")
		suffix = uuid.uuid4().hex[:10]
		self.branch = make_branch(branch=f"PUBLIC-MENU-TEST-{suffix}")
		self.other_branch = make_branch(branch=f"PUBLIC-MENU-OTHER-{suffix}")
		self.room = frappe.get_doc(
			{
				"doctype": "URY Room",
				"name": f"PUBLIC-MENU-ROOM-{suffix}",
				"branch": self.branch.name,
			}
		).insert(ignore_permissions=True)
		self.restaurant = frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": f"PUBLIC-MENU-RESTAURANT-{suffix}",
				"company": frappe.db.get_value("Company", {}, "name"),
				"branch": self.branch.name,
				"invoice_series_prefix": f"PM{suffix[:5]}",
				"default_room": self.room.name,
				"public_slug": f"public-menu-{suffix}",
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.manager = self._make_user("manager", "URY Manager")
		self.public_menu_manager = self._make_user(
			"public-menu-manager", "URY Public Menu Manager"
		)
		self.cashier = self._make_user("cashier", "URY Cashier")
		frappe.set_user(self.manager.name)

	def tearDown(self):
		frappe.set_user(self.original_user)

	def _make_user(self, label, role):
		user = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"public-menu-{label}-{uuid.uuid4().hex}@example.test",
				"first_name": f"Public Menu {label.title()}",
				"user_type": "System User",
				"enabled": 1,
				"send_welcome_email": 0,
			}
		).insert(ignore_permissions=True)
		user.add_roles(role)
		return user

	def test_manager_can_create_rename_publish_activate_unpublish_and_delete_menu(self):
		created = public_menu_admin.create_public_menu(self.restaurant.name, "  Lunch  ")
		self.assertEqual(created["title"], "Lunch")
		self.assertEqual(created["status"], "Draft")
		self.assertFalse(created["is_active"])

		listed = public_menu_admin.list_public_menus(self.restaurant.name)
		self.assertEqual([menu["name"] for menu in listed], [created["name"]])

		renamed = public_menu_admin.rename_public_menu(created["name"], "Dinner")
		self.assertEqual(renamed["title"], "Dinner")

		menu = frappe.get_doc("URY Public Menu", created["name"])
		menu.serial_data = json.dumps({"ROOT": {"type": {"resolvedName": "ContainerBlock"}}})
		menu.save()

		published = public_menu_admin.publish_public_menu(menu.name)
		self.assertEqual(published["status"], "Published")
		self.assertTrue(frappe.db.get_value("URY Public Menu", menu.name, "published_data"))

		self.restaurant.public_slug = f"public-menu-{uuid.uuid4().hex[:8]}"
		self.restaurant.save(ignore_permissions=True)
		active = public_menu_admin.set_active_public_menu(menu.name)
		self.assertTrue(active["active"])
		self.assertEqual(
			frappe.db.get_value("URY Restaurant", self.restaurant.name, "active_public_menu"),
			menu.name,
		)

		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.delete_public_menu(menu.name)

		unpublished = public_menu_admin.unpublish_public_menu(menu.name)
		self.assertEqual(unpublished["status"], "Draft")
		self.assertFalse(
			frappe.db.get_value("URY Restaurant", self.restaurant.name, "active_public_menu")
		)
		deleted = public_menu_admin.delete_public_menu(menu.name)
		self.assertTrue(deleted["deleted"])
		self.assertFalse(frappe.db.exists("URY Public Menu", menu.name))

	def test_non_manager_cannot_enumerate_restaurants_or_menus(self):
		frappe.set_user(self.cashier.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.list_manageable_restaurants()
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.list_public_menus(self.restaurant.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.get_public_profile(self.restaurant.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.update_public_profile(
				self.restaurant.name,
				{"public_description": "Unauthorized"},
			)

	def test_public_menu_manager_can_manage_menus_without_pos_profile_access(self):
		frappe.set_user(self.public_menu_manager.name)

		restaurants = public_menu_admin.list_manageable_restaurants(self.branch.name)
		self.assertEqual([row["name"] for row in restaurants], [self.restaurant.name])
		self.assertTrue(frappe.has_permission("URY Public Menu", "create"))
		self.assertTrue(frappe.has_permission("URY Restaurant", "read", doc=self.restaurant))
		self.assertTrue(frappe.has_permission("URY Restaurant", "write", doc=self.restaurant))
		self.assertFalse(frappe.has_permission("POS Profile", "write"))
		restaurant_doc = frappe.get_doc("URY Restaurant", self.restaurant.name)
		restaurant_doc.invoice_series_prefix = "UNAUTHORIZED"
		with self.assertRaises(frappe.PermissionError):
			restaurant_doc.save()

		restaurant_doc = frappe.get_doc("URY Restaurant", self.restaurant.name)
		restaurant_doc.public_description = "A public restaurant profile"
		restaurant_doc.save()
		self.assertEqual(
			frappe.db.get_value("URY Restaurant", self.restaurant.name, "public_description"),
			"A public restaurant profile",
		)

	def test_public_menu_manager_can_update_public_profile_fields(self):
		frappe.set_user(self.public_menu_manager.name)

		profile = public_menu_admin.update_public_profile(
			self.restaurant.name,
			{
				"public_slug": "My-QR-Menu",
				"public_description": "  A welcoming restaurant  ",
				"public_phone": "+7 700 000 0000",
				"service_delivery": True,
				"delivery_fee": "250.50",
			},
		)

		self.assertEqual(profile["slug"], "my-qr-menu")
		self.assertEqual(profile["description"], "A welcoming restaurant")
		self.assertEqual(profile["phone"], "+7 700 000 0000")
		self.assertTrue(profile["services"]["delivery"])
		self.assertEqual(profile["delivery_fee"], 250.5)

	def test_public_profile_rejects_non_profile_fields_and_negative_fees(self):
		frappe.set_user(self.public_menu_manager.name)

		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.update_public_profile(
				self.restaurant.name,
				{"branch": self.other_branch.name},
			)
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.update_public_profile(
				self.restaurant.name,
				{"delivery_fee": -1},
			)

		menu = public_menu_admin.create_public_menu(self.restaurant.name, "QR menu")
		self.assertEqual(menu["status"], "Draft")
		menu_doc = frappe.get_doc("URY Public Menu", menu["name"])
		menu_doc.serial_data = json.dumps({"ROOT": {"type": {"resolvedName": "ContainerBlock"}}})
		menu_doc.save()
		published = public_menu_admin.publish_public_menu(menu["name"])
		self.assertEqual(published["status"], "Published")
		active = public_menu_admin.set_active_public_menu(menu["name"])
		self.assertTrue(active["active"])
		self.assertEqual(
			frappe.db.get_value("URY Restaurant", self.restaurant.name, "active_public_menu"),
			menu["name"],
		)
		unpublished = public_menu_admin.unpublish_public_menu(menu["name"])
		self.assertEqual(unpublished["status"], "Draft")
		self.assertFalse(
			frappe.db.get_value("URY Restaurant", self.restaurant.name, "active_public_menu")
		)
		self.assertEqual(
			[row["name"] for row in public_menu_admin.list_public_menus(self.restaurant.name)],
			[menu["name"]],
		)

	def test_branch_user_permission_limits_restaurant_scope(self):
		frappe.get_doc(
			{
				"doctype": "User Permission",
				"user": self.public_menu_manager.name,
				"allow": "Branch",
				"for_value": self.other_branch.name,
			}
		).insert(ignore_permissions=True)

		frappe.set_user(self.public_menu_manager.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.list_public_menus(self.restaurant.name)

	def test_duplicate_title_is_rejected_within_restaurant(self):
		public_menu_admin.create_public_menu(self.restaurant.name, "Lunch")
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.create_public_menu(self.restaurant.name, "Lunch")

	def test_publishing_requires_a_non_empty_object_snapshot(self):
		created = public_menu_admin.create_public_menu(self.restaurant.name, "Empty layout")
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.publish_public_menu(created["name"])
