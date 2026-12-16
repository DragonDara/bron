"""Build the public-facing portion of a URY Restaurant profile."""

from collections.abc import Mapping
from decimal import Decimal, InvalidOperation

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint, flt

WEEKDAYS = (
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
	"saturday",
	"sunday",
)

ADDRESS_FIELDS = (
	"address_line1",
	"address_line2",
	"city",
	"state",
	"country",
	"pincode",
)

PROFILE_TEXT_LIMITS = {
	"image": 140,
	"public_slug": 63,
	"public_description": 2000,
	"public_banner": 140,
	"public_phone": 140,
	"public_whatsapp": 140,
	"public_website": 140,
	"public_instagram": 140,
	"public_facebook": 140,
	"public_tiktok": 140,
	"public_twitter": 140,
}
PROFILE_BOOLEAN_FIELDS = (
	"service_dine_in",
	"service_takeout",
	"service_delivery",
)
PROFILE_FIELDS = frozenset((*PROFILE_TEXT_LIMITS, *PROFILE_BOOLEAN_FIELDS, "delivery_fee"))


def build_restaurant_profile(restaurant):
	"""Return only public profile fields; omit branch and accounting details."""
	address = _get_address(restaurant.address)
	address_phone = address.pop("phone", None)
	opening_hours = _get_opening_hours(restaurant.branch)
	currency = _get_currency(restaurant.active_menu)

	return {
		"name": restaurant.name,
		"description": restaurant.public_description,
		"logo": restaurant.image,
		"banner": restaurant.public_banner,
		"slug": restaurant.public_slug,
		"phone": restaurant.public_phone or address_phone,
		"whatsapp": restaurant.public_whatsapp,
		"website": restaurant.public_website,
		"socials": {
			"instagram": restaurant.public_instagram,
			"facebook": restaurant.public_facebook,
			"tiktok": restaurant.public_tiktok,
			"twitter": restaurant.public_twitter,
		},
		"services": {
			"dine_in": bool(restaurant.service_dine_in),
			"takeout": bool(restaurant.service_takeout),
			"delivery": bool(restaurant.service_delivery),
		},
		"delivery_fee": flt(restaurant.delivery_fee),
		"address": address,
		"opening_hours": opening_hours,
		"currency": currency,
	}


def update_restaurant_profile(restaurant: Document, values: Mapping[str, object]) -> None:
	"""Apply only editable public-profile fields to an authorized restaurant."""
	unknown_fields = {
		fieldname
		for fieldname in values
		if not isinstance(fieldname, str) or fieldname not in PROFILE_FIELDS
	}
	if unknown_fields:
		frappe.throw(
			_("Unsupported public profile fields: {0}").format(
				", ".join(sorted(str(fieldname) for fieldname in unknown_fields))
			),
			frappe.ValidationError,
		)

	for fieldname, limit in PROFILE_TEXT_LIMITS.items():
		if fieldname not in values:
			continue
		value = values[fieldname]
		if value is not None and not isinstance(value, str):
			frappe.throw(_("{0} must be text.").format(fieldname), frappe.ValidationError)
		text = (value or "").strip() if isinstance(value, str) else ""
		if len(text) > limit:
			frappe.throw(
				_("{0} cannot exceed {1} characters.").format(fieldname, limit),
				frappe.ValidationError,
			)
		if fieldname in ("image", "public_banner"):
			validate_public_image_url(text or None)
		setattr(restaurant, fieldname, text or None)

	for fieldname in PROFILE_BOOLEAN_FIELDS:
		if fieldname not in values:
			continue
		value = values[fieldname]
		if isinstance(value, bool):
			setattr(restaurant, fieldname, int(value))
		elif isinstance(value, int) and value in (0, 1):
			setattr(restaurant, fieldname, value)
		else:
			frappe.throw(_("{0} must be enabled or disabled.").format(fieldname), frappe.ValidationError)

	if "delivery_fee" in values:
		value = values["delivery_fee"]
		if isinstance(value, bool) or not isinstance(value, (int, float, str, Decimal)):
			frappe.throw(_("Delivery fee must be a non-negative number."), frappe.ValidationError)
		if isinstance(value, str) and not value.strip():
			value = "0"
		try:
			amount = Decimal(str(value))
		except InvalidOperation:
			frappe.throw(_("Delivery fee must be a non-negative number."), frappe.ValidationError)
		if not amount.is_finite() or amount < 0:
			frappe.throw(_("Delivery fee must be a non-negative number."), frappe.ValidationError)
		restaurant.delivery_fee = flt(amount)


def validate_public_image_url(file_url: str | None) -> None:
	"""Require menu logo/banner references to resolve to a public Frappe File."""
	if not file_url:
		return
	if not file_url.startswith("/files/"):
		frappe.throw(_("Select a public image uploaded to this site."), frappe.ValidationError)

	is_private = frappe.db.get_value("File", {"file_url": file_url}, "is_private")
	if is_private is None or cint(is_private):
		frappe.throw(_("Select a public image uploaded to this site."), frappe.ValidationError)


def _get_address(address_name):
	if not address_name:
		return {}

	address = frappe.db.get_value(
		"Address",
		address_name,
		[*ADDRESS_FIELDS, "phone"],
		as_dict=True,
	)
	if not address:
		return {}
	result = {fieldname: address.get(fieldname) for fieldname in ADDRESS_FIELDS if address.get(fieldname)}
	result["phone"] = address.get("phone")
	return result


def _get_opening_hours(branch):
	if not branch:
		return None

	schedule_name = frappe.db.get_value(
		"URY Branch Operating Schedule",
		{"branch": branch, "enabled": 1},
		"name",
	)
	if not schedule_name:
		return None

	schedule = frappe.db.get_value(
		"URY Branch Operating Schedule",
		schedule_name,
		["timezone"],
		as_dict=True,
	)
	if not schedule:
		return None
	windows = frappe.get_all(
		"URY Branch Service Window",
		filters={
			"parent": schedule_name,
			"parenttype": "URY Branch Operating Schedule",
			"parentfield": ["in", list(WEEKDAYS)],
			"enabled": 1,
		},
		fields=["parentfield", "service_name", "open_time", "close_time", "idx"],
		order_by="parentfield asc, idx asc",
	)

	days = {weekday: [] for weekday in WEEKDAYS}
	for window in windows:
		days[window.parentfield].append(
			{
				"service": window.service_name,
				"opens": str(window.open_time),
				"closes": str(window.close_time),
			}
		)
	return {"timezone": schedule.timezone, "days": days}


def _get_currency(menu_name):
	if not menu_name:
		return None
	price_list = frappe.db.get_value("URY Menu", menu_name, "price_list")
	if not price_list:
		return None
	return frappe.db.get_value("Price List", price_list, "currency")
