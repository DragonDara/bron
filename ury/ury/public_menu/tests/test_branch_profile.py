"""The public menu profile follows the active menu chosen on Branch."""

from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.public_menu.branch_profile import on_branch_change, sync_public_profile

MODULE = "ury.ury.public_menu.branch_profile"


class Branch(frappe._dict):
	def get_doc_before_save(self):
		return self.before


class TestBranchProfile(FrappeTestCase):
	@patch(f"{MODULE}.sync_public_profile")
	def test_unrelated_branch_changes_are_ignored(self, sync):
		before = frappe._dict(custom_active_menu="Menu A")
		on_branch_change(Branch(name="Branch A", custom_active_menu="Menu A", before=before))
		sync.assert_not_called()

	@patch(f"{MODULE}.sync_public_profile")
	def test_a_new_active_menu_is_synced(self, sync):
		before = frappe._dict(custom_active_menu="Menu A")
		on_branch_change(Branch(name="Branch A", custom_active_menu="Menu B", before=before))
		sync.assert_called_once_with("Branch A", "Menu B")

	@patch(f"{MODULE}.invalidate_public_menu_cache")
	@patch(f"{MODULE}.frappe.db.set_value")
	@patch(f"{MODULE}.frappe.get_all", return_value=["Restaurant A"])
	def test_existing_profile_gets_the_menu_and_a_fresh_cache(self, _get_all, set_value, invalidate):
		sync_public_profile("Branch A", "Menu B")
		set_value.assert_called_once_with("URY Restaurant", "Restaurant A", "active_menu", "Menu B")
		invalidate.assert_called_once_with(["Restaurant A"])

	@patch(f"{MODULE}.frappe.new_doc")
	@patch(f"{MODULE}.frappe.has_permission", return_value=False)
	@patch(f"{MODULE}.frappe.db.exists", return_value=None)
	@patch(f"{MODULE}.frappe.get_all", return_value=[])
	def test_profile_is_not_created_without_permission(self, _get_all, _exists, _permission, new_doc):
		sync_public_profile("Branch A", "Menu B")
		new_doc.assert_not_called()

	@patch(f"{MODULE}.frappe.new_doc")
	@patch(f"{MODULE}.frappe.db.get_value")
	@patch(f"{MODULE}.frappe.has_permission", return_value=True)
	@patch(f"{MODULE}.frappe.db.exists", return_value=None)
	@patch(f"{MODULE}.frappe.get_all", return_value=[])
	def test_first_active_menu_creates_the_profile(self, _get_all, _exists, _permission, get_value, new_doc):
		get_value.return_value = frappe._dict(
			company="Test Co", custom_invoice_series_prefix="INV-", custom_default_room="Main"
		)
		sync_public_profile("Branch A", "Menu B")
		restaurant = new_doc.return_value
		self.assertEqual(restaurant.name, "Branch A Restaurant")
		self.assertEqual(restaurant.update.call_args.args[0]["active_menu"], "Menu B")
		restaurant.insert.assert_called_once_with()
