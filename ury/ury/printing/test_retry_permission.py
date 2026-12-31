from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.printing.api import retry_print_job


class TestRetryPrintJobPermission(FrappeTestCase):
	@patch("ury.ury.printing.api.frappe.get_doc")
	@patch("ury.ury.printing.api.frappe.get_print")
	@patch("ury.ury.printing.api.frappe.has_permission", side_effect=frappe.PermissionError)
	@patch("ury.ury.printing.api.get_job")
	def test_retry_refused_without_read_access_to_the_document(
		self, get_job, has_permission, get_print, get_doc
	):
		get_job.return_value = {"invoice": "POS-INV-TEST-0001", "printer": "Takeaway"}

		with self.assertRaises(frappe.PermissionError):
			retry_print_job("Tr-Cashier-273")

		has_permission.assert_called_once_with("POS Invoice", "read", doc="POS-INV-TEST-0001", throw=True)
		get_print.assert_not_called()
		get_doc.assert_not_called()

	@patch("ury.ury.printing.api.frappe.get_print")
	@patch("ury.ury.printing.api.check_permitted_branches", side_effect=frappe.PermissionError)
	@patch("ury.ury.printing.api.frappe.db.get_value", return_value="Other Branch")
	@patch("ury.ury.printing.api.frappe.has_permission")
	@patch("ury.ury.printing.api.get_job")
	def test_retry_refused_for_a_bill_of_another_branch(
		self, get_job, has_permission, get_value, check_branches, get_print
	):
		get_job.return_value = {"invoice": "POS-INV-TEST-0001", "printer": "Takeaway"}

		with self.assertRaises(frappe.PermissionError):
			retry_print_job("Tr-Cashier-273")

		check_branches.assert_called_once_with(["Other Branch"])
		get_print.assert_not_called()
