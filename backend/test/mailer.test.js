import assert from "node:assert/strict";
import test from "node:test";
import { buildInvitationEmail, escapeHtml } from "../src/mailer.js";

test("escapeHtml neutralises markup characters", () => {
  assert.equal(escapeHtml(`<b>"Tom" & 'Jerry'</b>`), "&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;");
});

test("invitation email does not render workspace names as HTML", () => {
  const email = buildInvitationEmail({
    workspaceName: `<a href="https://evil.example">Click</a>`,
    invitationUrl: "https://relay.example/invite/abc123"
  });
  assert.ok(!email.html.includes("evil.example\">"));
  assert.ok(email.html.includes("&lt;a href=&quot;https://evil.example&quot;&gt;Click&lt;/a&gt;"));
  assert.ok(email.html.includes(`href="https://relay.example/invite/abc123"`));
});

const BASE_EMAIL = { workspaceName: "Team", invitationUrl: "https://relay.example/invite/abc123" };

test("invitation note is HTML-escaped before newlines become <br>", () => {
  const email = buildInvitationEmail({
    ...BASE_EMAIL,
    note: "Hi!\n<script>alert(1)</script>\r\nSee you",
    inviterName: "<b>Ana</b>"
  });
  assert.ok(!email.html.includes("<script>"));
  assert.ok(email.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(email.html.includes("Hi!<br>&lt;script&gt;alert(1)&lt;/script&gt;<br>See you"));
  assert.ok(!email.html.includes("&lt;br&gt;"));
  assert.ok(email.html.includes("&lt;b&gt;Ana&lt;/b&gt;"));
  assert.ok(email.text.includes("Message from <b>Ana</b>:\nHi!"));
});

test("an empty or missing note produces exactly the email without a note", () => {
  const withoutNote = buildInvitationEmail(BASE_EMAIL);
  assert.deepEqual(buildInvitationEmail({ ...BASE_EMAIL, note: "", inviterName: "Ana" }), withoutNote);
  assert.deepEqual(buildInvitationEmail({ ...BASE_EMAIL, note: "   \n ", inviterName: "Ana" }), withoutNote);
  assert.ok(!withoutNote.html.includes("blockquote"));
  assert.ok(!withoutNote.text.includes("Message from"));
});

test("the note never appears in the subject line", () => {
  const email = buildInvitationEmail({ ...BASE_EMAIL, note: "Urgent: reset your password\r\nBcc: victim@example.com", inviterName: "Ana" });
  assert.equal(email.subject, "You've been invited to join Team on Relay");
  assert.ok(!email.subject.includes("Urgent"));
});

test("a missing inviter name falls back to 'A teammate'", () => {
  const email = buildInvitationEmail({ ...BASE_EMAIL, note: "Welcome aboard" });
  assert.ok(email.text.includes("Message from A teammate:\nWelcome aboard"));
  assert.ok(email.html.includes("Message from <strong>A teammate</strong>:"));
});
