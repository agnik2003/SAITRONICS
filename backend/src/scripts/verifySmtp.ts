import { env } from '../config/env';
import {
  emailChannel,
  isOAuth2SmtpConfigured,
  isPasswordSmtpConfigured,
  resolveActiveSmtpAuthMode,
  verifySmtpConnection,
} from '../services/mail.service';

/**
 * Safe CLI utility to verify SMTP connectivity & optionally send one test email
 * without printing any passwords, client secrets, or OAuth access tokens.
 *
 * Usage:
 *   npm run verify:smtp
 *   npm run verify:smtp -- --send recipient@example.com
 */
async function main() {
  const args = process.argv.slice(2);
  const sendFlagIdx = args.indexOf('--send');
  const shouldSend = sendFlagIdx >= 0;
  const recipient =
    shouldSend && args[sendFlagIdx + 1] && !args[sendFlagIdx + 1].startsWith('--')
      ? args[sendFlagIdx + 1]
      : env.SMTP_USER;

  console.log('SMTP Configuration Summary (secrets redacted):', {
    host: env.SMTP_HOST || '(unset)',
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    configuredAuthMode: env.SMTP_AUTH_MODE,
    activeAuthMode: resolveActiveSmtpAuthMode(),
    oauth2Configured: isOAuth2SmtpConfigured(),
    passwordConfigured: isPasswordSmtpConfigured(),
    from: env.SMTP_FROM,
    userSet: Boolean(env.SMTP_USER),
  });

  const verification = await verifySmtpConnection();
  console.log('SMTP Verify Result:', verification);

  if (!verification.verified) {
    process.exitCode = 1;
    return;
  }

  if (shouldSend) {
    if (!recipient) {
      console.error('No recipient provided and SMTP_USER is unset.');
      process.exitCode = 1;
      return;
    }

    const res = await emailChannel.send({
      to: recipient,
      subject: 'Saitronics SMTP Verification Test',
      text: `Automated SMTP verification email sent at ${new Date().toISOString()}.`,
      html: `<p>Automated SMTP verification email from <strong>Saitronics</strong> (${new Date().toISOString()}).</p>`,
    });

    console.log('Test Email Result:', {
      delivered: res.delivered,
      mode: res.mode,
      status: res.status,
      messageId: res.messageId,
      attempts: res.attempts,
      error: res.error,
    });

    if (!res.delivered) {
      process.exitCode = 1;
    }
  }
}

void main();
