import nodemailer from 'nodemailer';
import type { EmailBinding } from './index.ts';
export interface SmtpConfiguration {
  host: string;
  port: number;
  username?: string;
  password?: string;
  certificateAuthority?: string;
}
export function smtpBinding(config: SmtpConfiguration): EmailBinding {
  if (
    !config.host ||
    /[\s/@]/u.test(config.host) ||
    !Number.isInteger(config.port) ||
    config.port < 1 ||
    config.port > 65535 ||
    !!config.username !== !!config.password
  )
    throw new Error('Invalid SMTP configuration');
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: true,
    auth: config.username ? { user: config.username, pass: config.password! } : undefined,
    tls: {
      rejectUnauthorized: true,
      ...(config.certificateAuthority ? { ca: config.certificateAuthority } : {}),
    },
    disableFileAccess: true,
    disableUrlAccess: true,
    logger: false,
    debug: false,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  });
  return {
    send: async (input) => {
      const result = await transport.sendMail(input);
      if (result.accepted.length !== 1 || result.rejected.length)
        throw new Error('SMTP did not confirm acceptance');
      return { messageId: result.messageId };
    },
  };
}
