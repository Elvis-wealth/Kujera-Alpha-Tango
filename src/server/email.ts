import "server-only";
import nodemailer from "nodemailer";
import { env } from "./env";

// Generic SMTP transport. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and
// EMAIL_FROM in .env for your email provider.
const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

export interface SignupConfirmationEmailParams {
  to: string;
  spaceName: string;
  confirmUrl: string;
}

/**
 * Sends the single-use sign-up confirmation link (FR-17).
 */
export async function sendSignupConfirmationEmail(
  params: SignupConfirmationEmailParams
): Promise<void> {
  const text =
    `Confirm your space "${params.spaceName}" on Kujera by opening the link below. ` +
    `It is valid for 24 hours.\n\n${params.confirmUrl}\n\n` +
    `If you did not create this account, you can safely ignore this email.`;

  const html =
    `<p>Confirm your space "<strong>${params.spaceName}</strong>" on Kujera by opening ` +
    `the link below. It is valid for 24 hours.</p>` +
    `<p><a href="${params.confirmUrl}">${params.confirmUrl}</a></p>` +
    `<p>If you did not create this account, you can safely ignore this email.</p>`;

  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: params.to,
    subject: "Confirm your space on Kujera",
    text,
    html,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface WelcomeEmailParams {
  to: string;
  ownerName: string;
  spaceName: string;
}

/**
 * Sends a welcome email when an account is created (FR-17).
 */
export async function sendWelcomeEmail(params: WelcomeEmailParams): Promise<void> {
  const subject = `Welcome to Kujera, ${params.ownerName}!`;

  const text =
    `Hi ${params.ownerName},\n\n` +
    `Welcome to Kujera! We're thrilled to have "${params.spaceName}" on board.\n\n` +
    `Kujera is your calm, exact home for members, check-ins, room bookings and payments — ` +
    `everything your space needs in one place.\n\n` +
    `We're glad you're here.\n\n` +
    `— The Kujera team`;

  const html =
    `<div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: 0 auto; color: #1C1B1D; line-height: 1.6;">` +
    `<h1 style="color: #4454BE; font-size: 24px; margin: 0 0 8px;">Welcome to Kujera 🎉</h1>` +
    `<p>Hi ${escapeHtml(params.ownerName)},</p>` +
    `<p>Welcome to <strong>Kujera</strong> — we're thrilled to have <strong>“${escapeHtml(params.spaceName)}”</strong> on board.</p>` +
    `<p>Kujera is your calm, exact home for members, check-ins, room bookings and payments — everything your space needs in one place.</p>` +
    `<p>We're glad you're here.</p>` +
    `<p style="color: #5F5E62; font-size: 14px;">— The Kujera team</p>` +
    `</div>`;

  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: params.to,
    subject,
    text,
    html,
  });
}

export interface PasswordResetEmailParams {
  to: string;
  resetUrl: string;
}

/**
 * Sends the single-use password-reset link (FR-18).
 */
export async function sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void> {
  const subject = "Reset your Kujera password";

  const text =
    `Reset your Kujera password by opening the link below. It is valid for 1 hour.\n\n` +
    `${params.resetUrl}\n\n` +
    `If you did not request a reset, you can safely ignore this email.`;

  const html =
    `<p>Reset your Kujera password by opening the link below. It is valid for 1 hour.</p>` +
    `<p><a href="${params.resetUrl}">${params.resetUrl}</a></p>` +
    `<p>If you did not request a reset, you can safely ignore this email.</p>`;

  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: params.to,
    subject,
    text,
    html,
  });
}

export interface EmailVerificationCodeParams {
  to: string;
  code: string;
}

/**
 * Sends the 6-digit email-verification code (FR-17 revision).
 */
export async function sendEmailVerificationCode(
  params: EmailVerificationCodeParams
): Promise<void> {
  const subject = "Your Kujera verification code";

  const text =
    `Your Kujera verification code is ${params.code}.\n\n` +
    `Enter this 6-digit code in the dashboard to verify your email address. ` +
    `The code expires in 1 hour.\n\n` +
    `If you did not create this account, you can safely ignore this email.`;

  const html =
    `<div style="font-family: 'Plus Jakarta Sans', Arial, Helvetica, sans-serif; background-color: #FCF8FA; padding: 32px 16px;">` +
    `<div style="max-width: 520px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #C8C5CA; border-radius: 12px; padding: 32px;">` +
    `<h1 style="margin: 0 0 8px; font-size: 24px; line-height: 32px; font-weight: 600; letter-spacing: -0.2px; color: #4454BE;">Verify your email</h1>` +
    `<p style="margin: 0 0 24px; font-size: 14px; line-height: 20px; color: #47464A;">Enter this 6-digit code in your dashboard to verify your email address.</p>` +
    `<div style="background-color: #F0EDEF; border-radius: 8px; padding: 16px; text-align: center; margin: 0 0 24px;">` +
    `<span style="font-size: 28px; line-height: 36px; font-weight: 600; letter-spacing: 6px; color: #1C1B1D; font-variant-numeric: tabular-nums;">${params.code}</span>` +
    `</div>` +
    `<p style="margin: 0; font-size: 12px; line-height: 16px; color: #47464A;">The code expires in 1 hour. If you did not create this account, you can safely ignore this email.</p>` +
    `</div>` +
    `</div>`;

  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: params.to,
    subject,
    text,
    html,
  });
}
