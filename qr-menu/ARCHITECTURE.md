# QR Menu Frontend

The guest app is served by Frappe at `/menu/<slug>` and receives its sanitized
public-menu payload in the server-rendered HTML. It makes no API calls and
does not determine prices, restaurant scope, or publication state.

The guest UI renders published Craft.js layout blocks through the shared,
read-only `@ury/menu-blocks` package. Block references are resolved against
the current allowlisted Frappe catalog, and active courses missing from an old
snapshot are appended from that catalog. The package does not import Frappe
clients or editor code.

The build writes generated assets to `../ury/public/qr-menu/` and copies the
HTML entry to `../ury/www/qr-menu.html`. Never hand-edit those outputs.
