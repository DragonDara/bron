import unittest
from unittest.mock import patch

from ury.ury.public_menu.cache import (
	PUBLIC_MENU_CACHE_TTL,
	cache_payload,
	get_cached_payload,
	invalidate_public_menu_cache,
	public_menu_cache_key,
)

MODULE = "ury.ury.public_menu.cache"


class TestPublicMenuCache(unittest.TestCase):
	def test_cache_key_is_site_and_restaurant_scoped(self):
		self.assertEqual(
			public_menu_cache_key("site.example", "Restaurant A"),
			"ury:public_menu:site.example:Restaurant A",
		)

	def test_payload_uses_sixty_second_ttl(self):
		with (
			patch(f"{MODULE}.frappe.local.site", "site.example"),
			patch(f"{MODULE}.frappe.cache") as cache_factory,
		):
			cache = cache_factory.return_value
			cache.get_value.return_value = {"cached": True}

			self.assertEqual(get_cached_payload("R"), {"cached": True})
			cache_payload("R", {"payload": True})

		cache.get_value.assert_called_once_with("ury:public_menu:site.example:R")
		cache.set_value.assert_called_once_with(
			"ury:public_menu:site.example:R",
			{"payload": True},
			expires_in_sec=PUBLIC_MENU_CACHE_TTL,
		)
		self.assertEqual(PUBLIC_MENU_CACHE_TTL, 60)

	def test_invalidation_is_registered_after_commit_and_deletes_deduplicated_keys(self):
		callbacks = []
		with (
			patch(f"{MODULE}.frappe.local.site", "site.example"),
			patch(f"{MODULE}.frappe.db.after_commit") as after_commit,
			patch(f"{MODULE}.frappe.cache") as cache_factory,
		):
			after_commit.add.side_effect = callbacks.append
			invalidate_public_menu_cache(["R2", "R1", "R1", None])
			self.assertEqual(len(callbacks), 1)
			callbacks[0]()

		cache = cache_factory.return_value
		self.assertEqual(
			[call.args[0] for call in cache.delete_value.call_args_list],
			[
				"ury:public_menu:site.example:R1",
				"ury:public_menu:site.example:R2",
			],
		)
