"""Protected management APIs for public QR menus."""

import json

import frappe
from frappe import _
from frappe.utils import cint, now_datetime

from ury.ury.public_menu.importers.biztro_snapshot import SNAPSHOT_VERSION
from ury.ury.public_menu.restaurant_profile import (
	build_restaurant_profile,
	update_restaurant_profile,
)


@frappe.whitelist()
def list_manageable_restaurants(branch=None):
	"""Return restaurants the current user may manage, optionally by branch."""
	_assert_permission("URY Public Menu", "read")
	_assert_permission("URY Restaurant", "read")
	filters = {}
	if branch and branch not in ("all", "All"):
		filters["branch"] = branch

	return frappe.get_list(
		"URY Restaurant",
		filters=filters,
		fields=["name", "branch", "public_slug", "public_menu_enabled", "active_public_menu"],
		order_by="name asc",
	)


@frappe.whitelist()
def get_public_profile(restaurant: str) -> dict[str, object]:
	"""Return public profile data and the linked read-only address/hours."""
	_assert_permission("URY Public Menu", "read")
	restaurant_doc = _get_restaurant(restaurant, "read")
	return build_restaurant_profile(restaurant_doc)


@frappe.whitelist(methods=["POST"])
def update_public_profile(restaurant: str, profile: object) -> dict[str, object]:
	"""Update the public profile without allowing Address or schedule edits."""
	_assert_permission("URY Public Menu", "read")
	restaurant_doc = _get_restaurant(restaurant, "write")
	profile_values = _parse_public_profile(profile)
	update_restaurant_profile(restaurant_doc, profile_values)
	restaurant_doc.save()
	return build_restaurant_profile(restaurant_doc)


@frappe.whitelist()
def list_public_menus(restaurant):
	"""List public layouts for one authorized restaurant."""
	restaurant_doc = _get_restaurant(restaurant, "read")
	_assert_permission("URY Public Menu", "read")
	menus = frappe.get_list(
		"URY Public Menu",
		filters={"restaurant": restaurant_doc.name},
		fields=["name", "title", "status", "published_at", "modified"],
		order_by="modified desc",
	)
	active_menu = restaurant_doc.active_public_menu
	return [_serialize_menu(menu, active_menu) for menu in menus]


@frappe.whitelist(methods=["POST"])
def create_public_menu(restaurant, title):
	restaurant_doc = _get_restaurant(restaurant, "read")
	_assert_permission("URY Public Menu", "create")
	title = _validate_title(title, restaurant_doc.name)

	menu = frappe.get_doc(
		{
			"doctype": "URY Public Menu",
			"restaurant": restaurant_doc.name,
			"title": title,
			"status": "Draft",
			"snapshot_version": SNAPSHOT_VERSION,
		}
	)
	menu.insert()
	return _serialize_menu(menu, restaurant_doc.active_public_menu)


@frappe.whitelist(methods=["POST"])
def rename_public_menu(name, title):
	menu, restaurant = _get_menu(name, "write")
	menu.title = _validate_title(title, restaurant.name, exclude_name=menu.name)
	menu.save()
	return _serialize_menu(menu, restaurant.active_public_menu)


@frappe.whitelist(methods=["POST"])
def duplicate_public_menu(name, title):
	source, restaurant = _get_menu(name, "read")
	_assert_permission("URY Public Menu", "create")
	title = _validate_title(title, restaurant.name)

	menu = frappe.get_doc(
		{
			"doctype": "URY Public Menu",
			"restaurant": restaurant.name,
			"title": title,
			"status": "Draft",
			"snapshot_version": source.snapshot_version,
			"serial_data": source.serial_data or source.published_data,
			"font_theme": source.font_theme or source.published_font_theme,
			"color_theme": source.color_theme or source.published_color_theme,
		}
	)
	menu.insert()
	return _serialize_menu(menu, restaurant.active_public_menu)


@frappe.whitelist(methods=["POST"])
def delete_public_menu(name):
	menu, restaurant = _get_menu(name, "delete")
	if restaurant.active_public_menu == menu.name:
		frappe.throw(_("Choose another active menu before deleting this one."), frappe.ValidationError)
	menu.delete()
	return {"name": menu.name, "deleted": True}


@frappe.whitelist(methods=["POST"])
def publish_public_menu(name):
	menu, restaurant = _get_menu(name, "write")
	_parse_layout(menu.serial_data)
	if cint(menu.snapshot_version) != SNAPSHOT_VERSION:
		frappe.throw(_("This public menu snapshot version is not supported."), frappe.ValidationError)

	menu.published_data = menu.serial_data
	menu.status = "Published"
	menu.published_at = now_datetime()
	menu.published_font_theme = menu.font_theme
	menu.published_color_theme = menu.color_theme
	menu.save()
	return _serialize_menu(menu, restaurant.active_public_menu)


@frappe.whitelist(methods=["POST"])
def unpublish_public_menu(name):
	menu, restaurant = _get_menu(name, "write")
	if restaurant.active_public_menu == menu.name:
		restaurant.active_public_menu = None
		restaurant.public_menu_enabled = 0
		restaurant.save()

	menu.status = "Draft"
	menu.published_data = None
	menu.published_at = None
	menu.published_font_theme = None
	menu.published_color_theme = None
	menu.save()
	return _serialize_menu(menu, restaurant.active_public_menu)


@frappe.whitelist(methods=["POST"])
def set_active_public_menu(name):
	menu, restaurant = _get_menu(name, "write")
	if menu.status != "Published" or not menu.published_data:
		frappe.throw(_("Only a published menu can be made active."), frappe.ValidationError)
	_parse_layout(menu.published_data)

	restaurant.active_public_menu = menu.name
	restaurant.public_menu_enabled = 1
	restaurant.save()
	return {"name": menu.name, "active": True, "enabled": True}


def _get_menu(name, permission):
	if not name:
		frappe.throw(_("Public menu is required."), frappe.ValidationError)
	menu = frappe.get_doc("URY Public Menu", name)
	_assert_permission("URY Public Menu", permission, menu)
	restaurant = _get_restaurant(menu.restaurant, "read")
	return menu, restaurant


def _get_restaurant(name, permission):
	if not name:
		frappe.throw(_("Restaurant is required."), frappe.ValidationError)
	restaurant = frappe.get_doc("URY Restaurant", name)
	_assert_permission("URY Restaurant", permission, restaurant)
	return restaurant


def _assert_permission(doctype, permission, doc=None):
	if not frappe.has_permission(doctype, permission, doc=doc):
		frappe.throw(_("Not permitted"), frappe.PermissionError)


def _parse_public_profile(profile: object) -> dict[str, object]:
	if isinstance(profile, str):
		try:
			profile = json.loads(profile)
		except (TypeError, ValueError):
			frappe.throw(_("Public profile must be a JSON object."), frappe.ValidationError)
	if not isinstance(profile, dict):
		frappe.throw(_("Public profile must be a JSON object."), frappe.ValidationError)
	values = {}
	for fieldname, value in profile.items():
		if not isinstance(fieldname, str):
			frappe.throw(_("Public profile must be a JSON object."), frappe.ValidationError)
		values[fieldname] = value
	return values


def _validate_title(title, restaurant, exclude_name=None):
	if not isinstance(title, str):
		frappe.throw(_("Menu title is required."), frappe.ValidationError)
	title = title.strip()
	if not title:
		frappe.throw(_("Menu title is required."), frappe.ValidationError)
	if len(title) > 140:
		frappe.throw(_("Menu title cannot exceed 140 characters."), frappe.ValidationError)

	filters = {"restaurant": restaurant, "title": title}
	if exclude_name:
		filters["name"] = ["!=", exclude_name]
	if frappe.db.exists("URY Public Menu", filters):
		frappe.throw(_("A menu with this title already exists for the restaurant."), frappe.ValidationError)
	return title


def _parse_layout(value):
	try:
		layout = json.loads(value or "")
	except (TypeError, ValueError):
		frappe.throw(_("Draft layout must contain valid JSON."), frappe.ValidationError)
	if not isinstance(layout, dict) or not layout:
		frappe.throw(_("Draft layout must be a non-empty JSON object."), frappe.ValidationError)
	return layout


def _serialize_menu(menu, active_menu):
	return {
		"name": menu.name,
		"title": menu.title,
		"status": menu.status,
		"published_at": menu.get("published_at"),
		"modified": menu.get("modified"),
		"is_active": menu.name == active_menu,
	}
