"""Protected management APIs for public QR menus."""

import json

import frappe
from frappe import _
from frappe.utils import cint, now_datetime, time_diff_in_seconds

from ury.ury.public_menu.importers.biztro_snapshot import SNAPSHOT_VERSION
from ury.ury.public_menu.editor import build_public_menu_editor_payload
from ury.ury.public_menu.restaurant_profile import (
	build_restaurant_profile,
	update_restaurant_profile,
	validate_public_image_url,
)
from ury.ury.public_menu.sections import get_public_menu_sections
from ury.ury.public_menu.themes import (
	get_public_menu_theme_values,
	resolve_public_menu_theme,
	theme_json_id,
	validate_public_menu_theme,
)
from ury.ury.public_menu.translations import save_course_name_translations

# `attached_to_field` marking the File records offered again as page backgrounds.
MENU_BACKGROUND_FIELD = "public_menu_background"


@frappe.whitelist()
def list_manageable_restaurants(branch=None):
	"""Return restaurants the current user may manage, optionally by branch."""
	_assert_permission("URY Public Menu", "read")
	_assert_permission("URY Restaurant", "read")
	filters = {}
	if branch and branch not in ("all", "All"):
		filters["branch"] = branch

	restaurants = frappe.get_list(
		"URY Restaurant",
		filters=filters,
		fields=["name", "branch", "public_slug", "public_menu_enabled", "active_public_menu"],
		order_by="name asc",
	)
	for restaurant in restaurants:
		restaurant["public_url"] = _get_public_menu_url(restaurant)
	return restaurants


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
def list_public_menu_sections(restaurant):
	"""List only the courses used by this restaurant's active menu."""
	_assert_permission("URY Public Menu", "read")
	restaurant_doc = _get_restaurant(restaurant, "read")
	return get_public_menu_sections(restaurant_doc.active_menu)


@frappe.whitelist(methods=["POST"])
def update_public_menu_section(restaurant, course, section):
	"""Update public section fields without changing the course identity."""
	_assert_permission("URY Public Menu", "write")
	restaurant_doc = _get_restaurant(restaurant, "read")
	if not isinstance(course, str) or not course:
		frappe.throw(_("Section is required."), frappe.ValidationError)
	section_values = _parse_public_menu_section(section)
	sections = get_public_menu_sections(restaurant_doc.active_menu)
	if course not in {row["name"] for row in sections}:
		frappe.throw(
			_("This section is not used by the restaurant's active menu."),
			frappe.PermissionError,
		)

	course_doc = frappe.get_doc("URY Menu Course", course)
	_assert_permission("URY Menu Course", "write", course_doc)
	if "public_cover_image" in section_values:
		course_doc.public_cover_image = section_values["public_cover_image"]
	if "public_sort_order" in section_values:
		course_doc.public_sort_order = section_values["public_sort_order"]
	if course_doc.has_value_changed("public_cover_image") or course_doc.has_value_changed(
		"public_sort_order"
	):
		course_doc.save()

	if "translations" in section_values:
		save_course_name_translations(course, section_values["translations"])

	return next(
		row for row in get_public_menu_sections(restaurant_doc.active_menu) if row["name"] == course
	)


@frappe.whitelist()
def list_public_menu_images(restaurant):
	"""Background images previously uploaded for this restaurant's menus."""
	_assert_permission("URY Public Menu", "read")
	restaurant_doc = _get_restaurant(restaurant, "read")
	urls = frappe.get_all(
		"File",
		filters={
			"attached_to_doctype": "URY Restaurant",
			"attached_to_name": restaurant_doc.name,
			"attached_to_field": MENU_BACKGROUND_FIELD,
			"is_private": 0,
		},
		pluck="file_url",
		order_by="creation desc",
		limit=20,
	)
	return list(dict.fromkeys(urls))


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
	with_layout = set(
		frappe.get_list(
			"URY Public Menu",
			filters={"restaurant": restaurant_doc.name},
			or_filters={"serial_data": ["is", "set"], "published_data": ["is", "set"]},
			pluck="name",
		)
	)
	active_menu = restaurant_doc.active_public_menu
	return [{**_serialize_menu(menu, active_menu), "has_layout": menu.name in with_layout} for menu in menus]


@frappe.whitelist()
def get_editor_payload(name):
	"""Return the draft layout, public catalog, and theme options for the editor."""
	menu, restaurant = _get_menu(name, "read")
	payload = build_public_menu_editor_payload(menu, restaurant)
	return {
		"menu": {
			"name": menu.name,
			"title": menu.title,
			"status": menu.status,
			"snapshot_version": menu.snapshot_version,
			"font_theme": _canonical_theme_selection(menu.font_theme, "FONT", restaurant.name),
			"color_theme": _canonical_theme_selection(menu.color_theme, "COLOR", restaurant.name),
			"modified": menu.modified,
			"is_active": restaurant.active_public_menu == menu.name,
			"has_unpublished_changes": _has_unpublished_changes(menu, restaurant.name),
			# An age avoids guessing the site timezone in the browser.
			"published_ago_seconds": (
				int(time_diff_in_seconds(now_datetime(), menu.published_at))
				if menu.status == "Published" and menu.published_at
				else None
			),
		},
		"payload": payload,
		"themes": _get_public_menu_themes(restaurant.name),
		"public_url": _get_public_menu_url(restaurant),
	}


@frappe.whitelist(methods=["POST"])
def save_public_menu_theme(restaurant, theme_name, theme_type, theme_json, name=None):
	"""Create or update a restaurant-scoped theme without changing global presets."""
	_assert_permission("URY Public Menu", "write")
	restaurant_doc = _get_restaurant(restaurant, "read")
	theme_name = _validate_theme_name(theme_name)
	parsed_theme = validate_public_menu_theme(theme_type, theme_json)

	if name:
		theme = frappe.get_doc("URY Menu Theme", name)
		_assert_permission("URY Menu Theme", "write", theme)
		if theme.restaurant != restaurant_doc.name:
			frappe.throw(_("This theme cannot be edited for this restaurant."), frappe.PermissionError)
		if theme.theme_type != theme_type or theme.theme_name != theme_name:
			frappe.throw(_("Theme name and type cannot be changed."), frappe.ValidationError)
	else:
		_assert_permission("URY Menu Theme", "create")
		if frappe.db.exists(
			"URY Menu Theme",
			{
				"theme_name": theme_name,
				"theme_type": theme_type,
				"restaurant": restaurant_doc.name,
			},
		):
			frappe.throw(_("A theme with this name already exists."), frappe.ValidationError)
		theme = frappe.new_doc("URY Menu Theme")
		theme.restaurant = restaurant_doc.name
		theme.theme_name = theme_name
		theme.theme_type = theme_type
		theme.scope = "USER"

	theme.theme_json = json.dumps(parsed_theme, ensure_ascii=False, separators=(",", ":"))
	if name:
		theme.save()
	else:
		theme.insert()
	return _serialize_public_menu_theme(theme)


@frappe.whitelist(methods=["POST"])
def delete_public_menu_theme(restaurant, name):
	"""Delete an unused restaurant-scoped theme."""
	_assert_permission("URY Public Menu", "write")
	restaurant_doc = _get_restaurant(restaurant, "read")
	theme = frappe.get_doc("URY Menu Theme", name)
	_assert_permission("URY Menu Theme", "delete", theme)
	if theme.restaurant != restaurant_doc.name:
		frappe.throw(_("This theme cannot be deleted for this restaurant."), frappe.PermissionError)

	if theme.theme_type == "FONT":
		draft_field = "font_theme"
		published_field = "published_font_theme"
		published_snapshot = "published_font_theme_json"
	else:
		draft_field = "color_theme"
		published_field = "published_color_theme"
		published_snapshot = "published_color_theme_json"

	# Imported layouts may reference the theme by its Biztro id instead of its name.
	references = [value for value in (theme.theme_name, theme_json_id(theme.theme_json)) if value]
	if frappe.db.exists(
		"URY Public Menu",
		{"restaurant": restaurant_doc.name, draft_field: ["in", references]},
	):
		frappe.throw(
			_("This theme is used by a public menu draft. Select another theme before deleting it."),
			frappe.ValidationError,
		)
	for empty_snapshot in (["is", "not set"], ""):
		if frappe.db.exists(
			"URY Public Menu",
			{
				"restaurant": restaurant_doc.name,
				published_field: ["in", references],
				published_snapshot: empty_snapshot,
			},
		):
			frappe.throw(
				_("This theme is used by an older public menu. Unpublish it before deleting the theme."),
				frappe.ValidationError,
			)

	theme.delete()
	return {"name": name, "deleted": True}


@frappe.whitelist(methods=["POST"])
def save_public_menu_draft(name, serial_data, font_theme=None, color_theme=None):
	"""Save an editor snapshot without changing the published menu."""
	menu, restaurant = _get_menu(name, "write")
	if cint(menu.snapshot_version) != SNAPSHOT_VERSION:
		frappe.throw(_("This public menu snapshot version is not supported."), frappe.ValidationError)
	layout = _parse_editor_layout(serial_data)
	menu.serial_data = json.dumps(layout, ensure_ascii=False, separators=(",", ":"))
	menu.font_theme = _validate_theme_selection(font_theme, "FONT", restaurant.name)
	menu.color_theme = _validate_theme_selection(color_theme, "COLOR", restaurant.name)
	menu.save()
	return _serialize_draft(menu, restaurant)


@frappe.whitelist(methods=["POST"])
def revert_public_menu_draft(name):
	"""Replace the draft with what guests currently see."""
	menu, restaurant = _get_menu(name, "write")
	if menu.status != "Published" or not menu.published_data:
		frappe.throw(_("Only a published menu can be reverted."), frappe.ValidationError)

	menu.serial_data = menu.published_data
	menu.font_theme = menu.published_font_theme
	menu.color_theme = menu.published_color_theme
	menu.save()
	return _serialize_draft(menu, restaurant)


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
	# Imported menus may carry only a published snapshot; the editor shows it as the draft.
	layout_source = menu.serial_data or menu.published_data
	if not layout_source:
		frappe.throw(
			_("Open the menu editor and save a layout before publishing."),
			frappe.ValidationError,
		)
	_parse_layout(layout_source)
	if cint(menu.snapshot_version) != SNAPSHOT_VERSION:
		frappe.throw(_("This public menu snapshot version is not supported."), frappe.ValidationError)
	font_theme = _validate_theme_selection(menu.font_theme, "FONT", restaurant.name)
	color_theme = _validate_theme_selection(menu.color_theme, "COLOR", restaurant.name)
	themes = get_public_menu_theme_values(font_theme, color_theme, restaurant.name)

	menu.serial_data = layout_source
	menu.published_data = layout_source
	menu.status = "Published"
	menu.published_at = now_datetime()
	menu.font_theme = font_theme
	menu.color_theme = color_theme
	menu.published_font_theme = font_theme
	menu.published_color_theme = color_theme
	menu.published_font_theme_json = _serialize_theme_value(themes["font"])
	menu.published_color_theme_json = _serialize_theme_value(themes["color"])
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
	menu.published_font_theme_json = None
	menu.published_color_theme_json = None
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
	return {
		"name": menu.name,
		"active": True,
		"enabled": True,
		"public_url": _get_public_menu_url(restaurant),
	}


def _get_menu(name, permission):
	if not name:
		frappe.throw(_("Public menu is required."), frappe.ValidationError)
	menu = frappe.get_doc("URY Public Menu", name)
	_assert_permission("URY Public Menu", permission, menu)
	restaurant = _get_restaurant(menu.restaurant, "read")
	return menu, restaurant


def get_manageable_restaurant(name, permission):
	if not name:
		frappe.throw(_("Restaurant is required."), frappe.ValidationError)
	restaurant = frappe.get_doc("URY Restaurant", name)
	assert_public_menu_permission("URY Restaurant", permission, restaurant)
	return restaurant


def assert_public_menu_permission(doctype, permission, doc=None):
	if not frappe.has_permission(doctype, permission, doc=doc):
		frappe.throw(_("Not permitted"), frappe.PermissionError)


_get_restaurant = get_manageable_restaurant
_assert_permission = assert_public_menu_permission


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


def _parse_public_menu_section(section: object) -> dict[str, object]:
	if isinstance(section, str):
		try:
			section = json.loads(section)
		except (TypeError, ValueError):
			frappe.throw(_("Section update must be a JSON object."), frappe.ValidationError)
	if not isinstance(section, dict):
		frappe.throw(_("Section update must be a JSON object."), frappe.ValidationError)
	if any(not isinstance(fieldname, str) for fieldname in section):
		frappe.throw(_("Section update must be a JSON object."), frappe.ValidationError)

	allowed_fields = {"public_cover_image", "public_sort_order", "translations"}
	unknown_fields = set(section).difference(allowed_fields)
	if unknown_fields:
		frappe.throw(
			_("Unsupported section fields: {0}").format(", ".join(sorted(unknown_fields))),
			frappe.ValidationError,
		)
	if not section:
		frappe.throw(_("At least one section field must be provided."), frappe.ValidationError)

	values = dict(section)
	if "public_cover_image" in values:
		image_url = values["public_cover_image"]
		if image_url is not None and not isinstance(image_url, str):
			frappe.throw(_("Section cover image must be a file URL."), frappe.ValidationError)
		image_url = image_url.strip() if isinstance(image_url, str) else None
		if image_url and len(image_url) > 140:
			frappe.throw(_("Section cover image URL cannot exceed 140 characters."), frappe.ValidationError)
		validate_public_image_url(image_url or None)
		values["public_cover_image"] = image_url or None

	if "public_sort_order" in values:
		sort_order = values["public_sort_order"]
		if isinstance(sort_order, bool) or not isinstance(sort_order, int):
			frappe.throw(_("Section order must be a whole number."), frappe.ValidationError)

	if "translations" in values:
		translations = values["translations"]
		if not isinstance(translations, dict):
			frappe.throw(_("Section translations must be an object."), frappe.ValidationError)
		from ury.ury.public_menu.translations import SUPPORTED_LOCALES

		if any(not isinstance(locale, str) for locale in translations):
			frappe.throw(_("Section translations must be an object."), frappe.ValidationError)
		unknown_locales = set(translations).difference(SUPPORTED_LOCALES)
		if unknown_locales:
			frappe.throw(
				_("Unsupported section locales: {0}").format(", ".join(sorted(unknown_locales))),
				frappe.ValidationError,
			)
		for value in translations.values():
			if not isinstance(value, str):
				frappe.throw(
					_("Section names must be text."),
					frappe.ValidationError,
				)
			if len(value.strip()) > 140:
				frappe.throw(
					_("Section names cannot exceed 140 characters."),
					frappe.ValidationError,
				)
		values["translations"] = {
			locale: value.strip() for locale, value in translations.items()
		}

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


def _parse_editor_layout(value):
	if not isinstance(value, str) or not value:
		frappe.throw(_("Draft layout must contain valid JSON."), frappe.ValidationError)
	if len(value.encode("utf-8")) > 2 * 1024 * 1024:
		frappe.throw(_("Draft layout cannot exceed 2 MiB."), frappe.ValidationError)

	layout = _parse_layout(value)
	if len(layout) > 500:
		frappe.throw(_("Draft layout cannot contain more than 500 blocks."), frappe.ValidationError)
	root = layout.get("ROOT")
	if not isinstance(root, dict) or _resolved_node_name(root) != "ContainerBlock":
		frappe.throw(_("Draft layout must have a ContainerBlock root."), frappe.ValidationError)

	allowed_blocks = {
		"ContainerBlock",
		"HeaderBlock",
		"CategoryBlock",
		"FeaturedBlock",
		"ItemBlock",
		"NavigatorBlock",
		"MenuSectionBlock",
		"HeadingElement",
		"TextElement",
		"Heading",
		"Text",
	}
	for node_id, node in layout.items():
		if not isinstance(node_id, str) or not isinstance(node, dict):
			frappe.throw(_("Draft layout contains an invalid block."), frappe.ValidationError)
		name = _resolved_node_name(node)
		if name not in allowed_blocks:
			frappe.throw(_("Draft layout contains an unsupported block."), frappe.ValidationError)
		if not isinstance(node.get("props", {}), dict):
			frappe.throw(_("Draft layout contains invalid block properties."), frappe.ValidationError)
		children = node.get("nodes", [])
		linked_nodes = node.get("linkedNodes", {})
		if not isinstance(children, list) or any(not isinstance(child, str) for child in children):
			frappe.throw(_("Draft layout contains invalid block references."), frappe.ValidationError)
		if not isinstance(linked_nodes, dict) or any(
			not isinstance(child, str) for child in linked_nodes.values()
		):
			frappe.throw(_("Draft layout contains invalid block references."), frappe.ValidationError)
		if any(child not in layout for child in [*children, *linked_nodes.values()]):
			frappe.throw(_("Draft layout references a missing block."), frappe.ValidationError)

	visiting = set()
	visited = set()

	def visit(node_id):
		if node_id in visiting:
			frappe.throw(_("Draft layout cannot contain block cycles."), frappe.ValidationError)
		if node_id in visited:
			return
		visiting.add(node_id)
		node = layout[node_id]
		child_ids = [*node.get("nodes", []), *node.get("linkedNodes", {}).values()]
		for child_id in child_ids:
			visit(child_id)
		visiting.remove(node_id)
		visited.add(node_id)

	for node_id in layout:
		visit(node_id)

	return layout


def _resolved_node_name(node):
	node_type = node.get("type")
	if isinstance(node_type, dict):
		return node_type.get("resolvedName")
	return None


def _get_public_menu_themes(restaurant_name):
	fields = ["name", "theme_name", "theme_type", "restaurant", "theme_json"]
	rows = []
	for filters in (
		{"restaurant": restaurant_name},
		{"restaurant": ["is", "not set"]},
		{"restaurant": ""},
	):
		rows.extend(
			frappe.get_all(
				"URY Menu Theme",
				filters={**filters, "theme_type": ["in", ["FONT", "COLOR"]]},
				fields=fields,
				order_by="theme_name asc",
			)
		)
	unique_themes = {}
	for row in rows:
		key = (row.theme_type, row.theme_name)
		current = unique_themes.get(key)
		if current is None or row.restaurant == restaurant_name:
			unique_themes[key] = row
	return [
		{
			"id": row.name,
			"name": row.theme_name,
			"type": row.theme_type,
			"editable": row.restaurant == restaurant_name,
			"value": json.loads(row.theme_json),
		}
		for row in sorted(unique_themes.values(), key=lambda theme: theme.theme_name)
		if row.restaurant in (None, "", restaurant_name)
	]


def _validate_theme_selection(theme_name, theme_type, restaurant_name):
	if theme_name in (None, ""):
		return None
	if not isinstance(theme_name, str):
		frappe.throw(_("Theme selection is invalid."), frappe.ValidationError)

	theme = resolve_public_menu_theme(theme_name, theme_type, restaurant_name)
	if theme:
		return theme.theme_name
	frappe.throw(_("Selected theme is not available for this restaurant."), frappe.ValidationError)


def _canonical_theme_selection(theme_name, theme_type, restaurant_name):
	theme = resolve_public_menu_theme(theme_name, theme_type, restaurant_name)
	return theme.theme_name if theme else theme_name


def _validate_theme_name(theme_name):
	if not isinstance(theme_name, str):
		frappe.throw(_("Theme name is required."), frappe.ValidationError)
	theme_name = theme_name.strip()
	if not theme_name or len(theme_name) > 140:
		frappe.throw(_("Theme name must contain 1 to 140 characters."), frappe.ValidationError)
	return theme_name


def _serialize_public_menu_theme(theme):
	return {
		"id": theme.name,
		"name": theme.theme_name,
		"type": theme.theme_type,
		"editable": True,
		"value": json.loads(theme.theme_json),
	}


def _serialize_theme_value(theme):
	if not theme:
		return None
	return json.dumps(theme["value"], ensure_ascii=False, separators=(",", ":"))


def _get_public_menu_url(restaurant):
	if (
		not restaurant.public_menu_enabled
		or not restaurant.public_slug
		or restaurant.active_public_menu is None
	):
		return None
	domain = (
		frappe.db.get_single_value("URY Public Menu Settings", "public_root_domain")
		or "qrmenu.bron.cafe"
	)
	return f"https://{restaurant.public_slug}.{domain}"


def _serialize_draft(menu, restaurant):
	return {
		**_serialize_menu(menu, restaurant.active_public_menu),
		"has_unpublished_changes": _has_unpublished_changes(menu, restaurant.name),
	}


def _has_unpublished_changes(menu, restaurant_name):
	"""Whether the draft differs from what was last published."""
	if menu.status != "Published" or not menu.published_data:
		return False
	try:
		if json.loads(menu.serial_data or menu.published_data) != json.loads(menu.published_data):
			return True
	except ValueError:
		return True
	if (menu.font_theme or None) != (menu.published_font_theme or None):
		return True
	if (menu.color_theme or None) != (menu.published_color_theme or None):
		return True

	# Editing a selected custom theme changes the draft but not its published snapshot.
	themes = get_public_menu_theme_values(menu.font_theme, menu.color_theme, restaurant_name)
	for key, snapshot in (
		("font", menu.get("published_font_theme_json")),
		("color", menu.get("published_color_theme_json")),
	):
		if snapshot and themes[key] and json.loads(snapshot) != themes[key]["value"]:
			return True
	return False


def _serialize_menu(menu, active_menu):
	return {
		"name": menu.name,
		"title": menu.title,
		"status": menu.status,
		"published_at": menu.get("published_at"),
		"modified": menu.get("modified"),
		"is_active": menu.name == active_menu,
		"has_layout": bool(menu.get("serial_data") or menu.get("published_data")),
	}
