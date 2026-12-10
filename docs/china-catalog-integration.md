# China catalogue integration

## Production state

- `/catalog/china` and `/catalog/china/[id]` use the shared Korea/Europe navigation and catalogue UI, adapted to the China data model.
- Production reads only the isolated `china_catalog_*` Supabase views. Development reads the local publication SQLite snapshot by default; `CHINA_CATALOG_BACKEND=supabase` exercises the hosted adapter locally.
- The initial production publication contains 28,941 active, cash-price listings across the 14 agreed makes. Selection is restricted to registration years 2023–2025 and mileage at or below 150,000 km. Presale and financing-primary-price rows are excluded. Optional finance promotions alongside a cash price remain an informational flag.
- Canonical Latin model and title fields are used in public views. Raw/source-language model and title columns are withheld from anonymous direct table access.
- Inspection status is informational. The detailed Dongchedi report is separately filterable; third-party and partial reports, and absence of a full report, do not block publication or imply a damage-free vehicle.
- Source photo links are stored as URL references in `china_catalog_images` and loaded from the Dongchedi CDN. Photo files are not copied to local disk or Supabase Storage.
- The pricing calculator supports Minsk and Moscow. Moscow onward transport uses the provisional USD 2,500 Horgos tariff supplied by the customer; Russia statutory charges use the TKS route. Minsk uses the customer tariffs and NBRB rates.

## Initial snapshot and freshness

The published rows use the existing normalized source snapshot, whose actual listing observations are from 26–27 November 2026. The `source_checked_at` value is retained as observed and is not rewritten to simulate freshness. The catalogue is published as a launch snapshot by customer decision; source revalidation and catalog refresh are a post-publication operation.

CDN URLs are used directly. Time-limited URL signatures may expire, so image delivery must be monitored during the planned post-publication refresh. The main photo links were unexpired at the publication audit; a small number of non-primary photo links had already passed their URL expiry timestamp.

## Supabase boundary

Migration `supabase/migrations/20261210001157_china_catalog_foundation.sql` creates isolated `china_catalog_*` public catalogue tables/views and a non-exposed `china_private` schema. Public listing, photo, option and tag views only expose rows marked published, active, within the agreed cohort and mileage range, and with a valid cash price. Private raw payload tables are not granted to `anon` or `authenticated`.

The resumable/idempotent importer is `scripts/china-import-publication.ts`. It reads the normalized SQLite publication database in read-only mode, maps model names through the canonical Latin name dictionary, and upserts listing, CDN image URL, inspection, trim profile, trim option and tag rows into the isolated China tables.

## Local development

```dotenv
CHINA_CATALOG_BACKEND=local
CHINA_CATALOG_DB_PATH=/absolute/path/to/cars.china.publication.db
```

The local adapter opens SQLite in read-only mode. Production always selects Supabase and never falls back to Korea, Europe or the local SQLite file.
