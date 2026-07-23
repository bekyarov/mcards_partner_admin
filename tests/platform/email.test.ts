import { describe, expect, it, vi } from 'vitest';
import {
  EmailConfigurationError,
  EmailDeliveryError,
  emailIdempotencyKey,
  renderActionEmail,
  sendTransactionalEmail,
} from '../../platform/email';

const email = {
  to: 'owner@example.com',
  subject: 'You are invited',
  html: '<p>Invitation</p>',
  text: 'Invitation',
  idempotencyKey: 'invitation/123',
  tags: [{ name: 'email_type', value: 'organization_invitation' }],
};

describe('Resend transactional email provider', () => {
  it('sends the expected authenticated and idempotent request', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: 'email_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(
      sendTransactionalEmail(email, {
        fetch,
        environment: {
          RESEND_API_KEY: 're_test',
          EMAIL_FROM: 'mCards <no-reply@example.com>',
          EMAIL_REPLY_TO: 'support@example.com',
        },
      })
    ).resolves.toEqual({ provider: 'resend', messageId: 'email_123' });

    expect(fetch).toHaveBeenCalledOnce();
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(request?.method).toBe('POST');
    expect(request?.headers).toEqual({
      Authorization: 'Bearer re_test',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'invitation/123',
    });
    expect(JSON.parse(String(request?.body))).toEqual({
      from: 'mCards <no-reply@example.com>',
      to: ['owner@example.com'],
      subject: 'You are invited',
      html: '<p>Invitation</p>',
      text: 'Invitation',
      reply_to: 'support@example.com',
      tags: [{ name: 'email_type', value: 'organization_invitation' }],
    });
  });

  it('rejects missing provider configuration before making a request', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    await expect(
      sendTransactionalEmail(email, { fetch, environment: {} })
    ).rejects.toBeInstanceOf(EmailConfigurationError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns a typed provider failure without exposing response details', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(JSON.stringify({ name: 'validation_error' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const failure = sendTransactionalEmail(email, {
      fetch,
      environment: {
        RESEND_API_KEY: 're_test',
        EMAIL_FROM: 'mCards <no-reply@example.com>',
      },
    });
    await expect(failure).rejects.toMatchObject({
      providerStatus: 422,
      providerCode: 'validation_error',
    } satisfies Partial<EmailDeliveryError>);
  });
});

describe('transactional email support', () => {
  it('creates stable, bounded idempotency keys', async () => {
    const first = await emailIdempotencyKey('password-reset', 'owner@example.com', 'token');
    const second = await emailIdempotencyKey('password-reset', 'owner@example.com', 'token');
    const different = await emailIdempotencyKey('password-reset', 'owner@example.com', 'other');

    expect(first).toBe(second);
    expect(first).not.toBe(different);
    expect(first.length).toBeLessThanOrEqual(256);
  });

  it('escapes user-controlled values in HTML while preserving plain text', () => {
    const rendered = renderActionEmail({
      title: '<Welcome>',
      preheader: 'Invitation & access',
      body: 'Join "Example" <script>alert(1)</script>',
      actionLabel: 'Accept',
      actionUrl: 'https://example.com/invite?a=1&b=2',
      footer: "Don't share this link",
    });

    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('&lt;script&gt;');
    expect(rendered.html).toContain('a=1&amp;b=2');
    expect(rendered.text).toContain('Join "Example" <script>alert(1)</script>');
  });
});
