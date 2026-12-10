import { nowLocal } from "../lib/store.js";
import React, { useState } from "react";
import { loyaltyGoal, normPhone, money, uid, round2 } from "../lib/cafe.js";
import { download } from "../lib/store.js";
import { Modal, Field, Avatar, Pill, Empty, fmtDate, fmtTime } from "../ui.jsx";

export default function Customers({ ws, update, today, toast }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("visits");
  const [open, setOpen] = useState(null);
  const [add, setAdd] = useState(false);
  const goal = loyaltyGoal(ws);
  const fmt = (n) => money(n, ws.cafe);
  const list = (ws.customers || [])
    .filter((c) => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase()) || (normPhone(q) && normPhone(c.phone).includes(normPhone(q))))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "recent" ? String(b.lastVisit).localeCompare(String(a.lastVisit)) : (b[sort] || 0) - (a[sort] || 0)));
  const ready = (ws.customers || []).filter((c) => c.stamps >= goal).length;
  const away = (ws.customers || []).filter((c) => c.lastVisit && (Date.parse(today) - Date.parse(c.lastVisit)) / 864e5 >= 21).length;
  const c = open ? ws.customers.find((x) => x.id === open) : null;

  const csv = () => download(`cafenest-customers-${today}.csv`, ["Name,Phone,Stamps,Rewards used,Visits,Spent,Last visit", ...ws.customers.map((x) => [x.name, x.phone, x.stamps, x.rewards || 0, x.visits, x.spent, x.lastVisit || ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n"), "text/csv");

  return (
    <div className="stack">
      <div className="card-head pagehead">
        <div><h2>Loyalty</h2><p className="muted">Digital stamp card: {goal} paid visits earn a free drink. Guests join by adding their phone number when they order.</p></div>
        <div className="row gap"><button className="btn" onClick={csv}>⬇ CSV</button><button className="btn primary" onClick={() => setAdd(true)}>➕ Add customer</button></div>
      </div>
      <section className="kpis three">
        <div className="kpi static"><b>{ws.customers.length}</b><span>Loyalty members</span></div>
        <div className="kpi static"><b className="ok">{ready}</b><span>Free drink ready</span></div>
        <div className="kpi static"><b className={away ? "warn" : ""}>{away}</b><span>Not seen for 3+ weeks</span></div>
      </section>
      <section className="card">
        <div className="filters">
          <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or phone…" aria-label="Search customers" />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="visits">Most visits</option><option value="spent">Most spent</option><option value="stamps">Most stamps</option><option value="recent">Recent</option><option value="name">Name</option></select>
        </div>
        {list.length === 0 ? <Empty icon="💛" text="No customers yet. They appear when guests add a phone number to an order." /> : (
          <ul className="list">
            {list.map((x) => (
              <li key={x.id} onClick={() => setOpen(x.id)}>
                <Avatar name={x.name} id={x.id} />
                <div className="li-main">{x.name}<small>{x.phone} · {x.visits} visits · {fmt(x.spent)} · last {x.lastVisit ? fmtDate(x.lastVisit) : "—"}</small></div>
                <Stamps n={x.stamps} goal={goal} />
                {x.stamps >= goal && <Pill tone="ok">🎁 Reward</Pill>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {c && <CustomerSheet c={c} ws={ws} update={update} toast={toast} fmt={fmt} goal={goal} onClose={() => setOpen(null)} />}
      {add && <AddCustomer ws={ws} update={update} toast={toast} today={today} onClose={() => setAdd(false)} />}
    </div>
  );
}

export function Stamps({ n, goal }) {
  return <div className="stamps" aria-label={`${n} of ${goal} stamps`}>{Array.from({ length: goal }, (_, i) => <i key={i} className={i < n ? "on" : ""}>{i < n ? "☕" : ""}</i>)}<i className={`gift ${n >= goal ? "on" : ""}`}>🎁</i></div>;
}

function CustomerSheet({ c, ws, update, toast, fmt, goal, onClose }) {
  const orders = ws.orders.filter((o) => o.customer?.phone && normPhone(o.customer.phone) === normPhone(c.phone)).slice(0, 12);
  const fav = Object.entries(orders.flatMap((o) => o.lines).reduce((m, l) => ({ ...m, [l.name]: (m[l.name] || 0) + l.qty }), {})).sort((a, b) => b[1] - a[1])[0];
  const phone = String(c.phone).replace(/\D/g, "");
  const msg = encodeURIComponent(c.stamps >= goal ? `Hi ${c.name.split(" ")[0]}! Your free drink is waiting at ${ws.cafe.name} ☕🎁` : `Hi ${c.name.split(" ")[0]}! We miss you at ${ws.cafe.name}. You have ${c.stamps}/${goal} stamps, only ${goal - c.stamps} to go for a free drink ☕`);
  const change = (fn, log) => update((w) => { const x = w.customers.find((y) => y.id === c.id); fn(x); x.updatedAt = nowLocal(); }, log);
  return (
    <Modal title={c.name} onClose={onClose} wide>
      <div className="split2">
        <div>
          <div className="loyalcard">
            <div className="row between"><b>{ws.cafe.name}</b><span>Loyalty card</span></div>
            <Stamps n={c.stamps} goal={goal} />
            <small>{c.stamps >= goal ? "Free drink ready! 🎉" : `${goal - c.stamps} more visits for a free drink`}</small>
          </div>
          <div className="row gap wrap" style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => change((x) => { x.stamps = (x.stamps || 0) + 1; }, `Stamp added for ${c.name}`)}>➕ Add stamp</button>
            <button className="btn" disabled={!c.stamps} onClick={() => change((x) => { x.stamps = Math.max(0, x.stamps - 1); }, `Stamp removed for ${c.name}`)}>➖ Remove stamp</button>
            <button className="btn primary" disabled={c.stamps < goal} onClick={() => { change((x) => { x.stamps -= goal; x.rewards = (x.rewards || 0) + 1; }, `${c.name} used a free drink`); toast("Reward used 🎁"); }}>🎁 Use free drink</button>
          </div>
          <dl className="facts">
            <dt>Phone</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd>
            <dt>Visits</dt><dd>{c.visits}</dd>
            <dt>Spent</dt><dd>{fmt(c.spent)}</dd>
            <dt>Rewards used</dt><dd>{c.rewards || 0}</dd>
            <dt>Usual order</dt><dd>{fav ? `${fav[0]} (${fav[1]}×)` : "—"}</dd>
            <dt>Member since</dt><dd>{c.joined ? fmtDate(c.joined) : "—"}</dd>
          </dl>
          <div className="row gap wrap">
            <a className="btn small" href={`https://wa.me/${phone.length === 10 ? "1" + phone : phone}?text=${msg}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>
            <a className="btn small" href={`sms:${c.phone}?&body=${msg}`}>✉️ Text message</a>
          </div>
        </div>
        <div>
          <h4 className="grp">Recent orders</h4>
          {orders.length === 0 ? <p className="muted">No orders yet.</p> : <ul className="list compact">{orders.map((o) => <li key={o.id}><span className="ticket-no">#{o.no}</span><div className="li-main">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}<small>{fmtDate(o.at)} · {fmtTime(o.at)}</small></div><b>{fmt(o.total)}</b></li>)}</ul>}
          <button className="linkish" style={{ marginTop: 14, color: "var(--bad)" }} onClick={() => { update((w) => { w.customers = w.customers.filter((x) => x.id !== c.id); }, `Removed ${c.name} from loyalty`); onClose(); }}>Remove from loyalty (privacy request)</button>
        </div>
      </div>
    </Modal>
  );
}

function AddCustomer({ ws, update, toast, today, onClose }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const dup = normPhone(phone) && ws.customers.some((c) => normPhone(c.phone) === normPhone(phone));
  const save = () => { update((w) => { w.customers.push({ id: uid("c"), name: name.trim(), phone: phone.trim(), stamps: 0, rewards: 0, visits: 0, spent: 0, joined: today }); }, `Added ${name}`); toast(`${name} joined the loyalty card`); onClose(); };
  return (
    <Modal title="Add a loyalty member" onClose={onClose}>
      <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Phone"><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></Field>
      {dup && <p className="warnbox">This phone number is already a member.</p>}
      <div className="row end"><button className="btn primary" disabled={!name.trim() || normPhone(phone).length < 7 || dup} onClick={save}>Add</button></div>
    </Modal>
  );
}
