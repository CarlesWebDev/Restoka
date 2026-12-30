import { afterEach, expect, mock, test } from "bun:test";
import { sendMail, sentMails } from "./mail";

const mail = { to: "pemilik@example.test", subject: "Kode verifikasi Restoka", text: "Kode kamu: 123456." };
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  sentMails.length = 0;
});

test("without a key the mail is kept and nothing is sent", async () => {
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  const fetchMock = mock(() => Promise.resolve(new Response("{}")));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  await sendMail(mail);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(sentMails).toEqual([mail]);
});

test("with a key it posts to Resend", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.EMAIL_FROM = "Restoka <noreply@example.test>";
  const fetchMock = mock<(url: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(new Response("{}")),
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;

  await sendMail(mail);

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://api.resend.com/emails");
  expect(new Headers(init.headers).get("authorization")).toBe("Bearer re_test");
  expect(JSON.parse(init.body as string)).toEqual({
    from: "Restoka <noreply@example.test>",
    to: [mail.to],
    subject: mail.subject,
    text: mail.text,
  });
  expect(sentMails).toEqual([]);
});

test("a Resend error throws without the mail text", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.EMAIL_FROM = "Restoka <noreply@example.test>";
  globalThis.fetch = (() => Promise.resolve(new Response("boom", { status: 500 }))) as unknown as typeof fetch;

  const error = await sendMail(mail).catch((caught: Error) => caught);
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).toContain("500");
  expect((error as Error).message).not.toContain("123456");
});
