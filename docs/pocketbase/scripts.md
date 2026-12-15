# PocketBase script inventory

## Supported setup and import

`make install` and the Compose `pocketbase-setup` service run:

1. `scripts/create-pocketbase-collections.ts` — canonical additive schema setup,
   with stored field identity preservation and explicit-migration guards.
2. `scripts/migrate-documentation.ts` — current CMS schema/content setup.
3. `scripts/import-data.ts` — legacy JSON import with current collections, credits
   and deferred author onboarding. Local Compose also seeds synthetic demo users.

`scripts/read-bson.ts` converts retained MongoDB backups for that importer. It is
still referenced by the README and setup guides. Keep original backups, inspect
the target configuration and never run imports as a verification step.

The `migrate-*` scripts, ORCID configuration/reconciliation tools, WordPress import,
schema import/export, asset conversion and read-only inspection utilities remain
separate explicit maintenance commands. They are not interchangeable with fresh
setup. Review their prerequisites and target environment before running them.

For an existing local CMS, run `bun --env-file=.env scripts/migrate-post-cover.ts --apply`
to enable the per-post cover checkbox. With separate production authorisation, add
`--production` to target the approved production instance; the script verifies a fresh
backup before changing the schema. Existing posts stay opted out, and their cover images
remain in the resources library.

## Publishing guide pages

Fresh Compose setup seeds the `documentation` landing page and its unpublished
`authoring-drafts` child. For an **existing CMS**, use only this data migration:

```sh
bun --env-file=.env scripts/migrate-guide-pages.ts          # local dry run
bun --env-file=.env scripts/migrate-guide-pages.ts --apply  # local writes
```

Local mode targets `127.0.0.1:60021` with `POCKETBASE_ADMIN_EMAIL` and
`POCKETBASE_ADMIN_PASSWORD`. `make dev-prod` uses live data, not this database.
The migration requires the standard CMS privacy rules, unique guide slugs and the
existing content version hook. It upgrades only byte-identical historical landing
seeds, retaining the root ID, metadata, publication and children. A custom body is
left intact: review and reconcile it in Admin before rollout. A matching draft is
never refreshed from the seed. Resolve ID, publication or hierarchy conflicts in
Admin; do not delete, reset or re-import the library. After interruption, dry-run
again to see which operation remains.

**Production requires separate authorisation**, including for access. With approval,
append `--production` to the dry run above. This uses only `PROD_POCKETBASE_URL`
(approved OVH origin) and `POCKETBASE_PRODUCTION_ADMIN_EMAIL` / `_PASSWORD`.
Review the root and any conflicts, confirm the version hook is installed and pause
editorial changes. Release the published-only frontend before inserting the draft:
the old admin-facing public routes could include drafts. Until migration the new
frontend displays the existing published body or a chapter index. With explicit
write approval run with `--production --apply`; it verifies a fresh backup before
writes and checks each saved record. No new schema or hooks are needed. Confirm
the landing and unpublished child in Admin → Content → Pages before resuming edits.

The root title names the guide; the opening H3 in its first info callout labels
the tab. Use a paragraph, H2 and paragraph for the banner, then Action links
(primary for visitors, secondary when signed in) and a second block for shared
links. The first two-column block holds a paragraph and H2 beside a bullet list.
Edit and reorder chapters in Pages. Leave Authoring unpublished until editorial
approval; publishing it exposes `/documentation/authoring-drafts` automatically.

## Removed superseded entry points

The repository, Compose files, package scripts and setup documentation were checked
for callers before retiring these implementations:

| Removed entry point                                                                                        | Reason / replacement                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup-pocketbase-complete.ts`, its `.backup`, `setup-pocketbase-complete-v3.ts`, `setup-pocketbase-v2.ts` | Early schema/import experiments, including collection deletion/recreation. Use the canonical setup/import chain above.                                               |
| `setup-pocketbase-http.ts`, `setup-pocketbase-simple.ts`                                                   | Old bootstrap probes using retired schemas/APIs. Use `make install`; account recovery uses the admin UI or PocketBase CLI, not setup.                                |
| `import-to-pocketbase.ts`, `import-to-pocketbase-docker.ts`                                                | Old admin API and `projects`/membership model; superseded by `import-data.ts`.                                                                                       |
| `fix-pocketbase-schema.ts`, `update-projects-schema.ts`, `debug-pocketbase.ts`                             | Target retired `projects` schema; canonical schema setup and the current admin UI replace them.                                                                      |
| `cleanup-duplicates.ts`                                                                                    | Unreferenced title-based deletion cannot distinguish legitimate editions. No automatic replacement: record deletion requires an explicit, reviewed data-repair plan. |

Removal affects source entry points only. No database, credentials, imported data,
asset paths or live service configuration were changed. Historical implementations
remain available in Git history; do not restore and run them on a current database.

The later inventory also retired `verify-pocketbase-data.ts` and
`view-pocketbase-data.ts`: both queried the retired `projects` collection with
hard-coded credentials. Inspect the current local records through the admin UI.
