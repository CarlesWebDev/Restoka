export type Mail = { to: string; subject: string; text: string };

// Mails kept instead of sent when RESEND_API_KEY is not set (local dev and tests).
export const sentMails: Mail[] = [];

// Sends through the Resend HTTP API, so no mail library is needed. Never log a
// mail's text: it holds sign-in codes.
export async function sendMail(mail: Mail): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    sentMails.push(mail);
    console.warn("Mail skipped: no RESEND_API_KEY");
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text }),
  });
  if (!response.ok) throw new Error(`Resend failed with status ${response.status}`);
}
