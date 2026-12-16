"""Build the public-facing portion of a URY Restaurant profile."""

import frappe
from frappe.utils import flt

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
