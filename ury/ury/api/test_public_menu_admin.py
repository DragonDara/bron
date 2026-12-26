import json
import uuid

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.api import public_menu_admin
from ury.ury.public_menu import payload as public_menu_payload
from ury.ury.public_menu.themes import get_public_menu_theme_values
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
		menu = public_menu_admin.create_public_menu(self.restaurant.name, "Private menu")
		frappe.set_user(self.cashier.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.list_manageable_restaurants()
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.list_public_menus(self.restaurant.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.get_editor_payload(menu["name"])
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.save_public_menu_draft(
				menu["name"],
				json.dumps({"ROOT": {"type": {"resolvedName": "ContainerBlock"}}}),
			)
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
		age = public_menu_admin.get_editor_payload(menu["name"])["menu"]["published_ago_seconds"]
		self.assertTrue(0 <= age < 3600)
		listed = public_menu_admin.list_manageable_restaurants(self.branch.name)
		self.assertEqual(listed[0]["public_url"], active["public_url"])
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
		self.assertFalse(created["has_layout"])
		listed = {row["name"]: row for row in public_menu_admin.list_public_menus(self.restaurant.name)}
		self.assertFalse(listed[created["name"]]["has_layout"])
		with self.assertRaisesRegex(frappe.ValidationError, "save a layout before publishing"):
			public_menu_admin.publish_public_menu(created["name"])

	def test_publishing_falls_back_to_imported_published_snapshot(self):
		created = public_menu_admin.create_public_menu(self.restaurant.name, "Imported")
		layout = json.dumps({"ROOT": {"type": {"resolvedName": "ContainerBlock"}}})
		frappe.db.set_value(
			"URY Public Menu",
			created["name"],
			{"serial_data": None, "published_data": layout},
		)

		listed = {row["name"]: row for row in public_menu_admin.list_public_menus(self.restaurant.name)}
		self.assertTrue(listed[created["name"]]["has_layout"])
		published = public_menu_admin.publish_public_menu(created["name"])

		self.assertEqual(published["status"], "Published")
		self.assertEqual(
			frappe.db.get_value("URY Public Menu", created["name"], "serial_data"),
			layout,
		)

	def test_editor_payload_contains_live_catalog_and_draft_layout(self):
		created = public_menu_admin.create_public_menu(self.restaurant.name, "Editor menu")
		payload = public_menu_admin.get_editor_payload(created["name"])

		self.assertEqual(payload["menu"]["name"], created["name"])
		self.assertEqual(payload["payload"]["layout"]["title"], "Editor menu")
		self.assertEqual(payload["payload"]["layout"]["nodes"], {})
		self.assertEqual(payload["payload"]["catalog"], {"courses": [], "items": []})

	def test_theme_crud_scopes_themes_to_restaurant_and_preserves_menu_references(self):
		font = public_menu_admin.save_public_menu_theme(
			self.restaurant.name,
			"SERIF",
			"FONT",
			{"fontDisplay": "Georgia", "fontText": "Arial"},
		)
		self.assertEqual(font["name"], "SERIF")
		self.assertEqual(font["type"], "FONT")
		self.assertTrue(font["id"])

		editor_menu = public_menu_admin.create_public_menu(self.restaurant.name, "Theme menu")
		layout = {
			"ROOT": {
				"type": {"resolvedName": "ContainerBlock"},
				"props": {},
				"nodes": [],
				"linkedNodes": {},
			}
		}
		public_menu_admin.save_public_menu_draft(
			editor_menu["name"],
			json.dumps(layout),
			font_theme="SERIF",
		)
		payload = public_menu_admin.get_editor_payload(editor_menu["name"])
		self.assertEqual(payload["menu"]["font_theme"], "SERIF")
		self.assertIn(font["id"], [theme["id"] for theme in payload["themes"]])
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.delete_public_menu_theme(self.restaurant.name, font["id"])

		updated = public_menu_admin.save_public_menu_theme(
			self.restaurant.name,
			"SERIF",
			"FONT",
			{"fontDisplay": "Georgia", "fontText": "Verdana"},
			name=font["id"],
		)
		self.assertEqual(updated["value"]["fontText"], "Verdana")

		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.save_public_menu_theme(
				self.restaurant.name,
				"Unsafe",
				"FONT",
				{"fontDisplay": "Georgia; color: red", "fontText": "Arial"},
			)

		public_menu_admin.save_public_menu_draft(
			editor_menu["name"],
			json.dumps(layout),
			font_theme=None,
		)
		deleted = public_menu_admin.delete_public_menu_theme(self.restaurant.name, font["id"])
		self.assertTrue(deleted["deleted"])

	def test_cashier_cannot_manage_public_menu_themes(self):
		frappe.set_user(self.cashier.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.save_public_menu_theme(
				self.restaurant.name,
				"SERIF",
				"FONT",
				{"fontDisplay": "Georgia", "fontText": "Arial"},
			)

	def test_legacy_biztro_color_theme_ids_resolve_to_restaurant_themes(self):
		color_value = {
			"surfaceColor": "#fdf8f3",
			"brandColor": "#2c1810",
			"accentColor": "#8b5a3c",
			"textColor": "#2c1810",
			"mutedColor": "#6b4c3b",
		}
		public_menu_admin.save_public_menu_theme(
			self.restaurant.name, "Cacao", "COLOR", color_value
		)
		public_menu_admin.save_public_menu_theme(
			self.restaurant.name, "Cacao oscuro", "COLOR", color_value
		)
		public_menu_admin.save_public_menu_theme(
			self.restaurant.name, "Default", "COLOR", color_value
		)
		menu = public_menu_admin.create_public_menu(self.restaurant.name, "Legacy theme")
		layout = {
			"ROOT": {
				"type": {"resolvedName": "ContainerBlock"},
				"props": {},
				"nodes": [],
				"linkedNodes": {},
			}
		}

		public_menu_admin.save_public_menu_draft(
			menu["name"], json.dumps(layout), color_theme="CACAO_LIGHT"
		)
		self.assertEqual(
			frappe.db.get_value("URY Public Menu", menu["name"], "color_theme"),
			"Cacao",
		)
		editor_payload = public_menu_admin.get_editor_payload(menu["name"])
		self.assertEqual(editor_payload["menu"]["color_theme"], "Cacao")
		resolved = get_public_menu_theme_values(None, "CACAO_DARK", self.restaurant.name)
		self.assertEqual(resolved["color"]["name"], "Cacao oscuro")

		self.assertEqual(
			public_menu_admin._validate_theme_selection(
				"DEFAULT", "COLOR", self.restaurant.name
			),
			"Default",
		)
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin._validate_theme_selection(
				"MISSING_LIGHT", "COLOR", self.restaurant.name
			)

	def test_public_menu_manager_can_only_create_restaurant_scoped_themes(self):
		frappe.set_user(self.public_menu_manager.name)
		theme = public_menu_admin.save_public_menu_theme(
			self.restaurant.name,
			"LOCAL",
			"FONT",
			{"fontDisplay": "Georgia", "fontText": "Arial"},
		)
		self.assertTrue(theme["editable"])
		self.assertEqual(
			frappe.db.get_value("URY Menu Theme", theme["id"], "scope"),
			"USER",
		)

		with self.assertRaises(frappe.PermissionError):
			frappe.get_doc(
				{
					"doctype": "URY Menu Theme",
					"theme_name": "GLOBAL",
					"theme_type": "FONT",
					"theme_json": json.dumps(
						{"fontDisplay": "Georgia", "fontText": "Arial"}
					),
				}
			).insert()

	def test_publishing_snapshots_theme_values_until_next_publish(self):
		font = public_menu_admin.save_public_menu_theme(
			self.restaurant.name,
			"SERIF",
			"FONT",
			{"fontDisplay": "Georgia", "fontText": "Arial"},
		)
		menu = public_menu_admin.create_public_menu(self.restaurant.name, "Theme snapshot")
		layout = {
			"ROOT": {
				"type": {"resolvedName": "ContainerBlock"},
				"props": {},
				"nodes": [],
				"linkedNodes": {},
			}
		}
		public_menu_admin.save_public_menu_draft(
			menu["name"],
			json.dumps(layout),
			font_theme="SERIF",
		)
		public_menu_admin.publish_public_menu(menu["name"])

		theme_doc = frappe.get_doc("URY Menu Theme", font["id"])
		theme_doc.theme_json = json.dumps(
			{"fontDisplay": "Georgia", "fontText": "Verdana"}
		)
		theme_doc.save()

		public_menu_admin.save_public_menu_draft(
			menu["name"],
			json.dumps(layout),
			font_theme=None,
		)
		public_menu_admin.delete_public_menu_theme(self.restaurant.name, font["id"])
		published_menu = frappe.get_doc("URY Public Menu", menu["name"])
		published_themes = public_menu_payload._get_published_themes(
			published_menu,
			self.restaurant.name,
		)
		self.assertEqual(published_themes["font"]["value"]["fontText"], "Arial")
		self.assertEqual(
			json.loads(published_menu.published_font_theme_json)["fontText"],
			"Arial",
		)

	def test_saving_draft_does_not_change_published_snapshot(self):
		created = public_menu_admin.create_public_menu(self.restaurant.name, "Published layout")
		menu = frappe.get_doc("URY Public Menu", created["name"])
		published_layout = {
			"ROOT": {
				"type": {"resolvedName": "ContainerBlock"},
				"props": {},
				"nodes": [],
				"linkedNodes": {},
			}
		}
		menu.serial_data = json.dumps(published_layout)
		menu.save()
		public_menu_admin.publish_public_menu(menu.name)
		published_data = frappe.db.get_value("URY Public Menu", menu.name, "published_data")

		draft_layout = {
			"ROOT": {
				"type": {"resolvedName": "ContainerBlock"},
				"props": {},
				"nodes": ["heading"],
				"linkedNodes": {},
			},
			"heading": {
				"type": {"resolvedName": "HeadingElement"},
				"props": {"text": "Updated draft"},
				"nodes": [],
				"linkedNodes": {},
			},
		}
		saved = public_menu_admin.save_public_menu_draft(
			menu.name,
			json.dumps(draft_layout),
		)

		self.assertEqual(saved["status"], "Published")
		self.assertTrue(saved["has_unpublished_changes"])
		self.assertEqual(
			json.loads(frappe.db.get_value("URY Public Menu", menu.name, "serial_data")),
			draft_layout,
		)
		self.assertEqual(
			frappe.db.get_value("URY Public Menu", menu.name, "published_data"),
			published_data,
		)

		reverted = public_menu_admin.revert_public_menu_draft(menu.name)

		self.assertFalse(reverted["has_unpublished_changes"])
		self.assertEqual(
			frappe.db.get_value("URY Public Menu", menu.name, "serial_data"),
			published_data,
		)

	def test_saving_rejects_missing_root_and_unsupported_blocks(self):
		created = public_menu_admin.create_public_menu(self.restaurant.name, "Invalid layout")
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.save_public_menu_draft(created["name"], json.dumps({}))
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.save_public_menu_draft(
				created["name"],
				json.dumps(
					{
						"ROOT": {
							"type": {"resolvedName": "UnknownBlock"},
							"props": {},
							"nodes": [],
							"linkedNodes": {},
						}
					}
				),
			)
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.save_public_menu_draft(
				created["name"],
				json.dumps(
					{
						"ROOT": {
							"type": {"resolvedName": "ContainerBlock"},
							"props": {},
							"nodes": ["heading"],
							"linkedNodes": {},
						},
						"heading": {
							"type": {"resolvedName": "HeadingElement"},
							"props": {},
							"nodes": ["ROOT"],
							"linkedNodes": {},
						},
					}
				),
			)
