import "server-only";
import nodemailer from "nodemailer";
import { mailEnabled } from "./env";

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? "localhost",
  port: Number(process.env.SMTP_PORT ?? 1025),
  secure: process.env.SMTP_SECURE === "true",
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
});

const FROM = process.env.SMTP_FROM ?? "CatHead <no-reply@kotlid.local>";

export type Mail = { to: string; subject: string; text: string; html?: string };

export async function sendMail(mail: Mail) {
  if (!mailEnabled) {
    console.warn(`mail is off (no SMTP_HOST): «${mail.subject}» was not sent`);
    return;
  }
  await transport.sendMail({ from: FROM, ...mail });
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Simple branded transactional email with one call-to-action link. */
export function actionEmail(opts: { to: string; subject: string; greeting: string; body: string; cta: string; url: string; footer?: string }): Mail {
  const footer = opts.footer ?? "Если это был не ты — просто проигнорируй письмо.";
  const text = `${opts.greeting}\n\n${opts.body}\n\n${opts.cta}: ${opts.url}\n\n${footer}\n— CatHead`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;color:#2a2540">
<p>${escapeHtml(opts.greeting)}</p><p>${escapeHtml(opts.body)}</p>
<p><a href="${escapeHtml(opts.url)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#2a2540;color:#fff;text-decoration:none">${escapeHtml(opts.cta)}</a></p>
<p style="color:#6b6880;font-size:13px">${escapeHtml(footer)}<br>— CatHead</p></div>`;
  return { to: opts.to, subject: opts.subject, text, html };
}
