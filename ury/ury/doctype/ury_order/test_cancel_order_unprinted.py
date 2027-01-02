"""cancel_order() must work for a table order whose bill was never printed or paid.

A draft is cancelled directly, without submitting it first, so the print and
payment checks of the submit path never apply to it. The normal submit path
(settlement) must still require printing.

cancel_order() also releases the table without committing, so a cancellation
that fails later leaves the table occupied instead of free with an open order.

Mock-based, matching the other cancel_order tests in test_ury_order.py.
"""

from unittest.mock import MagicMock, patch

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.doctype.ury_order.ury_order import cancel_order
from ury.ury.hooks.ury_pos_invoice import validate_invoice_print

ORDER = "ury.ury.doctype.ury_order.ury_order"
HOOK = "ury.ury.hooks.ury_pos_invoice"
PRINT_MANDATORY = "Printing the invoice is mandatory"


def _unprinted_table_invoice():
	doc = MagicMock()
	doc.name = "POS-INV-TABLE-DRAFT"
	doc.branch = "Test Branch"
	doc.restaurant_table = "T1"
	doc.pos_profile = "Test Profile"
	doc.docstatus = 0
	doc.custom_merged_pos_invoice = None
	doc.flags = frappe._dict()
	doc.meta.get_table_fields.return_value = []
	return doc


class TestCancelOrderUnprinted(FrappeTestCase):
	@patch(f"{ORDER}.get_alert_rule", return_value=None)
	@patch(f"{ORDER}.release_order_reservations")
	@patch(f"{ORDER}.cancel_kot")
	@patch(f"{ORDER}.release_merge_cluster_tables")
	@patch(f"{ORDER}._invoices_holding_table", return_value=[])
	@patch(f"{ORDER}._get_table_group", return_value=["T1"])
	@patch(f"{ORDER}.frappe.get_doc")
	@patch(f"{ORDER}.frappe.has_permission", return_value=True)
	def test_cancel_unprinted_table_order_does_not_submit_it(
		self, _perm, mock_get_doc, _group, _holding, mock_release_tables, _cancel_kot, _release_res, _alert
	):
		doc = _unprinted_table_invoice()
		mock_get_doc.return_value = doc

		cancel_order(doc.name, "guest left")

		doc.submit.assert_not_called()
		self.assertEqual(doc.db_set.call_args.args[0]["docstatus"], 2)
		mock_release_tables.assert_called_once_with(["T1"], commit=False)

	@patch(f"{ORDER}.cancel_kot", side_effect=frappe.ValidationError("kot failed"))
	@patch(f"{ORDER}.frappe.db.commit")
	@patch(f"{ORDER}.publish_table_occupancy_updates")
	@patch(f"{ORDER}.frappe.get_doc")
	@patch(f"{ORDER}.frappe.has_permission", return_value=True)
	def test_failed_cancel_does_not_commit_table_release(
		self, _perm, mock_get_doc, _publish, mock_commit, _cancel_kot
	):
		"""A step after the table release throws: nothing may be committed,
		so the request rollback restores the table as occupied."""
		doc = _unprinted_table_invoice()
		mock_get_doc.return_value = doc

		with self.assertRaises(frappe.ValidationError):
			cancel_order(doc.name, "guest left")

		mock_commit.assert_not_called()
		doc.db_set.assert_not_called()

	@patch(f"{HOOK}.frappe.db.get_value", return_value=0)
	def test_print_still_required_for_normal_submit(self, _get_value):
		doc = _unprinted_table_invoice()
		with self.assertRaises(frappe.ValidationError) as ctx:
			validate_invoice_print(doc, "before_submit")
		self.assertIn(PRINT_MANDATORY, str(ctx.exception))
