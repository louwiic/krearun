// Exercise the actual server actions against an isolated in-memory store, never production.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as orderImages from "../lib/order-images.ts";
import * as orderColors from "../lib/order-colors.ts";
import * as management from "../lib/order-management.ts";
import * as tracking from "../lib/order-tracking.ts";

function fixture() {
  const records = new Map();
  let authorized = true,
    mutations = 0,
    emailAccepted = true;
  const statusEmails = [];
  const store = {
    getProducts: async () => [],
    getInventoryColors: async () => [],
    ensureOrderManagementSchema: async () => {},
    getOrderById: async (id) => records.get(id) || null,
    getOrderBySourceId: async (source, sourceId) =>
      [...records.values()].find(
        (order) => order.source === source && order.sourceId === sourceId,
      ) || null,
    createOrder: async (input) => {
      const id = `test${String(records.size + 1).padStart(11, "0")}`;
      const order = {
        ...input,
        id,
        number: 1001 + records.size,
        updatedAt: "2026-09-09T01:00:00.000Z",
      };
      records.set(id, order);
      mutations++;
      return order;
    },
    updateManagedOrder: async (id, input) => {
      const order = { ...records.get(id), ...input };
      records.set(id, order);
      mutations++;
      return order;
    },
  };
  const mocks = {
    "@/lib/order-colors": orderColors,
    "@/lib/order-images": orderImages,
    "@/lib/order-tracking": tracking,
    "@/lib/auth": { isAdmin: async () => authorized },
    "@/lib/store": store,
    "@/lib/order-management": management,
    "@/lib/order-status-email": {
      sendOrderStatusChanged: async (order) => { statusEmails.push(order); return emailAccepted; },
    },
    "next/cache": { revalidatePath() {} },
    "next/navigation": {
      redirect(path) {
        throw new Error(`NEXT_REDIRECT:${path}`);
      },
    },
  };
  const source = ts.transpileModule(
    readFileSync(
      new URL("../app/admin/order-actions.ts", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText;
  const compiledModule = { exports: {} };
  const wrapper = vm.runInNewContext(
    `(function(require,module,exports){${source}\n})`,
    { FormData, File, console, Error },
  );
  wrapper(
    (name) => {
      if (mocks[name]) return mocks[name];
      if (name === "node:crypto") return { createHash: fakeHash };
      throw new Error(`Unexpected dependency: ${name}`);
    },
    compiledModule,
    compiledModule.exports,
  );
  function fakeHash() {
    return {
      update() {
        return this;
      },
      digest() {
        return "stable-test-hash";
      },
    };
  }
  return {
    actions: compiledModule.exports,
    records,
    store,
    setAuthorized(value) {
      authorized = value;
    },
    setEmailAccepted(value) { emailAccepted = value; },
    mutations: () => mutations,
    statusEmails,
  };
}
function upload(text, confirm = false) {
  const data = new FormData();
  data.set("file", new File([text], "orders.csv", { type: "text/csv" }));
  if (confirm) data.set("confirm", "on");
  return data;
}
const csv =
  "id,client,production,statutPaiement,total,acompte,createdAt\na1,Test,prêt,acompte,45,10,2026-09-08\na2,Second,terminé,payé,17,0,2026-09-07";

test("all new server actions require admin before reading or writing", async () => {
  const f = fixture();
  f.setAuthorized(false);
  await assert.rejects(
    () => f.actions.importCrmOrdersAction(upload(csv), true),
    /NEXT_REDIRECT/,
  );
  await assert.rejects(
    () => f.actions.quickOrderAction(new FormData()),
    /NEXT_REDIRECT/,
  );
  await assert.rejects(
    () => f.actions.bulkProductionAction([], "ready"),
    /NEXT_REDIRECT/,
  );
  await assert.rejects(
    () => f.actions.saveManualOrderAction({}, new FormData()),
    /NEXT_REDIRECT/,
  );
  assert.equal(f.mutations(), 0);
});
test("preview is read-only and repeated import is idempotent", async () => {
  const f = fixture();
  const preview = await f.actions.importCrmOrdersAction(upload(csv), true);
  assert.equal(preview.created, 2);
  assert.equal(preview.totalCents, 6200);
  assert.equal(f.mutations(), 0);
  assert.match(
    (await f.actions.importCrmOrdersAction(upload(csv), false)).error,
    /Confirme/,
  );
  const result = await f.actions.importCrmOrdersAction(
    upload(csv, true),
    false,
  );
  assert.equal(result.created, 2);
  assert.equal(result.error, undefined);
  const again = await f.actions.importCrmOrdersAction(upload(csv, true), false);
  assert.equal(again.created, 0);
  assert.equal(again.skipped, 2);
  assert.equal(f.mutations(), 2);
  const imported = [...f.records.values()];
  assert.equal(imported[0].amountPaidCents, 1000);
  assert.equal(imported[0].status, "ready");
  assert.equal(imported[1].amountPaidCents, 1700);
  assert.equal(imported[0].legacyData.id, "a1");
});
test("invalid rows are validated before the first import write", async () => {
  const f = fixture();
  const result = await f.actions.importCrmOrdersAction(
    upload(csv + "\na3,Third,inconnu,payé,17,0,2026-09-07", true),
    false,
  );
  assert.match(result.error, /Ligne 3/);
  assert.equal(f.mutations(), 0);
});
test("quick production edits preserve payment and stale edits are rejected", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const order = [...f.records.values()][0];
  const data = new FormData();
  Object.entries({
    id: order.id,
    updatedAt: order.updatedAt,
    kind: "production",
    value: "on_hold",
  }).forEach(([k, v]) => data.set(k, v));
  const result = await f.actions.quickOrderAction(data);
  assert.equal(result.error, undefined);
  assert.equal(f.records.get(order.id).status, "on_hold");
  assert.equal(f.statusEmails.length, 0);
  assert.equal(f.records.get(order.id).amountPaidCents, 1000);
  assert.equal(f.records.get(order.id).paymentStatus, "deposit");
  data.set("value", "ready");
  data.set("notifyCustomer", "on");
  f.records.set(order.id, {
    ...f.records.get(order.id),
    email: "client@example.com",
  });
  assert.match(
    (await f.actions.quickOrderAction(data)).message,
    /E-mail envoyé/,
  );
  assert.equal(f.statusEmails.length, 1);
  data.set("updatedAt", "outdated");
  assert.match((await f.actions.quickOrderAction(data)).error, /Actualise/);
  f.records.set(order.id, { ...order, source: "web" });
  data.set("updatedAt", order.updatedAt);
  data.set("kind", "payment");
  data.set("value", "unpaid");
  assert.match((await f.actions.quickOrderAction(data)).error, /Stripe/);
});
test("bulk update validates IDs before writes and retains amounts", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const ids = [...f.records.keys()];
  const before = f.mutations();
  assert.match(
    (await f.actions.bulkProductionAction([...ids, "invalid"], "ready")).error,
    /invalide/,
  );
  assert.equal(f.mutations(), before);
  assert.equal(
    (await f.actions.bulkProductionAction(ids, "ready")).error,
    undefined,
  );
  assert.ok([...f.records.values()].every((order) => order.status === "ready"));
  assert.equal([...f.records.values()][0].amountPaidCents, 1000);
});

test("shipping saves a pasted tracking number before notifying the customer, preserving payment", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const order = [...f.records.values()][0];
  f.records.set(order.id, { ...order, email: "client@example.invalid" });
  const data = new FormData();
  for (const [key, value] of Object.entries({ id: order.id, updatedAt: order.updatedAt, kind: "production", value: "shipped", trackingNumber: " 9a 0093911006\u00a01 ", notifyCustomer: "on" })) data.set(key, value);
  assert.match((await f.actions.quickOrderAction(data)).message, /E-mail envoyé/);
  assert.equal(f.records.get(order.id).trackingNumber, "9A00939110061");
  assert.equal(f.statusEmails[0].trackingNumber, "9A00939110061");
  assert.equal(f.records.get(order.id).amountPaidCents, order.amountPaidCents);
  assert.equal(f.records.get(order.id).paymentStatus, order.paymentStatus);
});

test("shipping can save a tracking number without email, and other statuses preserve it", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const order = [...f.records.values()][0];
  const data = new FormData();
  for (const [key, value] of Object.entries({ id: order.id, updatedAt: order.updatedAt, kind: "production", value: "shipped", trackingNumber: "9A00939110061" })) data.set(key, value);
  assert.equal((await f.actions.quickOrderAction(data)).error, undefined);
  assert.equal(f.statusEmails.length, 0);
  data.set("value", "delivered"); data.set("trackingNumber", "");
  assert.equal((await f.actions.quickOrderAction(data)).error, undefined);
  assert.equal(f.records.get(order.id).trackingNumber, "9A00939110061");
});

test("invalid tracking is rejected before saving or sending, including a bulk selection", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const orders = [...f.records.values()], before = f.mutations();
  const data = new FormData();
  for (const [key, value] of Object.entries({ id: orders[0].id, updatedAt: orders[0].updatedAt, kind: "production", value: "shipped", trackingNumber: "<script>alert(1)</script>", notifyCustomer: "on" })) data.set(key, value);
  assert.match((await f.actions.quickOrderAction(data)).error, /numéro de suivi/);
  const result = await f.actions.bulkProductionAction(orders.map(o => o.id), "shipped", true, { [orders[0].id]: "9A00939110061", [orders[1].id]: "invalid-url://bad" });
  assert.match(result.error, /numéro de suivi/);
  assert.equal(f.mutations(), before);
  assert.equal(f.statusEmails.length, 0);
});

test("bulk shipments keep each tracking number paired with its own order and email", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const orders = [...f.records.values()];
  for (const order of orders) f.records.set(order.id, { ...order, email: `${order.id}@example.invalid` });
  const result = await f.actions.bulkProductionAction(orders.map(o => o.id), "shipped", true, { [orders[0].id]: "9A 0093911006 1", [orders[1].id]: "9A 0093911005 4" });
  assert.match(result.message, /2 e-mail\(s\) envoyé/);
  assert.equal(f.records.get(orders[0].id).trackingNumber, "9A00939110061");
  assert.equal(f.records.get(orders[1].id).trackingNumber, "9A00939110054");
  assert.deepEqual(f.statusEmails.map(o => o.trackingNumber), ["9A00939110061", "9A00939110054"]);
});

test("an email provider rejection is reported while keeping the saved tracking number", async () => {
  const f = fixture();
  await f.actions.importCrmOrdersAction(upload(csv, true), false);
  const order = [...f.records.values()][0];
  f.records.set(order.id, { ...order, email: "client@example.invalid" });
  f.setEmailAccepted(false);
  const data = new FormData();
  for (const [key, value] of Object.entries({ id: order.id, updatedAt: order.updatedAt, kind: "production", value: "shipped", trackingNumber: "9A00939110061", notifyCustomer: "on" })) data.set(key, value);
  assert.match((await f.actions.quickOrderAction(data)).message, /n’a pas pu être envoyé/);
  assert.equal(f.records.get(order.id).trackingNumber, "9A00939110061");
});

test("manual photos are saved without changing items or payments, and unsafe addresses are rejected", async () => {
  const f = fixture();
  const data = new FormData();
  for (const [key, value] of Object.entries({ name: "Test photo", status: "pending", orderedAt: "2026-10-20", total: "45", paymentStatus: "unpaid", productImage: "/products/lampe.webp" })) data.set(key, value);
  await assert.rejects(() => f.actions.saveManualOrderAction({}, data), /NEXT_REDIRECT/);
  const saved = [...f.records.values()][0];
  assert.equal(saved.productImage, "/products/lampe.webp");
  assert.equal(saved.items.length, 0);
  assert.equal(saved.totalCents, 4500);
  assert.equal(saved.amountPaidCents, 0);
  const before = f.mutations();
  data.set("productImage", "javascript:alert(1)");
  assert.match((await f.actions.saveManualOrderAction({}, data)).error, /photo invalide/);
  assert.equal(f.mutations(), before);
});

test("relancer et traiter une sélection conserve les statuts et ne contacte aucun client", async () => {
  const { actions, store, records, statusEmails, setAuthorized } = fixture();
  const order = await store.createOrder({ status: "ready", paymentStatus: "deposit" });
  setAuthorized(false);
  await assert.rejects(actions.setOrderFollowUpAction([order.id], true), /login/);
  setAuthorized(true);
  for (const flag of [true, true, false]) {
    const result = await actions.setOrderFollowUpAction([order.id, order.id], flag);
    assert.ok(result.message);
    assert.deepEqual(records.get(order.id), { ...order, needsFollowUp: flag });
  }
  assert.equal(statusEmails.length, 0);
});

test("editing readiness marks and unmarks individual lines of the same product", async () => {
  const f = fixture();
  const item = { productId: "cube", name: "Cube", quantity: 1, color: "Vert" };
  const order = await f.store.createOrder({ source: "web", status: "pending", paymentStatus: "paid",
    orderedAt: "2026-12-19", totalCents: 1000, amountPaidCents: 1000, items: [item, item] });
  const data = new FormData();
  for (const [key, value] of Object.entries({ id: order.id, updatedAt: order.updatedAt, name: "Test",
    status: order.status, orderedAt: order.orderedAt, editReady_0: "1", editReady_1: "1", ready_1: "on" })) data.set(key, value);
  for (const ready of [true, false]) {
    if (!ready) data.delete("ready_1");
    await assert.rejects(() => f.actions.saveManualOrderAction({}, data), /NEXT_REDIRECT/);
    const saved = f.records.get(order.id);
    assert.equal(saved.items[0].ready, false);
    assert.equal(saved.items[1].ready, ready);
    assert.equal(saved.status, "pending");
  }
});
