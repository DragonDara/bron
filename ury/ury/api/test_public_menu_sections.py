import uuid

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.api import public_menu_admin
from ury.ury.tests.factories import make_branch, make_item


class TestPublicMenuSections(FrappeTestCase):
	def setUp(self):
		self.original_user = frappe.session.user
		frappe.set_user("Administrator")
		self.suffix = uuid.uuid4().hex[:10]
		self.branch = make_branch(branch=f"PUBLIC-SECTIONS-{self.suffix}")
		self.other_branch = make_branch(branch=f"PUBLIC-SECTIONS-OTHER-{self.suffix}")
		self.room = self._make_room(self.branch.name, "MAIN")
		self.restaurant = self._make_restaurant(
			f"PUBLIC-SECTIONS-RESTAURANT-{self.suffix}",
			self.branch.name,
			self.room.name,
		)
		self.public_menu_manager = self._make_user(
			"manager", "URY Public Menu Manager"
		)
		self.cashier = self._make_user("cashier", "URY Cashier")

	def tearDown(self):
		frappe.set_user(self.original_user)

	def _make_room(self, branch_name, suffix):
		return frappe.get_doc(
			{
				"doctype": "URY Room",
				"name": f"PUBLIC-SECTIONS-ROOM-{suffix}-{self.suffix}",
				"branch": branch_name,
				"room_type": "AC",
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)

	def _make_restaurant(self, name, branch, room):
		return frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": name,
				"company": frappe.db.get_value("Company", {}, "name"),
				"invoice_series_prefix": f"PS{uuid.uuid4().hex[:5]}",
				"branch": branch,
				"default_room": room,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)

	def _make_user(self, label, role):
		user = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"public-sections-{label}-{self.suffix}@example.test",
				"first_name": f"Public Sections {label.title()}",
				"user_type": "System User",
				"enabled": 1,
				"send_welcome_email": 0,
			}
		).insert(ignore_permissions=True)
		user.add_roles(role)
		return user

	def _make_course(self, label, sort_order=0):
		return frappe.get_doc(
			{
				"doctype": "URY Menu Course",
				"course": f"{label} {self.suffix}",
				"public_sort_order": sort_order,
			}
		).insert(ignore_permissions=True)

	def _make_item(self, label, disabled=0):
		return make_item(
			item_code=f"PUBLIC-SECTIONS-{label}-{self.suffix}",
			item_name=f"Public Sections {label}",
			is_stock_item=0,
			disabled=disabled,
		)

	def _make_menu(self, branch, suffix, rows):
		return frappe.get_doc(
			{
				"doctype": "URY Menu",
				"name": f"PUBLIC-SECTIONS-MENU-{suffix}-{self.suffix}",
				"branch": branch,
				"enabled": 1,
				"items": rows,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)

	def _add_item_row(self, item, course, disabled=0):
		return {
			"item": item.name,
			"item_name": item.item_name,
			"rate": 100,
			"course": course.name if course else None,
			"disabled": disabled,
		}

	def _set_active_menu(self, restaurant, menu):
		restaurant.active_menu = menu.name
		restaurant.save(ignore_permissions=True)

	def test_lists_courses_used_by_active_menu_with_visible_item_counts(self):
		soups = self._make_course("Soups", sort_order=2)
		desserts = self._make_course("Desserts", sort_order=1)
		unused = self._make_course("Unused", sort_order=0)
		visible_soup = self._make_item("SOUP")
		disabled_menu_soup = self._make_item("DISABLED-MENU-SOUP")
		disabled_item_dessert = self._make_item("DISABLED-ITEM-DESSERT", disabled=1)
		menu = self._make_menu(
			self.branch.name,
			"VISIBLE",
			[
				self._add_item_row(visible_soup, soups),
				self._add_item_row(disabled_menu_soup, soups, disabled=1),
				self._add_item_row(disabled_item_dessert, desserts),
			],
		)
		self._set_active_menu(self.restaurant, menu)
		frappe.get_doc(
			{
				"doctype": "URY Menu Translation",
				"reference_doctype": "URY Menu Course",
				"reference_name": soups.name,
				"locale": "ru",
				"name_text": "Супы",
			}
		).insert(ignore_permissions=True)

		frappe.set_user(self.public_menu_manager.name)
		sections = public_menu_admin.list_public_menu_sections(self.restaurant.name)

		self.assertEqual(
			[row["name"] for row in sections],
			[desserts.name, soups.name],
		)
		self.assertEqual(
			{row["name"]: row["item_count"] for row in sections},
			{desserts.name: 0, soups.name: 1},
		)
		self.assertEqual(sections[1]["translations"]["ru"], "Супы")
		self.assertEqual(sections[1]["translations"]["kk"], "")
		self.assertNotIn(unused.name, {row["name"] for row in sections})

	def test_updates_only_public_fields_and_course_name_translations(self):
		course = self._make_course("Hot Drinks")
		item = self._make_item("COFFEE")
		menu = self._make_menu(
			self.branch.name,
			"UPDATE",
			[self._add_item_row(item, course)],
		)
		self._set_active_menu(self.restaurant, menu)
		frappe.set_user(self.public_menu_manager.name)

		section = public_menu_admin.update_public_menu_section(
			self.restaurant.name,
			course.name,
			{
				"public_sort_order": 5,
				"translations": {"ru": "Горячие напитки", "kk": "Ыстық сусындар", "en": "Hot drinks"},
			},
		)

		self.assertEqual(section["sort_order"], 5)
		self.assertEqual(section["translations"]["ru"], "Горячие напитки")
		self.assertEqual(section["translations"]["kk"], "Ыстық сусындар")
		self.assertEqual(section["translations"]["en"], "Hot drinks")
		self.assertEqual(
			frappe.db.get_value("URY Menu Course", course.name, "public_sort_order"),
			5,
		)

		translation_name = frappe.db.get_value(
			"URY Menu Translation",
			{
				"reference_doctype": "URY Menu Course",
				"reference_name": course.name,
				"locale": "ru",
			},
			"name",
		)
		translation = frappe.get_doc("URY Menu Translation", translation_name)
		translation.description_text = "Not editable here"
		with self.assertRaises(frappe.PermissionError):
			translation.save()

		course_doc = frappe.get_doc("URY Menu Course", course.name)
		course_doc.icon = "Pizza"
		with self.assertRaises(frappe.PermissionError):
			course_doc.save()
		with self.assertRaises(frappe.PermissionError):
			frappe.rename_doc(
				"URY Menu Course",
				course.name,
				f"Renamed {course.name}",
			)

	def test_public_menu_manager_cannot_update_courses_shared_with_an_unmanaged_branch(self):
		course = self._make_course("Shared Course")
		item = self._make_item("SHARED")
		current_menu = self._make_menu(
			self.branch.name,
			"CURRENT",
			[self._add_item_row(item, course)],
		)
		self._set_active_menu(self.restaurant, current_menu)

		other_room = self._make_room(self.other_branch.name, "OTHER")
		other_restaurant = self._make_restaurant(
			f"PUBLIC-SECTIONS-OTHER-RESTAURANT-{self.suffix}",
			self.other_branch.name,
			other_room.name,
		)
		other_menu = self._make_menu(
			self.other_branch.name,
			"OTHER",
			[self._add_item_row(item, course)],
		)
		self._set_active_menu(other_restaurant, other_menu)
		frappe.get_doc(
			{
				"doctype": "User Permission",
				"user": self.public_menu_manager.name,
				"allow": "Branch",
				"for_value": self.branch.name,
			}
		).insert(ignore_permissions=True)

		frappe.set_user(self.public_menu_manager.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.update_public_menu_section(
				self.restaurant.name,
				course.name,
				{"public_sort_order": 9},
			)

	def test_rejects_non_section_fields_and_courses_not_used_by_the_active_menu(self):
		course = self._make_course("Current")
		unused = self._make_course("Not Used")
		item = self._make_item("CURRENT")
		menu = self._make_menu(
			self.branch.name,
			"SCOPE",
			[self._add_item_row(item, course)],
		)
		self._set_active_menu(self.restaurant, menu)
		frappe.set_user(self.public_menu_manager.name)

		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.update_public_menu_section(
				self.restaurant.name,
				course.name,
				{"course": "Renamed"},
			)
		with self.assertRaises(frappe.ValidationError):
			public_menu_admin.update_public_menu_section(
				self.restaurant.name,
				course.name,
				{"public_cover_image": "/private/files/not-public.png"},
			)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.update_public_menu_section(
				self.restaurant.name,
				unused.name,
				{"public_sort_order": 2},
			)

	def test_cashier_cannot_read_or_update_public_sections(self):
		course = self._make_course("Cashier Guard")
		item = self._make_item("CASHIER")
		menu = self._make_menu(
			self.branch.name,
			"CASHIER",
			[self._add_item_row(item, course)],
		)
		self._set_active_menu(self.restaurant, menu)
		frappe.set_user(self.cashier.name)

		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.list_public_menu_sections(self.restaurant.name)
		with self.assertRaises(frappe.PermissionError):
			public_menu_admin.update_public_menu_section(
				self.restaurant.name,
				course.name,
				{"public_sort_order": 2},
			)
