// Guest menu: what customers see after scanning the QR code on their table
// (#order/T4), ordering for pickup (#order) or at a self-order kiosk (#kiosk).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { WS_KEY, loadWorkspace, saveWorkspace, nowLocal, runtimeApi, guestApi } from "../lib/store.js";
import { priceOrder, placeOrder, publicMenu, publicOrder, addCall, money, lineUnit, resolveMods, totals, TAGS, ALLERGENS, byId, ORDER_FLOW, STATUS_LABEL } from "../lib/cafe.js";
import { Art, fmtTime, Logo } from "../ui.jsx";

const api = runtimeApi();
const readLocal = () => { try { return JSON.parse(localStorage.getItem(WS_KEY) || "null") || loadWorkspace(); } catch { return loadWorkspace(); } };
const MINE = "cafenest-my-orders";

export default function Guest({ table: tableId, kiosk }) {
  const [menu, setMenu] = useState(() => (api ? null : publicMenu(readLocal())));
  const [err, setErr] = useState("");
  const [cat, setCat] = useState("all");
  const [diet, setDiet] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [cart, setCart] = useState([]);
  const [showCart, setShowCart] = useState(false);
  const [mine, setMine] = useState(() => { try { return JSON.parse(sessionStorage.getItem(MINE) || "[]"); } catch { return []; } });
  const [view, setView] = useState(mine.length && !kiosk ? "track" : "menu");
  const [flash, setFlash] = useState("");
  const sections = useRef({});

  useEffect(() => {
    if (!api) return;
    guestApi.menu(api).then(setMenu).catch(() => setErr("We couldn't load the menu. Check your connection and try again."));
  }, []);
  useEffect(() => { try { sessionStorage.setItem(MINE, JSON.stringify(mine)); } catch {} }, [mine]);
  useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(""), 3200); return () => clearTimeout(t); } }, [flash]);

  if (err) return <div className="guest"><div className="g-error"><Logo size={56} /><h2>Sorry!</h2><p>{err}</p><button className="btn primary" onClick={() => location.reload()}>Try again</button></div></div>;
  if (!menu) return <div className="guest"><div className="g-error"><Logo size={56} /><p className="muted">Loading the menu…</p></div></div>;

  const cafe = menu.cafe || {};
  const fmt = (n) => money(n, cafe);
  const table = tableId ? menu.tables.find((t) => t.id === tableId) : null;
  const badTable = tableId && !table;
  const items = menu.items.filter((i) => (cat === "all" || i.catId === cat) && (!diet || (i.tags || []).includes(diet)) && (!q || (i.name + " " + i.desc).toLowerCase().includes(q.toLowerCase())));
  const cats = menu.categories.filter((c) => items.some((i) => i.catId === c.id));
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const sub = cart.reduce((s, l) => s + l.unit * l.qty, 0);

  const add = (line) => {
    setCart((c) => {
      const key = line.itemId + "|" + line.options.slice().sort().join(",") + "|" + line.note;
      const hit = c.find((x) => x.key === key);
      return hit ? c.map((x) => (x === hit ? { ...x, qty: Math.min(20, x.qty + line.qty) } : x)) : [...c, { ...line, key }];
    });
    setOpen(null);
    setFlash(`Added ${line.qty} × ${line.name}`);
  };

  const call = async (kind) => {
    if (!table) return;
    try {
      if (api) await guestApi.call(api, table.id, kind);
      else { const ws = readLocal(); addCall(ws, table.id, kind, nowLocal()); saveWorkspace(ws); }
      setFlash(kind === "bill" ? "🧾 Thanks! We'll bring your bill." : "🙋 A team member is on the way.");
    } catch { setFlash("Couldn't reach the café. Please wave to a team member."); }
  };

  return (
    <div className={`guest ${kiosk ? "kiosk" : ""}`}>
      <header className="g-hero">
        <div className="g-hero-in">
          <div className="g-brand"><Logo size={44} /><div><h1>{cafe.name}</h1><p>{cafe.tagline}</p></div></div>
          <div className="g-meta">
            {table && <span className="g-table">🪑 {table.name}</span>}
            {!table && <span className="g-table">{kiosk ? "🛎️ Order here, pick up at the counter" : "🥡 Order ahead for pickup"}</span>}
            {cafe.hours && <span>🕘 {cafe.hours}</span>}
            {cafe.wifi && !kiosk && <span>📶 {cafe.wifi}</span>}
          </div>
          {badTable && <div className="g-warn">This table code isn't recognised. You can still order for pickup.</div>}
          <div className="g-actions">
            {table && <><button className="g-chip" onClick={() => call("waiter")}>🙋 Call staff</button><button className="g-chip" onClick={() => call("bill")}>🧾 Request bill</button></>}
            {mine.length > 0 && !kiosk && <button className="g-chip on" onClick={() => setView(view === "track" ? "menu" : "track")}>{view === "track" ? "📖 Menu" : `📍 My orders (${mine.length})`}</button>}
          </div>
        </div>
      </header>

      {view === "track" ? <Track mine={mine} fmt={fmt} onMore={() => setView("menu")} /> : (
        <>
          <div className="g-bar">
            <input className="g-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the menu…" aria-label="Search the menu" />
            <div className="g-cats" role="tablist">
              <button className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>All</button>
              {menu.categories.map((c) => <button key={c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>{c.icon} {c.name}</button>)}
            </div>
            <div className="g-diets">
              {["vegan", "vegetarian", "gf"].map((d) => <button key={d} className={diet === d ? "on" : ""} onClick={() => setDiet(diet === d ? "" : d)}>{TAGS[d]}</button>)}
            </div>
          </div>
          <div className="g-menu">
            {cats.length === 0 && <p className="muted center" style={{ padding: 40 }}>Nothing matches. Try another search.</p>}
            {cats.map((c) => (
              <section key={c.id} ref={(el) => (sections.current[c.id] = el)}>
                <h2 className="g-sec">{c.icon} {c.name}</h2>
                <div className="g-grid">
                  {items.filter((i) => i.catId === c.id).map((i) => (
                    <button key={i.id} className={`g-item ${i.available ? "" : "off"}`} onClick={() => i.available && setOpen(i)} disabled={!i.available}>
                      <Art item={i} size={88} round={18} />
                      <div className="g-item-txt">
                        <b>{i.name}</b>
                        <p>{i.desc}</p>
                        <div className="g-item-foot">
                          <span className="g-price">{fmt(i.price)}</span>
                          {!i.available ? <span className="g-tag bad">Sold out</span> : i.left != null ? <span className="g-tag warn">Only {i.left} left</span> : (i.tags || []).slice(0, 2).map((t) => <span key={t} className="g-tag">{TAGS[t]}</span>)}
                        </div>
                      </div>
                      {i.available && <span className="g-plus" aria-hidden="true">＋</span>}
                    </button>
                  ))}
                </div>
              </section>
            ))}
            <p className="g-foot muted">Prices exclude tax; {cafe.taxRate ? `${cafe.taxRate}% sales tax` : "tax"} is added at checkout. Ask a team member about allergens.{cafe.address ? ` · ${cafe.address}` : ""}</p>
          </div>
        </>
      )}

      {count > 0 && view === "menu" && <button className="g-cartbar" onClick={() => setShowCart(true)}><span className="g-count">{count}</span><span>View order</span><b>{fmt(sub)}</b></button>}
      {open && <ItemSheet item={open} menu={menu} fmt={fmt} onClose={() => setOpen(null)} onAdd={add} />}
      {showCart && <Checkout cart={cart} setCart={setCart} menu={menu} table={table} kiosk={kiosk} fmt={fmt} onClose={() => setShowCart(false)}
        onPlaced={(o) => { setCart([]); setShowCart(false); setMine((m) => [{ id: o.id, no: o.no }, ...m].slice(0, 10)); setView("track"); if (kiosk) setTimeout(() => { setMine([]); setView("menu"); }, 25000); }} />}
      {flash && <div className="g-toast" role="status">{flash}</div>}
    </div>
  );
}

export function ItemSheet({ item, menu, fmt, onClose, onAdd }) {
  const groups = (item.modGroups || []).map((g) => byId(menu.modGroups, g)).filter(Boolean);
  const [sel, setSel] = useState(() => groups.filter((g) => g.required).map((g) => g.options[0]?.id).filter(Boolean));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const r = resolveMods(menu, item, sel);
  const unit = lineUnit(item.price, r.mods || []);
  const toggle = (g, o) => setSel((s) => (g.multi ? (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id]) : [...s.filter((x) => !g.options.some((y) => y.id === x)), o.id]));
  return (
    <div className="g-modal" onClick={onClose}>
      <div className="g-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={item.name}>
        <button className="g-x" onClick={onClose} aria-label="Close">✕</button>
        <div className="g-sheet-art"><Art item={item} size={150} round={36} /></div>
        <h2>{item.name}</h2>
        <p className="muted">{item.desc}</p>
        <div className="g-tags">{(item.tags || []).map((t) => <span key={t} className="g-tag">{TAGS[t]}</span>)}</div>
        {(item.allergens || []).length > 0 && <p className="g-allergen">Contains: {item.allergens.map((a) => ALLERGENS[a] || a).join(", ")}</p>}
        {groups.map((g) => (
          <fieldset key={g.id} className="g-group">
            <legend>{g.name} <small>{g.required ? "Required" : g.multi ? "Optional · choose any" : "Optional"}</small></legend>
            {g.options.map((o) => (
              <label key={o.id} className={`g-opt ${sel.includes(o.id) ? "on" : ""}`}>
                <input type={g.multi ? "checkbox" : "radio"} name={g.id} checked={sel.includes(o.id)} onChange={() => toggle(g, o)} onClick={() => { if (!g.multi && !g.required && sel.includes(o.id)) setSel((s) => s.filter((x) => x !== o.id)); }} />
                <span>{o.name}</span>{o.price > 0 && <small>+{fmt(o.price)}</small>}
              </label>
            ))}
          </fieldset>
        ))}
        <textarea rows={2} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Anything we should know? (e.g. extra hot, no onions)" aria-label="Note for the kitchen" />
        {r.error && <div className="g-warn">{r.error}</div>}
        <div className="g-addrow">
          <div className="g-qty"><button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Less">−</button><b>{qty}</b><button onClick={() => setQty(Math.min(20, qty + 1))} aria-label="More">+</button></div>
          <button className="g-add" disabled={!!r.error} onClick={() => onAdd({ itemId: item.id, name: item.name, icon: item.icon, qty, options: sel, mods: r.mods, unit, note: note.trim() })}>Add to order · {fmt(unit * qty)}</button>
        </div>
      </div>
    </div>
  );
}

function Checkout({ cart, setCart, menu, table, kiosk, fmt, onClose, onPlaced }) {
  const cafe = menu.cafe;
  const tips = cafe.tips?.length ? cafe.tips : [0, 15, 18, 20];
  const [tipPct, setTipPct] = useState(tips[2] ?? tips[0]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState(table ? "dine_in" : "pickup");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const lines = cart.map((l) => ({ ...l }));
  const t = totals(cafe, lines, { pct: tipPct });
  const needName = type !== "dine_in" && !name.trim();

  const place = async () => {
    setBusy(true); setErrors([]);
    const req = { table: type === "dine_in" ? table?.id : null, type, lines: cart.map((l) => ({ itemId: l.itemId, qty: l.qty, options: l.options, note: l.note })), tipPct, customer: { name: name.trim(), phone: phone.trim() }, note: note.trim(), source: kiosk ? "kiosk" : "qr" };
    try {
      let o;
      if (api) o = await guestApi.order(api, req);
      else {
        const ws = readLocal();
        const p = priceOrder(ws, req);
        if (!p.ok) throw Object.assign(new Error(p.errors.join(" ")), { errors: p.errors });
        o = publicOrder(placeOrder(ws, p.order, { at: nowLocal(), source: kiosk ? "kiosk" : "qr" }));
        saveWorkspace(ws);
      }
      onPlaced(o);
    } catch (e) { setErrors(e.errors || [e.message || "Something went wrong."]); }
    setBusy(false);
  };
  const setQty = (k, d) => setCart((c) => c.flatMap((l) => (l.key === k ? (l.qty + d <= 0 ? [] : [{ ...l, qty: Math.min(20, l.qty + d) }]) : [l])));

  return (
    <div className="g-modal" onClick={onClose}>
      <div className="g-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Your order">
        <button className="g-x" onClick={onClose} aria-label="Close">✕</button>
        <h2>Your order</h2>
        <p className="muted">{table ? `${table.name} · we'll bring it to your table` : kiosk ? "We'll call your name when it's ready" : "Pick up at the counter"}</p>
        <ul className="g-lines">
          {cart.map((l) => (
            <li key={l.key}>
              <span className="g-li-ic">{l.icon}</span>
              <div className="flex1"><b>{l.name}</b>{l.mods?.length > 0 && <small>{l.mods.map((m) => m.name).join(" · ")}</small>}{l.note && <small>“{l.note}”</small>}</div>
              <div className="g-qty sm"><button onClick={() => setQty(l.key, -1)} aria-label="Less">−</button><b>{l.qty}</b><button onClick={() => setQty(l.key, 1)} aria-label="More">+</button></div>
              <span className="g-li-p">{fmt(l.unit * l.qty)}</span>
            </li>
          ))}
        </ul>
        {table && !kiosk && (
          <div className="g-seg"><button className={type === "dine_in" ? "on" : ""} onClick={() => setType("dine_in")}>🍽️ Eat here</button><button className={type === "takeaway" ? "on" : ""} onClick={() => setType("takeaway")}>🥡 Take away</button></div>
        )}
        <div className="g-form">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={type === "dine_in" ? "Your name (optional)" : "Your name (for pickup)"} aria-label="Your name" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} inputMode="tel" placeholder={`Phone for loyalty stamps (optional) · ${cafe.loyaltyGoal || 9} stamps = free drink`} aria-label="Phone number" />
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Note for the whole order (optional)" aria-label="Order note" />
        </div>
        <div className="g-tip"><span>Add a tip for the team</span><div>{tips.map((p) => <button key={p} className={tipPct === p ? "on" : ""} onClick={() => setTipPct(p)}>{p ? `${p}%` : "No tip"}</button>)}</div></div>
        <dl className="g-totals">
          <dt>Subtotal</dt><dd>{fmt(t.subtotal)}</dd>
          {t.service > 0 && <><dt>Service ({cafe.serviceCharge}%)</dt><dd>{fmt(t.service)}</dd></>}
          <dt>Tax ({cafe.taxRate}%)</dt><dd>{fmt(t.tax)}</dd>
          {t.tip > 0 && <><dt>Tip</dt><dd>{fmt(t.tip)}</dd></>}
          <dt className="tot">Total</dt><dd className="tot">{fmt(t.total)}</dd>
        </dl>
        {errors.length > 0 && <div className="g-warn">{errors.map((e) => <div key={e}>{e}</div>)}</div>}
        <button className="g-add wide" disabled={busy || !cart.length || needName} onClick={place}>{busy ? "Sending…" : needName ? "Add your name to continue" : `Place order · ${fmt(t.total)}`}</button>
        <p className="g-small muted">{table ? "Pay when you're done: ask for the bill or pay at the counter." : "Pay at the counter when you collect."}</p>
      </div>
    </div>
  );
}

function Track({ mine, fmt, onMore }) {
  const [orders, setOrders] = useState([]);
  useEffect(() => {
    let on = true;
    const load = async () => {
      let list;
      if (api) list = await Promise.all(mine.map((m) => guestApi.status(api, m.id).catch(() => null)));
      else { const ws = readLocal(); list = mine.map((m) => { const o = (ws.orders || []).find((x) => x.id === m.id); return o ? publicOrder(o) : null; }); }
      if (on) setOrders(list.filter(Boolean));
    };
    load();
    const t = setInterval(load, 4000);
    const onStorage = (e) => e.key === WS_KEY && load();
    window.addEventListener("storage", onStorage);
    return () => { on = false; clearInterval(t); window.removeEventListener("storage", onStorage); };
  }, [mine]);

  return (
    <div className="g-track">
      {orders.map((o) => {
        const step = o.status === "cancelled" ? -1 : ORDER_FLOW.indexOf(o.status);
        return (
          <div key={o.id} className={`g-ticket s-${o.status}`}>
            <div className="g-ticket-h"><div><small>Order</small><b>#{o.no}</b></div><span className={`g-state s-${o.status}`}>{o.status === "ready" ? (o.type === "dine_in" ? "On its way 🚶" : "Ready to collect 🎉") : STATUS_LABEL[o.status]}</span></div>
            {o.status === "cancelled" ? <p className="g-warn">This order was cancelled. Please speak to a team member.</p> : (
              <ol className="g-steps">
                {ORDER_FLOW.map((s, i) => (
                  <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>
                    <i>{i < step ? "✓" : i + 1}</i><span>{{ new: "Received", preparing: "Being made", ready: o.type === "dine_in" ? "Ready" : "Ready for pickup", served: o.type === "dine_in" ? "Served" : "Collected" }[s]}</span>
                    <small>{fmtTime(o.statusAt?.[s])}</small>
                  </li>
                ))}
              </ol>
            )}
            <ul className="g-lines compact">{o.lines.map((l, i) => <li key={i}><span className="g-li-ic">{l.icon}</span><div className="flex1"><b>{l.qty} × {l.name}</b>{l.mods?.length > 0 && <small>{l.mods.map((m) => m.name).join(" · ")}</small>}</div><span className="g-li-p">{fmt(l.unit * l.qty)}</span></li>)}</ul>
            <div className="g-ticket-f"><span>{o.paid ? "Paid ✓" : "Pay at the counter or ask for the bill"}</span><b>{fmt(o.total)}</b></div>
          </div>
        );
      })}
      {!orders.length && <p className="muted center" style={{ padding: 30 }}>Looking up your order…</p>}
      <button className="g-add wide" onClick={onMore}>＋ Order something else</button>
    </div>
  );
}
