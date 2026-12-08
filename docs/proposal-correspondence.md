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
