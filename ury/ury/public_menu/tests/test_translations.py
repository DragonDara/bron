import unittest
from unittest.mock import patch

import frappe

from ury.ury.public_menu.translations import get_public_translations

MODULE = "ury.ury.public_menu.translations"


class TestGetPublicTranslations(unittest.TestCase):
	def test_returns_only_referenced_entities_and_supported_locales(self):
		with patch(
			f"{MODULE}.frappe.get_all",
			side_effect=[
				[
					frappe._dict(
						reference_name="ITEM-1",
						locale="kk",
						name_text="Тағам",
						description_text="Сипаттама",
					)
				],
				[
					frappe._dict(
						reference_name="Mains",
						locale="en",
						name_text="Main courses",
						description_text=None,
					)
				],
				[
					frappe._dict(
						reference_name="Restaurant A",
						locale="ru",
						name_text="Ресторан",
						description_text="Описание",
					)
				],
			],
		):
			translations, locales = get_public_translations(
				{"ITEM-1", "INGREDIENT-1"},
				{"Mains"},
				"Restaurant A",
			)

		self.assertEqual(locales, ["ru", "kk", "en"])
		self.assertEqual(
			translations["items"]["ITEM-1"]["kk"],
			{"name": "Тағам", "description": "Сипаттама"},
		)
		self.assertEqual(
			translations["courses"]["Mains"]["en"],
			{"name": "Main courses"},
		)
		self.assertEqual(
			translations["restaurant"]["Restaurant A"]["ru"],
			{"name": "Ресторан", "description": "Описание"},
		)
