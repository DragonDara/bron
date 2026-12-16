# Shared menu blocks

`@ury/menu-blocks` is a read-only React renderer for the sanitized, published
Craft.js layout snapshot and the live public catalog supplied by Frappe. It
rehydrates block references at render time; it does not own catalog data, make
network requests, or depend on the Craft.js editor.

The renderer supports the blocks used by the current pilot, plus featured,
standalone-item, navigator, heading, and text blocks. Unknown blocks render
their children when possible. Any active course absent from a snapshot is
appended from the live catalog, so stale layouts cannot hide current menu
items.
