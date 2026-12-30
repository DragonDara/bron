# Copyright (c) 2026, Tridz Technologies Pvt. Ltd and contributors
# See license.txt
"""Tests for stock_correction.py.

Mock-based: they pin the control flow (which Stock Entries are posted, what
happens when posting fails, what cancelling reverses). Posting a real ERPNext
Stock Entry needs Warehouse/Company/Item fixtures and is not covered here.

The methods run against a plain mock instead of a StockCorrection instance, so
no DocType meta or database access is involved.
"""

from unittest.mock import MagicMock, patch

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.doctype.stock_correction.stock_correction import StockCorrection, get_items

MODULE = "ury.ury.doctype.stock_correction.stock_correction"


def _row(item_code="ITEM-001", qty=1, warehouse="WH-1", valuation_rate=10):
	row = MagicMock(item_code=item_code, qty=qty, warehouse=warehouse, valuation_rate=valuation_rate)
	row.precision.return_value = 3
	return row


def _doc(items):
	doc = MagicMock(items=items, edit_posting_date=0, posting_date="2026-01-01", posting_time="10:00:00")
	doc.name = "SC-0001"
	return doc


class TestSubmitAndCancel(FrappeTestCase):
	def test_submit_posts_stock_entries(self):
		doc = _doc([_row()])
		doc.status = "Draft"
		StockCorrection.submit(doc)
		doc._submit.assert_called_once()
		doc.enqueue_create_stock_entries.assert_called_once()

	def test_final_submit_does_not_post_stock_entries_again(self):
		# create_stock_entries() submits the document once more to store the links.
		doc = _doc([_row()])
		doc.status = "Submitted"
		StockCorrection.submit(doc)
		doc.enqueue_create_stock_entries.assert_not_called()

	def test_cancel_reverses_stock_entries(self):
		doc = _doc([_row()])
		StockCorrection.cancel(doc)
		doc._cancel.assert_called_once()
		doc.cancel_stock_entry.assert_called_once()

	def test_cancel_stock_entry_cancels_only_submitted_entries(self):
		doc = _doc([])
		doc.correction_stock_entries = [{"stock_entry": "STE-1"}, {"stock_entry": "STE-2"}]
		entries = {"STE-1": MagicMock(docstatus=1), "STE-2": MagicMock(docstatus=2)}
		with patch(f"{MODULE}.frappe.get_doc", side_effect=lambda doctype, name: entries[name]):
			StockCorrection.cancel_stock_entry(doc)
		entries["STE-1"].cancel.assert_called_once()
		entries["STE-2"].cancel.assert_not_called()


class TestCreateStockEntries(FrappeTestCase):
	def _create(self, doc, current_qty=5, error=None):
		"""Run create_stock_entries(); return (saved doc, stock entries, db, enqueue)."""
		saved = MagicMock()
		entries = []

		def new_doc(doctype):
			entries.append(MagicMock())
			return entries[-1]

		with (
			patch(f"{MODULE}.frappe.get_doc", return_value=saved),
			patch(f"{MODULE}.frappe.new_doc", side_effect=new_doc),
			patch(f"{MODULE}.frappe.enqueue") as enqueue,
			patch(f"{MODULE}.frappe.db", new_callable=MagicMock) as db,
			patch(
				f"{MODULE}.get_stock_balance_for",
				side_effect=error,
				return_value={"qty": current_qty, "rate": 10},
			),
		):
			db.exists.return_value = None
			StockCorrection.create_stock_entries(doc)
		return saved, entries, db, enqueue

	def test_posts_the_difference_in_the_right_direction(self):
		doc = _doc([_row("OVER", qty=8), _row("SHORT", qty=3), _row("SAME", qty=5)])
		saved, entries, db, _enqueue = self._create(doc, current_qty=5)

		# Errors are swallowed and stored on the document; show them here.
		db.set_value.assert_not_called()
		self.assertEqual(
			[entry.stock_entry_type for entry in entries], ["Material Receipt", "Material Issue"]
		)
		receipt, issue = (entry.append.call_args.args[1] for entry in entries)
		self.assertEqual((receipt["t_warehouse"], receipt["qty"]), ("WH-1", 3))
		self.assertEqual((issue["s_warehouse"], issue["qty"]), ("WH-1", 2))
		self.assertEqual(saved.status, "Submitted")
		saved.submit.assert_called_once()

	def test_ordinary_failure_is_recorded_and_not_retried(self):
		for rows in (1, 10):
			with self.subTest(rows=rows):
				doc = _doc([_row() for _ in range(rows)])
				_saved, _entries, db, enqueue = self._create(
					doc, error=frappe.ValidationError("Expense account is missing")
				)
				self.assertEqual(doc.status, "Failed")
				db.rollback.assert_called_once()
				doc.create_stock_entries.assert_not_called()
				enqueue.assert_not_called()

	def test_lock_failure_is_retried(self):
		for error in (frappe.QueryDeadlockError("deadlock"), frappe.QueryTimeoutError("timeout")):
			with self.subTest(error=type(error).__name__):
				small = _doc([_row()])
				self._create(small, error=error)
				small.create_stock_entries.assert_called_once()

				large = _doc([_row() for _ in range(10)])
				_saved, _entries, _db, enqueue = self._create(large, error=error)
				enqueue.assert_called_once()
				self.assertEqual(large.status, "Queued")


class TestValidateData(FrappeTestCase):
	def _validate(self, items):
		with patch(f"{MODULE}.frappe.db", new_callable=MagicMock), patch(f"{MODULE}.msgprint"):
			StockCorrection.validate_data(_doc(items))

	def test_valid_rows_pass(self):
		self._validate([_row("ITEM-1", qty=5), _row("ITEM-2", qty=0)])

	def test_negative_quantity_is_rejected(self):
		with self.assertRaises(frappe.ValidationError):
			self._validate([_row(qty=-1)])

	def test_duplicate_item_and_warehouse_is_rejected(self):
		with self.assertRaises(frappe.ValidationError):
			self._validate([_row(qty=1), _row(qty=2)])


class TestGetItems(FrappeTestCase):
	def test_returns_the_current_balance_of_each_item(self):
		item = frappe._dict(item_code="ITEM-001", item_name="Item", warehouse="WH-1", has_serial_no=0)
		with (
			patch(f"{MODULE}.get_items_for_stock_reco", return_value=[item]),
			patch(f"{MODULE}.get_stock_balance", return_value=(5, 2.5)),
		):
			rows = get_items("WH-1", "2026-01-01", "10:00:00", "Company A")

		self.assertEqual(len(rows), 1)
		self.assertEqual((rows[0]["qty"], rows[0]["current_qty"]), (5, 5))
		self.assertEqual(rows[0]["valuation_rate"], 2.5)
