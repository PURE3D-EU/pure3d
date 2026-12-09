# Feedback email delivery

Visitors and members submit through `POST /api/pure3d/feedback`, not through the admin-only
collection API. The endpoint saves the note and any screenshots together and applies submission
limits. Screenshot downloads require an admin file token. Deploy `feedback-submission.pb.js`,
`feedback-email.pb.js` and `feedback-email-service.cjs` before releasing the matching frontend.
No collection rule change is needed.

Existing databases need the five new feedback categories added before releasing the updated forms:
`bun --env-file=.env scripts/migrate-feedback-categories.ts --apply`. With separate production
authorisation, add `--production` to target the approved production instance. The migration
verifies a fresh production backup and adds choices without rewriting existing feedback.

Feedback email requires `PURE3D_FEEDBACK_EMAIL_ENABLED=true` and enabled PocketBase SMTP. After a
new submission is committed, PocketBase attempts to send the alert immediately, without a timer or
scheduled worker. Configured admins are BCC recipients; the sender gets no extra copy.

When a new submission includes a valid email address, a separate immediate thank-you email is
attempted. Its subject and body are fixed: no submitted names, notes, URLs, screenshots or admin
recipient addresses are included. Admin alerts and acknowledgements have independent attempts;
failure or missing recipients for either does not suppress the other. The manual **Reply by email**
action remains available to admins.

Acknowledgements are limited to one attempt per trimmed, case-insensitive email address per hour,
including failed attempts. The claim is persisted atomically before SMTP, so changing clients or
restarting PocketBase does not reset that address cooldown. This supplements the submission
endpoint's existing per-client and global limits; it does not verify address ownership or merge
provider-specific aliases. Acknowledgements are considered on submission (including the first
submission of a legacy draft), never on ordinary edits, reopening feedback, migration or replay.
Delivery disabled at submission means no later acknowledgement.

PocketBase records the attempt before sending and records the sent timestamp after SMTP accepts
the message. Failures are logged without undoing the feedback submission. There is no automatic
retry or replay of older feedback. SMTP acceptance does not confirm delivery to an inbox.

Fresh local setup includes the queue fields and index through `scripts/create-pocketbase-collections.ts`.
For an existing database, review the dry run and then explicitly target the intended PocketBase:

```sh
bun scripts/add-feedback-email-queue-fields.ts
POCKETBASE_URL=https://explicit.example \
PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... \
bun scripts/add-feedback-email-queue-fields.ts --apply
```

The apply command has no default origin and refuses to run without all three explicit environment
variables.

## Submission dates and acknowledgement schema

Fresh provisioning also includes feedback `created`/`updated` autodates and
`acknowledgementAttemptedAt`/`acknowledgementSentAt`. Existing databases need the scoped additive
migration before deploying the acknowledgement hooks:

```sh
bun scripts/migrate-feedback-submissions.ts
bun --env-file=.env scripts/migrate-feedback-submissions.ts --apply
```

The first command only describes the fields; it does not connect to a database. Apply targets
local PocketBase with local admin credentials by default. A separately authorised production
migration uses `--apply --production`, `PROD_POCKETBASE_URL` and the production-only admin
credentials. It refuses any other production origin, verifies a fresh PocketBase backup before
changing schema, checks for concurrent schema changes and reads the resulting schema back.
It preserves existing field IDs, unrelated fields, indexes and permissions, refuses incompatible
field types, and does not save feedback records or send mail. Deploying hooks and changing
production schema both require separate explicit authorisation.

Adding autodate fields leaves existing record values empty; it does not reconstruct historical
dates. The admin list displays a valid `created` timestamp, otherwise the known `emailQueuedAt`
timestamp when present, otherwise **Date unavailable**. Dates use semantic `<time>` elements and
`en-GB` formatting in UTC. New feedback receives an automatic creation date; later edits update
`updated` without manufacturing an original creation date for historical records.

## Going live checklist

All three parts of issue #133 (admin alert, sender thank-you, submission date in the admin list)
are in the code. Production only sends them once every item below is true:

1. Frontend released past v2.10.1, so the admin list shows the **Date** column.
2. `add-feedback-email-queue-fields` and `migrate-feedback-submissions` applied to production
   (fields `emailQueuedAt`… and `created`, `acknowledgementAttemptedAt`, `acknowledgementSentAt`).
3. `feedback-submission.pb.js`, `feedback-email.pb.js` and `feedback-email-service.cjs` deployed.
4. `PURE3D_FEEDBACK_EMAIL_ENABLED=true` in the PocketBase container environment.
5. PocketBase SMTP enabled, with a sender address, and outbound SMTP allowed by the host.
6. At least one address in the `feedbackRecipients` collection.

`pocketbase/tests/feedback-delivery.integration.test.ts` proves the whole path against a local SMTP
sink: `PB_TEST_BINARY=/path/to/pocketbase bun test pocketbase/tests/feedback-delivery.integration.test.ts`.
