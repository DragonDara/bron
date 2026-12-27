import unittest

from ury.ury.public_menu.importers.biztro_snapshot import convert_snapshot


def _node(name, parent=None, nodes=None, **props):
	return {"type": {"resolvedName": name}, "props": props, "parent": parent, "nodes": nodes or []}


class TestConvertSnapshot(unittest.TestCase):
	def setUp(self):
		self.nodes = {
			"ROOT": _node("ContainerBlock", nodes=["h", "c1", "c2", "i1", "s"]),
			"h": _node("HeaderBlock", "ROOT", organization={"id": "o"}, location={"id": "l"}, color="x"),
			"c1": _node("CategoryBlock", "ROOT", data={"id": "cat1", "name": "Old", "menuItems": [1]}),
			"c2": _node("CategoryBlock", "ROOT", data={"id": "gone"}),
			"i1": _node("ItemBlock", "ROOT", item={"id": "it1"}),
			"s": _node("MenuSectionBlock", "ROOT", nodes=["c3"]),
			"c3": _node("CategoryBlock", "s", data={"id": "cat2"}),
		}
		self.out, self.report = convert_snapshot(
			self.nodes, {"cat1": "Salads", "cat2": "Soups"}, {"it1": "ITEM-1"}
		)

	def test_catalog_data_is_replaced_by_frappe_names(self):
		self.assertEqual(self.out["c1"]["props"], {"course": "Salads"})
		self.assertEqual(self.out["i1"]["props"], {"item_code": "ITEM-1"})
		self.assertNotIn("organization", self.out["h"]["props"])
		self.assertEqual(self.out["h"]["props"]["color"], "x")

	def test_unknown_category_is_pruned(self):
		self.assertNotIn("c2", self.out)
		self.assertNotIn("c2", self.out["ROOT"]["nodes"])
		self.assertEqual(self.report["pruned"], ["category gone"])

	def test_menu_section_keeps_its_title_and_migrated_cover(self):
		nodes = {
			"ROOT": _node("ContainerBlock", nodes=["s"]),
			"s": _node("MenuSectionBlock", "ROOT", nodes=["c"], data={"id": "sec", "name": "Bar"}),
			"c": _node("CategoryBlock", "s", data={"id": "cat"}),
		}

		out, _ = convert_snapshot(nodes, {"cat": "Drinks"}, {}, section_covers={"sec": "/files/bar.jpg"})

		self.assertEqual(out["s"]["props"], {"title": "Bar", "coverImage": "/files/bar.jpg"})
		self.assertEqual(out["s"]["nodes"], ["c"])
		self.assertEqual(out["c"]["props"], {"course": "Drinks"})

	def test_category_sections_become_menu_section_blocks_in_page_order(self):
		def category(key, section):
			data = {"id": key, "menuSection": {"id": section, "name": section.title()}}
			return _node("CategoryBlock", "ROOT", data=data)

		nodes = {
			"ROOT": _node("ContainerBlock", nodes=["a", "b", "c", "d"]),
			"a": category("a", "food"),
			"b": category("b", "food"),
			"c": category("c", "bar"),
			"d": category("d", "food"),
		}

		out, _ = convert_snapshot(
			nodes, {key: key for key in "abcd"}, {}, section_covers={"bar": "/files/bar.jpg"}
		)

		blocks = [out[key] for key in out["ROOT"]["nodes"]]
		self.assertEqual(
			[(block["props"]["title"], block["nodes"]) for block in blocks],
			[("Food", ["a", "b"]), ("Bar", ["c"]), ("Food", ["d"])],
		)
		self.assertEqual(blocks[1]["props"]["coverImage"], "/files/bar.jpg")
		self.assertEqual(out["b"]["parent"], out["ROOT"]["nodes"][0])

	def test_input_is_not_mutated(self):
		self.assertIn("data", self.nodes["c1"]["props"])

	def test_external_background_is_replaced_or_dropped(self):
		nodes = {
			"ROOT": _node("ContainerBlock", backgroundImage="https://r2media.example/bg?v=1"),
		}
		replaced, _ = convert_snapshot(nodes, {}, {}, background_image="/files/bg.jpg")
		dropped, report = convert_snapshot(nodes, {}, {})

		self.assertEqual(replaced["ROOT"]["props"]["backgroundImage"], "/files/bg.jpg")
		self.assertEqual(dropped["ROOT"]["props"]["backgroundImage"], "none")
		self.assertEqual(report["backgrounds_dropped"], 1)

	def test_references_to_missing_blocks_are_dropped(self):
		nodes = {"ROOT": _node("ContainerBlock", nodes=["gone"])}

		out, _ = convert_snapshot(nodes, {}, {})

		self.assertEqual(out["ROOT"]["nodes"], [])

	def test_container_without_background_is_untouched(self):
		nodes = {"ROOT": _node("ContainerBlock", backgroundImage="none", backgroundMode="none")}

		out, report = convert_snapshot(nodes, {}, {})

		self.assertEqual(out["ROOT"]["props"]["backgroundImage"], "none")
		self.assertEqual(report["backgrounds_dropped"], 0)
