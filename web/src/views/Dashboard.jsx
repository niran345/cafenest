import React from "react";
import { daySummary, lastDays, topItems, rangeOrders, byHour, lowStock, soldOut, isOpen, isLate, elapsedMin, tableState, money, round2, iso } from "../lib/cafe.js";
import { Columns, Pill, StatusPill, Art, HourStrip, fmtTime, Bar } from "../ui.jsx";

const greet = (now) => { const h = Number(now.slice(11, 13)); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export default function Dashboard({ ws, today, now, go, ask }) {
  const fmt = (n) => money(n, ws.cafe);
  const t = daySummary(ws, today);
  const wk = new Date(today + "T12:00:00"); wk.setDate(wk.getDate() - 7);
  const lastWeek = daySummary(ws, iso(wk));
  const hourNow = now.slice(11, 13);
  const lwSameTime = rangeOrders(ws, iso(wk), iso(wk)).filter((o) => o.at.slice(11, 13) <= hourNow).reduce((s, o) => s + o.subtotal, 0);
  const vs = lwSameTime ? Math.round(((t.sales - lwSameTime) / lwSameTime) * 100) : null;
  const live = ws.orders.filter(isOpen);
  const late = live.filter((o) => isLate(o, now));
  const calls = (ws.calls || []).filter((c) => !c.done);
  const tables = ws.tables.map((tb) => ({ tb, s: tableState(ws, tb.id, now) }));
  const busy = tables.filter((x) => x.s.state !== "free").length;
  const unpaid = round2(tables.reduce((s, x) => s + x.s.due, 0));
  const todays = rangeOrders(ws, today, today);
  const top = topItems(todays, 5);
  const low = lowStock(ws);
  const out = soldOut(ws);
  const qrShare = todays.length ? Math.round((todays.filter((o) => o.source === "qr" || o.source === "kiosk").length / todays.length) * 100) : 0;
  const tName = (id) => ws.tables.find((x) => x.id === id)?.name || id;

  const todo = [
    ...calls.map((c) => ({ ic: c.kind === "bill" ? "🧾" : "🙋", text: `${tName(c.table)} ${c.kind === "bill" ? "wants the bill" : "is calling for staff"}`, sub: `${elapsedMin(c, now)} min ago`, tone: "bad", go: () => go("tables", c.table) })),
    ...late.map((o) => ({ ic: "⏱️", text: `Order #${o.no} waiting ${elapsedMin(o, now)} min`, sub: o.table ? tName(o.table) : o.customer?.name || "Pickup", tone: "warn", go: () => go("orders", o.id) })),
    ...out.slice(0, 3).map((i) => ({ ic: "⛔", text: `${i.name} is sold out`, sub: "Hidden from ordering", tone: "muted", go: () => go("menu", i.id) })),
    ...low.filter((i) => i.available).slice(0, 3).map((i) => ({ ic: "📦", text: `${i.name}: only ${i.stock} left`, sub: "Low stock", tone: "warn", go: () => go("menu", i.id) })),
  ];

  return (
    <div className="grid dash">
      <section className="card hero">
        <div className="hero-txt">
          <p className="eyebrow">{new Date(today + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
          <h2>{greet(now)} ☕</h2>
          <p className="muted"><b>{ws.cafe.name}</b> · {live.length ? `${live.length} order${live.length > 1 ? "s" : ""} on the board, ${busy} of ${ws.tables.length} tables in use.` : "The board is clear. Time for a coffee."} {todo.length ? `${todo.length} thing${todo.length > 1 ? "s" : ""} need you.` : ""}</p>
          <div className="row gap">
            <button className="btn primary" onClick={() => go("orders")}>🧾 Open kitchen board</button>
            <button className="btn" onClick={() => go("pos")}>➕ Counter order</button>
            <button className="btn" onClick={() => ask("What should I do today?")}>💬 What should I do?</button>
          </div>
        </div>
        <div className="hero-stat">
          <span>Sales today</span>
          <b>{fmt(t.sales)}</b>
          <small>{vs == null ? "First day of data" : `${vs >= 0 ? "▲" : "▼"} ${Math.abs(vs)}% vs last ${new Date(today + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" })} by now`}</small>
        </div>
      </section>

      <section className="kpis">
        <button className="kpi" onClick={() => go("orders")}><b>{t.orders}</b><span>Orders today</span></button>
        <button className="kpi" onClick={() => go("reports")}><b>{fmt(t.avg)}</b><span>Average order</span></button>
        <button className="kpi" onClick={() => go("orders")}><b className={late.length ? "bad" : "ok"}>{live.length}</b><span>{late.length ? `Open · ${late.length} running late` : "Open tickets"}</span></button>
        <button className="kpi" onClick={() => go("tables")}><b>{busy}/{ws.tables.length}</b><span>Tables in use</span></button>
        <button className="kpi" onClick={() => go("tables")}><b className={unpaid ? "warn" : ""}>{fmt(unpaid)}</b><span>Unpaid at tables</span></button>
        <button className="kpi" onClick={() => go("reports")}><b>{qrShare}%</b><span>Ordered by QR</span></button>
      </section>

      <section className="card">
        <div className="card-head"><h3>Sales, last 7 days</h3><span className="muted small">Before tax and tips · last week {fmt(lastWeek.sales)} on this day</span></div>
        <Columns data={lastDays(ws, today, 7)} fmt={(n) => money(n, { ...ws.cafe }).replace(/\.\d\d$/, "")} />
      </section>

      <section className="card">
        <div className="card-head"><h3>Needs you now</h3>{todo.length > 0 && <Pill tone="bad">{todo.length}</Pill>}</div>
        {todo.length === 0 ? <p className="muted">All good: no calls, late tickets or stock problems. ✨</p> : (
          <ul className="list compact">{todo.slice(0, 7).map((x, i) => <li key={i} onClick={x.go}><span className="li-ic">{x.ic}</span><div className="li-main">{x.text}<small>{x.sub}</small></div><Pill tone={x.tone}>Open</Pill></li>)}</ul>
        )}
      </section>

      <section className="card">
        <div className="card-head"><h3>Live tickets</h3><button className="linkish" onClick={() => go("orders")}>Kitchen board →</button></div>
        {live.length === 0 ? <p className="muted">No open orders.</p> : (
          <ul className="list compact">
            {live.slice(0, 6).map((o) => (
              <li key={o.id} onClick={() => go("orders", o.id)}>
                <span className="ticket-no">#{o.no}</span>
                <div className="li-main">{o.table ? tName(o.table) : `${o.type === "pickup" ? "Pickup" : "Takeaway"}${o.customer?.name ? " · " + o.customer.name : ""}`}<small>{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</small></div>
                <span className={`mins ${isLate(o, now) ? "late" : ""}`}>{elapsedMin(o, now)}m</span>
                <StatusPill st={o.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="card-head"><h3>Best sellers today</h3><span className="muted small">{t.items} items sold</span></div>
        {top.length === 0 ? <p className="muted">No sales yet today.</p> : (
          <ul className="list compact">
            {top.map((x, i) => (
              <li key={x.itemId} onClick={() => go("menu", x.itemId)}>
                <span className="rank">{i + 1}</span><Art item={ws.items.find((it) => it.id === x.itemId) || x} size={36} round={10} />
                <div className="li-main">{x.name}<small>{fmt(x.sales)}</small></div>
                <div className="mini-bar"><b>{x.qty}</b><Bar value={(x.qty / top[0].qty) * 100} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card span2">
        <div className="card-head"><h3>Busy hours today</h3><span className="muted small">Orders per hour · plan staff and baking around the peaks</span></div>
        <HourStrip hours={byHour(todays)} />
      </section>

      <section className="card span2">
        <div className="card-head"><h3>Recent orders</h3><button className="linkish" onClick={() => go("reports")}>All reports →</button></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>#</th><th>Time</th><th>Where</th><th>Items</th><th>Source</th><th className="num">Total</th><th>Status</th><th>Paid</th></tr></thead>
            <tbody>
              {ws.orders.slice(0, 8).map((o) => (
                <tr key={o.id} className="click" onClick={() => go("orders", o.id)}>
                  <td className="mono">#{o.no}</td><td>{fmtTime(o.at)}</td><td>{o.table ? tName(o.table) : o.type === "pickup" ? "Pickup" : "Takeaway"}</td>
                  <td className="ellipsis">{o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</td><td>{o.source === "pos" ? "Counter" : o.source === "kiosk" ? "Kiosk" : "QR"}</td>
                  <td className="num">{fmt(o.total)}</td><td><StatusPill st={o.status} /></td><td>{o.paid ? <Pill tone="ok">{o.payMethod}</Pill> : <Pill tone="warn">Unpaid</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
