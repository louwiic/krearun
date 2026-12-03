import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { mailingContacts, newsletterCampaignContacts, newsletterRecipients } from "../lib/newsletter-targeting.ts";
import { loadTs } from "./load-ts.mjs";

const { sendResendBroadcast } = loadTs(new URL("../lib/resend-broadcast.ts", import.meta.url));

function action(broadcast, auth = async () => {}, sendTest = async () => true) {
  const source = readFileSync(new URL("../app/admin/actions.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("actions.ts", source, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "sendNewsletterAction");
  const js = ts.transpileModule(declaration.getText(ast).replace("export async", "async"), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const records = [
    { id: "1", email: "abonne@example.invalid", source: "newsletter", ignored: false },
    { id: "2", email: "ignore@example.invalid", source: "newsletter", ignored: true },
  ];
  const orders = [{ email: "client@example.invalid", status: "paid", orderedAt: "2026-01-01" }];
  return new Function("requireAdmin", "sendNewsletterBroadcast", "sendNewsletterEmail", "getNewsletterRecords", "getOrders", "mailingContacts", "newsletterCampaignContacts", "newsletterRecipients", `${js}; return sendNewsletterAction;`)(
    auth, broadcast, sendTest, async () => records, async () => orders, mailingContacts, newsletterCampaignContacts, newsletterRecipients,
  );
}
function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({ subject: "Newsletter test", html: "<p>Contenu de la newsletter</p>", recipientMode: "all", confirmed: "on" })) data.set(key, value);
  return data;
}
test("sends a single Broadcast for subscribed recipients and uses single email only for tests", async () => {
  const send = action(async recipients => {
    assert.deepEqual(recipients, ["abonne@example.invalid"]);
    return { id: "broadcast", recipients: recipients.length };
  });
  assert.equal((await send({}, form())).broadcastId, "broadcast");
  const testForm = form();
  testForm.set("recipientMode", "test");
  testForm.set("testEmail", "test@example.invalid");
  assert.match((await send({}, testForm)).success, /test@example.invalid/);
});
test("sending remains explicitly confirmed and admin-only", async () => {
  let count = 0;
  const send = action(async () => { count++; return true; });
  const data = form(); data.delete("confirmed");
  assert.match((await send({}, data)).error, /Confirmez/);
  const unauthorized = action(async () => { count++; }, async () => { throw new Error("unauthorized"); });
  await assert.rejects(unauthorized({}, form()), /unauthorized/);
  assert.equal(count, 0);
});

test("imports a single segment without reactivating unsubscribed contacts and queues one Broadcast", async () => {
  const calls = [];
  const response = (data) => Response.json(data);
  const fetchMock = async (input, options) => {
    const { pathname } = new URL(input);
    calls.push([options.method, pathname]);
    switch (pathname) {
      case "/contacts":
        return response({ data: [{ id: "contact", email: "optout@example.invalid", unsubscribed: true }], has_more: false });
      case "/usage":
        return response({ contacts: { used: 1, limit: 1000 }, segments: { used: 1, limit: 3 } });
      case "/segments":
        return response({ id: "segment" });
      case "/contacts/imports":
        assert.equal(await options.body.get("file").text(), 'Email\r\n"abonne@example.invalid"');
        assert.equal(options.body.get("column_map"), '{"email":"Email"}');
        assert.equal(options.body.get("segments"), '[{"id":"segment"}]');
        return response({ id: "import" });
      case "/contacts/imports/import":
        return response({ id: "import", status: "completed", counts: { failed: 0 } });
      case "/segments/segment/contacts":
        return response({ data: [{ id: "new", email: "abonne@example.invalid" }], has_more: false });
      case "/broadcasts":
        assert.match(JSON.parse(options.body).html, /RESEND_UNSUBSCRIBE_URL/);
        return response({ id: "broadcast" });
      case "/broadcasts/broadcast/send":
        return response({ id: "broadcast" });
      default:
        assert.fail(`Unexpected request ${pathname}`);
    }
  };
  const result = await sendResendBroadcast("key", {
    recipients: ["abonne@example.invalid", "ABONNE@example.invalid", "optout@example.invalid"],
    subject: "Newsletter",
    from: "boutique@example.invalid",
    html: '<a href="{{{RESEND_UNSUBSCRIBE_URL}}}">Se désabonner</a>',
  }, fetchMock, async () => {});
  assert.deepEqual(result, { id: "broadcast", recipients: 1 });
  assert.deepEqual(calls.filter(([, path]) => path.endsWith("/send")), [["POST", "/broadcasts/broadcast/send"]]);
  assert.ok(calls.every(([, path]) => path !== "/emails"));
});

test("cleans up the campaign segment and prevents sending when the import fails", async () => {
  const calls = [];
  const fixtures = new Map([
    ["/contacts", { data: [], has_more: false }],
    ["/usage", { contacts: { used: 0, limit: 1000 }, segments: { used: 1, limit: 3 } }],
    ["/segments", { id: "segment" }],
    ["/contacts/imports", { id: "import" }],
    ["/contacts/imports/import", { id: "import", status: "completed", counts: { failed: 1 } }],
  ]);
  await assert.rejects(sendResendBroadcast("key", {
    recipients: ["abonne@example.invalid"],
    subject: "Newsletter",
    from: "boutique@example.invalid",
    html: "Newsletter",
  }, async (url, options) => {
    const { pathname } = new URL(url);
    calls.push([options.method, pathname]);
    return options.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json(fixtures.get(pathname));
  }, async () => {}), /n’a pas importé toute la sélection/);
  assert.ok(calls.every(([, path]) => path !== "/broadcasts"));
  assert.deepEqual(calls.at(-1), ["DELETE", "/segments/segment"]);
});
