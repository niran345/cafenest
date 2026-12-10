// CafeNest core rules: menu, pricing, orders, stock, loyalty and stats.
// Shared by the web app, the zero-dependency Node API (mock-api) and the tests.
// The Spring Boot API (backend/) implements the same pricing and validation rules.

export const ORDER_FLOW = ["new", "preparing", "ready", "served"];
export const STATUS_LABEL = { new: "New", preparing: "Preparing", ready: "Ready", served: "Served", cancelled: "Cancelled" };
export const STATUS_TONE = { new: "warn", preparing: "info", ready: "ok", served: "muted", cancelled: "bad" };
export const TYPE_LABEL = { dine_in: "Dine-in", takeaway: "Takeaway", pickup: "Pickup" };
export const PAY_METHODS = ["Card", "Cash", "Apple Pay", "Google Pay", "Gift card", "Other"];
export const TAGS = { vegan: "🌱 Vegan", vegetarian: "🥕 Vegetarian", gf: "🌾 Gluten-free", popular: "🔥 Popular", new: "✨ New", spicy: "🌶️ Spicy", decaf: "☁️ Decaf option" };
export const ALLERGENS = { milk: "Milk", egg: "Egg", gluten: "Gluten", nuts: "Tree nuts", peanuts: "Peanuts", soy: "Soy", sesame: "Sesame", fish: "Fish" };
export const LOW_STOCK = 5;
export const LATE_MIN = 12;
export const LIMITS = { lines: 40, qty: 20, note: 200, name: 60 };

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const byId = (list, id) => (list || []).find((x) => x.id === id) || null;
export const uid = (p = "x") => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function money(n, cafe = {}) {
  try { return new Intl.NumberFormat(cafe.locale || "en-US", { style: "currency", currency: cafe.currency || "USD" }).format(Number(n) || 0); }
  catch { return `$${(Number(n) || 0).toFixed(2)}`; }
}

// ---------- pricing ----------
/** Resolve the modifier options chosen for an item. Returns { mods, error }. */
export function resolveMods(ws, item, optionIds = []) {
  const groups = (item.modGroups || []).map((gid) => byId(ws.modGroups, gid)).filter(Boolean);
  const chosen = new Set(optionIds);
  const mods = [];
  for (const g of groups) {
    const picked = (g.options || []).filter((o) => chosen.has(o.id));
    for (const o of picked) chosen.delete(o.id);
    if (!g.multi && picked.length > 1) return { error: `Choose one ${g.name.toLowerCase()} for ${item.name}.` };
    if (g.required && picked.length === 0) return { error: `Choose a ${g.name.toLowerCase()} for ${item.name}.` };
    for (const o of picked) mods.push({ group: g.name, optionId: o.id, name: o.name, price: round2(o.price || 0) });
  }
  if (chosen.size) return { error: `Unknown option for ${item.name}.` };
  return { mods };
}

export const lineUnit = (price, mods = []) => round2(Number(price || 0) + mods.reduce((s, m) => s + Number(m.price || 0), 0));

/** Totals for priced lines. tip is either { pct } (of subtotal) or { amount }. */
export function totals(cafe, lines, tip = {}) {
  const subtotal = round2(lines.reduce((s, l) => s + l.unit * l.qty, 0));
  const service = round2(subtotal * (Number(cafe.serviceCharge) || 0) / 100);
  const tax = round2((subtotal + service) * (Number(cafe.taxRate) || 0) / 100);
  const tipAmt = tip.amount != null ? round2(Math.max(0, Number(tip.amount) || 0)) : round2(subtotal * Math.max(0, Number(tip.pct) || 0) / 100);
  return { subtotal, service, tax, tip: tipAmt, total: round2(subtotal + service + tax + tipAmt) };
}

/**
 * Validate and price an order request from a guest phone, kiosk or the counter.
 * req: { table, type, lines: [{ itemId, qty, options: [optionId], note }], tipPct, tipAmount, customer: {name, phone}, note }
 * Prices always come from the menu, never from the request.
 */
export function priceOrder(ws, req) {
  const errors = [];
  const cafe = ws.cafe || {};
  const list = Array.isArray(req?.lines) ? req.lines : [];
  if (!list.length) errors.push("Your order is empty.");
  if (list.length > LIMITS.lines) errors.push(`Orders can have up to ${LIMITS.lines} lines.`);
  const type = ["dine_in", "takeaway", "pickup"].includes(req?.type) ? req.type : req?.table ? "dine_in" : "pickup";
  let table = null;
  if (type === "dine_in") {
    table = byId(ws.tables, String(req?.table || ""));
    if (!table) errors.push("Unknown table. Please scan the QR code on your table again.");
  }
  const want = {};
  const lines = [];
  for (const raw of list.slice(0, LIMITS.lines)) {
    const item = byId(ws.items, raw?.itemId);
    const qty = Math.floor(Number(raw?.qty));
    if (!item) { errors.push("An item in your order is no longer on the menu."); continue; }
    if (!item.available) { errors.push(`${item.name} is sold out.`); continue; }
    if (!(qty >= 1 && qty <= LIMITS.qty)) { errors.push(`Quantity for ${item.name} must be 1–${LIMITS.qty}.`); continue; }
    const r = resolveMods(ws, item, Array.isArray(raw.options) ? raw.options.map(String) : []);
    if (r.error) { errors.push(r.error); continue; }
    want[item.id] = (want[item.id] || 0) + qty;
    lines.push({ itemId: item.id, name: item.name, icon: item.icon, qty, unit: lineUnit(item.price, r.mods), mods: r.mods, note: clean(raw.note, LIMITS.note), catId: item.catId });
  }
  for (const [id, q] of Object.entries(want)) {
    const it = byId(ws.items, id);
    if (it.stock != null && it.stock !== "" && q > Number(it.stock)) errors.push(`Only ${it.stock} × ${it.name} left.`);
  }
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  const t = totals(cafe, lines, req?.tipAmount != null ? { amount: req.tipAmount } : { pct: req?.tipPct });
  return {
    ok: true,
    order: {
      type, table: table ? table.id : null, lines, ...t,
      customer: { name: clean(req?.customer?.name, LIMITS.name), phone: clean(req?.customer?.phone, 30) },
      note: clean(req?.note, LIMITS.note),
    },
  };
}

const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);

/** Store a priced order in the workspace, take stock and return the saved order. */
export function placeOrder(ws, priced, { at, source = "qr", id, paid = false, payMethod = "" } = {}) {
  ws.orders ||= [];
  const no = nextOrderNo(ws);
  const order = {
    id: id || uid("o"), no, at, source, status: "new", statusAt: { new: at }, updatedAt: at,
    paid, payMethod: paid ? payMethod : "", paidAt: paid ? at : "", ...priced,
  };
  ws.orders.unshift(order);
  for (const l of order.lines) takeStock(ws, l.itemId, l.qty);
  if (order.customer?.phone) touchCustomer(ws, order.customer, at);
  return order;
}

export function nextOrderNo(ws) {
  const max = (ws.orders || []).reduce((m, o) => Math.max(m, Number(o.no) || 0), 100);
  return max + 1;
}

export function takeStock(ws, itemId, qty) {
  const it = byId(ws.items, itemId);
  if (!it || it.stock == null || it.stock === "") return;
  it.stock = Math.max(0, Number(it.stock) - qty);
  if (it.stock === 0) it.available = false;
}
export function returnStock(ws, order) {
  for (const l of order.lines || []) {
    const it = byId(ws.items, l.itemId);
    if (it && it.stock != null && it.stock !== "") { it.stock = Number(it.stock) + l.qty; if (it.stock > 0 && it.soldOutAuto !== false) it.available = true; }
  }
}

/** Move an order along the kitchen flow (or cancel it). */
export function setStatus(ws, order, status, at) {
  if (!STATUS_LABEL[status] || order.status === status) return order;
  if (status === "cancelled" && order.status !== "cancelled") returnStock(ws, order);
  order.status = status;
  order.statusAt = { ...(order.statusAt || {}), [status]: at };
  order.updatedAt = at;
  return order;
}
export const nextStatus = (s) => ORDER_FLOW[ORDER_FLOW.indexOf(s) + 1] || null;

export function markPaid(ws, order, method, at, { redeem = false } = {}) {
  order.paid = true; order.payMethod = method; order.paidAt = at; order.updatedAt = at;
  const c = order.customer?.phone ? findCustomer(ws, order.customer.phone) : null;
  if (c) {
    c.spent = round2((c.spent || 0) + order.total);
    if (redeem && c.stamps >= loyaltyGoal(ws)) { c.stamps -= loyaltyGoal(ws); c.rewards = (c.rewards || 0) + 1; order.reward = true; }
    else c.stamps = (c.stamps || 0) + 1;
    c.updatedAt = at;
  }
  return order;
}

export const elapsedMin = (order, nowIso) => Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(order.at)) / 60000));
export const isOpen = (o) => o.status !== "served" && o.status !== "cancelled";
export const isLate = (o, nowIso) => (o.status === "new" || o.status === "preparing") && elapsedMin(o, nowIso) >= LATE_MIN;

// ---------- loyalty ----------
export const normPhone = (p) => String(p || "").replace(/\D/g, "").slice(-10);
export const loyaltyGoal = (ws) => Math.max(2, Number(ws.cafe?.loyaltyGoal) || 9);
export const findCustomer = (ws, phone) => { const n = normPhone(phone); return n ? (ws.customers || []).find((c) => normPhone(c.phone) === n) || null : null; };
export function touchCustomer(ws, { name, phone }, at) {
  ws.customers ||= [];
  let c = findCustomer(ws, phone);
  if (!c) { c = { id: uid("c"), name: name || "Guest", phone, stamps: 0, rewards: 0, visits: 0, spent: 0, joined: at.slice(0, 10) }; ws.customers.push(c); }
  if (name && (!c.name || c.name === "Guest")) c.name = name;
  c.visits = (c.visits || 0) + 1; c.lastVisit = at.slice(0, 10); c.updatedAt = at;
  return c;
}

// ---------- tables ----------
/** free · ordering · eating · bill · call */
export function tableState(ws, tableId, nowIso) {
  const calls = (ws.calls || []).filter((c) => c.table === tableId && !c.done);
  const open = (ws.orders || []).filter((o) => o.table === tableId && o.status !== "cancelled" && (!o.paid || isOpen(o)) && o.at.slice(0, 10) === nowIso.slice(0, 10));
  const unpaid = open.filter((o) => !o.paid);
  const due = round2(unpaid.reduce((s, o) => s + o.total, 0));
  let state = "free";
  if (open.length) state = open.some(isOpen) ? "ordering" : "eating";
  if (calls.some((c) => c.kind === "bill")) state = "bill";
  if (calls.some((c) => c.kind === "waiter")) state = "call";
  return { state, open, unpaid, due, calls, since: open.length ? open[open.length - 1].at : null };
}
export const TABLE_STATE = { free: ["Free", "muted"], ordering: ["Order in progress", "warn"], eating: ["Seated", "info"], bill: ["Wants the bill", "ok"], call: ["Calling staff", "bad"] };

// ---------- stats ----------
const dayOf = (o) => o.at.slice(0, 10);
export const salesOrders = (ws) => (ws.orders || []).filter((o) => o.status !== "cancelled");

export function daySummary(ws, day) {
  const os = salesOrders(ws).filter((o) => dayOf(o) === day);
  const sales = round2(os.reduce((s, o) => s + o.subtotal, 0));
  const tips = round2(os.reduce((s, o) => s + (o.tip || 0), 0));
  return { day, orders: os.length, sales, tips, tax: round2(os.reduce((s, o) => s + o.tax, 0)), avg: os.length ? round2(sales / os.length) : 0, items: os.reduce((s, o) => s + o.lines.reduce((a, l) => a + l.qty, 0), 0) };
}

export function rangeOrders(ws, from, to) { return salesOrders(ws).filter((o) => dayOf(o) >= from && dayOf(o) <= to); }

export function topItems(orders, n = 5) {
  const m = {};
  for (const o of orders) for (const l of o.lines) { const k = l.itemId; m[k] ||= { itemId: k, name: l.name, icon: l.icon, qty: 0, sales: 0 }; m[k].qty += l.qty; m[k].sales = round2(m[k].sales + l.unit * l.qty); }
  return Object.values(m).sort((a, b) => b.qty - a.qty || b.sales - a.sales).slice(0, n);
}
export function byCategory(ws, orders) {
  const m = {};
  for (const o of orders) for (const l of o.lines) { const c = byId(ws.categories, l.catId || byId(ws.items, l.itemId)?.catId); const k = c?.name || "Other"; m[k] ||= { name: k, icon: c?.icon || "•", sales: 0, qty: 0 }; m[k].sales = round2(m[k].sales + l.unit * l.qty); m[k].qty += l.qty; }
  return Object.values(m).sort((a, b) => b.sales - a.sales);
}
export function byHour(orders) {
  const h = Array.from({ length: 24 }, (_, i) => ({ hour: i, orders: 0, sales: 0 }));
  for (const o of orders) { const i = Number(o.at.slice(11, 13)); if (h[i]) { h[i].orders++; h[i].sales = round2(h[i].sales + o.subtotal); } }
  return h;
}
export function byMethod(orders) {
  const m = {};
  for (const o of orders) { if (!o.paid) continue; const k = o.payMethod || "Other"; m[k] = round2((m[k] || 0) + o.total); }
  return Object.entries(m).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}
export function lastDays(ws, today, n = 7) {
  const out = [];
  const d = new Date(today + "T12:00:00");
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); const k = iso(x); out.push({ key: k, label: x.toLocaleDateString("en-US", { weekday: "short" }), total: daySummary(ws, k).sales }); }
  return out;
}
export const lowStock = (ws) => (ws.items || []).filter((i) => i.stock != null && i.stock !== "" && Number(i.stock) <= LOW_STOCK).sort((a, b) => a.stock - b.stock);
export const soldOut = (ws) => (ws.items || []).filter((i) => !i.available);
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ---------- guest menu (what the public endpoint exposes) ----------
export function publicMenu(ws) {
  const c = ws.cafe || {};
  return {
    cafe: { name: c.name, tagline: c.tagline, currency: c.currency, locale: c.locale, taxRate: c.taxRate, serviceCharge: c.serviceCharge, tips: c.tips, hours: c.hours, phone: c.phone, address: c.address, wifi: c.wifi, loyaltyGoal: loyaltyGoal(ws) },
    categories: ws.categories || [],
    items: (ws.items || []).map(({ cost, stock, ...it }) => ({ ...it, left: stock != null && stock !== "" && Number(stock) <= LOW_STOCK ? Number(stock) : null })),
    modGroups: ws.modGroups || [],
    tables: (ws.tables || []).map(({ id, name }) => ({ id, name })),
  };
}
/** What a guest can see about their own order. */
export const publicOrder = (o) => ({ id: o.id, no: o.no, status: o.status, statusAt: o.statusAt, table: o.table, type: o.type, lines: o.lines.map(({ name, qty, unit, mods, icon }) => ({ name, qty, unit, mods, icon })), subtotal: o.subtotal, service: o.service, tax: o.tax, tip: o.tip, total: o.total, paid: o.paid, at: o.at });

export function addCall(ws, table, kind, at) {
  ws.calls ||= [];
  const open = ws.calls.find((c) => c.table === table && c.kind === kind && !c.done);
  if (open) return open;
  const c = { id: uid("k"), table, kind, at, done: false, updatedAt: at };
  ws.calls.unshift(c);
  ws.calls = ws.calls.slice(0, 300);
  return c;
}

// ---------- multi-device sync ----------
/**
 * Merge two copies of the café. Orders, calls and customers are merged by id (the newest
 * updatedAt wins), so a guest order that reached the server is never lost when a staff
 * device saves. Everything else (menu, tables, settings) comes from `incoming`.
 */
export function mergeWorkspace(base, incoming) {
  if (!base) return incoming;
  const out = { ...incoming };
  for (const k of ["orders", "calls", "customers"]) {
    const map = new Map();
    for (const x of base[k] || []) map.set(x.id, x);
    for (const x of incoming[k] || []) { const old = map.get(x.id); if (!old || String(x.updatedAt || x.at || "") >= String(old.updatedAt || old.at || "")) map.set(x.id, x); }
    out[k] = [...map.values()];
    if (k === "orders" || k === "calls") out[k].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  return out;
}

export function validWorkspace(ws) {
  return !!ws && typeof ws === "object" && !Array.isArray(ws) && ws.cafe && typeof ws.cafe === "object" && Array.isArray(ws.items) && Array.isArray(ws.categories);
}
