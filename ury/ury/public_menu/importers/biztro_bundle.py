"""One-off importer: Biztro organization bundle -> bron (Frappe) restaurant.

The bundle is produced by `biztroKZ/scripts/export-org.cjs`. Run as:

	bench --site pos.bron.cafe execute \
		ury.ury.public_menu.importers.biztro_bundle.import_biztro_bundle \
		--kwargs '{"bundle_path": "/path/thetoch.json", "restaurant": "TheTochka Pilgrim", "dry_run": 1}'

Re-running is safe: records are matched by deterministic keys (item name,
course name, translation key, public menu title) and never duplicated.
`dry_run=1` performs every write and then rolls the whole transaction back, so
the report shows exactly what a real run would do. Images are only fetched on
a real run. Images come from `media_dir` (files laid out by `storageKey`, e.g.
`<dir>/orgs/<org>/branding/logo`) or, failing that, `media_base_url` (public
https). Prefer `media_dir`: it does not depend on the old storage staying up.

Admin-only by construction: it is reachable only through `bench execute`, not
whitelisted, and relies on the caller's console permissions.
"""

import json
import os
from urllib.parse import urlparse

import frappe
from frappe.utils import cint, flt

from ury.ury.public_menu.cache import invalidate_public_menu_cache
from ury.ury.public_menu.importers.biztro_snapshot import (
	SNAPSHOT_VERSION,
	convert_snapshot,
)
from ury.ury.public_menu.slug import validate_public_slug
from ury.ury.public_menu.themes import theme_json_id

LOCALES = {"ru", "kk", "en"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024


def import_biztro_bundle(
	bundle_path,
	restaurant,
	dry_run=1,
	company=None,
	branch=None,
	default_room=None,
	invoice_series_prefix=None,
	item_group="Products",
	stock_uom="Nos",
	media_base_url=None,
	media_dir=None,
	set_active_menu=0,
):
	dry_run = cint(dry_run)
	with open(bundle_path, encoding="utf-8") as handle:
		bundle = json.load(handle)

	importer = _BundleImporter(
		bundle,
		restaurant_name=restaurant,
		options=frappe._dict(
			company=company,
			branch=branch,
			default_room=default_room,
			invoice_series_prefix=invoice_series_prefix,
			item_group=item_group,
			stock_uom=stock_uom,
			media_base_url=(media_base_url or "").rstrip("/"),
			media_dir=media_dir,
			set_active_menu=cint(set_active_menu),
			fetch_images=not dry_run and bool(media_base_url or media_dir),
		),
	)
	try:
		report = importer.run()
	except Exception:
		frappe.db.rollback()
		raise

	if dry_run:
		frappe.db.rollback()
	else:
		frappe.db.commit()
	report["dry_run"] = bool(dry_run)
	print(json.dumps(report, ensure_ascii=False, indent=2))
	return report


def import_biztro_item_photos(
	bundle_path,
	restaurant,
	dry_run=1,
	media_dir=None,
	media_base_url=None,
):
	"""Copy Biztro item photos onto an existing bron restaurant's menu, matched by name.

	For restaurants whose bron catalog is the source of truth: nothing but `Item.image`
	changes, and only for Items in the restaurant's active URY Menu that have no image.
	Names are compared case-insensitively with collapsed whitespace and ё == е; ambiguous
	and unmatched Biztro items are reported, never guessed. Run as:

		bench --site pos.bron.cafe execute \
			ury.ury.public_menu.importers.biztro_bundle.import_biztro_item_photos \
			--kwargs '{"bundle_path": "/path/thetochka.json", "restaurant": "...",
			"media_dir": "/path/biztrokz-media", "dry_run": 1}'
	"""
	dry_run = cint(dry_run)
	with open(bundle_path, encoding="utf-8") as handle:
		bundle = json.load(handle)

	importer = _BundleImporter(
		bundle,
		restaurant_name=restaurant,
		options=frappe._dict(
			media_base_url=(media_base_url or "").rstrip("/"),
			media_dir=media_dir,
			fetch_images=not dry_run and bool(media_base_url or media_dir),
		),
	)
	try:
		report = importer.import_item_photos()
	except Exception:
		frappe.db.rollback()
		raise

	if dry_run:
		frappe.db.rollback()
	else:
		# Image fields are written with db.set_value, which skips the Item cache hooks.
		invalidate_public_menu_cache([restaurant])
		frappe.db.commit()
	report["dry_run"] = bool(dry_run)
	print(json.dumps(report, ensure_ascii=False, indent=2))
	return report


def _normalize_item_name(value):
	return " ".join((value or "").casefold().replace("ё", "е").split())


class _BundleImporter:
	def __init__(self, bundle, restaurant_name, options):
		self.bundle = bundle
		self.restaurant_name = restaurant_name
		self.options = options
		self.org = bundle["organization"]
		self.report = {
			"slug": self.org["slug"],
			"created": {},
			"reused": {},
			"warnings": [],
			"images": {"downloaded": 0, "failed": 0, "pending": 0},
		}
		self.course_by_category = {}
		self.item_by_biztro_id = {}
		self.menu_rows = []
		self.variant_links = {}
		self.theme_names_by_id = {}

	def _theme_name(self, value):
		return self.theme_names_by_id.get(value, value)
	def run(self):
		self.restaurant = self._ensure_restaurant()
		self._import_courses()
		self._import_items()
		self.menu = self._ensure_menu()
		self._link_variants()
		self._import_translations()
		self._import_restaurant_profile()
		self._import_themes()
		self._import_public_menus()
		self._import_images()
		return self.report

	def import_item_photos(self):
		if not frappe.db.exists("URY Restaurant", self.restaurant_name):
			frappe.throw(f"Restaurant {self.restaurant_name!r} does not exist.")
		self.restaurant = frappe.get_doc("URY Restaurant", self.restaurant_name)
		if not self.restaurant.active_menu:
			frappe.throw(f"Restaurant {self.restaurant_name!r} has no active URY Menu.")

		rows = frappe.get_all(
			"URY Menu Item",
			filters={"parent": self.restaurant.active_menu, "parenttype": "URY Menu"},
			fields=["item"],
		)
		codes = list(dict.fromkeys(row.item for row in rows if row.item))
		items_by_name = {}
		for item in frappe.get_all(
			"Item", filters={"name": ["in", codes or [""]]}, fields=["name", "item_name", "image"]
		):
			items_by_name.setdefault(_normalize_item_name(item.item_name), []).append(item)

		photos = {"matched": 0, "already_set": 0, "unmatched": [], "ambiguous": []}
		self.report["photos"] = photos
		assets = {asset["id"]: asset for asset in self.bundle["mediaAssets"]}
		claimed = set()
		for source in self.bundle["items"]:
			asset = assets.get(source.get("imageAssetId"))
			if not asset:
				continue
			name = (source.get("name") or "").strip()
			matches = items_by_name.get(_normalize_item_name(name), [])
			if not matches:
				photos["unmatched"].append(name)
				continue
			if len(matches) > 1:
				photos["ambiguous"].append(name)
				continue
			target = matches[0]
			if target.image or target.name in claimed:
				photos["already_set"] += 1
				continue
			claimed.add(target.name)
			photos["matched"] += 1
			if not self.options.fetch_images:
				self.report["images"]["pending"] += 1
				continue
			file_url = self._store_image("Item", target.name, asset, "image")
			if file_url:
				frappe.db.set_value("Item", target.name, "image", file_url)
		return self.report

	def _count(self, bucket, key):
		target = self.report[bucket]
		target[key] = target.get(key, 0) + 1

	def _warn(self, message):
		self.report["warnings"].append(message)

	def _ensure_restaurant(self):
		name = self.restaurant_name
		if frappe.db.exists("URY Restaurant", name):
			self._count("reused", "URY Restaurant")
			return frappe.get_doc("URY Restaurant", name)

		missing = [
			key
			for key in ("company", "branch", "default_room", "invoice_series_prefix")
			if not self.options.get(key)
		]
		if missing:
			frappe.throw(
				f"Restaurant {name!r} does not exist; pass {', '.join(missing)} to create it."
			)
		doc = frappe.new_doc("URY Restaurant")
		setattr(doc, "__newname", name)  # setattr: avoids class-private name mangling
		doc.name = name
		for key in ("company", "branch", "default_room", "invoice_series_prefix"):
			doc.set(key, self.options[key])
		doc.insert()
		self._count("created", "URY Restaurant")
		return doc

	def _import_courses(self):
		for category in self.bundle["categories"]:
			name = (category["name"] or "").strip()
			if not name:
				continue
			if frappe.db.exists("URY Menu Course", name):
				self._count("reused", "URY Menu Course")
			else:
				frappe.get_doc({"doctype": "URY Menu Course", "course": name}).insert()
				self._count("created", "URY Menu Course")
			self.course_by_category[category["id"]] = name

	def _unique_item_code(self, base, display_name):
		"""Reuse an Item of the same name; otherwise avoid clobbering another one."""
		slug = self.org["slug"]
		for candidate in (base, f"{base} ({slug})"):
			existing = frappe.db.get_value("Item", candidate, "item_name")
			if existing is None:
				return candidate, False
			if existing == display_name:
				return candidate, True
		frappe.throw(f"Cannot allocate an item code for {display_name!r}.")

	def _ensure_item(self, base_code, display_name, description=None, allergens=None):
		item_code, exists = self._unique_item_code(base_code, display_name)
		if exists:
			self._count("reused", "Item")
			return item_code
		doc = frappe.get_doc(
			{
				"doctype": "Item",
				"item_code": item_code,
				"item_name": display_name,
				"item_group": self.options.item_group,
				"stock_uom": self.options.stock_uom,
				"is_stock_item": 0,
				"is_sales_item": 1,
				"description": description or display_name,
				"custom_allergens": allergens or None,
			}
		)
		doc.insert()
		self._count("created", "Item")
		return item_code

	def _import_items(self):
		variants_by_item = {}
		for variant in self.bundle["variants"]:
			variants_by_item.setdefault(variant["menuItemId"], []).append(variant)

		# Biztro lists the dishes of a category by name.
		for item in sorted(
			self.bundle["items"],
			key=lambda row: (row["name"] or "").strip().casefold().replace("ё", "е"),
		):
			name = (item["name"] or "").strip()
			if not name:
				continue
			variants = variants_by_item.get(item["id"], [])
			code = self._ensure_item(
				(item.get("externalId") or name).strip(),
				name,
				description=item.get("description"),
				allergens=item.get("allergens"),
			)
			self.item_by_biztro_id[item["id"]] = code
			course = self.course_by_category.get(item.get("categoryId"))
			disabled = 0 if item.get("status") == "ACTIVE" else 1
			base_rate = flt(variants[0]["price"]) if variants else 0
			if not variants:
				self._warn(f"Item {name!r} has no price; imported with rate 0 and disabled.")
				disabled = 1
			self.menu_rows.append(
				{
					"item": code,
					"rate": base_rate,
					"course": course,
					"special_dish": cint(item.get("featured")),
					"disabled": disabled,
					"biztro_id": item["id"],
				}
			)
			if len(variants) > 1:
				self._add_variant_rows(item, code, variants, course, disabled)

	def _add_variant_rows(self, item, parent_code, variants, course, disabled):
		links = []
		for variant in variants:
			label = (variant["name"] or "").strip() or "Variant"
			code = self._ensure_item(
				f"{parent_code} - {label}", label, description=f"{item['name']} - {label}"
			)
			self.item_by_biztro_id[f"variant:{variant['id']}"] = code
			links.append(code)
			self.menu_rows.append(
				{
					"item": code,
					"rate": flt(variant["price"]),
					"course": course,
					"special_dish": 0,
					"disabled": disabled,
				}
			)
		self.variant_links[parent_code] = links

	def _ensure_menu(self):
		name = f"{self.restaurant.name} Menu"
		if frappe.db.exists("URY Menu", name):
			doc = frappe.get_doc("URY Menu", name)
			self._count("reused", "URY Menu")
		else:
			doc = frappe.new_doc("URY Menu")
			setattr(doc, "__newname", name)
			doc.name = name
			doc.enabled = 1
			doc.branch = self.restaurant.branch
			self._count("created", "URY Menu")

		known = {row.item: row for row in doc.items}
		for spec in self.menu_rows:
			row = known.get(spec["item"])
			if row is None:
				row = doc.append("items", {"item": spec["item"]})
			row.rate = spec["rate"]
			row.course = spec["course"]
			row.special_dish = spec["special_dish"]
			row.disabled = spec["disabled"]
		doc.save() if not doc.is_new() else doc.insert()

		if not self.restaurant.active_menu or self.options.set_active_menu:
			self.restaurant.db_set("active_menu", doc.name)
			# POS reads the active menu from Branch.
			frappe.db.set_value("Branch", self.restaurant.branch, "custom_active_menu", doc.name)
		return doc

	def _link_variants(self):
		for parent_code, links in self.variant_links.items():
			parent = frappe.get_doc("Item", parent_code)
			present = {row.item for row in parent.get("custom_pos_item_variants") or []}
			for code in links:
				if code not in present:
					parent.append("custom_pos_item_variants", {"item": code})
			parent.save()

	def _upsert_translation(self, doctype, name, locale, name_text, description_text=None):
		if locale not in LOCALES:
			skipped = self.report.setdefault("skipped_locales", {})
			skipped[locale] = skipped.get(locale, 0) + 1
			return
		key = {"reference_doctype": doctype, "reference_name": name, "locale": locale}
		existing = frappe.db.get_value("URY Menu Translation", key)
		doc = (
			frappe.get_doc("URY Menu Translation", existing)
			if existing
			else frappe.get_doc({"doctype": "URY Menu Translation", **key})
		)
		doc.name_text = name_text
		doc.description_text = description_text
		doc.save() if existing else doc.insert()
		self._count("reused" if existing else "created", "URY Menu Translation")

	def _import_translations(self):
		for row in self.bundle["itemTranslations"]:
			code = self.item_by_biztro_id.get(row["menuItemId"])
			if code:
				self._upsert_translation("Item", code, row["locale"], row["name"], row.get("description"))
		for row in self.bundle["variantTranslations"]:
			code = self.item_by_biztro_id.get(f"variant:{row['variantId']}")
			if code:
				self._upsert_translation("Item", code, row["locale"], row["name"], row.get("description"))
		for row in self.bundle["categoryTranslations"]:
			course = self.course_by_category.get(row["categoryId"])
			if course:
				self._upsert_translation("URY Menu Course", course, row["locale"], row["name"])

	def _import_restaurant_profile(self):
		restaurant = self.restaurant
		location = (self.bundle["locations"] or [{}])[0]
		slug = self.org["slug"]
		error = validate_public_slug(slug)
		if error:
			self._warn(f"Slug {slug!r} is not valid for the public menu: {error}")
			return

		wanted = {
			"public_description": self.org.get("description"),
			"public_phone": location.get("phone"),
			"public_whatsapp": location.get("whatsapp"),
			"public_website": location.get("website"),
			"public_instagram": location.get("instagram"),
			"public_facebook": location.get("facebook"),
			"public_tiktok": location.get("tiktok"),
			"public_twitter": location.get("twitter"),
			"service_dine_in": cint(location.get("serviceDineIn")),
			"service_takeout": cint(location.get("serviceTakeout")),
			"service_delivery": cint(location.get("serviceDelivery")),
			"delivery_fee": flt(location.get("deliveryFee")),
		}
		restaurant.public_slug = slug
		restaurant.public_menu_enabled = 1
		for fieldname, value in wanted.items():
			# Never overwrite values an operator already set in Frappe.
			if value and not restaurant.get(fieldname):
				restaurant.set(fieldname, value)
		restaurant.save()
		if location.get("address") and not restaurant.address:
			self._warn(
				f"Address {location['address']!r} must be added manually (no city/country in Biztro)."
			)
		if self.bundle["openingHours"]:
			self._warn("Opening hours are not imported; configure URY Branch Operating Schedule.")

	def _import_themes(self):
		for theme in self.bundle["themes"]:
			for theme_id in (theme.get("id"), theme_json_id(theme["themeJSON"])):
				if theme_id:
					self.theme_names_by_id[theme_id] = theme["name"]
			key = {
				"restaurant": self.restaurant.name,
				"theme_name": theme["name"],
				"theme_type": theme["themeType"],
			}
			if frappe.db.exists("URY Menu Theme", key):
				self._count("reused", "URY Menu Theme")
				continue
			frappe.get_doc(
				{
					"doctype": "URY Menu Theme",
					**key,
					"scope": theme.get("scope"),
					"theme_json": theme["themeJSON"],
				}
			).insert()
			self._count("created", "URY Menu Theme")

	def _import_public_menus(self):
		categories = {
			biztro_id: course for biztro_id, course in self.course_by_category.items()
		}
		items = {
			biztro_id: code
			for biztro_id, code in self.item_by_biztro_id.items()
			if not biztro_id.startswith("variant:")
		}
		active_menu_id = self.org.get("activeMenuId")
		active_doc = None

		for menu in self.bundle["menus"]:
			background = self._menu_background_url(menu)
			section_covers = self._section_cover_urls()
			draft, draft_report = convert_snapshot(
				menu.get("serialJson"),
				categories,
				items,
				background_image=background,
				section_covers=section_covers,
			)
			published, published_report = (
				convert_snapshot(
					menu["publishedJson"],
					categories,
					items,
					background_image=background,
					section_covers=section_covers,
				)
				if menu.get("publishedJson")
				else (None, {"pruned": [], "backgrounds_dropped": 0})
			)
			for pruned in draft_report["pruned"] + published_report["pruned"]:
				self._warn(f"Menu {menu['name']!r}: dropped block for {pruned} (not in catalog).")
			if draft_report["backgrounds_dropped"] or published_report["backgrounds_dropped"]:
				self._warn(
					f"Menu {menu['name']!r}: background image not migrated (rerun with media_base_url)."
				)

			key = {"restaurant": self.restaurant.name, "title": menu["name"]}
			existing = frappe.db.get_value("URY Public Menu", key)
			doc = (
				frappe.get_doc("URY Public Menu", existing)
				if existing
				else frappe.get_doc({"doctype": "URY Public Menu", **key})
			)
			doc.status = "Published" if published is not None else "Draft"
			doc.snapshot_version = SNAPSHOT_VERSION
			doc.serial_data = json.dumps(draft, ensure_ascii=False) if draft else None
			doc.published_data = json.dumps(published, ensure_ascii=False) if published else None
			doc.published_at = (menu.get("publishedAt") or "")[:19].replace("T", " ") or None
			doc.font_theme = self._theme_name(menu.get("fontTheme"))
			doc.color_theme = self._theme_name(menu.get("colorTheme"))
			doc.published_font_theme = self._theme_name(menu.get("publishedFontTheme"))
			doc.published_color_theme = self._theme_name(menu.get("publishedColorTheme"))
			doc.save() if existing else doc.insert()
			self._count("reused" if existing else "created", "URY Public Menu")
			if menu["id"] == active_menu_id:
				active_doc = doc

		if active_doc and active_doc.status == "Published":
			self.restaurant.db_set("active_public_menu", active_doc.name)
		elif active_menu_id:
			self._warn("The active Biztro menu is not published; active_public_menu left empty.")

	def _asset_url(self, storage_key):
		if not storage_key or storage_key.startswith(("http://", "https://", "//")):
			# Absolute URLs from the bundle are untrusted; only media_base_url is fetched.
			return None
		if not self.options.media_base_url:
			return None
		return f"{self.options.media_base_url}/{storage_key.lstrip('/')}"

	def _section_cover_urls(self):
		"""Frappe URLs of Biztro menu section covers, keyed by section id."""
		assets = {asset["id"]: asset for asset in self.bundle["mediaAssets"]}
		covers = {}
		for section in self.bundle.get("sections") or []:
			asset = assets.get(section.get("coverImageAssetId"))
			if not asset:
				continue
			if not self.options.fetch_images:
				self.report["images"]["pending"] += 1
				continue
			file_url = self._store_image("URY Restaurant", self.restaurant.name, asset)
			if file_url:
				covers[section["id"]] = file_url
		return covers

	def _menu_background_url(self, menu):
		"""Frappe URL of the menu's background image, downloading it when allowed."""
		field = f"menu-background-{menu['id']}"
		assets = {asset["id"]: asset for asset in self.bundle["mediaAssets"]}
		for usage in self.bundle["mediaUsages"]:
			if usage["entityType"] == "ORGANIZATION" and usage["field"] == field:
				asset = assets.get(usage["assetId"])
				if not asset:
					return None
				if not self.options.fetch_images:
					self.report["images"]["pending"] += 1
					return None
				return self._store_image("URY Restaurant", self.restaurant.name, asset)
		return None

	def _import_images(self):
		assets = {asset["id"]: asset for asset in self.bundle["mediaAssets"]}
		targets = []
		for usage in self.bundle["mediaUsages"]:
			asset = assets.get(usage["assetId"])
			if not asset:
				continue
			if usage["entityType"] == "ORGANIZATION" and usage["field"] == "logo":
				targets.append(("URY Restaurant", self.restaurant.name, "image", asset))
			elif usage["entityType"] == "ORGANIZATION" and usage["field"] == "banner":
				targets.append(("URY Restaurant", self.restaurant.name, "public_banner", asset))

		for item in self.bundle["items"]:
			code = self.item_by_biztro_id.get(item["id"])
			asset = assets.get(item.get("imageAssetId"))
			if code and asset:
				targets.append(("Item", code, "image", asset))

		for doctype, name, fieldname, asset in targets:
			if frappe.db.get_value(doctype, name, fieldname):
				continue
			if not self.options.fetch_images:
				self.report["images"]["pending"] += 1
				continue
			file_url = self._store_image(doctype, name, asset, fieldname)
			if file_url:
				frappe.db.set_value(doctype, name, fieldname, file_url)

	def _read_asset(self, asset):
		"""Image bytes from `media_dir` (preferred, offline) or the public base URL."""
		if self.options.media_dir:
			root = os.path.realpath(self.options.media_dir)
			path = os.path.realpath(os.path.join(root, *asset["storageKey"].split("/")))
			if os.path.commonpath([root, path]) != root:
				raise ValueError("storage key escapes media_dir")
			size = os.path.getsize(path)
			if size > MAX_IMAGE_BYTES:
				raise ValueError("image too large")
			with open(path, "rb") as handle:
				return handle.read()

		import requests

		url = self._asset_url(asset["storageKey"])
		if not url or urlparse(url).scheme != "https":
			raise ValueError("no https media_base_url")
		response = requests.get(url, timeout=20, stream=True, allow_redirects=False)
		response.raise_for_status()
		if response.is_redirect:
			raise ValueError("redirects are not followed")
		content = response.raw.read(MAX_IMAGE_BYTES + 1, decode_content=True)
		if len(content) > MAX_IMAGE_BYTES:
			raise ValueError("image too large")
		return content

	def _store_image(self, doctype, name, asset, fieldname=None):
		"""Copy `asset` once into a public File and return its URL (None on failure)."""
		extension = (asset.get("contentType") or "image/jpeg").split("/")[-1]
		file_name = f"{asset['id']}.{extension}"
		existing = frappe.db.get_value(
			"File",
			{
				"file_name": file_name,
				"attached_to_doctype": doctype,
				"attached_to_name": name,
				"is_private": 0,
			},
			"file_url",
		)
		if existing:
			return existing
		try:
			file_doc = frappe.get_doc(
				{
					"doctype": "File",
					"file_name": file_name,
					"content": self._read_asset(asset),
					"is_private": 0,
					"attached_to_doctype": doctype,
					"attached_to_name": name,
					"attached_to_field": fieldname,
				}
			).insert()
			self.report["images"]["downloaded"] += 1
			return file_doc.file_url
		except Exception as exc:
			self.report["images"]["failed"] += 1
			self._warn(f"Image {asset['storageKey']!r} failed: {type(exc).__name__}")
			return None
