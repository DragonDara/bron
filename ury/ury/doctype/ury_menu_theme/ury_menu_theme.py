import json

import frappe
from frappe import _
from frappe.model.document import Document


class URYMenuTheme(Document):
	def validate(self):
		try:
			json.loads(self.theme_json)
		except (TypeError, ValueError):
			frappe.throw(_("Theme JSON must be valid JSON."))
