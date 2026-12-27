import unittest
from unittest.mock import patch

import frappe

from ury.ury.public_menu.payload import build_public_menu_payload

MODULE = "ury.ury.public_menu.payload"


class TestBuildPublicMenuPayload(unittest.TestCase):
	def test_uses_published_layout_and_returns_only_public_dto_fields(self):
		restaurant = frappe._dict(
			name="Restaurant A",
			public_menu_enabled=1,
			active_public_menu="PUB-001",
			active_menu="MENU-001",
			private_company="Company",
		)
		public_menu = frappe._dict(
			restaurant="Restaurant A",
			status="Published",
			published_data='{"ROOT": {"type": "Container"}}',
			serial_data='{"DRAFT": {"type": "NotPublic"}}',
			snapshot_version=2,
			title="Published menu",
			published_font_theme=None,
			published_color_theme=None,
			private_notes="internal",
			published_at="2026-01-15 09:30:00",
		)
		catalog = {"courses": [], "items": []}
		profile = {"name": "Restaurant A", "currency": "KZT"}
		translations = {"items": {}, "courses": {}, "restaurant": {}}

		with (
			patch(f"{MODULE}.get_cached_payload", return_value=None),
			patch(
				f"{MODULE}.frappe.get_doc",
				side_effect=[restaurant, public_menu],
			),
			patch(
				f"{MODULE}.build_menu_catalog",
				return_value=(catalog, {"ITEM-1"}, {"Mains"}, {"INGREDIENT-1"}),
			),
			patch(
				f"{MODULE}.build_restaurant_profile",
				return_value=profile,
			),
			patch(
				f"{MODULE}.get_public_translations",
				return_value=(translations, ["ru"]),
			) as get_translations,
			patch(f"{MODULE}.cache_payload") as cache_payload,
		):
			payload = build_public_menu_payload("Restaurant A")

		self.assertEqual(
			set(payload),
			{"restaurant", "layout", "catalog", "translations", "locales"},
		)
		self.assertEqual(
			payload["layout"],
			{
				"title": "Published menu",
				"version": 2,
				"nodes": {"ROOT": {"type": "Container"}},
				"themes": {"font": None, "color": None},
				"updated_at": "2026-01-15",
			},
		)
		self.assertNotIn("DRAFT", payload["layout"]["nodes"])
		self.assertEqual(payload["catalog"], catalog)
		self.assertNotIn("private_notes", payload["layout"])
		self.assertEqual(get_translations.call_args.args[0], {"ITEM-1", "INGREDIENT-1"})
		cache_payload.assert_called_once_with("Restaurant A", payload)

	def test_empty_published_layout_is_not_served(self):
		restaurant = frappe._dict(
			name="Restaurant A",
			public_menu_enabled=1,
			active_public_menu="PUB-001",
		)
		public_menu = frappe._dict(
			restaurant="Restaurant A",
			status="Published",
			published_data="{}",
			snapshot_version=2,
		)

		with (
			patch(f"{MODULE}.get_cached_payload", return_value=None),
			patch(
				f"{MODULE}.frappe.get_doc",
				side_effect=[restaurant, public_menu],
			),
		):
			with self.assertRaises(frappe.DoesNotExistError):
				build_public_menu_payload("Restaurant A")
