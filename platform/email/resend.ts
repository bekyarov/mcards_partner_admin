export type TransactionalEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  tags?: Array<{ name: string; value: string }>;
};

export class EmailConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailConfigurationError';
  }
}

export class EmailDeliveryError extends Error {
  readonly providerStatus: number;
  readonly providerCode: string | null;

  constructor(input: { status: number; code?: string | null }) {
    super(`Resend email delivery failed with status ${input.status}`);
    this.name = 'EmailDeliveryError';
    this.providerStatus = input.status;
    this.providerCode = input.code ?? null;
  }
}

export async function sendTransactionalEmail(
  input: TransactionalEmail,
  dependencies: {
    fetch?: typeof fetch;
    environment?: Record<string, string | undefined>;
  } = {}
) {
  const environment = dependencies.environment ?? process.env;
  const apiKey = environment.RESEND_API_KEY?.trim();
  const from = environment.EMAIL_FROM?.trim();
  const replyTo = environment.EMAIL_REPLY_TO?.trim();
  if (!apiKey) throw new EmailConfigurationError('RESEND_API_KEY is not configured');
  if (!from) throw new EmailConfigurationError('EMAIL_FROM is not configured');
  if (input.idempotencyKey && input.idempotencyKey.length > 256) {
    throw new EmailConfigurationError('Email idempotency key exceeds 256 characters');
  }

  const response = await (dependencies.fetch ?? fetch)('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(input.idempotencyKey
        ? { 'Idempotency-Key': input.idempotencyKey }
        : {}),
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(input.tags?.length ? { tags: input.tags } : {}),
    }),
  });
  const body = (await response.json().catch(() => null)) as
    | { id?: string; name?: string }
    | null;
  if (!response.ok || !body?.id) {
    throw new EmailDeliveryError({
      status: response.status,
      code: body?.name ?? null,
    });
  }
  return { provider: 'resend' as const, messageId: body.id };
}

export async function emailIdempotencyKey(...parts: string[]) {
  if (!parts[0]) {
    throw new EmailConfigurationError('Email idempotency key requires a namespace');
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(parts.join('\u0000'))
  );
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  return `auth/${parts[0]}/${hash}`;
}
