# Copyright (c) 2023, Tridz Technologies Pvt. Ltd. and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from ury.ury.public_menu.slug import normalize_slug, validate_public_slug


class URYRestaurant(Document):
    def validate(self):
        self.validate_public_slug()

    def validate_public_slug(self):
        self.public_slug = normalize_slug(self.public_slug) or None
        if not self.public_slug:
            if self.public_menu_enabled:
                frappe.throw(_("Public Slug is required to enable the public menu."))
            return

        error = validate_public_slug(self.public_slug)
        if error:
            frappe.throw(_(error))

        taken = frappe.db.get_value(
            "URY Restaurant",
            {"public_slug": self.public_slug, "name": ("!=", self.name)},
            "name",
        )
        if taken:
            frappe.throw(_("Public Slug {0} is already used by another restaurant.").format(self.public_slug))