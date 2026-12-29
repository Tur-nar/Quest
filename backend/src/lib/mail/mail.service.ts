import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type { AppEnv } from '../env';

export interface VerificationEmailPayload {
  to: string;
  name: string;
  verifyUrl: string;
  userId: string;
}

export interface PasswordResetEmailPayload {
  to: string;
  name: string;
  resetUrl: string;
  tokenHash: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend | null;
  private readonly from: string | null;
  private readonly nodeEnv: AppEnv['NODE_ENV'];

  constructor(config: ConfigService<AppEnv, true>) {
    this.nodeEnv = config.get('NODE_ENV', { infer: true });
    const apiKey = config.get('RESEND_API_KEY', { infer: true });
    const from = config.get('EMAIL_FROM', { infer: true });
    if (apiKey && from) {
      this.resend = new Resend(apiKey);
      this.from = from;
    } else {
      this.resend = null;
      this.from = null;
      this.logger.warn(
        'RESEND_API_KEY or EMAIL_FROM is unset; email links will be logged to the console in development.',
      );
    }
  }

  async sendVerificationEmail(
    payload: VerificationEmailPayload,
  ): Promise<void> {
    if (!this.resend || !this.from) {
      this.logDevLink('Verify email', payload.to, payload.verifyUrl);
      return;
    }

    try {
      const { error } = await this.resend.emails.send(
        {
          from: this.from,
          to: [payload.to],
          subject: 'Verify your Quest email',
          html: renderVerificationEmailHtml(payload.name, payload.verifyUrl),
        },
        {
          idempotencyKey: `verify-email/${payload.userId}/${Date.now().toString(36)}`,
        },
      );

      if (error) {
        // Sign up must still succeed so users can retry from /verify-email.
        this.logger.error(
          `Failed to send verification email: ${error.message} (${error.name})`,
        );
      }
    } catch (err) {
      // Sign up must still succeed even if the Resend SDK or network throws.
      const error = err instanceof Error ? err : new Error(String(err));
      this.logger.error(
        `Failed to send verification email: ${error.message} (${error.name})`,
      );
    }
  }

  async sendPasswordResetEmail(
    payload: PasswordResetEmailPayload,
  ): Promise<void> {
    if (!this.resend || !this.from) {
      this.logDevLink('Password reset', payload.to, payload.resetUrl);
      return;
    }

    const { error } = await this.resend.emails.send(
      {
        from: this.from,
        to: [payload.to],
        subject: 'Reset your Quest password',
        html: renderPasswordResetEmailHtml(payload.name, payload.resetUrl),
      },
      {
        idempotencyKey: `password-reset/${payload.tokenHash}`,
      },
    );

    if (error) {
      this.logger.error(
        `Failed to send password reset email: ${error.message} (${error.name})`,
      );
      throw new Error('Could not send password reset email. Please try again.');
    }
  }

  private logDevLink(kind: string, to: string, url: string): void {
    if (this.nodeEnv === 'production') {
      this.logger.error(`${kind} email skipped: Resend is not configured.`);
      return;
    }
    this.logger.log(`[DEV MAIL] ${kind} for ${to}: ${url}`);
  }
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderEmailLayout(
  heading: string,
  body: string,
  ctaLabel: string,
  ctaUrl: string,
  footer: string,
): string {
  const safeUrl = escapeHtml(ctaUrl);
  return `<!doctype html>
<html>
  <body style="margin:0;padding:32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f4f7f8;color:#111827;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:32px;">
      <tr>
        <td>
          <p style="margin:0 0 8px;font-size:13px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#0f766e;">Quest</p>
          <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#0f172a;">${escapeHtml(heading)}</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(body)}</p>
          <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0f766e;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">${escapeHtml(ctaLabel)}</a>
          <p style="margin:24px 0 8px;font-size:12px;line-height:1.5;color:#64748b;">Or copy this link into your browser:</p>
          <p style="margin:0 0 20px;font-size:12px;word-break:break-all;color:#0f766e;">${safeUrl}</p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">${escapeHtml(footer)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderVerificationEmailHtml(name: string, verifyUrl: string): string {
  const greetingName = name.trim() || 'there';
  return renderEmailLayout(
    'Confirm your email address',
    `Hi ${greetingName}, click the button below to verify your email and finish setting up Quest. This link expires in 24 hours.`,
    'Verify email',
    verifyUrl,
    'If you did not create a Quest account, you can safely ignore this message.',
  );
}

function renderPasswordResetEmailHtml(name: string, resetUrl: string): string {
  const greetingName = name.trim() || 'there';
  return renderEmailLayout(
    'Reset your password',
    `Hi ${greetingName}, click the button below to choose a new password for Quest. This link expires in 1 hour and signs out your other devices once completed.`,
    'Reset password',
    resetUrl,
    'If you did not request a password reset, you can ignore this email.',
  );
}
