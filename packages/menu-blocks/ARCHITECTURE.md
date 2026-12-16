# Shared menu blocks

`@ury/menu-blocks` exposes two entry points over the shared Craft.js snapshot
contract:

- `@ury/menu-blocks` is the read-only React renderer for a sanitized layout and
  live public catalog. It rehydrates block references at render time and does
  not own catalog data or make network requests.
- `@ury/menu-blocks/editor` contains Craft.js blocks and the visual editor.
  Management apps lazy-load this entry point; the guest app imports only the
  read-only renderer.

Neither entry point depends on Frappe, a router, or app-specific services.
Draft saving, authorization, theme persistence, and publishing belong to the
Bron management app and backend APIs.

Theme values are applied to the guest renderer through validated `--menu-*`
CSS variables. The editor can manage restaurant-scoped themes, while published
menus carry theme JSON snapshots so later edits do not bypass the publish step.

The renderer supports the blocks used by the current pilot, plus featured,
standalone-item, navigator, heading, and text blocks. Unknown blocks render
their children when possible. Any active course absent from a snapshot is
appended from the live catalog, so stale layouts cannot hide current menu
items. Snapshot `resolvedName` values and version 2 node props are compatibility
contracts shared by the editor and renderer.
