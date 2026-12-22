"""Redis payload cache and after-commit invalidation for public menus."""

from functools import partial

import frappe

PUBLIC_MENU_CACHE_TTL = 60
CACHE_KEY_PREFIX = "ury:public_menu"


def public_menu_cache_key(site, restaurant):
	return f"{CACHE_KEY_PREFIX}:{site}:{restaurant}"


def get_cached_payload(restaurant):
	return frappe.cache().get_value(public_menu_cache_key(frappe.local.site, restaurant))


def cache_payload(restaurant, payload):
	frappe.cache().set_value(
		public_menu_cache_key(frappe.local.site, restaurant),
		payload,
		expires_in_sec=PUBLIC_MENU_CACHE_TTL,
	)


def invalidate_public_menu_cache(restaurants):
	restaurant_names = tuple(sorted(set(name for name in restaurants if name)))
	if not restaurant_names:
		return

	site = frappe.local.site
	frappe.db.after_commit.add(partial(_delete_cache_keys, site, restaurant_names))


def _delete_cache_keys(site, restaurant_names):
	cache = frappe.cache()
	for restaurant in restaurant_names:
		cache.delete_value(public_menu_cache_key(site, restaurant))
