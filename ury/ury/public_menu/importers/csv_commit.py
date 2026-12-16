"""Persist grouped CSV rows as Items, URY Menu rows and variants.

Preview and commit share one resolver so the preview shows exactly what the
commit will do. Writes use the caller's own permissions (no
`ignore_permissions`) and run inside the request transaction: any failure
rolls the whole import back.
"""

import frappe
from frappe import _
from frappe.utils import flt, strip_html

from ury.ury.public_menu.sections import assert_user_can_manage_shared_content

MAX_CODE_ATTEMPTS = 50
PREVIEW_ITEM_LIMIT = 200


def get_restaurant_currency(restaurant):
	return frappe.get_cached_value("Company", restaurant.company, "default_currency")


def preview_items(restaurant, items):
	"""Describe what committing `items` would do, without writing."""
	writer = _MenuWriter(restaurant, items)
	writer.assert_permissions()
	plans = writer.plan()
	return {
		"summary": _summarize(plans, writer.new_course_names()),
		"items": [_serialize_plan(plan) for plan in plans[:PREVIEW_ITEM_LIMIT]],
		"truncated": len(plans) > PREVIEW_ITEM_LIMIT,
	}


def commit_items(restaurant, items):
	"""Create/update everything for `items` and return the same summary shape."""
	writer = _MenuWriter(restaurant, items)
	writer.assert_permissions()
	plans = writer.plan()
	writer.write(plans)
	return {"summary": _summarize(plans, writer.created_courses)}


def _summarize(plans, courses):
	return {
		"items": len(plans),
		"variants": sum(len(plan["variants"]) for plan in plans if plan["variant_items"]),
		"create": sum(1 for plan in plans if plan["action"] == "create"),
		"update": sum(1 for plan in plans if plan["action"] == "update"),
		"unchanged": sum(1 for plan in plans if plan["action"] == "unchanged"),
		"new_courses": len(courses),
		"images_skipped": sum(1 for plan in plans if plan["image"]),
	}


def export_rows(restaurant):
	"""Return canonical CSV rows for the restaurant's active menu."""
	menu = _get_active_menu(restaurant)
	menu_rows = {row.item: row for row in menu.items}
	if not menu_rows:
		return []

	item_names = list(menu_rows)
	items = {
		item.name: item
		for item in frappe.get_all(
			"Item",
			filters={"name": ["in", item_names]},
			fields=["name", "item_code", "item_name", "description"],
		)
	}
	variants_of = {}
	for parent in frappe.get_all(
		"POS Item Variants",
		filters={"parent": ["in", item_names], "parenttype": "Item"},
		fields=["parent", "item"],
		order_by="idx",
	):
		variants_of.setdefault(parent.parent, []).append(parent["item"])
	variant_codes = {code for codes in variants_of.values() for code in codes}

	rows = []
	for code, menu_row in menu_rows.items():
		item = items.get(code)
		if not item or code in variant_codes:
			continue
		description = _plain_description(item)
		common = {
			"name": item.item_name,
			"description": description,
			"category": menu_row.course,
			"currency": get_restaurant_currency(restaurant),
			"external_id": item.item_code,
		}
		children = [child for child in variants_of.get(code, []) if child in menu_rows]
		if not children:
			rows.append({**common, "price": f"{flt(menu_row.rate):.2f}"})
			continue
		for child_code in children:
			child = items.get(child_code)
			rows.append(
				{
					**common,
					"variant": child.item_name if child else child_code,
					"price": f"{flt(menu_rows[child_code].rate):.2f}",
				}
			)
	return rows


def _plain_description(item):
	text = strip_html(item.description or "").strip()
	return "" if text == item.item_name else text


def _get_active_menu(restaurant):
	if not restaurant.active_menu:
		frappe.throw(
			_("Set an active menu for this restaurant before importing items."),
			frappe.ValidationError,
		)
	return frappe.get_doc("URY Menu", restaurant.active_menu)


def _serialize_plan(plan):
	return {
		"name": plan["name"],
		"external_id": plan["external_id"],
		"item_code": plan["code"],
		"category": plan["category"],
		"price": plan["variants"][0]["price"],
		"variants": [
			{"name": variant["name"], "price": variant["price"]}
			for variant in plan["variants"]
		]
		if plan["variant_items"]
		else [],
		"action": plan["action"],
		"rows": plan["rows"],
		"image": bool(plan["image"]),
	}


class _MenuWriter:
	def __init__(self, restaurant, items):
		self.restaurant = restaurant
		self.items = items
		self.menu = _get_active_menu(restaurant)
		self.rows_by_item = {row.item: row for row in self.menu.items}
		self.created_courses = []
		self._allocated = set()

	def assert_permissions(self):
		for doctype, permission, doc in (
			("Item", "create", None),
			("Item", "write", None),
			("URY Menu", "write", self.menu),
		):
			if not frappe.has_permission(doctype, permission, doc=doc):
				frappe.throw(
					_("You are not permitted to import menu items."),
					frappe.PermissionError,
				)

	def plan(self):
		self._allocated = set()
		return [self._plan_item(item) for item in self.items]

	def new_course_names(self):
		return sorted(
			{
				item["category"]
				for item in self.items
				if item["category"] and not frappe.db.exists("URY Menu Course", item["category"])
			}
		)

	def _plan_item(self, item):
		code, existing = self._resolve_code(item["external_id"] or item["name"], item["name"], bool(item["external_id"]))
		variant_items = len(item["variants"]) > 1
		plan = {
			**item,
			"code": code,
			"existing": existing,
			"variant_items": variant_items,
			"variant_plans": [],
		}
		if variant_items:
			for variant in item["variants"]:
				variant_code, variant_existing = self._resolve_code(
					f"{code} - {variant['name']}", variant["name"], False
				)
				plan["variant_plans"].append(
					{**variant, "code": variant_code, "existing": variant_existing}
				)
		plan["action"] = self._action(plan)
		return plan

	def _resolve_code(self, base, display_name, reuse_by_code):
		"""Find the Item for `base`; reuse it by code (external id) or by name."""
		base = base.strip()[:140]
		for attempt in range(1, MAX_CODE_ATTEMPTS + 1):
			candidate = base if attempt == 1 else f"{base[:130]} ({attempt})"
			if candidate.lower() in self._allocated:
				continue
			existing = frappe.db.get_value(
				"Item",
				{"item_code": candidate},
				["name", "item_name", "description"],
				as_dict=True,
			)
			if existing is None:
				self._allocated.add(candidate.lower())
				return candidate, None
			if reuse_by_code or existing.item_name == display_name:
				self._allocated.add(candidate.lower())
				return candidate, existing
		frappe.throw(
			_("Cannot allocate an item code for {0}.").format(display_name),
			frappe.ValidationError,
		)

	def _action(self, plan):
		if plan["existing"] is None:
			return "create"
		if self._item_changed(plan["existing"], plan["name"], plan["description"]):
			return "update"
		if self._menu_row_changed(plan["existing"].name, plan["variants"][0]["price"], plan["category"]):
			return "update"
		for variant in plan["variant_plans"]:
			if variant["existing"] is None or self._menu_row_changed(
				variant["existing"].name, variant["price"], plan["category"]
			):
				return "update"
		if plan["variant_items"] and self._variants_unlinked(plan):
			return "update"
		return "unchanged"

	@staticmethod
	def _item_changed(existing, name, description):
		if existing.item_name != name:
			return True
		return bool(description) and _strip(existing.description) != description

	def _menu_row_changed(self, item_name, price, course):
		row = self.rows_by_item.get(item_name)
		if row is None:
			return True
		if flt(row.rate) != flt(price):
			return True
		return bool(course) and row.course != course

	def _variants_unlinked(self, plan):
		linked = set(
			frappe.get_all(
				"POS Item Variants",
				filters={"parent": plan["existing"].name, "parenttype": "Item"},
				pluck="item",
			)
		)
		return any(variant["code"] not in linked for variant in plan["variant_plans"])

	def write(self, plans):
		self._ensure_courses(plans)
		for plan in plans:
			self._write_item(plan)
			for variant in plan["variant_plans"]:
				self._write_variant_item(plan, variant)
		self._write_menu(plans)
		for plan in plans:
			if plan["variant_plans"]:
				self._link_variants(plan)

	def _ensure_courses(self, plans):
		for category in sorted({plan["category"] for plan in plans if plan["category"]}):
			if frappe.db.exists("URY Menu Course", category):
				continue
			frappe.get_doc({"doctype": "URY Menu Course", "course": category}).insert()
			self.created_courses.append(category)

	def _item_defaults(self):
		cached = getattr(self, "_defaults", None)
		if cached:
			return cached
		groups = frappe.get_all(
			"Item",
			filters={"name": ["in", list(self.rows_by_item) or [""]]},
			fields=["item_group", "stock_uom"],
			limit=50,
		)
		item_group = next((row.item_group for row in groups if row.item_group), None)
		stock_uom = next((row.stock_uom for row in groups if row.stock_uom), None)
		item_group = item_group or frappe.db.get_single_value("Stock Settings", "item_group")
		stock_uom = stock_uom or frappe.db.get_single_value("Stock Settings", "stock_uom") or "Nos"
		if not item_group:
			item_group = "Products" if frappe.db.exists("Item Group", "Products") else "All Item Groups"
		self._defaults = {"item_group": item_group, "stock_uom": stock_uom}
		return self._defaults

	def _write_item(self, plan):
		code = plan["code"]
		if plan["existing"] is None:
			doc = self._insert_item(code, plan["name"], plan["description"])
			plan["name_in_db"] = doc.name
			return
		plan["name_in_db"] = plan["existing"].name
		if not self._item_changed(plan["existing"], plan["name"], plan["description"]):
			return
		assert_user_can_manage_shared_content(item_names=[plan["existing"].name])
		doc = frappe.get_doc("Item", plan["existing"].name)
		doc.item_name = plan["name"]
		if plan["description"]:
			doc.description = plan["description"]
		doc.save()

	def _write_variant_item(self, plan, variant):
		if variant["existing"] is None:
			doc = self._insert_item(
				variant["code"], variant["name"], f"{plan['name']} - {variant['name']}"
			)
			variant["name_in_db"] = doc.name
		else:
			variant["name_in_db"] = variant["existing"].name

	def _insert_item(self, code, display_name, description):
		defaults = self._item_defaults()
		doc = frappe.get_doc(
			{
				"doctype": "Item",
				"item_code": code,
				"item_name": display_name,
				"item_group": defaults["item_group"],
				"stock_uom": defaults["stock_uom"],
				"is_stock_item": 0,
				"is_sales_item": 1,
				"description": description or display_name,
			}
		)
		doc.insert()
		return doc

	def _write_menu(self, plans):
		menu = frappe.get_doc("URY Menu", self.menu.name)
		known = {row.item: row for row in menu.items}
		for plan in plans:
			self._upsert_row(
				menu, known, plan["name_in_db"], plan["name"], plan["variants"][0]["price"], plan["category"]
			)
			for variant in plan["variant_plans"]:
				self._upsert_row(
					menu, known, variant["name_in_db"], variant["name"], variant["price"], plan["category"]
				)
		menu.save()

	@staticmethod
	def _upsert_row(menu, known, item_name, display_name, price, course):
		row = known.get(item_name)
		if row is None:
			row = menu.append("items", {"item": item_name, "item_name": display_name})
			known[item_name] = row
		row.rate = flt(price)
		if course:
			row.course = course

	def _link_variants(self, plan):
		parent = frappe.get_doc("Item", plan["name_in_db"])
		present = {row.item for row in parent.get("custom_pos_item_variants") or []}
		missing = [variant["name_in_db"] for variant in plan["variant_plans"] if variant["name_in_db"] not in present]
		if not missing:
			return
		assert_user_can_manage_shared_content(item_names=[parent.name])
		for code in missing:
			parent.append("custom_pos_item_variants", {"item": code})
		parent.save()


def _strip(value):
	return strip_html(value or "").strip()
