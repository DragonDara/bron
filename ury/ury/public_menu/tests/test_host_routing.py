import unittest
from unittest.mock import patch

from ury.ury.public_menu.host_routing import resolve_tenant_route, slug_from_host
from ury.ury.public_menu.slug import RESERVED_SLUGS

MODULE = "ury.ury.public_menu.host_routing"


class TestSlugFromHost(unittest.TestCase):
	def test_tenant_host_yields_slug(self):
		self.assertEqual(slug_from_host("thetoch.qrmenu.bron.cafe"), "thetoch")
		self.assertEqual(slug_from_host("TheToch.QRMenu.bron.cafe:443"), "thetoch")
		self.assertEqual(slug_from_host("thetoch.qrmenu.bron.cafe, proxy.local"), "thetoch")

	def test_non_tenant_hosts_are_ignored(self):
		for host in (
			None,
			"",
			"pos.bron.cafe",
			"qrmenu.bron.cafe",
			"a.b.qrmenu.bron.cafe",
			"thetoch.qrmenu.bron.cafe.evil.example",
			"evilqrmenu.bron.cafe",
		):
			self.assertIsNone(slug_from_host(host), host)

	def test_reserved_and_malformed_slugs_are_still_tenant_hosts(self):
		for slug in (*RESERVED_SLUGS, "-bad"):
			self.assertEqual(slug_from_host(f"{slug}.qrmenu.bron.cafe"), slug)


class TestResolveTenantRoute(unittest.TestCase):
	def test_tenant_root_opens_the_menu_page(self):
		for slug in ("thetoch", "www"):
			with patch(f"{MODULE}.get_request_tenant_slug", return_value=slug):
				self.assertEqual(resolve_tenant_route(""), f"menu/{slug}")
				self.assertEqual(resolve_tenant_route("/"), f"menu/{slug}")

	def test_other_paths_and_hosts_are_left_alone(self):
		with patch(f"{MODULE}.get_request_tenant_slug", return_value="thetoch"):
			self.assertIsNone(resolve_tenant_route("login"))
		with patch(f"{MODULE}.get_request_tenant_slug", return_value=None):
			self.assertIsNone(resolve_tenant_route(""))
