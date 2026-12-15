import unittest

from ury.ury.public_menu.slug import validate_public_slug


class TestPublicSlug(unittest.TestCase):
	def test_valid_slugs_are_accepted(self):
		for slug in ("thetoch", "secret-veil", "a", "tocco2", "a" * 63):
			self.assertIsNone(validate_public_slug(slug), slug)

	def test_invalid_slugs_are_rejected(self):
		for slug in ("", None, "-a", "a-", "Bad_Slug", "has space", "a.b", "a" * 64):
			self.assertIsNotNone(validate_public_slug(slug), slug)

	def test_reserved_slugs_are_rejected(self):
		for slug in ("www", "pos", "menu"):
			self.assertIsNotNone(validate_public_slug(slug), slug)
