import { nowLocal } from "../lib/store.js";
import React, { useEffect, useState } from "react";
import { STATUS_LABEL, TYPE_LABEL, PAY_METHODS, nextStatus, setStatus, markPaid, elapsedMin, isLate, money, findCustomer, loyaltyGoal } from "../lib/cafe.js";
import { Modal, Pill, StatusPill, Empty, fmtTime, fmtDate } from "../ui.jsx";

const LANES = [["new", "🆕 New"], ["preparing", "🔥 Preparing"], ["ready", "✅ Ready"]];
const NEXT_LABEL = { new: "Start ▶", preparing: "Ready ✓", ready: "Served 🍽️" };

export default function Orders({ ws, update, now, today, toast, focus, setFocus }) {
  const [mode, setMode] = useState("board");
  const [day, setDay] = useState(today);
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState(null);
  const fmt = (n) => money(n, ws.cafe);
  const tName = (id) => ws.tables.find((x) => x.id === id)?.name || id;
  useEffect(() => { if (focus && ws.orders.some((o) => o.id === focus)) { setDetail(focus); setFocus(null); } }, [focus]);

  const bump = (o) => {
    const ns = nextStatus(o.status);
    if (!ns) return;
    update((w) => setStatus(w, w.orders.find((x) => x.id === o.id), ns, nowLocal()), `Order #${o.no} → ${STATUS_LABEL[ns]}`);
    if (ns === "ready") toast(`#${o.no} is ready${o.type === "dine_in" ? ` for ${tName(o.table)}` : ` for ${o.customer?.name || "pickup"}`}`);
  };

  const board = ws.orders.filter((o) => LANES.some(([s]) => s === o.status)).sort((a, b) => a.at.localeCompare(b.at));
  const history = ws.orders.filter((o) => o.at.slice(0, 10) === day && (!q || `#${o.no} ${o.customer?.name} ${tName(o.table)} ${o.lines.map((l) => l.name).join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  const open = detail ? ws.orders.find((o) => o.id === detail) : null;

  return (
    <div className="stack">
      <div className="card-head pagehead">
        <div><h2>Orders</h2><p className="muted">{mode === "board" ? "Kitchen & bar board. Tap a ticket's button to move it along." : "Every order for the day, with payments and receipts."}</p></div>
        <div className="seg3 big">
          <button className={mode === "board" ? "on" : ""} onClick={() => setMode("board")}>🔥 Kitchen board</button>
          <button className={mode === "list" ? "on" : ""} onClick={() => setMode("list")}>📋 All orders</button>
        </div>
      </div>

      {mode === "board" ? (
        <div className="kds">
          {LANES.map(([st, label]) => {
            const list = board.filter((o) => o.status === st);
            return (
              <section key={st} className={`lane lane-${st}`}>
                <div className="lane-h"><b>{label}</b><span>{list.length}</span></div>
                {list.length === 0 && <p className="lane-empty">Nothing here</p>}
                {list.map((o) => {
                  const mins = elapsedMin(o, now);
                  return (
                    <article key={o.id} className={`ticket ${isLate(o, now) ? "late" : ""}`}>
                      <header onClick={() => setDetail(o.id)}>
                        <span className="ticket-no">#{o.no}</span>
                        <div className="flex1"><b>{o.table ? tName(o.table) : TYPE_LABEL[o.type]}</b><small>{o.customer?.name || (o.source === "pos" ? "Counter" : o.source === "kiosk" ? "Kiosk" : "QR order")}</small></div>
                        <span className={`mins ${isLate(o, now) ? "late" : mins >= 6 ? "warm" : ""}`}>{mins}m</span>
                      </header>
                      <ul className="ticket-lines">
                        {o.lines.map((l, i) => (
                          <li key={i}><b>{l.qty}×</b><div><span>{l.name}</span>{l.mods?.length > 0 && <small>{l.mods.map((m) => m.name).join(" · ")}</small>}{l.note && <em>“{l.note}”</em>}</div></li>
                        ))}
                      </ul>
                      {o.note && <div className="ticket-note">📝 {o.note}</div>}
                      <footer>
                        <span className="muted small">{fmtTime(o.at)} · {o.paid ? "Paid" : "Unpaid"}</span>
                        <button className="btn primary small" onClick={() => bump(o)}>{NEXT_LABEL[o.status]}</button>
                      </footer>
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="card">
          <div className="filters">
            <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value || today)} style={{ width: "auto" }} aria-label="Day" />
            <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by #, name, table or item" aria-label="Search orders" />
          </div>
          {history.length === 0 ? <Empty icon="🧾" text={`No orders on ${fmtDate(day)}.`} /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>Time</th><th>Where</th><th>Customer</th><th>Items</th><th className="num">Total</th><th>Status</th><th>Payment</th></tr></thead>
                <tbody>
                  {history.map((o) => (
                    <tr key={o.id} className="click" onClick={() => setDetail(o.id)}>
                      <td className="mono">#{o.no}</td><td>{fmtTime(o.at)}</td><td>{o.table ? tName(o.table) : TYPE_LABEL[o.type]}</td><td>{o.customer?.name || "—"}</td>
                      <td className="ellipsis">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</td><td className="num">{fmt(o.total)}</td>
                      <td><StatusPill st={o.status} /></td><td>{o.paid ? <Pill tone="ok">{o.payMethod}</Pill> : o.status === "cancelled" ? "—" : <Pill tone="warn">Unpaid</Pill>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small">{history.length} orders · {fmt(history.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total, 0))} including tax and tips</p>
            </div>
          )}
        </section>
      )}
      {open && <OrderDetail o={open} ws={ws} update={update} now={now} toast={toast} onClose={() => setDetail(null)} />}
    </div>
  );
}

export function OrderDetail({ o, ws, update, now, toast, onClose }) {
  const fmt = (n) => money(n, ws.cafe);
  const [method, setMethod] = useState(o.payMethod || "Card");
  const [print, setPrint] = useState(false);
  const cust = o.customer?.phone ? findCustomer(ws, o.customer.phone) : null;
  const goal = loyaltyGoal(ws);
  const tName = ws.tables.find((x) => x.id === o.table)?.name;
  const pay = (redeem) => {
    update((w) => markPaid(w, w.orders.find((x) => x.id === o.id), method, nowLocal(), { redeem }), `Order #${o.no} paid · ${method}`);
    toast(redeem ? "Paid, and the free-drink reward was used 🎉" : `Paid by ${method}${cust ? " · stamp added" : ""}`);
  };
  const doPrint = () => { setPrint(true); setTimeout(() => { window.print(); setPrint(false); }, 60); };

  return (
    <Modal title={`Order #${o.no}`} onClose={onClose} wide>
      <div className="split2">
        <div>
          <div className="row gap wrap"><StatusPill st={o.status} /><Pill>{TYPE_LABEL[o.type]}{tName ? ` · ${tName}` : ""}</Pill><Pill>{o.source === "pos" ? "Counter" : o.source === "kiosk" ? "Kiosk" : "QR order"}</Pill>{o.paid ? <Pill tone="ok">Paid · {o.payMethod}</Pill> : <Pill tone="warn">Unpaid</Pill>}</div>
          <ul className="list compact" style={{ marginTop: 10 }}>
            {o.lines.map((l, i) => <li key={i}><span className="li-ic">{l.icon}</span><div className="li-main">{l.qty} × {l.name}{(l.mods?.length > 0 || l.note) && <small>{[...(l.mods || []).map((m) => m.name + (m.price ? ` +${fmt(m.price)}` : "")), l.note && `“${l.note}”`].filter(Boolean).join(" · ")}</small>}</div><b>{fmt(l.unit * l.qty)}</b></li>)}
          </ul>
          {o.note && <div className="note">📝 {o.note}</div>}
          <dl className="totals">
            <dt>Subtotal</dt><dd>{fmt(o.subtotal)}</dd>
            {o.service > 0 && <><dt>Service</dt><dd>{fmt(o.service)}</dd></>}
            <dt>Tax ({ws.cafe.taxRate}%)</dt><dd>{fmt(o.tax)}</dd>
            {o.tip > 0 && <><dt>Tip</dt><dd>{fmt(o.tip)}</dd></>}
            <dt className="tot">Total</dt><dd className="tot">{fmt(o.total)}</dd>
          </dl>
          <h4 className="grp">Timeline</h4>
          <ul className="ev">{["new", "preparing", "ready", "served", "cancelled"].filter((s) => o.statusAt?.[s]).map((s) => <li key={s}><b>{STATUS_LABEL[s]}</b><span className="muted">{fmtDate(o.statusAt[s])} · {fmtTime(o.statusAt[s])}</span></li>)}{o.paidAt && <li><b>Paid</b><span className="muted">{fmtTime(o.paidAt)} · {o.payMethod}</span></li>}</ul>
        </div>
        <div>
          {o.customer?.name && <div className="facts"><dt>Customer</dt><dd>{o.customer.name}</dd>{o.customer.phone && <><dt>Phone</dt><dd><a href={`tel:${o.customer.phone}`}>{o.customer.phone}</a></dd></>}</div>}
          {cust && <div className="loyal-mini">💛 {cust.stamps}/{goal} stamps{cust.stamps >= goal ? " · free drink ready!" : ""}</div>}
          {o.status !== "cancelled" && !o.paid && (
            <div className="paybox">
              <h4>Take payment</h4>
              <div className="chips">{PAY_METHODS.map((m) => <button key={m} className={`chip ${method === m ? "on" : ""}`} onClick={() => setMethod(m)}>{m}</button>)}</div>
              <button className="btn primary wide" onClick={() => pay(false)}>Mark paid · {fmt(o.total)}</button>
              {cust && cust.stamps >= goal && <button className="btn wide" onClick={() => pay(true)}>🎁 Mark paid and use free-drink reward</button>}
              {ws.cafe.payLink && <a className="btn wide" href={ws.cafe.payLink} target="_blank" rel="noreferrer">💳 Open payment link</a>}
              <p className="muted small">CafeNest records payments. Take the money on your own card reader or POS.</p>
            </div>
          )}
          <div className="row gap wrap" style={{ marginTop: 12 }}>
            {nextStatus(o.status) && <button className="btn primary" onClick={() => update((w) => setStatus(w, w.orders.find((x) => x.id === o.id), nextStatus(o.status), nowLocal()), `Order #${o.no} → ${STATUS_LABEL[nextStatus(o.status)]}`)}>Move to {STATUS_LABEL[nextStatus(o.status)]}</button>}
            <button className="btn" onClick={doPrint}>🖨 Print receipt</button>
            {o.status !== "cancelled" && o.status !== "served" && !o.paid && <button className="btn danger" onClick={() => { update((w) => setStatus(w, w.orders.find((x) => x.id === o.id), "cancelled", nowLocal()), `Order #${o.no} cancelled`); toast(`#${o.no} cancelled. Stock was put back.`); }}>Cancel order</button>}
          </div>
        </div>
      </div>
      {print && <Receipt o={o} ws={ws} />}
    </Modal>
  );
}

export function Receipt({ o, ws }) {
  const fmt = (n) => money(n, ws.cafe);
  return (
    <div className="printable receipt">
      <h2>{ws.cafe.name}</h2>
      <p>{ws.cafe.address}<br />{ws.cafe.phone}</p>
      <p>Order #{o.no} · {fmtDate(o.at)} {fmtTime(o.at)}<br />{TYPE_LABEL[o.type]}{o.table ? ` · ${ws.tables.find((t) => t.id === o.table)?.name || o.table}` : ""}</p>
      <table><tbody>
        {o.lines.map((l, i) => <tr key={i}><td>{l.qty} {l.name}{l.mods?.length ? <small><br />{l.mods.map((m) => m.name).join(", ")}</small> : null}</td><td>{fmt(l.unit * l.qty)}</td></tr>)}
        <tr className="sep"><td>Subtotal</td><td>{fmt(o.subtotal)}</td></tr>
        {o.service > 0 && <tr><td>Service</td><td>{fmt(o.service)}</td></tr>}
        <tr><td>Tax {ws.cafe.taxRate}%</td><td>{fmt(o.tax)}</td></tr>
        {o.tip > 0 && <tr><td>Tip</td><td>{fmt(o.tip)}</td></tr>}
        <tr className="tot"><td>Total</td><td>{fmt(o.total)}</td></tr>
      </tbody></table>
      <p>{o.paid ? `Paid · ${o.payMethod}` : "Not paid yet"}</p>
      <p>Thank you! ☕</p>
    </div>
  );
}
