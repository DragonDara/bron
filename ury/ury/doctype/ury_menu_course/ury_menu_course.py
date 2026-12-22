# Copyright (c) 2024, Tridz Technologies Pvt. Ltd and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from ury.ury.public_menu.restaurant_profile import validate_public_image_url
from ury.ury.public_menu.sections import assert_user_can_manage_shared_course

PUBLIC_MENU_MANAGER_FIELDS = frozenset({"public_cover_image", "public_sort_order"})


class URYMenuCourse(Document):
	def validate(self):
		self.validate_public_menu_manager_changes()

	def before_rename(self, old, new, merge=False):
		roles = set(frappe.get_roles())
		if (
			"URY Public Menu Manager" in roles
			and not {"URY Manager", "System Manager"}.intersection(roles)
		):
			frappe.throw(
				_("URY Public Menu Manager cannot rename menu courses."),
				frappe.PermissionError,
			)

	def validate_public_menu_manager_changes(self):
		roles = set(frappe.get_roles())
		if (
			"URY Public Menu Manager" not in roles
			or {"URY Manager", "System Manager"}.intersection(roles)
		):
			return

		before = self.get_doc_before_save()
		if before is None:
			frappe.throw(
				_("URY Public Menu Manager cannot create menu courses."),
				frappe.PermissionError,
			)

		changed_fields = {
			field.fieldname
			for field in self.meta.fields
			if field.fieldname
			and frappe.as_json(self.get(field.fieldname))
			!= frappe.as_json(before.get(field.fieldname))
		}
		allowed_fields = {
			field.fieldname
			for field in self.meta.fields
			if field.fieldname
			and field.fieldname in PUBLIC_MENU_MANAGER_FIELDS
			and int(field.permlevel or 0) == 1
		}
		if not changed_fields.issubset(allowed_fields):
			frappe.throw(
				_("URY Public Menu Manager can only edit public menu section fields."),
				frappe.PermissionError,
			)

		if "public_cover_image" in changed_fields:
			validate_public_image_url(self.public_cover_image)
		assert_user_can_manage_shared_course(self.name)
