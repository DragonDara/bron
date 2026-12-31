"""Build the live, allowlisted public catalog from a restaurant's active menu."""

import frappe
from frappe.utils import flt, strip_html

from ury.ury.public_menu.ingredients import resolve_item_ingredients

ROOT_ITEM_GROUP = "All Item Groups"
# Groups ERPNext ships with. They say how an item is stocked, not where guests find it.
STANDARD_ITEM_GROUPS = frozenset(
	{ROOT_ITEM_GROUP, "Products", "Raw Material", "Services", "Sub Assemblies", "Consumable"}
)


def build_menu_catalog(menu_name):
	"""Return the public catalog and the identifiers needed for translations."""
	if not menu_name:
		return {"courses": [], "items": []}, set(), set(), set()

	menu_rows = frappe.get_all(
		"URY Menu Item",
		filters={
			"parent": menu_name,
			"parenttype": "URY Menu",
			"disabled": 0,
			# Rows kept for the POS but hidden from guests.
			"hide_in_public_menu": 0,
		},
		fields=["item", "rate", "course", "special_dish", "idx"],
		order_by="idx asc",
	)
	item_codes = list(dict.fromkeys(row.item for row in menu_rows if row.item))
	if not item_codes:
		return {"courses": [], "items": []}, set(), set(), set()

	item_fields = ["name", "item_name", "description", "image", "disabled", "item_group"]
	item_meta = frappe.get_meta("Item")
	for fieldname in ("custom_allergens",):
		if item_meta.has_field(fieldname):
			item_fields.append(fieldname)

	item_docs = frappe.get_all(
		"Item",
		filters={"name": ["in", item_codes], "disabled": 0},
		fields=item_fields,
	)
	items_by_code = {item.name: item for item in item_docs}
	menu_rows = [row for row in menu_rows if row.item in items_by_code]
	if not menu_rows:
		return {"courses": [], "items": []}, set(), set(), set()

	item_codes = list(dict.fromkeys(row.item for row in menu_rows))
	menu_rows_by_code = {row.item: row for row in menu_rows}
	variant_links = frappe.get_all(
		"POS Item Variants",
		filters={
			"parent": ["in", item_codes],
			"parenttype": "Item",
		},
		fields=["parent", "item", "idx"],
		order_by="parent asc, idx asc",
	)
	variant_codes = {link.item for link in variant_links if link.item in menu_rows_by_code}

	ingredients_by_item, ingredient_item_codes = resolve_item_ingredients(item_codes)
	course_names = {row.course for row in menu_rows if row.course and row.item not in variant_codes}
	courses = _get_courses(course_names)
	sections = _get_course_sections(
		[
			(row.course, items_by_code[row.item].get("item_group"))
			for row in menu_rows
			if row.course and row.item not in variant_codes
		]
	)
	for course in courses:
		course["section"] = sections.get(course["name"])

	variants_by_parent = {}
	for link in variant_links:
		variant_row = menu_rows_by_code.get(link.item)
		variant_item = items_by_code.get(link.item)
		if variant_row and variant_item and link.parent in items_by_code:
			variants_by_parent.setdefault(link.parent, []).append(
				{
					"item_code": link.item,
					"name": variant_item.item_name,
					"price": flt(variant_row.rate),
				}
			)

	public_items = []
	for row in menu_rows:
		if row.item in variant_codes:
			continue

		item = items_by_code[row.item]
		public_items.append(
			{
				"item_code": row.item,
				"name": item.item_name,
				"description": public_description(item),
				"image": item.image,
				"allergens": item.get("custom_allergens"),
				"ingredients": ingredients_by_item.get(row.item, []),
				"price": flt(row.rate),
				"course": row.course,
				"featured": bool(row.special_dish),
				"variants": variants_by_parent.get(row.item, []),
			}
		)

	translation_item_codes = set(item_codes) | ingredient_item_codes
	return (
		{"courses": courses, "items": public_items},
		translation_item_codes,
		course_names,
		ingredient_item_codes,
	)


def public_description(item):
	"""ERPNext copies the name into an empty description; guests need not see it twice."""
	if strip_html(item.description or "").strip() == (item.item_name or "").strip():
		return None
	return item.description


def _get_courses(course_names):
	if not course_names:
		return []

	fields = ["name", "course", "icon"]
	course_meta = frappe.get_meta("URY Menu Course")
	for fieldname in ("public_cover_image", "public_sort_order"):
		if course_meta.has_field(fieldname):
			fields.append(fieldname)

	order_by = (
		"public_sort_order asc, course asc" if course_meta.has_field("public_sort_order") else "course asc"
	)
	courses = frappe.get_all(
		"URY Menu Course",
		filters={"name": ["in", list(course_names)]},
		fields=fields,
		order_by=order_by,
	)
	return [
		{
			"name": course.name,
			"course": course.course,
			"icon": course.icon,
			"cover_image": course.get("public_cover_image"),
			"sort_order": course.get("public_sort_order") or 0,
		}
		for course in courses
	]


def _get_course_sections(course_groups):
	"""Map each course to the top Item Group above it, e.g. Martini -> Bar.

	`course_groups` holds one (course, item group) pair per dish. Dishes decide by
	majority; when theirs are only standard groups, an Item Group named like the
	course is used instead.
	"""
	if not course_groups:
		return {}

	groups = {
		group.name: group
		for group in frappe.get_all(
			"Item Group",
			fields=["name", "item_group_name", "parent_item_group", "image"],
		)
	}
	votes = {}
	for course, item_group in course_groups:
		top = _top_item_group(item_group, groups)
		course_votes = votes.setdefault(course, {})
		if top:
			course_votes[top] = course_votes.get(top, 0) + 1

	sections = {}
	for course, course_votes in votes.items():
		top = max(course_votes, key=course_votes.get) if course_votes else _top_item_group(course, groups)
		if top:
			image = groups[top].image
			sections[course] = {
				"name": top,
				"title": groups[top].item_group_name or top,
				"image": None if (image or "").startswith("/private/") else image or None,
			}
	return sections


def _top_item_group(name, groups):
	"""Return the ancestor right below the tree root, or None for standard groups."""
	seen = set()
	while name in groups and name not in seen:
		seen.add(name)
		parent = groups[name].parent_item_group
		if not parent or parent not in groups or not groups[parent].parent_item_group:
			break
		name = parent
	if name not in groups or name in STANDARD_ITEM_GROUPS or not groups[name].parent_item_group:
		return None
	return name
