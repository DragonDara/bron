"""Tenant sub-domain routing for the public QR menu.

Traefik rewrites `Host` to the Frappe site (`pos.bron.cafe`) and, in the same
middleware, sets `X-Public-Menu-Host` to the tenant host. The `pos.bron.cafe`
router must clear that header so clients cannot spoof it. Traefik's own
`X-Forwarded-Host` is not used: it is derived after the Host rewrite.
"""

import re

from ury.ury.public_menu.slug import PUBLIC_MENU_ROOT_DOMAIN

FORWARDED_HOST_HEADER = "X-Public-Menu-Host"
_TENANT_HOST_RE = re.compile(rf"^([a-z0-9-]+)\.{re.escape(PUBLIC_MENU_ROOT_DOMAIN)}$")


def slug_from_host(host):
	"""Slug of a `{slug}.qrmenu.bron.cafe` host, or None for any other host.

	Reserved and malformed slugs are returned too: the menu page answers them
	with its usual 404. None would open the site's own home page, the login.
	"""
	host = (host or "").split(",")[0].strip().lower().split(":")[0].rstrip(".")
	match = _TENANT_HOST_RE.match(host)
	return match.group(1) if match else None


def get_request_tenant_slug():
	import frappe

	if not getattr(frappe.local, "request", None):
		return None
	return slug_from_host(frappe.get_request_header(FORWARDED_HOST_HEADER))


def resolve_tenant_route(path):
	"""`menu/{slug}` for the root path of a tenant host; None otherwise."""
	if (path or "").strip("/"):
		return None
	slug = get_request_tenant_slug()
	return f"menu/{slug}" if slug else None
