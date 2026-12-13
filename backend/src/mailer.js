import nodemailer from "nodemailer";

// Workspace names are user-controlled. Escaping them before inserting into the
// email's HTML stops a name like `<a href="https://evil.example">` from turning
// the invitation into a phishing link (HTML injection).
export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// The optional personal note is user-controlled too. In the HTML it is escaped
// FIRST and only then are newlines turned into <br>: escaping afterwards would
// mangle our own <br> tags, and skipping the escape would let the inviter inject
// markup. The note never goes into the subject (an email header), so it cannot
// be used for header injection or to spoof an official-looking subject line.
export function buildInvitationEmail({ workspaceName, invitationUrl, note, inviterName }) {
  const safeName = escapeHtml(workspaceName);
  const personalNote = typeof note === "string" ? note.trim() : "";
  const sender = typeof inviterName === "string" && inviterName.trim() ? inviterName.trim() : "A teammate";
  const textNote = personalNote ? `\n\nMessage from ${sender}:\n${personalNote}` : "";
  const htmlNote = personalNote
    ? `<blockquote><p>Message from <strong>${escapeHtml(sender)}</strong>:</p><p>${escapeHtml(personalNote).replace(/\r\n|\r|\n/g, "<br>")}</p></blockquote>`
    : "";
  return {
    subject: `You've been invited to join ${workspaceName} on Relay`,
    text: `You have been invited to join ${workspaceName} on Relay.${textNote}\n\nOpen this link to accept the invitation:\n${invitationUrl}\n\nThis invitation expires in 7 days.`,
    html: `<p>You have been invited to join <strong>${safeName}</strong> on Relay.</p>${htmlNote}<p><a href="${escapeHtml(invitationUrl)}">Accept the invitation</a></p><p>This invitation expires in 7 days.</p>`
  };
}

export function createMailer(env = process.env) {
  const required = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM", "APP_URL"];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) return null;

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT),
    secure: env.SMTP_SECURE === "true",
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
  });

  return {
    async sendInvitation({ recipient, workspaceName, token, note, inviterName }) {
      const invitationUrl = `${env.APP_URL.replace(/\/$/, "")}/invite/${token}`;
      await transporter.sendMail({
        from: env.MAIL_FROM,
        to: recipient,
        ...buildInvitationEmail({ workspaceName, invitationUrl, note, inviterName })
      });
    }
  };
}
