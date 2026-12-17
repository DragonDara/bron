"""Tenant sub-domain routing for the public QR menu.

Traefik rewrites `Host` to the Frappe site (`pos.bron.cafe`) and keeps the
original host in `X-Forwarded-Host`. For `https://{slug}.qrmenu.bron.cafe/`
the slug is read from that header. Traefik overwrites the header sent by
clients, so it is only trusted behind the edge proxy.
"""

import re

from ury.ury.public_menu.slug import (
	PUBLIC_MENU_ROOT_DOMAIN,
	normalize_slug,
	validate_public_slug,
)

FORWARDED_HOST_HEADER = "X-Forwarded-Host"
_TENANT_HOST_RE = re.compile(rf"^([a-z0-9-]+)\.{re.escape(PUBLIC_MENU_ROOT_DOMAIN)}$")


def slug_from_host(host):
	"""Slug of a `{slug}.qrmenu.bron.cafe` host, or None for any other host."""
	host = (host or "").split(",")[0].strip().lower().split(":")[0].rstrip(".")
	match = _TENANT_HOST_RE.match(host)
	if not match:
		return None
	slug = normalize_slug(match.group(1))
	return None if validate_public_slug(slug) else slug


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
