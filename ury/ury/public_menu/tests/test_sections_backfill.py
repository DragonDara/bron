import json
import unittest
from unittest.mock import patch

import frappe

from ury.patches.v3_47.materialize_public_menu_sections import materialize_sections
from ury.ury.public_menu.themes import resolve_public_menu_theme

CATALOG = {
	"courses": [{"name": "Dinner"}, {"name": "Drinks"}],
	"items": [
		{"item_code": "SOUP", "course": "Dinner"},
		{"item_code": "BREAD", "course": None},
	],
}


def node(name, props=None, nodes=None):
	return {"type": {"resolvedName": name}, "props": props or {}, "nodes": nodes or []}


class TestMaterializeSections(unittest.TestCase):
	def test_layout_keeps_what_guests_saw_automatically(self):
		layout = {
			"ROOT": node("ContainerBlock", nodes=["dinner"]),
			"dinner": node("CategoryBlock", {"course": "Dinner"}),
		}

		result = json.loads(materialize_sections(json.dumps(layout), CATALOG))

		blocks = [
			(result[child]["type"]["resolvedName"], result[child]["props"])
			for child in result["ROOT"]["nodes"]
		]
		self.assertEqual(
			[name for name, _props in blocks],
			["HeaderBlock", "CategoryBlock", "CategoryBlock", "ItemBlock"],
		)
		self.assertEqual(blocks[2][1], {"course": "Drinks"})
		self.assertEqual(blocks[3][1], {"item_code": "BREAD"})

	def test_draft_and_published_copies_stay_identical(self):
		layout = json.dumps({"ROOT": node("ContainerBlock")})

		self.assertEqual(
			materialize_sections(layout, CATALOG), materialize_sections(layout, CATALOG)
		)

	def test_backfilled_layout_is_not_changed_again(self):
		layout = {"ROOT": node("ContainerBlock")}
		first = materialize_sections(json.dumps(layout), CATALOG)

		self.assertIsNone(materialize_sections(first, CATALOG))


class TestThemeById(unittest.TestCase):
	def test_imported_layout_finds_theme_by_its_biztro_id(self):
		row = frappe._dict(
			theme_name="Secret Veil",
			theme_type="COLOR",
			restaurant="Pilgrim",
			theme_json=json.dumps({"id": "U7GxvrUta9"}),
		)
		with patch("ury.ury.public_menu.themes.frappe.get_all", return_value=[row]):
			theme = resolve_public_menu_theme("U7GxvrUta9", "COLOR", "Pilgrim")

		self.assertEqual(theme.theme_name, "Secret Veil")
