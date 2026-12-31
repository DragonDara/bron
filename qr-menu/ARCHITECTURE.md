# QR Menu Frontend

The guest app is served by Frappe at `/menu/<slug>` and receives its sanitized
public-menu payload in the server-rendered HTML. It makes no API calls and
does not determine prices, restaurant scope, or publication state.

The guest UI renders published Craft.js layout blocks through the shared,
read-only `@ury/menu-blocks` package. Block references are resolved against
the current allowlisted Frappe catalog. Sections the layout does not place are
appended after it, and hidden category blocks keep theirs off the page. The
package does not import Frappe clients or editor code.

Fonts other than the bundled Inter are requested from Google Fonts for the
families the published theme and blocks use; if that fails, text falls back to
system fonts.

The build writes generated assets to `../ury/public/qr-menu/` and copies the
HTML entry to `../ury/www/qr-menu.html`. Never hand-edit those outputs.

## Languages

Guest labels and content support `ru`, `kk`, and `en` through the
`@ury/menu-blocks` i18n helpers. The initial locale is the guest's stored
choice (`localStorage` key `ury.qrMenu.locale`, allowlisted), then the browser
languages (`ru*` → ru, `kk*`/`kz*` → kk, `en*` or any other language → en),
then an optional `restaurant.default_locale`, then `ru`. All three locales are
always offered in the switcher because every UI label is translated; dish,
variant, and course text without a published translation falls back to its
source text. The app updates `<html lang>`; server-rendered meta/OG tags stay
in the restaurant's default language (`ru`).

Item titles open an accessible detail dialog with the item's public
description (when its block turns descriptions on), allergens, ingredients,
price, image, and variants. A header
button shows whether the restaurant is open in its own time zone and opens a
dialog with the address, phone, opening hours, services, and delivery fee. The
section navigation stays on top while scrolling and highlights the section in
view; featured dishes form an autoplaying carousel (off for reduced motion).
ALL CAPS catalog names are shown in normal case, and unpriced dishes ask the
guest to check with the waiter.

The page passes the `guest` prop to `MenuRenderer`, which adds the compact
header with search and language buttons and the "Updated … / Powered by Bron"
footer.
