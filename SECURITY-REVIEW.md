# Security review: public menu (branch `biztro-migration`)

Scope: changes against `origin/v3-stg` in the public menu backend, importers, guest page, `qr-menu`, `@ury/menu-blocks` and the editor.

## Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | MEDIUM | `ury/ury/public_menu/importers/biztro_bundle.py` | 432-435, 499-504, 509-530 | SSRF through absolute `storageKey` URLs | 8/10 |
| 2 | MEDIUM | `ury/ury/api/public_menu_translations.py` | 109-116 | CSV formula injection in translation export | 8/10 |

### 1. SSRF in the Biztro bundle importer

`storageKey` from the imported JSON may be an absolute URL. It is accepted without binding to a trusted host, only the HTTPS scheme is checked, and `requests.get` follows redirects. When an operator runs a real import of an untrusted bundle with image download enabled, the URL or an HTTPS redirect can reach an internal network address. The response is stored as a public `File` and can then be read from `/files/...`.

Recommended fix: reject absolute URLs in `storageKey`, download only from a fixed trusted origin, and disable redirects or validate every hop and destination address (block private and link-local IPs).

### 2. CSV formula injection in the translation export

Names, descriptions and translations are written to CSV unescaped. A value starting with `=`, `+`, `-`, `@`, tab or carriage return can be interpreted as a formula when the export is opened in a spreadsheet.

Recommended fix: escape formula prefixes in every text cell before `csv.DictWriter`, and add tests for source and translated fields (the same approach already used in `csv_items.py`).

## Reviewed and found safe

- Management APIs do not use `allow_guest`; reads and writes check Frappe permissions and restaurant/document scope. Shared items and sections check access for every restaurant that uses them.
- The guest payload is served only for an enabled, active and published menu whose restaurant matches. Draft `serial_data` and arbitrary document fields are not included.
- Inline-script JSON escapes `<`, `>` and `&`; OG metadata is HTML-escaped. User text is rendered through React; URLs and CSS values are validated.
- CSV import is limited by size and row count; `media_dir` is checked with `realpath` and `commonpath`.
- No raw SQL in the reviewed public menu APIs and modules.
- `X-Public-Menu-Host` is parsed against a fixed domain pattern and the cache key depends on site and restaurant, not on the header. A spoofed header can only select another public slug. The proxy must strip this header on the main host; that configuration lives outside this repository (Traefik labels on `pos.bron.cafe`).

## Status

Both findings are fixed: the importer only fetches from `media_base_url` and does not follow redirects, and translation exports escape formula prefixes (the import restores them).
