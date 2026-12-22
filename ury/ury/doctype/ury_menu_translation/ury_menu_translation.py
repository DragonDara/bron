import frappe
from frappe import _
from frappe.model.document import Document

from ury.ury.public_menu.sections import (
	assert_user_can_manage_shared_course,
	assert_user_can_manage_shared_item,
)

PUBLIC_MENU_MANAGER_ROLE = "URY Public Menu Manager"
PUBLIC_MENU_TRANSLATION_FIELDS = frozenset({"name_text"})


class URYMenuTranslation(Document):
	def validate(self):
		self.validate_public_menu_manager_changes()
		duplicate = frappe.db.get_value(
			"URY Menu Translation",
			{
				"reference_doctype": self.reference_doctype,
				"reference_name": self.reference_name,
				"locale": self.locale,
				"name": ("!=", self.name),
			},
			"name",
		)
		if duplicate:
			frappe.throw(
				_("A {0} translation already exists for {1} {2}.").format(
					self.locale, self.reference_doctype, self.reference_name
				)
			)

	def validate_public_menu_manager_changes(self):
		roles = set(frappe.get_roles())
		if (
			PUBLIC_MENU_MANAGER_ROLE not in roles
			or {"URY Manager", "System Manager"}.intersection(roles)
		):
			return
		if self.reference_doctype not in {"URY Menu Course", "Item"}:
			frappe.throw(
				_("URY Public Menu Manager can only manage menu item and section translations."),
				frappe.PermissionError,
			)

		before = self.get_doc_before_save()
		if before is not None:
			changed_fields = {
				fieldname
				for fieldname in (
					"reference_doctype",
					"reference_name",
					"locale",
				)
				if self.get(fieldname) != before.get(fieldname)
			}
			if self.reference_doctype == "URY Menu Course" and self.description_text != before.description_text:
				changed_fields.add("description_text")
			if changed_fields:
				frappe.throw(
					_("URY Public Menu Manager cannot change a translation's reference or locale."),
					frappe.PermissionError,
				)

		if self.reference_doctype == "URY Menu Course":
			assert_user_can_manage_shared_course(self.reference_name)
		else:
			assert_user_can_manage_shared_item(self.reference_name)
