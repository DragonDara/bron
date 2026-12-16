"""Provision a narrowly scoped role for public QR menu management."""

import frappe
from frappe.core.doctype.doctype.doctype import validate_permissions_for_doctype
from frappe.permissions import add_permission, update_permission_property

ROLE_NAME = "URY Public Menu Manager"
PERMISSION_KEYS = (
	"select", "read", "write", "create", "delete",
	"submit", "cancel", "amend", "print", "email",
	"report", "import", "export", "share",
)


def execute():
	if not frappe.db.exists("Role", ROLE_NAME):
		frappe.get_doc(
			{
				"doctype": "Role",
				"role_name": ROLE_NAME,
				"desk_access": 1,
			}
		).insert()

	_set_permissions(
		"URY Public Menu",
		ROLE_NAME,
		0,
		{"select": 1, "read": 1, "write": 1, "create": 1, "delete": 1},
	)
	_set_permissions(
		"URY Restaurant",
		ROLE_NAME,
		0,
		{"select": 1, "read": 1, "write": 1},
	)
	_set_permissions(
		"URY Restaurant",
		ROLE_NAME,
		1,
		{"read": 1, "write": 1},
	)
	_set_permissions(
		"URY Restaurant",
		"URY Manager",
		1,
		{"read": 1, "write": 1},
	)
	_set_permissions(
		"URY Restaurant",
		"System Manager",
		1,
		{"read": 1, "write": 1},
	)
	_set_permissions(
		"URY Menu Course",
		ROLE_NAME,
		0,
		{"select": 1, "read": 1, "write": 1},
	)
	_set_permissions(
		"URY Menu Course",
		ROLE_NAME,
		1,
		{"read": 1, "write": 1},
	)
	_set_permissions(
		"URY Menu Course",
		"URY Manager",
		1,
		{"read": 1, "write": 1},
	)
	_set_permissions(
		"URY Menu Course",
		"System Manager",
		1,
		{"read": 1, "write": 1},
	)
	_set_permissions(
		"URY Menu Translation",
		ROLE_NAME,
		0,
		{"select": 1, "read": 1, "create": 1, "write": 1},
	)
	frappe.clear_cache()


def _set_permissions(doctype, role, permlevel, permissions):
	add_permission(doctype, role, permlevel)
	for permission in PERMISSION_KEYS:
		update_permission_property(
			doctype=doctype,
			role=role,
			permlevel=permlevel,
			ptype=permission,
			value=permissions.get(permission, 0),
			validate=False,
		)
	validate_permissions_for_doctype(doctype)
