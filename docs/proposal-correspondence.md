# Private proposal correspondence

The editorial team can send feedback or next steps from an edition’s card in **Admin → Workflow**.
Authors can read and reply in their own edition workflow. A message creates an in-app notification
with a link back to the conversation. The notification and audit log do not include the message
body. Messages do not send email or alter the proposal’s decision or stage.

The correspondence is available only to admins, editorial board members and the edition’s
authors. It is not shown to outside reviewers, the public, or anyone in a sandbox.

Fresh local provisioning creates the private collection. For an existing installation, preview
and apply the additive migration before deploying `proposal-messages.pb.js` and
`proposal-messages-service.cjs`:

```sh
bun scripts/migrate-editorial-messages.ts
bun --env-file=.env scripts/migrate-editorial-messages.ts --apply
```

Production schema changes and hook deployment are separate actions requiring explicit
authorisation. The production variant is `--apply --production`; it uses production-only
credentials and verifies a fresh backup before creating the collection. PocketBase must have a
valid **Application URL** to create notification links.

## Author contact emails

The proposal form collects a contact email for each author before submission. Emails are
optional while saving a draft and are stored separately from published credits. Only the
proposal’s authors and the editorial team can read them. They are not added to the mailing list
and do not trigger email or grant account access.

The proposal form prefills the signed-in author’s empty email field if ORCID returns a verified
public primary email (or a sole verified public address). The form never looks up co-authors or
changes an account’s email. If ORCID does not return a usable address, enter a contact email
manually.

For existing databases, preview `bun scripts/migrate-proposal-author-contacts.ts`, then apply with
`--apply` against local PocketBase. The production variant `--apply --production` also verifies
a fresh backup and requires separate approval. Install the hidden field and deploy the updated
`orcid.pb.js`, `orcid-service.cjs` and `proposal-service.cjs` hooks before releasing the frontend.
Existing records are not backfilled. Drafts will need author emails when they are submitted.
