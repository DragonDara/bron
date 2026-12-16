import json

import frappe
from frappe import _
from frappe.model.document import Document

from ury.ury.public_menu.themes import validate_public_menu_theme


class URYMenuTheme(Document):
	def validate(self):
		theme_json = validate_public_menu_theme(self.theme_type, self.theme_json)
		self.theme_json = json.dumps(theme_json, ensure_ascii=False, separators=(",", ":"))

		roles = set(frappe.get_roles())
		if (
			"URY Public Menu Manager" not in roles
			or roles.intersection({"System Manager", "URY Manager"})
		):
			return
		if not self.restaurant:
			frappe.throw(_("Public menu managers cannot create global themes."), frappe.PermissionError)
		restaurant = frappe.get_doc("URY Restaurant", self.restaurant)
		if not frappe.has_permission("URY Restaurant", "write", doc=restaurant):
			frappe.throw(_("Not permitted"), frappe.PermissionError)

		previous = self.get_doc_before_save()
		if not previous:
			self.scope = "USER"
		if previous and any(
			previous.get(fieldname) != self.get(fieldname)
			for fieldname in ("restaurant", "theme_name", "theme_type", "scope")
		):
			frappe.throw(
				_("Public menu managers cannot change a theme's name, type, scope, or restaurant."),
				frappe.PermissionError,
			)
