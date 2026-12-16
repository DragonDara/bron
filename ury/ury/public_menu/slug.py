"""Public QR menu slug rules and restaurant lookup.

The slug is the DNS label of https://{slug}.qrmenu.bron.cafe, so the rules
are those of a single hostname label plus names reserved for infrastructure.
"""

import re

PUBLIC_SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
PUBLIC_MENU_ROOT_DOMAIN = "qrmenu.bron.cafe"

RESERVED_SLUGS = frozenset(
	{
		"www",
		"api",
		"app",
		"pos",
		"mail",
		"send",
		"resend",
		"smtp",
		"admin",
		"ury",
		"order",
		"mosaic",
		"menu",
		"assets",
		"files",
		"dashboard",
		"login",
		"static",
		"cdn",
		"r2media",
		"en",
		"ru",
		"kk",
	}
)


def normalize_slug(slug):
	return (slug or "").strip().lower()


def validate_public_slug(slug):
	"""Return an error message for an unusable slug, or None when it is valid."""
	slug = normalize_slug(slug)
	if not slug:
		return "Slug is required."
	if not PUBLIC_SLUG_RE.match(slug):
		return "Slug may contain only lowercase letters, digits and hyphens, and must start and end with a letter or digit (max 63 characters)."
	if slug in RESERVED_SLUGS:
		return "This slug is reserved."
	return None


def resolve_restaurant_by_slug(slug):
	"""Name of the enabled restaurant served at `slug`, or None.

	Unknown, malformed and disabled slugs all return None so callers can
	answer with one identical 404.
	"""
	import frappe

	slug = normalize_slug(slug)
	if validate_public_slug(slug):
		return None
	return frappe.db.get_value(
		"URY Restaurant", {"public_slug": slug, "public_menu_enabled": 1}, "name"
	)
