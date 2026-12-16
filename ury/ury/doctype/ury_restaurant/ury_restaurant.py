# Copyright (c) 2023, Tridz Technologies Pvt. Ltd. and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from ury.ury.public_menu.restaurant_profile import validate_public_image_url
from ury.ury.public_menu.slug import normalize_slug, validate_public_slug

PUBLIC_MENU_MANAGER_FIELDS = frozenset(
    {
        "image",
        "public_menu_enabled",
        "public_slug",
        "active_public_menu",
        "public_description",
        "public_banner",
        "public_phone",
        "public_whatsapp",
        "public_website",
        "public_instagram",
        "public_facebook",
        "public_tiktok",
        "public_twitter",
        "service_dine_in",
        "service_takeout",
        "service_delivery",
        "delivery_fee",
    }
)


class URYRestaurant(Document):
    def validate(self):
        self.validate_public_slug()
        self.validate_public_menu_manager_changes()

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

    def validate_public_menu_manager_changes(self) -> None:
        roles = set(frappe.get_roles())
        if (
            "URY Public Menu Manager" not in roles
            or {"URY Manager", "System Manager"}.intersection(roles)
        ):
            return

        before = self.get_doc_before_save()
        if before is None:
            return

        changed_fields = [
            field.fieldname
            for field in self.meta.fields
            if field.fieldname
            and frappe.as_json(self.get(field.fieldname)) != frappe.as_json(before.get(field.fieldname))
        ]
        allowed_fields = {
            field.fieldname
            for field in self.meta.fields
            if field.fieldname
            and field.fieldname in PUBLIC_MENU_MANAGER_FIELDS
            and int(field.permlevel or 0) == 1
        }
        for fieldname in set(changed_fields).intersection({"image", "public_banner"}):
            validate_public_image_url(self.get(fieldname))
        if not set(changed_fields).issubset(allowed_fields):
            frappe.throw(
                _("URY Public Menu Manager can only edit public QR menu fields."),
                frappe.PermissionError,
            )
