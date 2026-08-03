# Feature-Flag Registry

## Rules

- Flags are evaluated on the server after local authorization.
- A missing high-risk flag evaluates to disabled.
- Flags do not grant permission, entitlement, mapping, or provider capability.
- Production enablement requires an owner, cohort, preflight, metrics, stop condition, support runbook, and rollback.
- Contract-gated flags cannot be enabled merely by configuration; their decision record must first be approved.
- Temporary flags are removed after full rollout and a stable observation period.

## Planned flags

| Flag | Default | Owner phase | Cohort | Enablement prerequisite | Stop condition | Removal condition |
|---|---|---|---|---|---|---|
| `partner_admin.amber_shells` | Off | A07 | Internal platform users | Amber tenant/security gates | Any cross-tenant, auth, or migration regression | Amber fully rolled out |
| `mcards.reads.distributors` | Off | L02 | Internal mapped UAT Distributors | Contract tests, mapping, PII review | Elevated error/latency, mapping leak, malformed DTO | Lyra stable |
| `mcards.reads.cards_payment` | Off | L03 | Internal support cohort | Ownership hierarchy and sensitive-data policy | Cross-card leak or account privacy issue | Lyra stable |
| `mcards.reads.operations_currency` | Off | L04 | Internal operational cohort | Money normalization, paging/window limits | Incorrect units, scope, or freshness | Lyra stable |
| `mcards.reads.admin_marketer_webhooks` | Off | L05 | Platform operators | Explicit local permissions and Marketer mapping policy | Provider visibility influences local access | Lyra stable |
| `mcards.sync.transaction_facts` | Off | L06 | Selected mapped cards | Deduplication, attribution, reconciliation | Duplicate/lost facts or unbounded load | Reconciliation SLO stable |
| `mcards.commands.distributor_styling` | Off | M02 | Selected UAT Distributors | Versioned intent, moderation, read-back, runbook | Ambiguous or divergent publication | Mensa stable |
| `mcards.commands.distributor_features` | Off | M02 | Selected UAT Distributors | Entitlement and bundle reconciliation | Unauthorized/unentitled bundle state | Mensa stable |
| `mcards.commands.admin_feature_update` | Off | M03 | Platform operators | Preflight, audit, read-back, recovery | Distribution drift or ambiguous command | Mensa stable |
| `mcards.commands.admin_distribution` | Off | M03 | Platform operators | Immutable approved mode and complete impact preflight | Unconfirmed mode or downstream drift | Mensa stable |
| `mcards.commands.admin_syndications` | Off | M03 | Platform operators | Existing mapped syndication, immutable intent, read-back | Shared-consumer impact or ambiguous command | Mensa stable |
| `mcards.commands.admin_feature_create` | Off, gated | M03 | None | D06 and provider lifecycle/duplicate contract | Any duplicate or unrecoverable creation | Explicit product decision |
| `mcards.commands.admin_syndication_create` | Off, gated | M03 | None | D06 and syndication duplicate/lifecycle contract | Any duplicate or shared-chain inconsistency | Explicit product decision |
| `mcards.commands.marketer_assignment_create` | Off, gated | M04 | Platform-approved intents | D04, D05, D11 and complete chain preflight | Mapping or assignment-card inconsistency | Explicit product decision |
| `mcards.commands.marketer_assignment_update` | Off, gated | M04 | Platform-approved intents | Confirmed card-assignment mode and complete read-back | Mode or assignment-card inconsistency | Explicit product decision |
| `mcards.commands.marketer_assignment_remove` | Off, gated | M04 | Revocation cohort | Agency deny, all-card cleanup proof, Platform approval | Stale policy, incomplete cleanup, or ambiguous removal | Explicit product decision |
| `mcards.commands.marketer_syndication_settings` | Off, gated | M04 | Platform-approved intents | Confirmed assignment mode and immutable intent | Mode or syndication drift | Explicit product decision |
| `mcards.commands.cardholder_profile` | Off | M05 | Platform/support | PII policy, ownership, read-back | PII leak or unexplained divergence | Stable support rollout |
| `mcards.commands.card_status` | Off | M05 | Platform/support | Status policy, confirmation, read-back | Wrong-card or ambiguous status | Stable support rollout |
| `mcards.commands.currency_restrictions` | Off, gated | M05 | None | D13 | Precedence conflict or divergent state | Explicit product decision |
| `mcards.commands.webhook_subscriptions` | Off | M06 | Platform operators | Desired-state reconciliation and secret references | Drift, secret exposure, unexplained deletion | Stable operations |
| `mcards.webhook.delivery` | Off, gated | M06/N07 | None | D10 signed delivery contract | Signature/replay/reconciliation failure | Explicit product decision |
| `mcards.commands.roundups` | Off, gated | M06/N09 | None | D14 | Accounting, fee, duplicate, or reversal issue | Explicit product decision |
| `mcards.commands.campaigns` | Off | N06 | Selected UAT Distributors | Consent, immutable intent, read-back, recovery | Duplicate/divergent campaign | Norma stable |
| `mcards.commands.campaign_items` | Off, gated | N06 | None | D15 item and partial-failure contract | Duplicate recipient or consent failure | Explicit product decision |
| `mcards.commands.payment_accounts` | Off, gated | N09 | None | D16 | Privacy, duplicate, callback, or closure failure | Explicit product decision |
| `mcards.commands.send_card` | Off, gated | N09 | None | D15 | Duplicate delivery or unmapped result | Explicit product decision |
| `mcards.commands.issue_card` | Off, gated | N09 | None | D18 and complete compliance pack | Any compliance, duplicate, or ambiguity issue | Separate regulated approval |
| `mcards.commands.balance_mutation` | Off, gated | Post-Mensa | None | D18 and financial command design | Any ledger/reconciliation variance | Separate financial approval |
| `mcards.legacy.card_distribution` | Off, gated | Separate | None | D19 | Any modern-contract equivalent or host concern | Remove when exception ends |
