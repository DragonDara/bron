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
