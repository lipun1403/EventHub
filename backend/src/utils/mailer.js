import nodemailer from "nodemailer";
import { ApiError } from "./ApiErrors.js";

let customSender = null;

/**
 * Allows tests to inject a custom email transport/spy without modifying production logic.
 */
export function setEmailSender(senderFn) {
  customSender = senderFn;
}


function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
}

export async function sendVerificationEmail(toEmail, code) {
  if (typeof customSender === "function") {
    return await customSender(toEmail, code);
  }

  if (!isSmtpConfigured()) {
    throw new ApiError(
      500,
      "Email service is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in backend/.env."
    );
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: toEmail,
    subject: "EventHub — Verify your email address",
    text: `Your EventHub verification code is: ${code}. It expires in 10 minutes.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #4f46e5;">Verify your EventHub email</h2>
        <p>Enter the following 6-digit verification code to complete your registration:</p>
        <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 14px 20px; background: #f1f5f9; border-radius: 10px; text-align: center; margin: 16px 0;">
          ${code}
        </div>
        <p style="color: #64748b; font-size: 13px;">This code expires in 10 minutes.</p>
      </div>
    `,
  });

  return { deliveredVia: "smtp" };
}
