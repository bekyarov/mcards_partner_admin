# Batch organization user invitations

Status: Proposed  
Date: 2026-07-15  
Applies to: Partner Admin and Distributor Admin portals

## Purpose

Allow an authorized organization administrator to invite many users without repeating the single-user flow, while preserving the same role, organization scope, distributor scope, security, and audit guarantees as an individual invitation.

The experience should optimize the common case—many people receiving the same access—without hiding exceptions, overwriting existing access accidentally, or turning a partially invalid file into an all-or-nothing failure.

This specification builds on:

- `docs/specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md`
- `docs/specs/backend-architecture-2026-07-15_11-13-12_EEST.md`

## Product principles

1. **Role and scope are separate.** A role defines what a member can do. An access scope defines where those permissions apply.
2. **One identity, multiple memberships.** Inviting an existing user creates or proposes a membership; it does not create a duplicate identity.
3. **Safe defaults, visible exceptions.** Shared defaults make batches fast, while every row can be inspected before sending.
4. **Preview before mutation.** Parsing and server-side preflight happen before invitations are created or emails are queued.
5. **Valid rows can proceed.** One bad row should not discard an otherwise valid batch.
6. **No silent access changes.** Existing memberships are skipped by default. Updating them is a separate, explicitly confirmed operation.
7. **Results are durable.** The final result must be reviewable and downloadable after the dialog closes.
8. **Invitation delivery is asynchronous.** Database changes commit before email delivery, using an outbox and idempotency keys.

## Supported administrators

### Partner administrators

An authorized partner member may invite users into the selected partner and assign:

- A partner role they are allowed to grant.
- Partner-only access, all currently governed distributors, or selected distributors.

`partner_owner` is always scoped to all currently governed distributors and cannot be restricted. Granting owner access should require owner-level permission and stronger confirmation.

### Distributor administrators

An authorized distributor member may invite users directly into the selected distributor and assign a distributor role they are allowed to grant.

There is no distributor selector because the selected organization is already the complete scope. This direct membership remains attached to the distributor if its governing partner changes.

## Entry points

The existing **Invite user** action becomes a split or menu action:

```text
Invite user
├── Invite one user
└── Invite multiple users
```

The page may also expose a secondary **Import CSV** action for discoverability, but it must open the same batch flow.

Avoid placing the entire workflow in a narrow dialog. Use a large modal or focused overlay on desktop and a full-screen flow on mobile. The review step needs enough horizontal space for recipient, role, access scope, and status.

## End-to-end experience

The workflow has five steps:

```text
Add people → Set defaults → Review → Confirm → Results
```

Users may move backward without losing parsed recipients or row overrides. Closing a populated flow should ask whether to discard the draft. A future enhancement may persist an unfinished draft locally or server-side.

## Step 1: Add people

Present two input methods as tabs:

```text
[ Paste emails ] [ Upload CSV ]
```

### Paste emails

Provide a large text area accepting addresses separated by:

- New lines
- Commas
- Semicolons
- Spaces when unambiguous

As the administrator types or pastes, normalize and parse locally:

- Trim whitespace.
- Lowercase the domain and use a canonical normalized email for duplicate matching.
- Remove exact duplicates while retaining the first occurrence.
- Never make destructive provider-specific transformations such as removing dots from Gmail local parts.

Show immediate feedback:

```text
48 unique addresses
2 duplicates removed
1 address needs attention
```

Invalid tokens should remain visible and be highlighted rather than silently discarded.

### Upload CSV

Support UTF-8 `.csv` files with a clearly downloadable template.

Initial maximums:

- 200 recipient rows per batch.
- 2 MB file size.
- One header row.

Required column:

```csv
email
```

Optional columns:

```csv
email,role,distributor_scope,distributor_slugs,message
```

Rules:

- Missing optional values inherit the shared defaults configured in step 2.
- `distributor_scope` accepts `all_governed`, `selected_distributors`, or `none`.
- `distributor_slugs` is a semicolon-delimited list and is required when scope is `selected_distributors` unless shared selected distributors are inherited.
- Unknown columns are ignored but reported in the parse summary.
- Unknown roles or distributor slugs produce row-level validation issues.
- Formula-leading values must be treated as plain text and escaped in exported result CSVs.

Example:

```csv
email,role,distributor_scope,distributor_slugs,message
aria@example.com,partner_operator,selected_distributors,harbor-coffee;northside-academy,
lena@example.com,partner_analyst,all_governed,,Welcome to the reporting team
noah@example.com,,, ,
```

### Moving forward

The administrator can continue when at least one syntactically valid, unique email exists. Invalid entries are carried into review and do not disappear.

## Step 2: Set shared defaults

Defaults apply to every recipient unless a CSV value or later row override replaces them.

### Partner invitation defaults

```text
Organization role
[ Partner operator                         ▾ ]

Distributor access
( ) All currently governed distributors
(•) Selected distributors
( ) Partner organization only

Selected distributors
[ Search distributors                     ]
[✓] Harbor Coffee
[✓] Northside Academy
[ ] City Sports Club

Invitation expires
[ 7 days                                  ▾ ]

Personal message (optional)
[ This message is included in each invitation ]
```

Show an effective-access summary directly below the settings:

```text
Partner operator in mCards Partner Network
Inherited access to 2 selected distributors.
```

### Distributor invitation defaults

Show role, expiry, and message. Replace distributor-scope controls with a short explanation:

```text
Direct membership in Harbor Coffee
Access remains with this distributor through a partner transfer.
```

### Permission-aware role selection

Only show roles the current administrator can grant. The backend must enforce this independently.

Sensitive role behavior:

- `partner_owner` is not available to ordinary partner admins.
- When available, selecting it forces `all_governed` and disables scope choices.
- High-privilege roles are visually labeled and repeated in the final confirmation.
- An administrator may not grant a role or scope broader than their own effective authority unless an explicit policy permits it.

## Step 3: Review and customize

This is the core safety and correction step.

Before rendering it, send the normalized draft to a server-side preflight endpoint. The server resolves identities, memberships, pending invitations, roles, distributor relationships, and inviter permissions without creating invitations.

### Summary bar

```text
50 recipients
43 ready · 3 pending invitations · 2 existing members · 2 errors
```

Provide filters:

- All
- Ready
- Needs decision
- Errors
- Existing access

Provide search by email, resolved user name, role, or distributor.

### Review table

Desktop columns:

| Recipient | Role | Distributor access | Status | Actions |
|---|---|---|---|---|
| Aria Santos / aria@example.com | Partner operator | 2 selected | Ready | Edit, remove |
| lena@example.com | Partner analyst | All governed | Pending invitation | Resolve |
| Noah Williams / noah@example.com | Partner operator | Partner only | Existing member | View access |

Mobile should use expandable recipient cards rather than compressing the table.

### Row status model

Each preflight row has one status:

- `ready_new_user`: no identity or organization membership exists.
- `ready_existing_user`: identity exists but organization membership does not.
- `pending_invitation`: an active invitation already exists for this organization.
- `existing_member`: an active membership already exists.
- `invalid`: malformed or incomplete data.
- `unauthorized`: inviter cannot grant the requested role or scope.
- `relationship_invalid`: selected distributor is not currently governed by the partner.
- `duplicate_in_batch`: repeated normalized email.

User-facing labels should be short—Ready, Existing member, Needs decision, Error—while details explain the exact reason.

### Row customization

Each row may:

- Edit role.
- Edit distributor scope.
- Edit expiration and personal message if supported.
- Restore shared defaults.
- Remove the row from this batch.

Rows with overrides should display an `Overridden` badge. A bulk action may apply the current defaults to selected rows, but it must show how many overrides will be replaced.

### Duplicate and existing-access decisions

Default policies:

```text
Existing active membership → Skip
Existing pending invitation → Keep existing invitation
Revoked or expired invitation → Create a new invitation
```

For a pending invitation, allow:

- Keep and skip.
- Resend the existing invitation without changing access.
- Revoke and replace with the proposed access.

For an existing active member, default to skip. Offer **Review existing access**, not an inline automatic update. If bulk membership updates are needed later, implement them as a distinct operation with separate confirmation and auditing.

### Partial readiness

Allow the administrator to continue with valid rows when other rows are invalid. Clearly state that unresolved rows will be excluded. Provide **Download issues CSV** for larger batches.

## Step 4: Confirm

Show a concise, immutable summary of the operation about to happen:

```text
Send 43 invitations?

Organization           mCards Partner Network
New invitations        40
Existing invites resent 3
Skipped                 4
Excluded with errors    3

Roles
Partner operator       35
Partner analyst         8

Distributor scope
All governed           10
Selected               31
Partner only            2
```

If the batch contains privileged roles, show a warning naming the recipients and require explicit acknowledgment. For owner invitations, require re-authentication or an equivalent step-up mechanism when available.

The primary action should state the exact count: **Send 43 invitations**.

Submission must be protected against double-clicks and network retries with a client-generated idempotency key. Once accepted, show progress rather than allowing a second submission.

## Step 5: Results

Do not treat email delivery as synchronous. The first result means the invitations were created and delivery jobs were queued.

```text
Batch invitations created

Queued for delivery     43
Skipped                  4
Failed                   3

[ View invitations ] [ Download results CSV ]
```

The results page or panel should remain accessible from the User Management page under a small **Recent batches** section.

For each row retain:

- Recipient email.
- Resolved user ID when present.
- Requested and effective role/scope.
- Result status.
- Invitation ID when created.
- Failure or skip reason.
- Delivery status when available.

Allow retrying only rows that failed for a retryable reason. A retry creates a new idempotent attempt associated with the same batch; it must not duplicate successful invitations.

## User Management page changes

Add these affordances:

1. **Invite user** menu with single and batch choices.
2. **Recent batches** link or compact panel showing creator, date, counts, and status.
3. Invitation filtering by batch.
4. A batch badge or batch ID in invitation details.
5. Ability to download results again.

Pending invitations created in a batch otherwise behave exactly like individually created invitations: resend, revoke, expire, and accept using the same state machine.

## Accessibility and interaction requirements

- The entire workflow must be keyboard operable.
- Tabs, step navigation, radios, checkboxes, validation messages, and status changes need correct semantics and accessible names.
- When validation completes, announce summary counts using an `aria-live` region.
- Focus the first invalid row when requested.
- Do not encode status only by color; include icon and text.
- Preserve focus when editing and returning from a row drawer.
- Confirm before discarding a populated batch.
- On mobile, keep the primary continue action visible without covering content.
- CSV template and result downloads must use descriptive filenames and headers.

## Domain model

### Invitation batch

```text
invitation_batches
  id
  organization_id
  requested_by_user_id
  status                    // draft | preflighted | submitting | completed | partially_completed | failed
  idempotency_key
  source                    // paste | csv
  duplicate_policy
  total_rows
  created_count
  skipped_count
  failed_count
  metadata
  created_at
  submitted_at
  completed_at
```

An invitation remains the unit of membership acceptance:

```text
invitations
  id
  batch_id                  // nullable for single invitations
  organization_id
  normalized_email
  invited_user_id           // nullable until identity resolution
  role_template_id
  access_scope_type         // all_governed | selected_distributors | none; nullable for direct distributor memberships
  token_hash
  status                    // pending | accepted | revoked | expired
  expires_at
  invited_by_user_id
  created_at
  accepted_at
  revoked_at
```

Selected distributor scope must be snapshotted on the invitation:

```text
invitation_scope_distributors
  invitation_id
  distributor_organization_id
```

When accepted, create the organization membership, attach the role template, and copy the invitation scope into membership access-scope records in one transaction. Revalidate that selected distributors are still governed by the partner at acceptance time. If relationships changed, either reject acceptance with a clear recovery path or omit invalid distributors according to an explicit product policy; do not silently grant access outside current governance.

### Batch rows

For durable review, support rows as persisted records or persist the normalized request/result in structured JSON. Dedicated rows are preferable for observability and retry:

```text
invitation_batch_rows
  id
  batch_id
  row_number
  raw_email
  normalized_email
  resolved_user_id
  role_template_id
  access_scope_type
  status
  decision
  invitation_id
  error_code
  error_detail
  metadata
```

```text
invitation_batch_row_distributors
  batch_row_id
  distributor_organization_id
```

Never store plaintext invitation tokens in these records.

## Proposed API

### Preflight

```http
POST /api/v1/organizations/{organizationId}/invitation-batches/preflight
```

Request:

```json
{
  "source": "paste",
  "defaults": {
    "roleTemplateId": "partner_operator",
    "accessScope": "selected_distributors",
    "distributorIds": ["dist_harbor", "dist_northside"],
    "expiresInDays": 7,
    "message": "Welcome to the operations team"
  },
  "rows": [
    { "clientRowId": "row_1", "email": "aria@example.com" },
    { "clientRowId": "row_2", "email": "lena@example.com", "roleTemplateId": "partner_analyst" }
  ]
}
```

Response:

```json
{
  "preflightId": "preflight_123",
  "expiresAt": "2026-07-15T12:30:00Z",
  "summary": {
    "total": 2,
    "ready": 1,
    "needsDecision": 1,
    "invalid": 0
  },
  "rows": [
    {
      "clientRowId": "row_1",
      "normalizedEmail": "aria@example.com",
      "status": "ready_new_user",
      "effectiveRoleTemplateId": "partner_operator",
      "effectiveAccessScope": "selected_distributors",
      "effectiveDistributorIds": ["dist_harbor", "dist_northside"]
    },
    {
      "clientRowId": "row_2",
      "normalizedEmail": "lena@example.com",
      "status": "pending_invitation",
      "existingInvitationId": "inv_456",
      "allowedDecisions": ["skip", "resend", "replace"]
    }
  ]
}
```

Preflight must be short-lived because memberships, roles, and governance relationships can change.

### Submit

```http
POST /api/v1/organizations/{organizationId}/invitation-batches
Idempotency-Key: <client-generated UUID>
```

Request references the preflight and includes explicit row decisions and overrides:

```json
{
  "preflightId": "preflight_123",
  "rows": [
    { "clientRowId": "row_1", "decision": "invite" },
    { "clientRowId": "row_2", "decision": "resend" }
  ]
}
```

Response:

```json
{
  "batchId": "batch_789",
  "status": "completed",
  "summary": {
    "created": 1,
    "resent": 1,
    "skipped": 0,
    "failed": 0
  }
}
```

### Read results

```http
GET /api/v1/organizations/{organizationId}/invitation-batches/{batchId}
GET /api/v1/organizations/{organizationId}/invitation-batches/{batchId}/results.csv
```

### Retry failures

```http
POST /api/v1/organizations/{organizationId}/invitation-batches/{batchId}/retry
Idempotency-Key: <new UUID>
```

Only retryable failed rows are eligible.

## Server-side validation

Every preflight and submission must validate:

1. The requester has an active membership in the selected organization.
2. The requester has `partner.members.manage` or `distributor.members.manage` as appropriate.
3. The requested role is valid for the organization type and assignable by the requester.
4. The requester is allowed to grant the requested level of privilege.
5. The access-scope type is valid for the organization type.
6. Every selected distributor is currently governed by the partner.
7. The requester may assign every selected distributor.
8. The email is valid and normalized.
9. An active membership or pending invitation is handled using an explicit decision.
10. Batch and rate limits are satisfied.
11. The preflight belongs to the requester and organization and has not expired.

Revalidate all security-sensitive facts during submission. Preflight results are explanatory, not authorization.

## Transaction and delivery behavior

Submission should process each eligible row predictably while preserving batch-level idempotency.

Recommended behavior:

1. Lock or claim the idempotency key.
2. Revalidate requester, roles, scopes, and governance relationships.
3. Create the batch record.
4. For each eligible row, create or update the invitation according to its explicit decision.
5. Create invitation scope records.
6. Write an audit event per invitation plus one batch summary event.
7. Add notification jobs to the outbox with per-invitation idempotency keys.
8. Commit.
9. Deliver email asynchronously.

A database failure may fail the whole transaction. Expected row conflicts should be represented as row results rather than unhandled transaction errors. The implementation may use savepoints or precomputed conflict handling, but it must not leave ambiguous partial state.

## Concurrency and uniqueness

Enforce database-level protection for:

- At most one active membership per user and organization.
- At most one active invitation per normalized email and organization, subject to the chosen replacement policy.
- One completed submission result per batch idempotency key.
- No duplicate selected distributor within one invitation or batch row.

If another administrator creates a membership or invitation after preflight but before submission, return a row-level conflict and do not create a duplicate.

## Invitations for existing identities

If the email belongs to an existing user:

- Create an invitation linked to that identity where appropriate.
- Do not ask them to create another password or account.
- After acceptance, add the membership and route them to organization selection or the newly joined organization.

If the identity does not exist:

- The invitation claim flow creates or authenticates the identity.
- Acceptance then creates the membership in the same secure workflow.

The email address alone must not authorize acceptance. Use a hashed, expiring, single-use token and require authentication or controlled account creation.

## Audit events

Record at least:

- `invitation_batch.preflighted`
- `invitation_batch.submitted`
- `invitation.created`
- `invitation.resent`
- `invitation.replaced`
- `invitation.skipped`
- `invitation.failed`
- `invitation_batch.completed`

Audit metadata should include organization, actor, batch ID, counts, role template, access-scope type, selected distributor IDs, decision, and access path. Avoid storing plaintext invitation tokens or unnecessary personal-message content in audit records.

## Notifications

Email should clearly state:

- Inviting organization.
- Inviter name when appropriate.
- Assigned role in user-friendly language.
- Whether access is partner-only, all governed distributors, selected distributors, or direct distributor access.
- Expiration time.
- Secure claim link.
- What to do if the invitation was unexpected.

For a selected-distributor scope, list a small number of distributor names and summarize the remainder, for example: “Harbor Coffee, Northside Academy, and 6 more.”

## Privacy and abuse controls

- Rate-limit preflight and submission per actor, IP, and organization.
- Restrict batch invitation permissions more strongly than ordinary read access.
- Apply CSRF/origin protections to mutation endpoints.
- Do not reveal whether an email has a platform identity beyond what the authorized organization administrator needs to manage memberships.
- Sanitize CSV content and personal messages.
- Cap personal-message length.
- Monitor unusual batch volume and repeated failures.
- Allow platform administrators to suspend delivery without deleting invitation records.

## Analytics and operational metrics

Measure:

- Batch flow started, preflighted, submitted, abandoned, and completed.
- Input method: paste or CSV.
- Recipient count distribution.
- Parse-error and validation-error rate.
- Existing-member and pending-invitation conflict rate.
- Invitation delivery, open, acceptance, expiration, and revocation rate.
- Time from batch creation to acceptance.
- Retry rate and common failure codes.

Do not send raw email addresses to product analytics.

## Delivery phases

### Phase 1: Shared-access batch invitations

- Paste emails.
- Shared role and scope defaults.
- Server-side preflight.
- Review with invalid/existing rows.
- Skip existing memberships.
- Resend or skip pending invitations.
- Confirmation and durable results.
- Maximum 200 recipients.

### Phase 2: CSV and row overrides

- CSV template and upload.
- Role and scope columns.
- Row-level editing and restore-default behavior.
- Issue and result CSV downloads.
- Recent batches on User Management.

### Phase 3: Advanced operations

- Retry failed rows.
- Saved draft batches.
- Scheduled invitation delivery.
- Configurable expiry policy.
- Bulk membership updates as a separate workflow.
- Optional SCIM or directory synchronization for larger customers.

## Acceptance criteria for Phase 1

1. A partner administrator can paste up to 200 emails, select a grantable role and distributor scope, preview effective access, review server validation, and submit valid rows.
2. A distributor administrator can perform the same flow without partner distributor-scope controls.
3. Duplicate emails are normalized and reported.
4. Existing memberships are skipped by default and never modified silently.
5. Pending invitations require an explicit keep, resend, or replace decision.
6. Partner owners are forced to all-currently-governed scope and can only be invited by an authorized actor.
7. Selected distributors are validated against the partner’s current governance relationship during preflight, submission, and acceptance.
8. Submission is idempotent and does not create duplicate active invitations.
9. Emails are queued through the outbox after database commit.
10. Every row has a durable result and relevant audit events.
11. Valid rows can succeed while excluded rows remain visible with actionable reasons.
12. The complete flow is keyboard accessible and usable on mobile.

## Decisions to confirm before backend implementation

1. Whether ordinary partner admins may invite other partner admins or only operators and analysts.
2. Whether invitation replacement revokes the old token immediately or requires a second confirmation.
3. Whether selected distributor scope that becomes invalid before acceptance should block the entire invitation or accept only still-valid distributors with explicit user acknowledgment.
4. Whether custom expiry is allowed or fixed by organization policy.
5. Whether personal messages may vary per row in Phase 1 or only through CSV/Phase 2.
6. Whether recent batch results have a retention period separate from audit-event retention.
7. Whether the first release needs CSV, or whether paste plus review provides sufficient operational value.

Recommended defaults are: partner admins may grant up to `partner_admin` but not `partner_owner`; replacement revokes the old token atomically; invalid selected scope blocks acceptance and directs the inviter to correct and resend; expiry is organization-policy controlled; Phase 1 uses one shared message; batch results retain for at least one year while audit retention follows the platform policy; and the first release starts with paste plus review before adding CSV.
