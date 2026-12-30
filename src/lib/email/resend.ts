import { Resend } from "resend";
import { env } from "@/src/lib/config/env";

const resend = new Resend(env.RESEND_API_KEY);

export async function sendOtpEmail(params: {
  to: string;
  code: string;
  purpose: "signup" | "signin";
  expiresMinutes: number;
}) {
  const title = params.purpose === "signup" ? "Verify your CrimeBook account" : "Your CrimeBook sign-in code";

  await resend.emails.send({
    from: env.RESEND_FROM_EMAIL,
    to: params.to,
    subject: title,
    html: `<div style="font-family:Arial,sans-serif">
      <h2>${title}</h2>
      <p>Your OTP code is:</p>
      <p style="font-size:28px;font-weight:700;letter-spacing:4px">${params.code}</p>
      <p>This code expires in ${params.expiresMinutes} minutes.</p>
      <p>If you did not request this, you can ignore this email.</p>
    </div>`,
  });
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Emergency email to a trusted contact when a user triggers an SOS. */
export async function sendSosContactEmail(params: {
  to: string;
  contactName: string;
  userName: string;
  latitude: number;
  longitude: number;
}) {
  const mapsUrl = `https://www.google.com/maps?q=${params.latitude},${params.longitude}`;
  await resend.emails.send({
    from: env.RESEND_FROM_EMAIL,
    to: params.to,
    subject: `SOS: ${params.userName} needs help`,
    html: `<div style="font-family:Arial,sans-serif">
      <h2>${escapeHtml(params.userName)} has triggered an SOS on CrimeBook</h2>
      <p>Hello ${escapeHtml(params.contactName)}, you are listed as a trusted contact.</p>
      <p>Their last known location: <a href="${mapsUrl}">open in Google Maps</a>.</p>
      <p>If you believe they are in danger, call the Nigeria emergency number <strong>112</strong>.</p>
    </div>`,
  });
}
