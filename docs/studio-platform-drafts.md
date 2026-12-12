# Private Studio revisions

These are account-specific native Studio documents, not Voyager saves, sandbox transfers,
publication requests or replacements for edition files. Each account has one append-only history
per edition. A published source opens as a private **copy**; there is no publish or write-back route.

## Client contract

Use the current `users` authorisation header and `cache: 'no-store'`. The base path is
`/api/pure3d/editions/{editionId}/studio-drafts`. All paths below are relative to that base.

```ts
type Capability = {
	protocol: 'studio-drafts-v1';
	editionId: string;
	accountId: string;
	identity: string;
	publishedCopy: boolean;
	maxArchiveBytes: 2000000;
};
type Revision = {
	revision: number;
	created: string; // PocketBase UTC datetime
	bytes: number;
	title: string;
	publishedCopy: boolean; // at the time of this save
};
type History = { head: number; revisions: Revision[]; nextBefore: number | null };
type SavedDraft = Revision & { raw: string };
type Append = { expectedRevision: number; raw: string };
```

- `GET /capability` → `Capability`. Match both IDs against the current session. Use `identity`
  for `EditionDraftScope.identity` and edition asset hashing. It is not a bearer credential.
- `GET` → `History`, newest 25 first. Continue with `?before=<nextBefore>` (exclusive). `head`
  is the latest revision across **all** pages, or `0` for an empty history.
- `GET /{revision}` → `SavedDraft`. Reopen with `parseStudioArchive(raw, scope)` and the
  authorised edition registry. Never render stored markup directly.
- `POST` with JSON `Append` → `201 Revision`. Send `prepareStudioArchive(archive, scope).raw`
  exactly, not a decoded object. First save expects `0`. To restore a prior revision, explicitly
  append its content against the last known head. Do not silently advance the expected version.
- `400` malformed or unsupported document, `401/403` sign-in or permission failure, `404`
  unavailable route, edition or revision, `409` stale head, `413` too large, `503` inactive
  storage. On conflict keep the working copy and offer history/reload or export, never retry
  against a new head automatically. A missing capability is not permission to update an edition.

Authorisation is checked on every operation. The caller must be an administrator, the parent
collection's owner or editor, or the edition's author or collaborator. Board membership, review
assignments, collection viewer rights and public access alone do not qualify. Private sandboxes
must also be unpublished drafts owned by the caller. Other editions must be viewable and either
published (`published` with `isPublished`) or unpublished in `concept_accepted`, `alpha_revisions`,
`alpha_accepted`, `alpha_rejected`, `final_revisions` or `final_accepted`. Losing access also
prevents reading old revisions. Even an administrator sees only their own history through this API.

## What a revision contains

- The compact UTF-8 native `pure3d-scene-sequence` wire string: v1 or v2 with shared rows and
  article bodies. Limit: 2,000,000 bytes encoded and per sequence, 24,000,000 bytes summed
  across expanded sequences, 201 reading lists, 32 models, 250 stops, 500 cues of each type
  and 100 each of articles, annotations and media per sequence. The 4,001,024-byte request
  limit allows for quoting the wire string in the JSON envelope.
- `edition` is SHA-256 of `JSON.stringify([base, editionId])`, with `base` the configured
  `PUBLIC_POCKETBASE_URL` without trailing slashes (otherwise PocketBase's application URL).
  Keep this stable across deployments. The workspace ID is not a permission check; the authenticated
  user and live edition determine the database scope. The archive cannot select an owner.
- `sourceMedia` must be empty. No public import URL, local model, signed file URL, embedded
  binary or credential belongs here. Local media descriptors need the original file relinked.
  Public HTTPS story links are not storage links. The hook checks the wire envelope, bounded
  shared references, core scene and library structure, and rejects unsafe transport content.
  The client must still apply the full Studio parser and sanitiser.
- Uploaded model and media hashes are checked against the current edition's filenames. For a
  legacy publication with valid publication coordinates, no uploaded scene and a public asset
  root, the database does not contain the remote file inventory. Its opaque edition-prefixed
  hashes cannot select a foreign record or URL. Only the client's newly authorised, edition-rooted
  registry can verify and resolve them. No remote content is fetched by this hook. A removed or
  changed source can prevent reopening an otherwise intact revision; this is not an asset backup.

`studioDraftRevisions` is locked to custom routes. Its unique `(edition, account, revision)`
index and transactional head check cover simultaneous first saves and later edits. No API accepts
changes to an existing revision. Deleting a parent edition or user removes its dependent revisions
through PocketBase's cascading relations; changing publication state or access does not. Include
this private history in backup and storage planning. There is no automatic version pruning.

## Activation and rollback

The frontend release does **not** install either the collection or the hooks. The repository's
Compose service mounts `pb_hooks`, not `pb_migrations`; the ordinary schema bootstrap does not
create this collection. With hooks only, access to the feature fails closed with `503`.

1. Obtain separate authorisation for the target schema migration and hook installation. Follow
   the production safeguards in `AGENTS.md` for any live service. Confirm the PocketBase version,
   real data directory, configured backend URL, existing `users` and `editions` collections,
   role hooks and actual mounts. Stop on any existing `studioDraftRevisions` or `p3dstudiodrafts`
   collision, unexplained hook drift or unrelated pending migrations.
2. Take and verify a fresh private database backup and back up the complete installed hooks
   directory. Use a maintenance window, stop writers and ensure a single process owns the database.
   Stage **only** `pocketbase/pb_migrations/1797033600_studio_draft_revisions.js` in a dedicated
   migration directory. With the target's matching binary and paths, the operator command is
   `pocketbase migrate up --dir="<data-directory>" --migrationsDir="<isolated-migration-directory>"`.
   Do not point a running service at a new automatic migration directory or import a full schema.
3. Read back the base collection and compare every field, relation target and unique index with
   the migration. In particular all five API rules must be **null**, not empty strings, and `raw`
   hidden. Stop if anything differs. Preserve the migration receipt and backup outside Git.
4. Stage `studio-drafts.pb.js`, `studio-drafts-service.cjs` and `studio-drafts-archive.cjs` in
   the installed hooks directory alongside the existing `orcid-service.cjs` and `sandbox-service.cjs`
   and their dependencies. Compare checksums, preserve permissions and replace atomically, installing
   the route file last. Restart only the identified service. Read back checksums and health, then
   the capability and history for an authorised account. No sample save or publication is required.
5. On failure restore the previous hooks and restart. Leave the locked collection and its history
   intact. Only a separately authorised database rollback may remove the empty collection; the down
   migration refuses non-empty storage. Never restore an old whole database over newer work.
