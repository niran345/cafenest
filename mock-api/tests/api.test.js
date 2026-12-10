import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer } from "../server.js";
import { makeDemo } from "../../web/src/lib/demo.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cafenest-"));
let base, srv;
const KEY = "test-key";
const staff = { "content-type": "application/json", "x-api-key": KEY };
const j = (r) => r.json();

before(async () => {
  srv = createServer({ apiKey: KEY, dataDir: dir, now: () => new Date("2026-12-10T10:00:00"), guestLimit: 1000 });
  await new Promise((ok) => srv.listen(0, ok));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => srv.close());

test("health is open, staff routes need the key", async () => {
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
  assert.equal((await fetch(`${base}/api/workspace`)).status, 401);
  assert.equal((await fetch(`${base}/api/workspace`, { headers: { "x-api-key": "nope" } })).status, 401);
  assert.equal((await fetch(`${base}/api/workspace`, { headers: staff })).status, 404);
  assert.equal((await fetch(`${base}/api/public/menu`)).status, 404, "no café yet");
});

test("staff upload, guest menu, guest order, status and calls", async () => {
  const ws = makeDemo("2026-12-10");
  assert.equal((await fetch(`${base}/api/workspace`, { method: "PUT", headers: staff, body: JSON.stringify({ nope: 1 }) })).status, 400);
  assert.equal((await fetch(`${base}/api/workspace`, { method: "PUT", headers: staff, body: JSON.stringify(ws) })).status, 200);

  const menu = await fetch(`${base}/api/public/menu`).then(j);
  assert.equal(menu.cafe.name, "Brew & Bloom Café");
  assert.ok(menu.items.every((i) => i.cost === undefined && i.stock === undefined));

  const bad = await fetch(`${base}/api/public/orders`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ table: "T5", lines: [{ itemId: "brownie", qty: 1 }] }) });
  assert.equal(bad.status, 422);
  assert.match((await bad.json()).errors[0], /sold out/);

  const r = await fetch(`${base}/api/public/orders`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ table: "T5", lines: [{ itemId: "latte", qty: 2, options: ["size-l", "milk-oat"], unit: 0.01 }], tipPct: 20, customer: { name: "Ana", phone: "917 555 0199" } }) });
  assert.equal(r.status, 201);
  const o = await r.json();
  assert.equal(o.subtotal, 13.6, "server prices the order: (4.95+1.10+0.75)×2");
  assert.equal(o.status, "new");
  assert.equal(o.customer, undefined, "guest response has no customer details");

  const st = await fetch(`${base}/api/public/orders/${o.id}`).then(j);
  assert.equal(st.no, o.no);
  assert.equal((await fetch(`${base}/api/public/orders/nope`)).status, 404);

  assert.equal((await fetch(`${base}/api/public/calls`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ table: "T5", kind: "bill" }) })).status, 200);
  assert.equal((await fetch(`${base}/api/public/calls`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ table: "ZZ", kind: "bill" }) })).status, 400);

  // A staff device that saved an older copy must not wipe the guest order.
  const put = await fetch(`${base}/api/workspace`, { method: "PUT", headers: staff, body: JSON.stringify(ws) });
  assert.equal(put.status, 200);
  const after = await fetch(`${base}/api/workspace`, { headers: staff }).then(j);
  assert.ok(after.orders.some((x) => x.id === o.id), "guest order survives a stale staff save");
  assert.ok(after.calls.some((c) => c.table === "T5" && c.kind === "bill"));
  assert.ok(after.customers.some((c) => c.name === "Ana"));

  const sum = await fetch(`${base}/api/summary`, { headers: staff }).then(j);
  assert.ok(sum.openOrders >= 1 && sum.calls >= 1);
});

test("guest writes are rate limited and bodies are capped", async () => {
  const s2 = createServer({ dataDir: dir, guestLimit: 2 });
  await new Promise((ok) => s2.listen(0, ok));
  const b2 = `http://127.0.0.1:${s2.address().port}`;
  const call = () => fetch(`${b2}/api/public/calls`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ table: "T1", kind: "waiter" }) });
  assert.equal((await call()).status, 200);
  assert.equal((await call()).status, 200);
  assert.equal((await call()).status, 429);
  s2.close();
  const big = await fetch(`${base}/api/public/orders`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: "x".repeat(70000) }) }).catch(() => ({ status: 413 }));
  assert.equal(big.status, 413);
});
