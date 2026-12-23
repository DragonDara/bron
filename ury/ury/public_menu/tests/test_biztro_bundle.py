import json
import os
import tempfile
import uuid
from unittest.mock import patch

import frappe
from frappe.tests.utils import FrappeTestCase

from ury.ury.public_menu.importers.biztro_bundle import (
	import_biztro_bundle,
	import_biztro_item_photos,
)
from ury.ury.tests.factories import make_branch, make_item

PNG = bytes.fromhex(
	"89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
	"0000000d49444154789c6360f8ffff3f0005fe02fea7d6050000000049454e44ae426082"
)


def _node(name, parent=None, nodes=None, **props):
	return {"type": {"resolvedName": name}, "props": props, "parent": parent, "nodes": nodes or []}


class TestImportBiztroBundle(FrappeTestCase):
	def setUp(self):
		self.original_user = frappe.session.user
		frappe.set_user("Administrator")
		self.suffix = uuid.uuid4().hex[:8]
		self.tmp = tempfile.TemporaryDirectory()
		self.addCleanup(self.tmp.cleanup)

		branch = make_branch(branch=f"BZ-{self.suffix}")
		self.branch = branch
		room = frappe.get_doc(
			{"doctype": "URY Room", "name": f"BZ-ROOM-{self.suffix}", "branch": branch.name, "room_type": "AC"}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.restaurant = frappe.get_doc(
			{
				"doctype": "URY Restaurant",
				"name": f"BZ-REST-{self.suffix}",
				"company": frappe.db.get_value("Company", {}, "name"),
				"invoice_series_prefix": f"BZ{self.suffix[:5]}",
				"branch": branch.name,
				"default_room": room.name,
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		self.item_group = make_item(
			item_code=f"BZ-BASE-{self.suffix}", item_name=f"Bz Base {self.suffix}", is_stock_item=0
		).item_group

		self.slug = f"bz-{self.suffix}"
		self.bg_key = "orgs/o1/menus/m1/background"
		self.bundle = {
			"organization": {"slug": self.slug, "description": "Cafe", "activeMenuId": "m1"},
			"categories": [{"id": "c1", "name": f"Soups {self.suffix}"}],
			"items": [
				{"id": "i1", "name": f"Borsch {self.suffix}", "categoryId": "c1", "status": "ACTIVE"},
				{"id": "i2", "name": f"Tea {self.suffix}", "categoryId": "c1", "status": "ACTIVE"},
			],
			"variants": [
				{"id": "v1", "menuItemId": "i1", "name": "Std", "price": 10},
				{"id": "v2", "menuItemId": "i2", "name": "Small", "price": 3},
				{"id": "v3", "menuItemId": "i2", "name": "Large", "price": 5},
			],
			"itemTranslations": [],
			"variantTranslations": [],
			"categoryTranslations": [
				{"categoryId": "c1", "locale": "ru", "name": "Супы"},
				{"categoryId": "c1", "locale": "de", "name": "Suppen"},
			],
			"locations": [{}],
			"openingHours": [],
			"themes": [],
			"mediaAssets": [
				{"id": "a1", "storageKey": self.bg_key, "contentType": "image/png"},
			],
			"mediaUsages": [
				{"assetId": "a1", "entityType": "ORGANIZATION", "field": "menu-background-m1"},
			],
			"menus": [
				{
					"id": "m1",
					"name": f"Main {self.suffix}",
					"serialJson": {
						"ROOT": _node(
							"ContainerBlock",
							nodes=["cat", "gone"],
							backgroundImage="https://r2.example/bg",
						),
						"cat": _node("CategoryBlock", "ROOT", data={"id": "c1"}),
						"gone": _node("CategoryBlock", "ROOT", data={"id": "missing"}),
					},
					"publishedJson": None,
				}
			],
		}
		path = os.path.join(self.tmp.name, "bundle.json")
		with open(path, "w", encoding="utf-8") as handle:
			json.dump(self.bundle, handle)
		self.bundle_path = path

		media = os.path.join(self.tmp.name, "media")
		os.makedirs(os.path.dirname(os.path.join(media, *self.bg_key.split("/"))))
		with open(os.path.join(media, *self.bg_key.split("/")), "wb") as handle:
			handle.write(PNG)
		self.media_dir = media

	def tearDown(self):
		frappe.db.rollback()
		frappe.set_user(self.original_user)

	def _run(self, **kwargs):
		return import_biztro_bundle(
			self.bundle_path,
			self.restaurant.name,
			item_group=self.item_group,
			**kwargs,
		)

	def _public_menu(self):
		name = frappe.db.get_value(
			"URY Public Menu", {"restaurant": self.restaurant.name, "title": f"Main {self.suffix}"}
		)
		return frappe.get_doc("URY Public Menu", name)

	def test_dry_run_writes_nothing(self):
		report = self._run(dry_run=1)

		self.assertTrue(report["dry_run"])
		self.assertEqual(report["created"]["URY Public Menu"], 1)
		self.assertFalse(frappe.db.exists("Item", f"Borsch {self.suffix}"))
		self.assertFalse(frappe.db.exists("URY Public Menu", {"restaurant": self.restaurant.name}))

	def test_import_creates_catalog_and_variants(self):
		self._run(dry_run=0)

		self.assertTrue(frappe.db.exists("URY Menu Course", f"Soups {self.suffix}"))
		self.assertTrue(frappe.db.exists("Item", f"Borsch {self.suffix}"))
		parent = frappe.get_doc("Item", f"Tea {self.suffix}")
		self.assertEqual(len(parent.custom_pos_item_variants), 2)
		self.assertEqual(frappe.db.get_value("URY Restaurant", self.restaurant.name, "public_slug"), self.slug)

	def test_rerun_does_not_duplicate(self):
		self._run(dry_run=0)
		second = self._run(dry_run=0)

		self.assertEqual(second["created"], {})
		self.assertEqual(
			frappe.db.count("URY Public Menu", {"restaurant": self.restaurant.name}), 1
		)

	def test_snapshot_is_converted_to_frappe_names(self):
		self._run(dry_run=0)
		doc = self._public_menu()
		nodes = json.loads(doc.serial_data)

		self.assertEqual(doc.snapshot_version, 2)
		self.assertEqual(nodes["cat"]["props"], {"course": f"Soups {self.suffix}"})
		self.assertNotIn("gone", nodes)

	def test_background_without_media_is_dropped_not_left_external(self):
		report = self._run(dry_run=0)
		nodes = json.loads(self._public_menu().serial_data)

		self.assertEqual(nodes["ROOT"]["props"]["backgroundImage"], "none")
		self.assertNotIn("r2.example", json.dumps(nodes))
		self.assertTrue(any("background" in warning for warning in report["warnings"]))

	def test_background_is_copied_from_media_dir(self):
		report = self._run(dry_run=0, media_dir=self.media_dir)
		nodes = json.loads(self._public_menu().serial_data)

		self.assertTrue(nodes["ROOT"]["props"]["backgroundImage"].startswith("/files/"))
		self.assertEqual(report["images"]["downloaded"], 1)

	def test_storage_key_cannot_escape_media_dir(self):
		self.bundle["mediaAssets"][0]["storageKey"] = "../../outside"
		with open(self.bundle_path, "w", encoding="utf-8") as handle:
			json.dump(self.bundle, handle)

		report = self._run(dry_run=0, media_dir=self.media_dir)
		nodes = json.loads(self._public_menu().serial_data)

		self.assertEqual(report["images"]["failed"], 1)
		self.assertEqual(nodes["ROOT"]["props"]["backgroundImage"], "none")

	def test_absolute_storage_key_is_never_fetched(self):
		self.bundle["mediaAssets"][0]["storageKey"] = "https://internal.example/secret"
		with open(self.bundle_path, "w", encoding="utf-8") as handle:
			json.dump(self.bundle, handle)

		with patch("requests.get") as get:
			report = self._run(dry_run=0, media_base_url="https://media.example")

		get.assert_not_called()
		self.assertEqual(report["images"]["failed"], 1)

	def test_unsupported_locales_are_counted(self):
		report = self._run(dry_run=0)

		self.assertEqual(report["skipped_locales"], {"de": 1})

	def _photo_fixture(self):
		plain = make_item(
			item_code=f"BZ-PLAIN-{self.suffix}", item_name=f"Ёжик  в ТУМАНЕ {self.suffix}", is_stock_item=0
		)
		framed = make_item(
			item_code=f"BZ-FRAMED-{self.suffix}", item_name=f"Tea {self.suffix}", is_stock_item=0
		)
		frappe.db.set_value("Item", framed.name, "image", "/files/existing.png")
		menu = frappe.get_doc(
			{
				"doctype": "URY Menu",
				"name": f"BZ-MENU-{self.suffix}",
				"branch": self.branch.name,
				"items": [{"item": plain.name, "rate": 5}, {"item": framed.name, "rate": 3}],
			}
		).insert(ignore_permissions=True, ignore_mandatory=True)
		frappe.db.set_value("URY Restaurant", self.restaurant.name, "active_menu", menu.name)

		photo_key = "orgs/o1/items/i3/image"
		os.makedirs(os.path.dirname(os.path.join(self.media_dir, *photo_key.split("/"))))
		with open(os.path.join(self.media_dir, *photo_key.split("/")), "wb") as handle:
			handle.write(PNG)
		self.bundle["mediaAssets"] += [
			{"id": "a3", "storageKey": photo_key, "contentType": "image/png"},
			{"id": "a4", "storageKey": "orgs/o1/items/i4/image", "contentType": "image/png"},
			{"id": "a5", "storageKey": "orgs/o1/items/i5/image", "contentType": "image/png"},
		]
		self.bundle["items"] += [
			{"id": "i3", "name": f"ежик в тумане {self.suffix}", "imageAssetId": "a3"},
			{"id": "i4", "name": f"Tea {self.suffix}", "imageAssetId": "a4"},
			{"id": "i5", "name": f"Unknown {self.suffix}", "imageAssetId": "a5"},
		]
		with open(self.bundle_path, "w", encoding="utf-8") as handle:
			json.dump(self.bundle, handle)
		return plain, framed

	def test_item_photos_dry_run_only_reports(self):
		self._photo_fixture()

		report = import_biztro_item_photos(
			self.bundle_path, self.restaurant.name, dry_run=1, media_dir=self.media_dir
		)

		self.assertTrue(report["dry_run"])
		self.assertEqual(report["photos"]["matched"], 1)
		self.assertEqual(report["images"], {"downloaded": 0, "failed": 0, "pending": 1})

	def test_item_photos_fill_only_matching_items_without_image(self):
		plain, framed = self._photo_fixture()

		report = import_biztro_item_photos(
			self.bundle_path, self.restaurant.name, dry_run=0, media_dir=self.media_dir
		)

		self.assertEqual(report["photos"]["matched"], 1)
		self.assertEqual(report["photos"]["already_set"], 1)
		self.assertEqual(report["photos"]["unmatched"], [f"Unknown {self.suffix}"])
		self.assertEqual(report["images"]["downloaded"], 1)
		self.assertTrue(frappe.db.get_value("Item", plain.name, "image").startswith("/files/"))
		self.assertEqual(frappe.db.get_value("Item", framed.name, "image"), "/files/existing.png")
		self.assertFalse(frappe.db.exists("Item", f"Unknown {self.suffix}"))
