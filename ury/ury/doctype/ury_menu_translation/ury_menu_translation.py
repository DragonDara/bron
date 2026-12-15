import frappe
from frappe import _
from frappe.model.document import Document


class URYMenuTranslation(Document):
	def validate(self):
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
