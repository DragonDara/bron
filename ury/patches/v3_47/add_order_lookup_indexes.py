"""Index the POS Invoice lookups that run on every order screen.

- ``restaurant_table, docstatus``: the open order of a table.
- ``branch, status, modified``: the order list, newest first.

Also called on install, because Frappe marks patches as done on a new site
without running them. The indexes are composite on purpose: Frappe's schema sync
drops a single-column index unless the field itself declares ``search_index``.
"""

import frappe

DOCTYPE = "POS Invoice"
INDEXES = {
	"ury_table_docstatus_index": ["restaurant_table", "docstatus"],
	"ury_branch_status_modified_index": ["branch", "status", "modified"],
}


def execute():
	if not frappe.db.table_exists(DOCTYPE):
		return
	for index_name, columns in INDEXES.items():
		if all(frappe.db.has_column(DOCTYPE, column) for column in columns):
			# No-op when the index already exists.
			frappe.db.add_index(DOCTYPE, columns, index_name)
