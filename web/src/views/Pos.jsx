// Counter / POS: staff take walk-in, phone and table orders that go straight to the kitchen board.
import { nowLocal } from "../lib/store.js";
import React, { useState } from "react";
import { priceOrder, placeOrder, totals, money, PAY_METHODS, findCustomer, loyaltyGoal, markPaid } from "../lib/cafe.js";
import { Art, Pill, Empty } from "../ui.jsx";
import { ItemSheet } from "./Guest.jsx";

export default function Pos({ ws, update, now, toast, go }) {
  const [cat, setCat] = useState(ws.categories[0]?.id || "all");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState([]);
  const [open, setOpen] = useState(null);
  const [type, setType] = useState("takeaway");
  const [table, setTable] = useState(ws.tables[0]?.id || "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [payNow, setPayNow] = useState(true);
  const [method, setMethod] = useState("Card");
  const [tip, setTip] = useState(0);
  const [errors, setErrors] = useState([]);
  const fmt = (n) => money(n, ws.cafe);
  const items = ws.items.filter((i) => (q ? (i.name + " " + i.desc).toLowerCase().includes(q.toLowerCase()) : i.catId === cat));
  const t = totals(ws.cafe, cart, { pct: tip });
  const cust = findCustomer(ws, phone);

  const add = (line) => {
    setCart((c) => {
      const key = line.itemId + "|" + line.options.slice().sort().join(",") + "|" + line.note;
      const hit = c.find((x) => x.key === key);
      return hit ? c.map((x) => (x === hit ? { ...x, qty: x.qty + line.qty } : x)) : [...c, { ...line, key }];
    });
    setOpen(null);
  };
  const quick = (i) => {
    if (!i.available) return;
    const needs = (i.modGroups || []).some((g) => ws.modGroups.find((m) => m.id === g));
    if (needs) return setOpen(i);
    add({ itemId: i.id, name: i.name, icon: i.icon, qty: 1, options: [], mods: [], unit: i.price, note: "" });
  };
  const setQty = (k, d) => setCart((c) => c.flatMap((l) => (l.key === k ? (l.qty + d <= 0 ? [] : [{ ...l, qty: l.qty + d }]) : [l])));
  const reset = () => { setCart([]); setName(""); setPhone(""); setNote(""); setTip(0); setErrors([]); };

  const send = () => {
    const req = { type, table: type === "dine_in" ? table : null, lines: cart.map((l) => ({ itemId: l.itemId, qty: l.qty, options: l.options, note: l.note })), tipPct: tip, customer: { name: name.trim() || cust?.name || "", phone: phone.trim() }, note };
    const p = priceOrder(ws, req);
    if (!p.ok) return setErrors(p.errors);
    let no;
    update((w) => {
      const o = placeOrder(w, priceOrder(w, req).order, { at: nowLocal(), source: "pos" });
      if (payNow) markPaid(w, o, method, o.at);
      no = o.no;
    }, "Counter order placed");
    toast(`Order sent to the kitchen${payNow ? ` · paid by ${method}` : ""}`);
    reset();
  };

  return (
    <div className="pos">
      <section className="card pos-menu">
        <div className="filters">
          <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" aria-label="Search items" />
        </div>
        {!q && <div className="chips">{ws.categories.map((c) => <button key={c.id} className={`chip ${cat === c.id ? "on" : ""}`} onClick={() => setCat(c.id)}>{c.icon} {c.name}</button>)}</div>}
        <div className="pos-grid">
          {items.map((i) => (
            <button key={i.id} className={`pos-item ${i.available ? "" : "off"}`} onClick={() => quick(i)} disabled={!i.available}>
              <Art item={i} size={54} round={14} />
              <b>{i.name}</b>
              <span>{i.available ? fmt(i.price) : "Sold out"}</span>
              {i.stock != null && i.stock !== "" && i.available && Number(i.stock) <= 5 && <small className="t-warn">{i.stock} left</small>}
            </button>
          ))}
          {items.length === 0 && <Empty icon="🔎" text="No items found." />}
        </div>
      </section>

      <section className="card pos-ticket">
        <div className="card-head"><h3>Current order</h3>{cart.length > 0 && <button className="linkish" onClick={reset}>Clear</button>}</div>
        <div className="seg3 full">
          {[["takeaway", "🥡 Takeaway"], ["dine_in", "🍽️ Table"], ["pickup", "📞 Pickup"]].map(([k, l]) => <button key={k} className={type === k ? "on" : ""} onClick={() => setType(k)}>{l}</button>)}
        </div>
        {type === "dine_in" && <select value={table} onChange={(e) => setTable(e.target.value)} aria-label="Table">{ws.tables.map((tb) => <option key={tb.id} value={tb.id}>{tb.name} · {tb.area}</option>)}</select>}
        <div className="form2" style={{ marginTop: 8 }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer name" aria-label="Customer name" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (loyalty)" inputMode="tel" aria-label="Phone" />
        </div>
        {cust && <div className="loyal-mini">💛 {cust.name} · {cust.stamps}/{loyaltyGoal(ws)} stamps{cust.stamps >= loyaltyGoal(ws) ? " · free drink ready (use it when taking payment)" : ""}</div>}
        {cart.length === 0 ? <Empty icon="🧾" text="Tap items on the left to start an order." /> : (
          <ul className="pos-lines">
            {cart.map((l) => (
              <li key={l.key}>
                <span className="li-ic">{l.icon}</span>
                <div className="flex1"><b>{l.name}</b>{(l.mods?.length > 0 || l.note) && <small>{[...(l.mods || []).map((m) => m.name), l.note && `“${l.note}”`].filter(Boolean).join(" · ")}</small>}</div>
                <div className="g-qty sm"><button onClick={() => setQty(l.key, -1)} aria-label="Less">−</button><b>{l.qty}</b><button onClick={() => setQty(l.key, 1)} aria-label="More">+</button></div>
                <span className="pos-p">{fmt(l.unit * l.qty)}</span>
              </li>
            ))}
          </ul>
        )}
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the kitchen" aria-label="Order note" />
        <div className="row between" style={{ marginTop: 10 }}><span className="muted small">Tip</span><div className="seg3">{[0, 10, 15, 20].map((p) => <button key={p} className={tip === p ? "on" : ""} onClick={() => setTip(p)}>{p ? p + "%" : "None"}</button>)}</div></div>
        <dl className="totals">
          <dt>Subtotal</dt><dd>{fmt(t.subtotal)}</dd>
          {t.service > 0 && <><dt>Service</dt><dd>{fmt(t.service)}</dd></>}
          <dt>Tax ({ws.cafe.taxRate}%)</dt><dd>{fmt(t.tax)}</dd>
          {t.tip > 0 && <><dt>Tip</dt><dd>{fmt(t.tip)}</dd></>}
          <dt className="tot">Total</dt><dd className="tot">{fmt(t.total)}</dd>
        </dl>
        <label className="check"><input type="checkbox" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} /> Paid now</label>
        {payNow && <div className="chips">{PAY_METHODS.slice(0, 5).map((m) => <button key={m} className={`chip ${method === m ? "on" : ""}`} onClick={() => setMethod(m)}>{m}</button>)}</div>}
        {errors.length > 0 && <div className="warnbox">{errors.map((e) => <div key={e}>{e}</div>)}</div>}
        <button className="btn primary wide big" disabled={!cart.length} onClick={send}>Send to kitchen · {fmt(t.total)}</button>
        <button className="btn ghost wide" onClick={() => go("orders")}>View kitchen board →</button>
      </section>
      {open && <ItemSheet item={open} menu={ws} fmt={fmt} onClose={() => setOpen(null)} onAdd={add} />}
    </div>
  );
}
