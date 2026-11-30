import { createAdminClient } from '@/lib/supabase/admin';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  eventType?: string;
  organizationId?: string | null;
  userId?: string | null;
  metadata?: Record<string, unknown>;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;
  const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.EMAIL_FROM || user;
  const fromName = process.env.SMTP_FROM_NAME || 'Skolic Administration Team';
  return { host, port, user, pass, fromEmail, fromName };
}

export function isEmailConfigured(): boolean {
  const { user, pass } = getSmtpConfig();
  return Boolean(user && pass);
}

function wrapSkolicEmailTemplate(title: string, bodyHtml: string): string {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head><meta charset="utf-8" /></head>
  <body style="margin:0;padding:0;background:#f8fafc;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#0f172a;padding:24px 32px;">
                <span style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">Skolic</span>
                <span style="display:block;font-size:12px;color:#94a3b8;margin-top:4px;">School Management SaaS Platform</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px 0;font-size:20px;font-weight:700;color:#0f172a;">${title}</h1>
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="background:#f1f5f9;padding:20px 32px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
                <p style="margin:0;">Thank you for choosing <strong>Skolic</strong> — Manage Your Entire School. One Powerful Platform.</p>
                <p style="margin:6px 0 0 0;">This is an automated transactional notification. Please do not share sensitive account links.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>`;
}

export async function sendTransactionalEmail(input: SendEmailInput): Promise<{
  success: boolean;
  messageId?: string;
  error?: string;
}> {
  const admin = createAdminClient();
  const { host, port, user, pass, fromEmail, fromName } = getSmtpConfig();

  const logPayload = {
    organization_id: input.organizationId ?? null,
    user_id: input.userId ?? null,
    recipient_email: input.to,
    event_type: input.eventType ?? 'general',
    subject: input.subject,
    metadata: input.metadata ?? {},
  };

  if (!user || !pass || !fromEmail) {
    await admin.from('email_notifications').insert({
      ...logPayload,
      status: 'failed',
      error_message: 'SMTP credentials not configured in server environment variables',
    });
    return {
      success: false,
      error: 'Email service is not configured on the server.',
    };
  }

  try {
    const nodemailerImport = await import('nodemailer');
    const nodemailer = nodemailerImport.default || nodemailerImport;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 8000,
      socketTimeout: 12000,
    });

    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html || wrapSkolicEmailTemplate(input.subject, `<p>${input.text.replace(/\n/g, '<br/>')}</p>`),
      headers: {
        'X-Mailer': 'Skolic SaaS Platform',
        'X-Email-Type': 'Transactional',
      },
    });

    await admin.from('email_notifications').insert({
      ...logPayload,
      status: 'sent',
      sent_at: new Date().toISOString(),
      metadata: { ...(input.metadata ?? {}), messageId: info.messageId },
    });

    return { success: true, messageId: info.messageId };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'SMTP delivery error';
    await admin.from('email_notifications').insert({
      ...logPayload,
      status: 'failed',
      error_message: message,
    });
    return { success: false, error: message };
  }
}

export async function sendRegistrationWelcomeEmail(params: {
  to: string;
  adminName: string;
  schoolName: string;
  organizationId: string;
  userId: string;
  subscribeUrl: string;
}) {
  const html = wrapSkolicEmailTemplate(
    'Welcome to Skolic — Complete Your Subscription',
    `
    <p style="margin:0 0 12px 0;line-height:1.6;">Dear ${params.adminName},</p>
    <p style="margin:0 0 16px 0;line-height:1.6;">
      Your school account for <strong>${params.schoolName}</strong> has been created on Skolic.
      To unlock your school management dashboard, please select a subscription package and upload your payment slip.
    </p>
    <div style="margin:24px 0;">
      <a href="${params.subscribeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">
        Select Package &amp; Activate
      </a>
    </div>
    <p style="margin:0;font-size:13px;color:#475569;">Skolic Administration Team</p>
    `
  );

  return sendTransactionalEmail({
    to: params.to,
    subject: `Welcome to Skolic — Complete Setup for ${params.schoolName}`,
    text: `Dear ${params.adminName}, your school account for ${params.schoolName} has been created. Visit ${params.subscribeUrl} to select a package and submit payment.`,
    html,
    eventType: 'registration',
    organizationId: params.organizationId,
    userId: params.userId,
  });
}

export async function sendPaymentSubmittedEmail(params: {
  to: string;
  adminName: string;
  schoolName: string;
  paymentReference: string;
  packageName: string;
  amountFormatted: string;
  paymentMethod: string;
  organizationId: string;
  userId?: string;
}) {
  const html = wrapSkolicEmailTemplate(
    'Payment Receipt Received — Under 24-Hour Review',
    `
    <p style="margin:0 0 12px 0;line-height:1.6;">Dear ${params.adminName},</p>
    <p style="margin:0 0 16px 0;line-height:1.6;">
      We have received your payment receipt for <strong>${params.schoolName}</strong>. Our administration team will verify your transaction within <strong>24 hours</strong>.
    </p>
    <table width="100%" cellpadding="8" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:20px;font-size:14px;">
      <tr><td style="color:#64748b;">Payment Reference</td><td style="font-weight:600;">${params.paymentReference}</td></tr>
      <tr><td style="color:#64748b;">Selected Package</td><td style="font-weight:600;">${params.packageName}</td></tr>
      <tr><td style="color:#64748b;">Amount Submitted</td><td style="font-weight:600;">${params.amountFormatted}</td></tr>
      <tr><td style="color:#64748b;">Payment Method</td><td style="font-weight:600;">${params.paymentMethod}</td></tr>
      <tr><td style="color:#64748b;">Status</td><td style="font-weight:600;color:#d97706;">PENDING VERIFICATION</td></tr>
    </table>
    <p style="margin:0;font-size:13px;color:#475569;">Skolic Administration Team</p>
    `
  );

  return sendTransactionalEmail({
    to: params.to,
    subject: `Payment Receipt Submitted (${params.paymentReference}) — Skolic`,
    text: `Dear ${params.adminName}, your payment receipt (${params.paymentReference}) for ${params.packageName} (${params.amountFormatted}) has been submitted and is under 24-hour review.`,
    html,
    eventType: 'payment_submitted',
    organizationId: params.organizationId,
    userId: params.userId,
  });
}

export async function sendPaymentApprovedActivationEmail(params: {
  to: string;
  adminName: string;
  schoolName: string;
  packageName: string;
  amountFormatted: string;
  activationDate: string;
  expiryDateLabel: string;
  dashboardUrl: string;
  activationSetupUrl: string;
  organizationId: string;
  userId?: string;
}) {
  const html = wrapSkolicEmailTemplate(
    'Your Skolic School Management Account Is Activated!',
    `
    <p style="margin:0 0 12px 0;line-height:1.6;">Dear ${params.adminName},</p>
    <p style="margin:0 0 16px 0;line-height:1.6;">
      Congratulations! Your payment has been verified and your Skolic subscription is now active.
    </p>
    <table width="100%" cellpadding="8" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:20px;font-size:14px;">
      <tr><td style="color:#64748b;">School</td><td style="font-weight:600;">${params.schoolName}</td></tr>
      <tr><td style="color:#64748b;">Email</td><td style="font-weight:600;">${params.to}</td></tr>
      <tr><td style="color:#64748b;">Package</td><td style="font-weight:600;">${params.packageName}</td></tr>
      <tr><td style="color:#64748b;">Amount Paid</td><td style="font-weight:600;">${params.amountFormatted}</td></tr>
      <tr><td style="color:#64748b;">Activation Date</td><td style="font-weight:600;">${params.activationDate}</td></tr>
      <tr><td style="color:#64748b;">Expiry Date</td><td style="font-weight:600;">${params.expiryDateLabel}</td></tr>
    </table>
    <div style="margin:24px 0;">
      <a href="${params.activationSetupUrl}" style="display:inline-block;background:#10b981;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;margin-right:10px;">
        Confirm Password &amp; Activate
      </a>
      <a href="${params.dashboardUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">
        Access Your Skolic Dashboard
      </a>
    </div>
    <p style="margin:0 0 12px 0;font-size:12px;color:#64748b;">
      For your security, the single-use activation link above expires in 48 hours and we never send passwords in plaintext.
    </p>
    <p style="margin:0;font-size:13px;color:#475569;">Thank you for choosing Skolic.<br/>Skolic Administration Team</p>
    `
  );

  return sendTransactionalEmail({
    to: params.to,
    subject: 'Your Skolic School Management Account Is Activated!',
    text: `Dear ${params.adminName}, Congratulations! Your payment for ${params.schoolName} (${params.packageName}, ${params.amountFormatted}) has been verified. Activation: ${params.activationDate}, Expiry: ${params.expiryDateLabel}. Activate & set your password: ${params.activationSetupUrl} or open dashboard: ${params.dashboardUrl}`,
    html,
    eventType: 'payment_approved',
    organizationId: params.organizationId,
    userId: params.userId,
  });
}

export async function sendPaymentRejectedEmail(params: {
  to: string;
  adminName: string;
  schoolName: string;
  paymentReference: string;
  reason: string;
  resubmitUrl: string;
  organizationId: string;
  userId?: string;
}) {
  const html = wrapSkolicEmailTemplate(
    'Action Required: Payment Verification Declined',
    `
    <p style="margin:0 0 12px 0;line-height:1.6;">Dear ${params.adminName},</p>
    <p style="margin:0 0 16px 0;line-height:1.6;">
      Your payment submission (<strong>${params.paymentReference}</strong>) for <strong>${params.schoolName}</strong> could not be verified.
    </p>
    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:16px;margin-bottom:20px;">
      <strong style="color:#991b1b;display:block;margin-bottom:4px;">Reason Provided:</strong>
      <span style="color:#7f1d1d;">${params.reason}</span>
    </div>
    <p style="margin:0 0 16px 0;line-height:1.6;">Please upload a corrected payment receipt to continue your activation.</p>
    <div style="margin:24px 0;">
      <a href="${params.resubmitUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">
        Upload Corrected Receipt
      </a>
    </div>
    <p style="margin:0;font-size:13px;color:#475569;">Skolic Administration Team</p>
    `
  );

  return sendTransactionalEmail({
    to: params.to,
    subject: `Payment Verification Issue (${params.paymentReference}) — Skolic`,
    text: `Dear ${params.adminName}, your payment ${params.paymentReference} for ${params.schoolName} was rejected. Reason: ${params.reason}. Please resubmit at ${params.resubmitUrl}.`,
    html,
    eventType: 'payment_rejected',
    organizationId: params.organizationId,
    userId: params.userId,
  });
}

export async function sendSubscriptionReminderEmail(params: {
  to: string;
  adminName: string;
  schoolName: string;
  packageName: string;
  expiryDateLabel: string;
  stage: '7d' | '3d' | '1d' | '0d' | 'post';
  renewUrl: string;
  organizationId: string;
}) {
  const stageMessages: Record<string, string> = {
    '7d': 'Your Skolic subscription will expire in 7 days.',
    '3d': 'Your Skolic subscription will expire in 3 days.',
    '1d': 'Urgent: Your Skolic subscription expires tomorrow.',
    '0d': 'Your Skolic subscription expires today.',
    'post': 'Your Skolic subscription has expired. All school data is safely preserved — renew to restore dashboard access.',
  };

  const subjectMap: Record<string, string> = {
    '7d': `Renewal Reminder: 7 Days Left — ${params.schoolName}`,
    '3d': `Renewal Reminder: 3 Days Left — ${params.schoolName}`,
    '1d': `Urgent Renewal Reminder: 1 Day Left — ${params.schoolName}`,
    '0d': `Subscription Expiring Today — ${params.schoolName}`,
    'post': `Subscription Expired — Renew ${params.schoolName} on Skolic`,
  };

  const html = wrapSkolicEmailTemplate(
    subjectMap[params.stage],
    `
    <p style="margin:0 0 12px 0;line-height:1.6;">Dear ${params.adminName},</p>
    <p style="margin:0 0 16px 0;line-height:1.6;">${stageMessages[params.stage]}</p>
    <p style="margin:0 0 16px 0;font-size:14px;color:#475569;">
      <strong>School:</strong> ${params.schoolName}<br/>
      <strong>Plan:</strong> ${params.packageName}<br/>
      <strong>Expiry Date:</strong> ${params.expiryDateLabel}
    </p>
    <div style="margin:24px 0;">
      <a href="${params.renewUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;">
        Renew Subscription
      </a>
    </div>
    `
  );

  return sendTransactionalEmail({
    to: params.to,
    subject: subjectMap[params.stage],
    text: `Dear ${params.adminName}, ${stageMessages[params.stage]} Plan: ${params.packageName}. Expiry: ${params.expiryDateLabel}. Renew at ${params.renewUrl}`,
    html,
    eventType: `renewal_reminder_${params.stage}`,
    organizationId: params.organizationId,
  });
}
