"""Single authoritative resolver for branch-scoped item production context."""

import frappe

from ury.ury.api.ury_production_validation import normalize_production_policy


DOCTYPE = "URY Item Production Configuration"
CONTEXT_FIELDS = [
	"name", "item", "branch", "department", "production_unit",
	"production_policy", "bom", "direct_retail_warehouse",
	"controlled_by_sales_plan", "allow_over_plan_sale", "availability_mode",
	"product_bundle", "sourcing_mode", "external_receiving_warehouse",
]


@frappe.whitelist()
def resolve_production_context(item, branch, company=None, department=None):
	"""Return one active, branch-scoped production context or ``None``."""
	if not item or not branch:
		return None

	filters = {"item": item, "branch": branch, "active": 1}
	if department:
		filters["department"] = department

	rows = frappe.get_all(
		DOCTYPE,
		fields=CONTEXT_FIELDS,
		filters=filters,
		limit=2,
	)
	if len(rows) != 1:
		return None
	return _complete_context(rows[0], branch, company, frappe.db.get_value)


def resolve_production_contexts(items, branch, company=None, department=None):
	"""Bulk form of ``resolve_production_context``: ``{item: context or None}``.

	An item whose configuration is stored in a different letter case is left out
	of the result (the database ignores case); resolve it individually.
	"""
	items = list(dict.fromkeys(items))
	if not items or not branch:
		return {}

	filters = {"item": ["in", items], "branch": branch, "active": 1}
	if department:
		filters["department"] = department

	rows_by_item = {}
	for row in frappe.get_all(DOCTYPE, fields=CONTEXT_FIELDS, filters=filters):
		rows_by_item.setdefault(row.item, []).append(row)
	rows = [row for item_rows in rows_by_item.values() for row in item_rows]

	linked = {
		"URY Production Unit": _linked_values(
			"URY Production Unit", {row.production_unit for row in rows}, ["warehouse", "enabled"]
		),
		"URY Production Department": _linked_values(
			"URY Production Department", {row.department for row in rows}, ["department_warehouse", "enabled"]
		),
		"Branch": {branch: {"company": frappe.db.get_value("Branch", branch, "company")}},
	}

	def get_value(doctype, name, fieldname):
		return linked[doctype].get(name, {}).get(fieldname)

	result = {}
	known_spellings = {item.casefold() for item in rows_by_item}
	for item in items:
		item_rows = rows_by_item.get(item, [])
		if not item_rows and item.casefold() in known_spellings:
			continue
		result[item] = (
			_complete_context(item_rows[0], branch, company, get_value) if len(item_rows) == 1 else None
		)
	return result


def _linked_values(doctype, names, fields):
	names = [name for name in names if name]
	if not names:
		return {}
	rows = frappe.get_all(doctype, filters={"name": ["in", names]}, fields=["name", *fields])
	return {row.name: row for row in rows}


def _complete_context(row, branch, company, get_value):
	"""Derive warehouse, disabled flags and company; ``get_value(doctype, name, fieldname)`` reads links."""
	row = frappe._dict(row)
	row.production_policy = normalize_production_policy(row.get("production_policy"))
	if not row.production_policy:
		return None
	# D13: the Department Warehouse is the PRE_PRODUCED stock authority.
	# `direct_retail_warehouse` is for DIRECT_RETAIL goods only (bought in,
	# not prepared -- water bottles, sodas). A PRE_PRODUCED item's finished
	# goods live in its department warehouse, so manufacturing output
	# (Production Plan path and the batch-manufacture path alike) and POS
	# availability never read different warehouses. MTO issues components
	# from the production unit's warehouse (with the department warehouse as
	# a narrow fallback for older configurations).
	if row.production_policy == "PRE_PRODUCED":
		row.warehouse = get_value(
			"URY Production Department", row.get("department"), "department_warehouse"
		)
	elif row.production_policy == "DIRECT_RETAIL":
		row.warehouse = row.get("direct_retail_warehouse")
	else:
		row.warehouse = get_value(
			"URY Production Unit", row.get("production_unit"), "warehouse"
		) or get_value(
			"URY Production Department", row.get("department"), "department_warehouse"
		)
	# Derived from the linked records' own `enabled` field -- neither
	# `production_unit_disabled` nor `department_disabled` is a real column
	# on this doctype, so they cannot come from the `frappe.get_all` row.
	# Absence of a linked production_unit/department is not itself a
	# disabled state -- e.g. PRE_PRODUCED/DIRECT_RETAIL rows have no
	# production_unit at all.
	if row.get("production_unit"):
		row.production_unit_disabled = (
			0
			if get_value("URY Production Unit", row.get("production_unit"), "enabled")
			else 1
		)
	else:
		row.production_unit_disabled = 0
	if row.get("department"):
		row.department_disabled = (
			0
			if get_value("URY Production Department", row.get("department"), "enabled")
			else 1
		)
	else:
		row.department_disabled = 0
	row.company = get_value("Branch", branch, "company")
	if company and row.company and company != row.company:
		return None
	return row
