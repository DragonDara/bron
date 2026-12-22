import unittest

from ury.ury.public_menu.host_routing import slug_from_host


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

	def test_reserved_and_malformed_slugs_are_ignored(self):
		self.assertIsNone(slug_from_host("send.qrmenu.bron.cafe"))
		self.assertIsNone(slug_from_host("-bad.qrmenu.bron.cafe"))
