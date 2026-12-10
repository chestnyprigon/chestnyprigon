# China catalog production release audit — 2026-12-10

## Release decision

The project owner approved publishing the current normalized source snapshot, with catalog refresh and revalidation after publication and photos served from Dongchedi CDN URLs without local copies. The isolated schema was applied to the hosted Chestny Prigon Supabase project and the prepared catalogue data was loaded. The site build passes. The initial snapshot’s real observations date from 26–27 November 2026 and this limitation is retained in the data and UI; publication does not imply that source records were refreshed.

## Source snapshot audit

Local read-only source: `/Users/koredigital/Developer/mobile.de/cars.china.publication.db`.

| Check | Result |
|---|---:|
| Candidate listings across the 14 agreed brands | 28,941 |
| Registration cohort in preparation metadata | 2023–2025 |
| Mileage ceiling in preparation metadata | 150,000 km |
| Negotiable full-price listings | 20,880 |
| Fixed full-price listings | 8,061 |
| Listings with a separate finance offer badge and a full cash price | 21,790 |
| Detailed Dongchedi inspection reports | 3,937 |
| Detailed third-party inspection reports | 1,509 |
| No detailed report | 23,495 |
| Trim profiles | 3,597 |
| Normalized trim-option rows | 599,082 |
| Translated source tags | 142,515 |
| Photo references | 484,245 |
| Listings with missing price or series label | 0 / 0 |
| Model labels containing Cyrillic characters in the localized candidate view | 0 |

The source snapshot's real observation range is `2026-11-26T10:15:38Z`–`2026-11-27T01:08:12Z`. Preparation metadata was written on 1 December; canonical Latin model-name normalization ran on 9 December. The preparation step does not refresh source observations.

All 484,245 photo references point to source domains `p3-dcd-sign.byteimg.com`, `p9-dcd-sign.byteimg.com`, `p3-dcd.byteimg.com`, or `p9-dcd.byteimg.com`. Photo URLs are public URL references, and image bytes are not stored locally or in Supabase Storage. The primary photo links had unexpired URL signatures during the release audit; some secondary links had already passed their `x-expires` timestamps. Refresh and revalidate these links after publication.

The local candidate set contains only active, non-presale, non-installment base-price rows; 21,790 records also carry a separate finance promotion, which is retained as an informational flag. Full-report availability is shown as information, not used as a publication blocker. Partial findings must continue to be displayed as source evidence, never as a claim that a vehicle is defect-free.

## Integration audit

- The current Chestny Prigon Supabase project is `chestny_prigon` (`ojnybjomttolhsfgkdqq`), active and healthy.
- Hosted migration `20261210001157` created the isolated `china_catalog_*` tables/views and private schema. Data transfer completed into the dedicated China tables.
- The China route is configured to use local SQLite during local development and isolated China Supabase views in production. It does not fall back to Korea or Europe.
- The local price API was exercised against one gasoline listing through both destinations. The Minsk route returned a preliminary USD total with NBRB rates dated 10 December 2026; the Moscow route returned a preliminary RUB total including TKS government payments and the client-provided USD 2,500 onward freight tariff. These sample outputs verify the local route wiring, not every vehicle-specific tax case.
- A stale framework-cached NBRB response dated 10 November was observed during the first API check. The China rate reader now bypasses that shared cache; a repeat returned the official 10 December 2026 date. The calculator does not present a stale 10 November rate as current.
- The revised public listing view returns canonical Latin model and title fields. Source-language names stay out of the public view; column-level grants keep raw Russian/source fields from direct anonymous table reads.
- Public views require `published`, active, non-presale, non-financing primary price and the agreed cohort/mileage. The 24-hour source-check gate was removed per the owner’s release decision; actual `source_checked_at` values remain unchanged.
- Production Supabase contains 28,941 published listings, 484,245 source CDN image references, 28,941 inspection summaries, 3,331 trim profiles, 557,310 trim-option rows, and 142,515 translated tags.
- Verification found all 28,941 rows in the public listing view, 14 makes, zero rows outside the year/mileage filters, zero presale/financing-primary rows, zero Cyrillic model/title labels, and at least one primary CDN image reference per listing.
- Production logs at 12:18 KST showed SQLSTATE `57014` statement timeouts in both the China facets RPC and exact-count listing request. Nearby Korea `/rest/v1/vehicles` timeouts show this was shared Supabase database contention, not a China page rendering problem.
- China listing results and details are now cached for 60 seconds and facets for 300 seconds to reduce duplicate reads. The listing and facets requests retry once after 120 ms when the Supabase error code is `57014` or its message identifies a statement timeout; successful requests are not delayed.
- Migration `20261210015400` adds a partial covering index for visible listings, ordered by `source_checked_at` and `sku_id`, with the default year/mileage/price predicates covered. The production count plan now uses an index-only scan (77.7 ms in the measured query, 0 heap fetches).
- After the cache change, production checks in Safari and Playwright returned 24 cards with no page error. A BYD / Destroyer 05 filter returned 122 results. Four consecutive loads of the same catalogue filter triggered only one listing and one facets request in Supabase logs, confirming the cache is serving repeat reads. This short verification does not rule out broader Supabase contention under peak project traffic.
- Filter verification on production: BYD `3,332` listings; BYD / Destroyer 05 `122`; BYD / full Dongchedi report `617` (all 24 cards on page 1 displayed the full-report status); BYD / fixed full cash price `896`.
- At a 390 × 844 mobile viewport, the catalogue has no horizontal overflow and presents a two-column grid (174 px per card). A Toyota Wildlander detail page loaded its CDN photos, 18 grouped option sections, and report disclosure without browser console errors.

## Environment and project issues

- A malformed duplicate `TELEGRAM_CATALOG_OWNER_ID` line in `.env.local` began with a literal `\\n`, which prevented the Supabase CLI from parsing the environment. The invalid duplicate was removed while preserving the valid entry; no secret values were displayed, and the valid entry was left untouched.
- Supabase CLI can now read the project config, but the local stack is not running. A separate temporary local stack attempt failed while Docker image pulls returned `read-only file system`; migration application could not be tested locally.
- The hosted project advisor reports two pre-existing critical `SECURITY DEFINER` views in the existing Europe/Mobile.de catalog and 12 exposed `SECURITY DEFINER` function warnings. These are outside the China migration and were not changed. They should be reviewed independently before a wider platform release.

## Release checks

- Supabase data counts, filters, public views and facets were checked after import.
- `npm run build` completed successfully, including `/catalog/china`, `/catalog/china/[id]`, and the China pricing route.
- The catalog remains an initial snapshot. Source status/price and CDN link refresh are planned after publication, per owner instruction.
- The source CDN is used directly. Main photo URL expiry checks passed at release; some secondary photo URLs can expire before refresh.
- The Supabase advisor still reports pre-existing Mobile.de `SECURITY DEFINER` views, exposed `SECURITY DEFINER` functions elsewhere in the project, and intermittent Data API 5xx errors. These findings predate and are outside the China-specific schema; they should be handled separately.
- During this load audit, the project-wide advisor reported 2.73% failed Data API requests in its recent sample. The corresponding 5xx logs included 16 `/rest/v1/vehicles` requests (existing Korea catalog traffic) and two China requests that timed out before the final query retry/index change. A separate post-change run showed four successful China catalogue renders; the project-wide advisor signal remains broader than China and should continue to be monitored.

## Changes made for this audit

- Moscow freight now uses the same provisional USD 2,500 tariff as Minsk, per the client instruction received 10 December.
- The new migration uses a current timestamp, exposes Latin model/title fields, and narrows anonymous column grants so raw source model/title fields are not exposed through direct table reads.
- The turnkey calculator remains preliminary. Minsk EV duty is held for classification review; Russia TKS must return a current government calculation. Neither limitation is hidden in the displayed total.
