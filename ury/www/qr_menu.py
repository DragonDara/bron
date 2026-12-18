"""Guest-only boot context for the read-only public QR menu.

The page is intentionally accessible without login: it serves a published,
allowlisted menu by validated restaurant slug and performs no mutations.
"""

import frappe
from frappe import _

from ury.ury.public_menu.host_routing import get_request_tenant_slug
from ury.ury.public_menu.payload import build_public_menu_payload
from ury.ury.public_menu.slug import (
	PUBLIC_MENU_ROOT_DOMAIN,
	resolve_restaurant_by_slug,
)

no_cache = 1
MENU_ROUTE_PREFIX = "/menu/"


def get_context(context):
	slug = _get_route_slug()
	restaurant_name = resolve_restaurant_by_slug(slug)
	if not restaurant_name:
		_not_found()

	payload = build_public_menu_payload(restaurant_name)
	restaurant = payload["restaurant"]
	title = restaurant["name"]
	description = restaurant.get("description") or ""
	image = restaurant.get("banner") or restaurant.get("logo")
	canonical_url = f"https://{restaurant['slug']}.{PUBLIC_MENU_ROOT_DOMAIN}"

	context.update(
		{
			"title": title,
			"description": description,
			"canonical_url": canonical_url,
			"og_title": title,
			"og_description": description,
			"og_image": _absolute_image_url(canonical_url, image),
			"og_type": "website",
			"lang": "ru",
			"slug": restaurant["slug"],
			"public_menu_payload_json": _safe_json(payload),
		}
	)
	return context


def _absolute_image_url(canonical_url, image):
	# Behind the proxy Frappe sees plain http, so build site-relative files from
	# the tenant's https origin instead of the request URL.
	if not image:
		return None
	if image.startswith("/"):
		return f"{canonical_url}{image}"
	return image


def _get_route_slug():
	path = frappe.local.request.path
	if not path.startswith(MENU_ROUTE_PREFIX):
		return get_request_tenant_slug() or ""
	return path[len(MENU_ROUTE_PREFIX) :].strip("/")


def _safe_json(payload):
	payload_json = frappe.as_json(payload, indent=None, separators=(",", ":"))
	return payload_json.replace("&", "\\u0026").replace("<", "\\u003c").replace(">", "\\u003e")


def _not_found():
	frappe.throw(_("Public menu not found."), frappe.DoesNotExistError)
