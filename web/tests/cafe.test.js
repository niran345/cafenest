import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDemo } from "../src/lib/demo.js";
import {
  priceOrder, placeOrder, totals, resolveMods, setStatus, nextStatus, markPaid, tableState, mergeWorkspace, publicMenu, publicOrder,
  daySummary, topItems, rangeOrders, lowStock, findCustomer, loyaltyGoal, addCall, isLate, validWorkspace, money, round2,
} from "../src/lib/cafe.js";

const TODAY = "2026-12-10";
const fresh = () => { const ws = makeDemo(TODAY); ws.orders = []; ws.calls = []; ws.customers = []; return ws; };
const AT = `${TODAY}T10:00:00`;

test("demo café is valid and has a month of orders", () => {
  const ws = makeDemo(TODAY);
  assert.ok(validWorkspace(ws));
  assert.ok(ws.items.length >= 25 && ws.tables.length === 10);
  assert.ok(ws.orders.length > 1000);
  const nos = ws.orders.map((o) => o.no);
  assert.equal(new Set(nos).size, nos.length, "order numbers are unique");
  for (const o of ws.orders.slice(0, 200)) {
    const t = totals(ws.cafe, o.lines, { amount: o.tip });
    assert.equal(t.total, o.total, `order ${o.no} totals add up`);
  }
});

test("totals: subtotal, service, tax and tip", () => {
  const lines = [{ unit: 4.95, qty: 2 }, { unit: 3.25, qty: 1 }];
  assert.deepEqual(totals({ taxRate: 8.875, serviceCharge: 0 }, lines, { pct: 18 }), { subtotal: 13.15, service: 0, tax: 1.17, tip: 2.37, total: 16.69 });
  const t = totals({ taxRate: 10, serviceCharge: 10 }, [{ unit: 10, qty: 1 }], { amount: 2 });
  assert.deepEqual(t, { subtotal: 10, service: 1, tax: 1.1, tip: 2, total: 14.1 });
  assert.equal(totals({}, [{ unit: 5, qty: 1 }], { pct: -5 }).tip, 0);
});

test("modifiers: required, single choice, unknown options and prices", () => {
  const ws = fresh();
  const latte = ws.items.find((i) => i.id === "latte");
  assert.match(resolveMods(ws, latte, []).error, /size/i);
  assert.match(resolveMods(ws, latte, ["size-s", "size-l"]).error, /one size/i);
  assert.match(resolveMods(ws, latte, ["size-s", "nope"]).error, /unknown/i);
  const r = resolveMods(ws, latte, ["size-l", "milk-oat", "x-shot", "x-vanilla"]);
  assert.equal(r.mods.reduce((s, m) => s + m.price, 0), round2(1.1 + 0.75 + 1 + 0.6));
});

test("priceOrder uses menu prices and validates everything", () => {
  const ws = fresh();
  const ok = priceOrder(ws, { table: "T4", lines: [{ itemId: "latte", qty: 2, options: ["size-m", "milk-oat"], price: 0.01 }, { itemId: "croissant", qty: 1 }], tipPct: 15 });
  assert.ok(ok.ok);
  assert.equal(ok.order.type, "dine_in");
  assert.equal(ok.order.lines[0].unit, round2(4.95 + 0.6 + 0.75));
  assert.equal(ok.order.subtotal, round2((4.95 + 0.6 + 0.75) * 2 + 3.95));

  const bad = (req, re) => { const r = priceOrder(ws, req); assert.equal(r.ok, false); assert.ok(r.errors.some((e) => re.test(e)), r.errors.join(" | ")); };
  bad({ table: "T4", lines: [] }, /empty/);
  bad({ table: "ZZ", lines: [{ itemId: "espresso", qty: 1 }] }, /table/i);
  bad({ table: "T4", lines: [{ itemId: "ghost", qty: 1 }] }, /no longer/);
  bad({ table: "T4", lines: [{ itemId: "brownie", qty: 1 }] }, /sold out/);
  bad({ table: "T4", lines: [{ itemId: "espresso", qty: 0 }] }, /Quantity/);
  bad({ table: "T4", lines: [{ itemId: "espresso", qty: 99 }] }, /Quantity/);
  bad({ table: "T4", lines: [{ itemId: "bagel", qty: 2, options: ["warm-yes"] }, { itemId: "bagel", qty: 2 }] }, /Only 3/);
  bad({ table: "T4", lines: Array.from({ length: 41 }, () => ({ itemId: "espresso", qty: 1 })) }, /up to 40/);
  const pickup = priceOrder(ws, { lines: [{ itemId: "espresso", qty: 1 }], customer: { name: "<b>Sam</b>" } });
  assert.equal(pickup.order.type, "pickup");
  assert.equal(pickup.order.table, null);
  assert.ok(!pickup.order.customer.name.includes("<"));
});

test("placing an order takes stock and sells out at zero", () => {
  const ws = fresh();
  const p = priceOrder(ws, { table: "T1", lines: [{ itemId: "bagel", qty: 3, options: ["warm-yes"] }] });
  const o = placeOrder(ws, p.order, { at: AT });
  assert.equal(o.no, 101);
  assert.equal(o.status, "new");
  const bagel = ws.items.find((i) => i.id === "bagel");
  assert.equal(bagel.stock, 0);
  assert.equal(bagel.available, false);
  assert.ok(lowStock(ws).some((i) => i.id === "bagel"));
  setStatus(ws, o, "cancelled", AT);
  assert.equal(bagel.stock, 3, "cancelling puts stock back");
  assert.equal(bagel.available, true);
});

test("kitchen flow and late tickets", () => {
  const ws = fresh();
  const o = placeOrder(ws, priceOrder(ws, { table: "T2", lines: [{ itemId: "espresso", qty: 1 }] }).order, { at: AT });
  assert.equal(nextStatus("new"), "preparing");
  assert.equal(nextStatus("served"), null);
  setStatus(ws, o, "preparing", `${TODAY}T10:02:00`);
  assert.equal(o.statusAt.preparing, `${TODAY}T10:02:00`);
  assert.equal(isLate(o, `${TODAY}T10:11:00`), false);
  assert.equal(isLate(o, `${TODAY}T10:12:00`), true);
  setStatus(ws, o, "ready", AT);
  assert.equal(isLate(o, `${TODAY}T11:00:00`), false);
});

test("loyalty: stamps on payment and rewards", () => {
  const ws = fresh();
  const goal = loyaltyGoal(ws);
  let o;
  for (let i = 0; i < goal; i++) {
    o = placeOrder(ws, priceOrder(ws, { lines: [{ itemId: "espresso", qty: 1 }], customer: { name: "Sam", phone: "+1 (917) 555-0101" } }).order, { at: AT });
    markPaid(ws, o, "Card", AT);
  }
  const c = findCustomer(ws, "917-555-0101");
  assert.equal(c.stamps, goal);
  assert.equal(c.visits, goal);
  o = placeOrder(ws, priceOrder(ws, { lines: [{ itemId: "latte", qty: 1, options: ["size-s"] }], customer: { phone: "9175550101" } }).order, { at: AT });
  markPaid(ws, o, "Cash", AT, { redeem: true });
  assert.equal(c.stamps, 0);
  assert.equal(c.rewards, 1);
  assert.equal(o.reward, true);
});

test("tables: ordering, bill requests and staff calls", () => {
  const ws = fresh();
  const now = `${TODAY}T10:05:00`;
  assert.equal(tableState(ws, "T3", now).state, "free");
  const o = placeOrder(ws, priceOrder(ws, { table: "T3", lines: [{ itemId: "espresso", qty: 2 }] }).order, { at: AT });
  assert.equal(tableState(ws, "T3", now).state, "ordering");
  setStatus(ws, o, "served", now);
  assert.equal(tableState(ws, "T3", now).state, "eating");
  assert.equal(tableState(ws, "T3", now).due, o.total);
  addCall(ws, "T3", "bill", now);
  addCall(ws, "T3", "bill", now);
  assert.equal(ws.calls.length, 1, "repeat taps don't duplicate calls");
  assert.equal(tableState(ws, "T3", now).state, "bill");
  addCall(ws, "T3", "waiter", now);
  assert.equal(tableState(ws, "T3", now).state, "call");
  markPaid(ws, o, "Card", now);
  ws.calls.forEach((c) => (c.done = true));
  assert.equal(tableState(ws, "T3", now).state, "free");
});

test("merge keeps guest orders that a staff device has not seen", () => {
  const server = fresh();
  const staff = structuredClone(server);
  placeOrder(server, priceOrder(server, { table: "T1", lines: [{ itemId: "espresso", qty: 1 }] }).order, { at: AT, id: "guest-1" });
  const s = placeOrder(staff, priceOrder(staff, { lines: [{ itemId: "latte", qty: 1, options: ["size-s"] }] }).order, { at: AT, id: "staff-1" });
  const merged = mergeWorkspace(server, staff);
  assert.deepEqual(merged.orders.map((o) => o.id).sort(), ["guest-1", "staff-1"]);
  const newer = structuredClone(merged);
  setStatus(newer, newer.orders.find((o) => o.id === "guest-1"), "ready", `${TODAY}T10:09:00`);
  assert.equal(mergeWorkspace(merged, newer).orders.find((o) => o.id === "guest-1").status, "ready");
  assert.equal(mergeWorkspace(newer, merged).orders.find((o) => o.id === "guest-1").status, "ready", "newest update wins either way");
  assert.ok(s);
});

test("public menu hides costs and stock, public order hides customer details", () => {
  const ws = makeDemo(TODAY);
  const m = publicMenu(ws);
  assert.ok(m.items.every((i) => !("cost" in i) && !("stock" in i)));
  assert.equal(m.items.find((i) => i.id === "bagel").left, 3);
  assert.equal(m.items.find((i) => i.id === "espresso").left, null);
  const o = ws.orders.find((x) => x.customer?.phone);
  const p = publicOrder(o);
  assert.ok(!("customer" in p) && !("payMethod" in p));
});

test("stats: day summary and best sellers", () => {
  const ws = makeDemo(TODAY);
  const d = daySummary(ws, "2026-12-09");
  assert.ok(d.orders > 30 && d.sales > 300 && d.avg > 5);
  const top = topItems(rangeOrders(ws, "2026-11-11", TODAY), 3);
  assert.equal(top.length, 3);
  assert.ok(top[0].qty >= top[1].qty);
  assert.equal(money(1234.5, { currency: "USD", locale: "en-US" }), "$1,234.50");
});
