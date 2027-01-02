import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import frappe
from frappe.website.router import evaluate_dynamic_routes
from werkzeug.routing import Rule
from werkzeug.test import EnvironBuilder

from ury.hooks import website_route_rules
from ury.www.qr_menu import get_context, no_cache

MODULE = "ury.www.qr_menu"


class TestPublicQRMenuPage(unittest.TestCase):
	def test_menu_slug_routes_to_qr_menu_page(self):
		rules = [
			Rule(rule["from_route"], endpoint=rule["to_route"])
			for rule in website_route_rules
		]
		environ = EnvironBuilder(path="/menu/thetoch").get_environ()

		with (
			patch(
				f"{MODULE}.frappe.local.request",
				SimpleNamespace(environ=environ),
				create=True,
			),
			patch(f"{MODULE}.frappe.local.form_dict", frappe._dict()),
		):
			endpoint = evaluate_dynamic_routes(rules, "menu/thetoch")

		self.assertEqual(endpoint, "qr-menu")

	def test_unknown_slug_returns_not_found(self):
		with (
			patch(
				f"{MODULE}.frappe.local.request",
				SimpleNamespace(path="/menu/unknown"),
				create=True,
			),
			patch(f"{MODULE}.resolve_restaurant_by_slug", return_value=None),
		):
			with self.assertRaises(frappe.DoesNotExistError):
				get_context({})

	def test_reserved_host_returns_not_found(self):
		with (
			patch(
				f"{MODULE}.frappe.local.request",
				SimpleNamespace(path="/"),
				create=True,
			),
			patch(f"{MODULE}.get_request_tenant_slug", return_value="www"),
		):
			with self.assertRaises(frappe.DoesNotExistError):
				get_context({})

	def test_context_embeds_safe_payload_and_canonical_metadata(self):
		payload = {
			"restaurant": {
				"name": "TheToch",
				"slug": "thetoch",
				"description": "</script><script>alert(1)</script>",
				"banner": "/files/banner.png",
				"logo": None,
			},
			"layout": {},
		}
		with (
			patch(
				f"{MODULE}.frappe.local.request",
				SimpleNamespace(path="/menu/thetoch"),
				create=True,
			),
			patch(
				f"{MODULE}.resolve_restaurant_by_slug",
				return_value="TheToch",
			),
			patch(
				f"{MODULE}.build_public_menu_payload",
				return_value=payload,
			),
		):
			context = get_context({})

		self.assertEqual(no_cache, 1)
		self.assertEqual(context["canonical_url"], "https://thetoch.qrmenu.bron.cafe")
		self.assertEqual(context["og_image"], "https://thetoch.qrmenu.bron.cafe/files/banner.png")
		self.assertEqual(context["lang"], "ru")
		self.assertEqual(json.loads(context["public_menu_payload_json"]), payload)
		self.assertNotIn("</script>", context["public_menu_payload_json"].lower())
