import {
  emailIdempotencyKey,
  renderActionEmail,
  sendTransactionalEmail,
} from '@/platform/email';

type AuthEmail = {
  template: 'password-reset' | 'email-verification';
  to: string;
  name?: string | null;
  actionUrl: string;
};

export async function sendAuthEmail(message: AuthEmail) {
  const passwordReset = message.template === 'password-reset';
  const content = renderActionEmail({
    title: passwordReset ? 'Reset your password' : 'Verify your email address',
    preheader: passwordReset
      ? 'Use this secure link to reset your mCards password.'
      : 'Confirm your email address for mCards.',
    body: passwordReset
      ? 'A password reset was requested for your account. Use the secure link below to choose a new password.'
      : 'Confirm this email address to finish securing your mCards account.',
    actionLabel: passwordReset ? 'Reset password' : 'Verify email',
    actionUrl: message.actionUrl,
    footer: passwordReset
      ? 'This link expires automatically. If you did not request a password reset, you can ignore this email.'
      : 'If you did not create this account, you can ignore this email.',
  });
  return sendTransactionalEmail({
    to: message.to,
    subject: passwordReset ? 'Reset your mCards password' : 'Verify your mCards email',
    ...content,
    idempotencyKey: await emailIdempotencyKey(
      message.template,
      message.to,
      message.actionUrl
    ),
    tags: [{ name: 'email_type', value: message.template.replaceAll('-', '_') }],
  });
}
