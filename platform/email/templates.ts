type ActionEmailInput = {
  title: string;
  preheader: string;
  body: string;
  actionLabel: string;
  actionUrl: string;
  footer: string;
};

export function renderActionEmail(input: ActionEmailInput) {
  const title = escapeHtml(input.title);
  const preheader = escapeHtml(input.preheader);
  const body = escapeHtml(input.body);
  const actionLabel = escapeHtml(input.actionLabel);
  const actionUrl = escapeHtml(input.actionUrl);
  const footer = escapeHtml(input.footer);
  return {
    html: `<!doctype html>
<html><body style="margin:0;background:#f4f7f6;font-family:Arial,sans-serif;color:#172033">
<div style="display:none;max-height:0;overflow:hidden">${preheader}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7f6;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:20px;font-weight:700;color:#122e42">mCards</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3">${title}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#52525b">${body}</p>
<a href="${actionUrl}" style="display:inline-block;border-radius:8px;background:#122e42;color:#ffffff;padding:12px 18px;text-decoration:none;font-size:14px;font-weight:700">${actionLabel}</a>
<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#71717a">${footer}</p>
<p style="margin:16px 0 0;word-break:break-all;font-size:11px;line-height:1.5;color:#a1a1aa">${actionUrl}</p>
</td></tr></table>
</td></tr></table></body></html>`,
    text: `${input.title}\n\n${input.body}\n\n${input.actionLabel}: ${input.actionUrl}\n\n${input.footer}`,
  };
}

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  };
  return value.replace(/[&<>'"]/g, (character) => {
    return entities[character];
  });
}
