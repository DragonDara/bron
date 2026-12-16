import unittest
from unittest.mock import patch

import frappe

from ury.ury.hooks.ury_public_menu_cache import on_item_change

MODULE = "ury.ury.hooks.ury_public_menu_cache"


class TestPublicMenuCacheHooks(unittest.TestCase):
	def test_item_change_invalidates_restaurants_using_its_bom_product(self):
		with (
			patch(
				f"{MODULE}.frappe.get_all",
				side_effect=[
					[frappe._dict(parent="BOM-1")],
					[frappe._dict(item="MENU-PRODUCT")],
					[frappe._dict(parent="MENU-1")],
					[frappe._dict(name="Restaurant A")],
				],
			),
			patch(f"{MODULE}.invalidate_public_menu_cache") as invalidate,
		):
			on_item_change(frappe._dict(name="INGREDIENT"))

		invalidate.assert_called_once_with(["Restaurant A"])
