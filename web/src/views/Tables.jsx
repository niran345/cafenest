import { nowLocal } from "../lib/store.js";
import React, { useEffect, useState } from "react";
import { tableState, TABLE_STATE, PAY_METHODS, markPaid, setStatus, elapsedMin, money, round2, uid } from "../lib/cafe.js";
import { tableLink } from "../lib/qr.js";
import { Modal, Pill, QR, Field, fmtTime, Logo } from "../ui.jsx";

export default function Tables({ ws, update, now, toast, focus, setFocus, go }) {
  const [open, setOpen] = useState(null);
  const [qrSheet, setQrSheet] = useState(false);
  const [edit, setEdit] = useState(null);
  const fmt = (n) => money(n, ws.cafe);
  useEffect(() => { if (focus && ws.tables.some((t) => t.id === focus)) { setOpen(focus); setFocus(null); } }, [focus]);
  const areas = [...new Set(ws.tables.map((t) => t.area || "Main room"))];
  const states = Object.fromEntries(ws.tables.map((t) => [t.id, tableState(ws, t.id, now)]));
  const counts = Object.values(states).reduce((m, s) => ({ ...m, [s.state]: (m[s.state] || 0) + 1 }), {});
  const tb = open ? ws.tables.find((t) => t.id === open) : null;

  return (
    <div className="stack">
      <div className="card-head pagehead">
        <div><h2>Tables</h2><p className="muted">Live floor view. Guests scan the QR code on their table to see the menu and order.</p></div>
        <div className="row gap wrap">
          <button className="btn" onClick={() => setEdit({ id: "", name: "", seats: 2, area: areas[0] || "Main room" })}>➕ Add table</button>
          <button className="btn primary" onClick={() => setQrSheet(true)}>🖨 Print QR codes</button>
        </div>
      </div>
      <div className="legend">
        {Object.entries(TABLE_STATE).map(([k, [l, tone]]) => <span key={k} className={`lg ${k}`}><i />{l} <b>{counts[k] || 0}</b></span>)}
      </div>
      {areas.map((a) => (
        <section key={a}>
          <h3 className="grp">{a}</h3>
          <div className="floor">
            {ws.tables.filter((t) => (t.area || "Main room") === a).map((t) => {
              const s = states[t.id];
              return (
                <button key={t.id} className={`tablecard st-${s.state}`} onClick={() => setOpen(t.id)}>
                  <div className="tc-top"><b>{t.name}</b><span className="seats">{"●".repeat(Math.min(6, t.seats || 2))}</span></div>
                  <span className="tc-state">{TABLE_STATE[s.state][0]}</span>
                  {s.open.length > 0 && <small>{s.open.length} order{s.open.length > 1 ? "s" : ""} · since {fmtTime(s.since)}</small>}
                  {s.due > 0 && <span className="tc-due">{fmt(s.due)} due</span>}
                  {s.calls.length > 0 && <span className="tc-call">{s.calls.some((c) => c.kind === "waiter") ? "🙋" : "🧾"}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <section className="card">
        <h3>Guest ordering links</h3>
        <p className="muted">Put the table QR codes on each table. Use the pickup link on your website, Google profile or Instagram bio, and open the kiosk link on a tablet by the door for self-ordering.</p>
        <div className="links">
          <LinkRow label="🥡 Order ahead for pickup" url={tableLink(ws.cafe.guestUrl, "").replace(/#order\/$/, "#order")} toast={toast} />
          <LinkRow label="🛎️ Self-order kiosk" url={tableLink(ws.cafe.guestUrl, "").replace(/#order\/$/, "#kiosk")} toast={toast} />
        </div>
        {!ws.cafe.guestUrl && <p className="warnbox">For guests' phones to reach the menu, host CafeNest online (the $15 AWS setup does this) and enter its address in <button className="linkish" onClick={() => go("settings")}>Settings → Guest ordering</button>. Until then, links open on this device.</p>}
      </section>

      {tb && <TableSheet t={tb} s={states[tb.id]} ws={ws} update={update} now={now} toast={toast} fmt={fmt} onClose={() => setOpen(null)} onEdit={() => { setEdit(tb); setOpen(null); }} go={go} />}
      {qrSheet && <QrSheet ws={ws} onClose={() => setQrSheet(false)} />}
      {edit && <TableEdit t={edit} ws={ws} update={update} toast={toast} onClose={() => setEdit(null)} />}
    </div>
  );
}

function LinkRow({ label, url, toast }) {
  return (
    <div className="linkrow">
      <QR text={url} size={72} />
      <div className="flex1"><b>{label}</b><code className="url">{url}</code></div>
      <button className="btn small" onClick={() => { navigator.clipboard?.writeText(url); toast("Link copied"); }}>Copy</button>
      <a className="btn small" href={url} target="_blank" rel="noreferrer">Open</a>
    </div>
  );
}

function TableSheet({ t, s, ws, update, now, toast, fmt, onClose, onEdit, go }) {
  const [method, setMethod] = useState("Card");
  const link = tableLink(ws.cafe.guestUrl, t.id);
  const done = (c) => update((w) => { const x = w.calls.find((y) => y.id === c.id); x.done = true; x.updatedAt = nowLocal(); }, `${t.name}: ${c.kind} handled`);
  const settle = () => {
    update((w) => {
      for (const o of s.unpaid) markPaid(w, w.orders.find((y) => y.id === o.id), method, nowLocal());
      for (const c of w.calls) if (c.table === t.id && !c.done) { c.done = true; c.updatedAt = nowLocal(); }
    }, `${t.name} paid · ${method}`);
    toast(`${t.name}: ${fmt(s.due)} paid by ${method}`);
  };
  const clear = () => {
    update((w) => {
      for (const o of s.open) { const x = w.orders.find((y) => y.id === o.id); if (x.status !== "served") setStatus(w, x, "served", nowLocal()); }
      for (const c of w.calls) if (c.table === t.id && !c.done) { c.done = true; c.updatedAt = nowLocal(); }
    }, `${t.name} cleared`);
    toast(`${t.name} is free again`); onClose();
  };
  return (
    <Modal title={`${t.name} · ${t.area}`} onClose={onClose} wide>
      <div className="split2">
        <div>
          <div className="row gap wrap"><Pill tone={TABLE_STATE[s.state][1]}>{TABLE_STATE[s.state][0]}</Pill><Pill>{t.seats} seats</Pill></div>
          {s.calls.map((c) => <div key={c.id} className="callrow">{c.kind === "bill" ? "🧾 Wants the bill" : "🙋 Calling for staff"} · {elapsedMin(c, now)} min ago<button className="btn small" onClick={() => done(c)}>Done</button></div>)}
          <h4 className="grp">Orders today</h4>
          {s.open.length === 0 ? <p className="muted">No open orders at this table.</p> : (
            <ul className="list compact">{s.open.map((o) => <li key={o.id} onClick={() => go("orders", o.id)}><span className="ticket-no">#{o.no}</span><div className="li-main">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}<small>{fmtTime(o.at)} · {o.status}</small></div><b>{fmt(o.total)}</b>{o.paid ? <Pill tone="ok">Paid</Pill> : <Pill tone="warn">Due</Pill>}</li>)}</ul>
          )}
          {s.due > 0 && (
            <div className="paybox">
              <h4>Settle the bill · {fmt(s.due)}</h4>
              <div className="chips">{PAY_METHODS.map((m) => <button key={m} className={`chip ${method === m ? "on" : ""}`} onClick={() => setMethod(m)}>{m}</button>)}</div>
              <button className="btn primary wide" onClick={settle}>Mark {fmt(s.due)} paid</button>
            </div>
          )}
          <div className="row gap wrap" style={{ marginTop: 12 }}>
            {s.state !== "free" && <button className="btn" onClick={clear}>✓ Clear table</button>}
            <button className="btn" onClick={onEdit}>✏️ Edit table</button>
          </div>
        </div>
        <div className="center">
          <QR text={link} size={190} />
          <p className="muted small">Guests scan this to order from {t.name}</p>
          <code className="url">{link}</code>
          <div className="row gap" style={{ justifyContent: "center", marginTop: 8 }}><a className="btn small" href={link} target="_blank" rel="noreferrer">👀 Open guest menu</a></div>
        </div>
      </div>
    </Modal>
  );
}

function TableEdit({ t, ws, update, toast, onClose }) {
  const [f, setF] = useState({ ...t });
  const isNew = !t.id;
  const save = () => {
    const id = isNew ? (f.name.match(/\d+/) ? (f.area?.[0] || "T").toUpperCase() + f.name.match(/\d+/)[0] : uid("t")) : t.id;
    if (isNew && ws.tables.some((x) => x.id === id)) return toast("A table with that number already exists in this area.");
    update((w) => { const rec = { id, name: f.name.trim() || id, seats: Number(f.seats) || 2, area: f.area.trim() || "Main room" }; const i = w.tables.findIndex((x) => x.id === id); if (i >= 0) w.tables[i] = rec; else w.tables.push(rec); }, `${isNew ? "Added" : "Updated"} ${f.name}`);
    onClose();
  };
  const del = () => { update((w) => { w.tables = w.tables.filter((x) => x.id !== t.id); }, `Removed ${t.name}`); onClose(); };
  return (
    <Modal title={isNew ? "Add a table" : `Edit ${t.name}`} onClose={onClose}>
      <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Table 7" /></Field>
      <div className="form2">
        <Field label="Seats"><input type="number" min="1" max="20" value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} /></Field>
        <Field label="Area"><input list="areas" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /><datalist id="areas">{[...new Set(ws.tables.map((x) => x.area))].map((a) => <option key={a} value={a} />)}</datalist></Field>
      </div>
      {!isNew && <p className="muted small">Table code {t.id} stays the same, so printed QR codes keep working.</p>}
      <div className="row end gap">{!isNew && <button className="btn danger" onClick={del}>Delete</button>}<button className="btn primary" onClick={save} disabled={!f.name.trim()}>Save</button></div>
    </Modal>
  );
}

function QrSheet({ ws, onClose }) {
  return (
    <Modal title="Table QR codes" onClose={onClose} wide>
      <p className="muted noprint">Print on card stock, cut out and place one on each table (or use acrylic stands). Each code opens the menu for that table.</p>
      <div className="row end noprint"><button className="btn primary" onClick={() => window.print()}>🖨 Print</button></div>
      <div className="printable qrgrid">
        {ws.tables.map((t) => (
          <div key={t.id} className="qrcard">
            <div className="qrcard-h"><Logo size={26} /><b>{ws.cafe.name}</b></div>
            <QR text={tableLink(ws.cafe.guestUrl, t.id)} size={150} />
            <h4>Scan to order</h4>
            <p>{t.name}</p>
            <small>Menu · order · call staff · request the bill</small>
          </div>
        ))}
      </div>
    </Modal>
  );
}
