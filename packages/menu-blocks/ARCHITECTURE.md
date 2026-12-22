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

Guest localization lives in `src/i18n.ts` (typed `ru`/`kk`/`en` label
dictionary, `t()`, locale resolution) and `src/localize.ts`
(`localizePublicMenuPayload`, which applies `payload.translations` by stable
item/course/restaurant id and keeps source text for missing or blank
translations). `MenuRenderer` accepts an optional `locale`; without it (the
editor canvas) source text and Russian labels are rendered. Malformed
translation payloads are dropped at parse time instead of hiding the menu.

The renderer supports the blocks used by the current pilot, plus featured,
standalone-item, navigator, heading, and text blocks. Unknown blocks render
their children when possible. Any active course absent from a snapshot is
appended from the live catalog, so stale layouts cannot hide current menu
items. Nodes with Craft's `hidden: true` are skipped by the renderer; a hidden
category or item block still counts as placed, so hiding it in the editor hides
it from guests instead of re-appending it. Snapshot `resolvedName` values and
version 2 node props are compatibility contracts shared by the editor and
renderer.

The editor reuses the renderer's building blocks (`MenuRenderProvider`,
`MenuBlockContent`, `MenuImplicitHeader`, `MenuAutoSections`) so the canvas
shows what guests see. The editor is a three-column workspace: catalog,
draggable elements, and layers on the left; a mobile/desktop device frame with
a floating toolbar (undo/redo, device switch, copy/paste block, lock) in the
centre; themes and the selected block's settings on the right. The two-column
item grid uses a container query on `.menu-content`, so the device frame and
the guest page lay out by available width rather than viewport width.
