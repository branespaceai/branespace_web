export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface EmailBinding {
  send(message: EmailMessage): Promise<{ messageId: string }>;
}
export type Delivery =
  | { state: 'accepted'; messageId: string }
  | { state: 'rejected' | 'outcome_unknown'; code: string };
export function address(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length > 254 ||
    !/^[^\s<>@,;:\x00-\x1f\x7f]+@[A-Za-z0-9][A-Za-z0-9.-]*$/u.test(value)
  )
    throw new Error('Invalid mail address');
  return value.toLowerCase();
}
export function escape(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
}
export function message(
  from: string,
  to: string,
  subject: string,
  paragraphs: string[],
  link: { label: string; url: string },
): EmailMessage {
  const url = new URL(link.url);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    subject.length > 200 ||
    /[\r\n]/.test(subject)
  )
    throw new Error('Invalid mail template');
  const lines = [
    ...paragraphs,
    `${link.label}: ${link.url}`,
    'This is an automatic Branespace message. Please do not reply.',
  ];
  if (lines.join('\n').length > 16000) throw new Error('Mail template too large');
  return {
    from: address(from),
    to: address(to),
    subject,
    text: lines.join('\n\n'),
    html:
      '<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.6;color:#202034;max-width:600px;margin:32px auto;padding:16px">' +
      '<p style="font-size:20px;font-weight:700">branespace</p>' +
      paragraphs.map((value) => `<p>${escape(value)}</p>`).join('') +
      `<p><a href="${escape(link.url)}">${escape(link.label)}</a></p>` +
      '<p style="font-size:12px;color:#666">This is an automatic Branespace message. Please do not reply.</p></body></html>',
  };
}
const rejectedCodes = new Set([
  'E_VALIDATION_ERROR',
  'E_FIELD_MISSING',
  'E_TOO_MANY_RECIPIENTS',
  'E_SENDER_NOT_VERIFIED',
  'E_RECIPIENT_NOT_ALLOWED',
  'E_RECIPIENT_SUPPRESSED',
  'E_SENDER_DOMAIN_NOT_AVAILABLE',
  'E_CONTENT_TOO_LARGE',
  'E_RATE_LIMIT_EXCEEDED',
  'E_DAILY_LIMIT_EXCEEDED',
  'E_HEADER_NOT_ALLOWED',
  'E_HEADER_USE_API_FIELD',
  'E_HEADER_VALUE_INVALID',
  'E_HEADER_VALUE_TOO_LONG',
  'E_HEADER_NAME_INVALID',
  'E_HEADERS_TOO_LARGE',
  'E_HEADERS_TOO_MANY',
]);
export async function deliver(binding: EmailBinding, input: EmailMessage): Promise<Delivery> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const receipt = await Promise.race([
      binding.send(input),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 15000);
      }),
    ]);
    if (
      !receipt ||
      typeof receipt.messageId !== 'string' ||
      receipt.messageId.length > 255 ||
      !receipt.messageId
    )
      return { state: 'outcome_unknown', code: 'invalid_receipt' };
    return { state: 'accepted', messageId: receipt.messageId };
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    return typeof code === 'string' && rejectedCodes.has(code)
      ? { state: 'rejected', code }
      : { state: 'outcome_unknown', code: 'mail_outcome_unknown' };
  } finally {
    clearTimeout(timer);
  }
}
