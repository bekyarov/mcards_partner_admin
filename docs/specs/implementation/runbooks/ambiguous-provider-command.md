# Ambiguous Provider Command

## Trigger

Use this runbook when Partner Admin cannot prove whether a provider command completed, including timeout after dispatch, connection loss, malformed success response, or conflicting read-back.

## Rules

- Do not automatically resend a command without a contracted upstream idempotency key or deterministic duplicate check.
- Preserve the immutable local command intent, actor, organization, access path, mapping, request fingerprint, dispatch time, and correlation ID.
- Mark the command `outcome_unknown` and disable dependent actions that could compound it.
- Redact request and response material according to the capability PII policy.

## Reconciliation

1. Confirm the original local command and provider parent mappings have not changed.
2. Run the named authoritative read-back operation.
3. Compare provider state with preflight state and approved local intent.
4. Classify the result as completed, not applied, partially applied, divergent, or still unknown.
5. Retry only when the capability runbook explicitly proves `not applied`.
6. For partial or divergent state, follow the approved compensation or manual-provider procedure.
7. Record the operator, evidence, decision, resulting state, and audit event.

## Escalation

Escalate when no authoritative read distinguishes applied from not applied, money or regulated identity is involved, a duplicate may exist, or compensation would create another external effect.
