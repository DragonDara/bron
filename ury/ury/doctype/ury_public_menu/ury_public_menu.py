import json

import frappe
from frappe import _
from frappe.model.document import Document


class URYPublicMenu(Document):
	def validate(self):
		for fieldname in ("serial_data", "published_data"):
			self._validate_layout_json(fieldname)

	def _validate_layout_json(self, fieldname):
		value = self.get(fieldname)
		if not value:
			return
		try:
			json.loads(value)
		except ValueError:
			frappe.throw(_("{0} must be valid JSON.").format(self.meta.get_label(fieldname)))
