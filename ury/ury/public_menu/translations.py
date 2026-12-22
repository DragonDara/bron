"""Load only translations referenced by a public menu payload."""

import frappe
from frappe import _

SUPPORTED_LOCALES = ("ru", "kk", "en")


def get_public_translations(item_codes, course_names, restaurant_name):
	"""Return translations grouped by entity and the locales present in them."""
	translations = {"items": {}, "courses": {}, "restaurant": {}}
	locales = set()

	_load_translations(
		"Item",
		item_codes,
		translations["items"],
		locales,
	)
	_load_translations(
		"URY Menu Course",
		course_names,
		translations["courses"],
		locales,
	)
	_load_translations(
		"URY Restaurant",
		[restaurant_name],
		translations["restaurant"],
		locales,
	)

	return translations, [locale for locale in SUPPORTED_LOCALES if locale in locales]


def get_menu_translation_sources(menu_name):
	"""Return translatable entities exposed by one menu, with existing translations."""
	if not menu_name:
		return []

	menu_rows = frappe.get_all(
		"URY Menu Item",
		filters={"parent": menu_name, "parenttype": "URY Menu", "disabled": 0},
		fields=["item", "course"],
		order_by="idx asc",
	)
	item_codes = list(dict.fromkeys(row.item for row in menu_rows if row.item))
	course_names = list(dict.fromkeys(row.course for row in menu_rows if row.course))

	enabled_item_codes = []
	variant_codes = set()
	if item_codes:
		enabled_item_codes = frappe.get_all(
			"Item",
			filters={"name": ["in", item_codes], "disabled": 0},
			pluck="name",
			order_by="item_name asc",
		)
		variant_links = frappe.get_all(
			"POS Item Variants",
			filters={"parent": ["in", item_codes], "parenttype": "Item"},
			fields=["item"],
		)
		variant_codes = {
			link.item for link in variant_links if link.item in enabled_item_codes
		}

	item_docs = {}
	if enabled_item_codes:
		item_docs = {
			item.name: item
			for item in frappe.get_all(
				"Item",
				filters={"name": ["in", enabled_item_codes]},
				fields=["name", "item_name", "description"],
			)
		}

	course_docs = {}
	if course_names:
		course_docs = {
			course.name: course
			for course in frappe.get_all(
				"URY Menu Course",
				filters={"name": ["in", course_names]},
				fields=["name", "course"],
			)
		}

	translations, _ = get_public_translations(
		enabled_item_codes,
		course_names,
		None,
	)
	sources = []
	seen_items = set()
	for item_code in enabled_item_codes:
		item = item_docs.get(item_code)
		if not item or item_code in seen_items:
			continue
		seen_items.add(item_code)
		sources.append(
			{
				"type": "variant" if item_code in variant_codes else "item",
				"id": item_code,
				"source_name": item.item_name or item.name,
				"source_description": item.description or "",
				"translations": translations["items"].get(item_code, {}),
			}
		)

	for course_name in course_names:
		course = course_docs.get(course_name)
		if not course:
			continue
		sources.append(
			{
				"type": "category",
				"id": course_name,
				"source_name": course.course or course.name,
				"source_description": "",
				"translations": translations["courses"].get(course_name, {}),
			}
		)

	return sources


def upsert_public_menu_translation(
	reference_doctype,
	reference_name,
	locale,
	name_text,
	description_text=None,
):
	"""Create or update a translation through the document lifecycle."""
	if locale not in SUPPORTED_LOCALES:
		frappe.throw(_("Unsupported public menu locale."), frappe.ValidationError)

	filters = {
		"reference_doctype": reference_doctype,
		"reference_name": reference_name,
		"locale": locale,
	}
	existing_name = frappe.db.get_value("URY Menu Translation", filters, "name")
	if existing_name:
		doc = frappe.get_doc("URY Menu Translation", existing_name)
		doc.name_text = name_text
		doc.description_text = description_text
		doc.save()
	else:
		doc = frappe.get_doc(
			{
				"doctype": "URY Menu Translation",
				**filters,
				"name_text": name_text,
				"description_text": description_text,
			}
		)
		doc.insert()
	return doc


def save_course_name_translations(course_name, translations):
	"""Create or update only the name text for supported course locales."""
	if not translations:
		return

	existing_rows = frappe.get_all(
		"URY Menu Translation",
		filters={
			"reference_doctype": "URY Menu Course",
			"reference_name": course_name,
			"locale": ["in", list(translations)],
		},
		fields=["name", "locale", "name_text"],
	)
	existing_by_locale = {row.locale: row for row in existing_rows}

	for locale, name_text in translations.items():
		existing = existing_by_locale.get(locale)
		if existing:
			doc = frappe.get_doc("URY Menu Translation", existing.name)
			if doc.name_text != (name_text or None):
				doc.name_text = name_text or None
				doc.save()
		elif name_text:
			frappe.get_doc(
				{
					"doctype": "URY Menu Translation",
					"reference_doctype": "URY Menu Course",
					"reference_name": course_name,
					"locale": locale,
					"name_text": name_text,
				}
			).insert()


def _load_translations(reference_doctype, reference_names, destination, locales):
	reference_names = list(dict.fromkeys(name for name in reference_names if name))
	if not reference_names:
		return

	rows = frappe.get_all(
		"URY Menu Translation",
		filters={
			"reference_doctype": reference_doctype,
			"reference_name": ["in", reference_names],
			"locale": ["in", list(SUPPORTED_LOCALES)],
		},
		fields=["reference_name", "locale", "name_text", "description_text"],
		order_by="locale asc",
	)
	for row in rows:
		entry = {}
		if row.name_text:
			entry["name"] = row.name_text
		if row.description_text:
			entry["description"] = row.description_text
		if entry:
			destination.setdefault(row.reference_name, {})[row.locale] = entry
			locales.add(row.locale)
