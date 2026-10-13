/** Local draft composition only. Does not send, persist or submit customer data. */
export interface EnterpriseEnquiry {
  name: string;
  company: string;
  email: string;
  challenge: string;
  environment: string;
}

export function createEnterpriseEnquiry(recipient: string, values: EnterpriseEnquiry) {
  // Keep the recipient out of visible copy and prevent URL/header injection.
  const address = recipient.trim();
  if (!/^[^\s@?&#%<>,;:\\]+@[^\s@?&#%<>,;:\\]+\.[^\s@?&#%<>,;:\\]+$/.test(address)) {
    throw new Error('Invalid enterprise contact configuration.');
  }
  const singleLine = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const subject = `Enterprise enquiry — ${singleLine(values.company) || singleLine(values.name) || 'New contact'}`;
  const body = [
    `Name: ${singleLine(values.name) || '-'}`,
    `Company: ${singleLine(values.company) || '-'}`,
    `Email: ${singleLine(values.email) || '-'}`,
    '', 'Challenge / desired outcome:', values.challenge.trim() || '-',
    '', 'Current environment / constraints:', values.environment.trim() || '-',
  ].join('\n');

  return {
    subject,
    body,
    href: `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  };
}
