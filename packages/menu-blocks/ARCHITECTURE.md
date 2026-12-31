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

The editor is a port of the Biztro menu editor (`biztroKZ`,
`src/components/menu-editor`). Biztro is the reference: changing a menu design
in Bron must be as easy and as complete as it is there.

Theme values are applied to the guest renderer through validated `--menu-*`
CSS variables. Block color and font props override the theme, so choosing a
theme in the editor clears those overrides. The editor can manage
restaurant-scoped themes, while published menus carry theme JSON snapshots so
later edits do not bypass the publish step.

Theme and block fonts are loaded on demand from Google Fonts (`src/fonts.ts`);
Inter is bundled by the apps. Page backgrounds are either a pattern from
`src/backgrounds.ts` (stored by its Biztro file name) or an uploaded image URL.

Guest localization lives in `src/i18n.ts` (typed `ru`/`kk`/`en` label
dictionary, `t()`, locale resolution) and `src/localize.ts`
(`localizePublicMenuPayload`, which applies `payload.translations` by stable
item/course/restaurant id and keeps source text for missing or blank
translations). `MenuRenderer` accepts an optional `locale`; without it (the
editor canvas) source text and Russian labels are rendered. Malformed
translation payloads are dropped at parse time instead of hiding the menu.

With the `guest` prop the renderer adds the public page chrome: fixed language
and search buttons that move onto a compact header (logo and name) once the
full header scrolls away (`GuestTopbar`), a typo-tolerant search over the
dishes on the menu (`search.ts`, `MenuSearch.tsx`), and a footer with the
publication date from `layout.updated_at`. Dialogs become bottom sheets on
phones.

The renderer supports the blocks used by the current pilot, plus featured,
standalone-item, navigator, heading, and text blocks. Unknown blocks render
their children when possible. A catalog section that no category block places
is appended after the layout, styled like the first placed category and listed
in navigation and search (AC-1.7); new items in a placed section appear
automatically. Nodes with Craft's `hidden: true` are skipped, and a hidden
category block keeps its section off the page instead of appending it.
Dish descriptions are off by default: a category or item block shows them on
cards, in details, and in search only with `showDescription: true`.
`menuItemCodes` returns the items a layout makes
visible.

Navigation has two levels. Section cards ("Kitchen", "Bar") switch what the page
shows, and the chips below list the categories of the open section. Sections come
from the ERPNext Item Group tree: the backend puts the top group above a
category's dishes in `course.section`, and nothing else is stored. Cards need at
least two sections and follow the category order of the layout; a layout without a
navigation block gets one under the header. Section blocks placed in the editor
replace the item groups. Blocks that belong to no section always show.
 Snapshot `resolvedName` values and version 2 node props are
compatibility contracts shared by the editor and renderer.

The editor reuses the renderer's building blocks (`MenuRenderProvider`,
`MenuBlockContent`, `MenuBackdrop`) so the canvas shows what guests see. The
editor is a three-column workspace: catalog, draggable elements, and layers on
the left (layers can be renamed, stored in `custom.label`); a mobile/desktop
device frame with a floating toolbar (undo/redo, device switch, copy/paste
style, lock) in the centre; themes and the selected block's settings on the
right. The selected block has its own toolbar (drag, move, duplicate,
copy/paste style, select parent, remove), and heading and text blocks are
edited directly on the canvas. Design presets (`editor/presets.ts`) combine a
global font theme with a global color theme. The two-column item grid uses a
container query on `.menu-content`, so the device frame and the guest page lay
out by available width rather than viewport width.

The management app translates the editor's English copy with its DOM
translator, so new editor strings need an entry in
`frontend/src/i18n/ru.json`.

Below the `lg` breakpoint the side panels open one at a time as bottom sheets,
and removing a block asks for confirmation. On wider screens the side panels
can be resized or folded away (remembered in `localStorage`). With
`tourStorageKey`, a first-run tour explains the editor; steps point at
`data-tour` attributes. With `autoSaveDelay`, the editor saves unsaved changes
after a quiet period. In the management app, Publish saves, publishes, and
makes the menu the one guests see; Revert restores the draft from the published
snapshot.
