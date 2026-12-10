import React, { useState } from "react";
import { rangeOrders, topItems, byCategory, byHour, byMethod, money, round2, TYPE_LABEL, iso } from "../lib/cafe.js";
import { download } from "../lib/store.js";
import { HourStrip, Logo } from "../ui.jsx";

const monthEnd = (m) => { const d = new Date(m + "-01T12:00:00"); d.setMonth(d.getMonth() + 1); d.setDate(0); return iso(d); };

export default function Reports({ ws, today }) {
  const months = [...new Set(ws.orders.map((o) => o.at.slice(0, 7)))].sort().reverse();
  const [month, setMonth] = useState(months[0] || today.slice(0, 7));
  const from = month + "-01", to = monthEnd(month) < today ? monthEnd(month) : today;
  const fmt = (n) => money(n, ws.cafe);
  const all = ws.orders.filter((o) => o.at.slice(0, 10) >= from && o.at.slice(0, 10) <= to);
  const os = rangeOrders(ws, from, to);
  const cancelled = all.length - os.length;
  const sales = round2(os.reduce((s, o) => s + o.subtotal, 0));
  const tips = round2(os.reduce((s, o) => s + o.tip, 0));
  const tax = round2(os.reduce((s, o) => s + o.tax, 0));
  const svc = round2(os.reduce((s, o) => s + (o.service || 0), 0));
  const avg = os.length ? round2(sales / os.length) : 0;
  const qr = os.filter((o) => o.source !== "pos").length;
  const cost = round2(os.reduce((s, o) => s + o.lines.reduce((a, l) => a + (ws.items.find((i) => i.id === l.itemId)?.cost || 0) * l.qty, 0), 0));
  const days = []; for (let d = new Date(from + "T12:00:00"); iso(d) <= to; d.setDate(d.getDate() + 1)) days.push(iso(d));
  const daily = days.map((d) => ({ d, v: round2(os.filter((o) => o.at.startsWith(d)).reduce((s, o) => s + o.subtotal, 0)) }));
  const maxD = Math.max(1, ...daily.map((x) => x.v));
  const best = daily.reduce((a, b) => (b.v > a.v ? b : a), daily[0] || { d: from, v: 0 });
  const cats = byCategory(ws, os);
  const top = topItems(os, 10);
  const methods = byMethod(os);
  const types = Object.entries(os.reduce((m, o) => ({ ...m, [o.type]: (m[o.type] || 0) + 1 }), {}));
  const dow = [0, 1, 2, 3, 4, 5, 6].map((i) => { const ds = daily.filter((x) => new Date(x.d + "T12:00:00").getDay() === i); return { i, avg: ds.length ? round2(ds.reduce((s, x) => s + x.v, 0) / ds.length) : 0 }; });
  const label = new Date(from + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  const csv = () => download(`cafenest-orders-${month}.csv`, ["Order,Date,Time,Type,Table,Source,Customer,Items,Subtotal,Service,Tax,Tip,Total,Status,Paid,Method", ...all.map((o) => [o.no, o.at.slice(0, 10), o.at.slice(11, 16), TYPE_LABEL[o.type], o.table || "", o.source, o.customer?.name || "", o.lines.map((l) => `${l.qty}x ${l.name}`).join("; "), o.subtotal, o.service || 0, o.tax, o.tip, o.total, o.status, o.paid ? "yes" : "no", o.payMethod || ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n"), "text/csv");

  return (
    <div className="audit">
      <div className="card-head pagehead noprint">
        <div><h2>Reports</h2><p className="muted">Monthly report for you, your accountant or investors. Print it or save it as a PDF.</p></div>
        <div className="row gap wrap">
          <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">{(months.length ? months : [month]).map((m) => <option key={m} value={m}>{new Date(m + "-01T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" })}</option>)}</select>
          <button className="btn" onClick={csv}>⬇ Orders CSV</button>
          <button className="btn primary" onClick={() => window.print()}>🖨 Print / Save PDF</button>
        </div>
      </div>
      <article className="paper printable">
        <div className="paper-head">
          <div className="row gap"><Logo size={44} /><div><h1>{ws.cafe.name}</h1><p>Monthly sales report · {label}{to < monthEnd(month) ? ` (to ${new Date(to + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })})` : ""}</p></div></div>
          <div className="paper-score"><b>{fmt(sales)}</b><span>Net sales</span></div>
        </div>
        <div className="pkpis">
          <div><b>{os.length.toLocaleString()}</b><span>Orders</span></div>
          <div><b>{fmt(avg)}</b><span>Average order</span></div>
          <div><b>{fmt(tips)}</b><span>Tips for the team</span></div>
          <div><b>{fmt(tax)}</b><span>Sales tax collected</span></div>
          <div><b>{cost ? pct(sales - cost, sales) + "%" : "—"}</b><span>Gross margin</span></div>
          <div><b>{pct(qr, os.length)}%</b><span>QR / kiosk orders</span></div>
        </div>

        <h2>Daily sales</h2>
        <div className="spark">{daily.map((x) => <div key={x.d} title={`${x.d}: ${fmt(x.v)}`}><i style={{ height: `${(x.v / maxD) * 100}%` }} /><span>{Number(x.d.slice(8))}</span></div>)}</div>
        <p className="muted">Best day: {new Date(best.d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })} with {fmt(best.v)}. Average per day {fmt(round2(sales / Math.max(1, daily.filter((x) => x.v).length)))}. {cancelled} cancelled order{cancelled === 1 ? "" : "s"}.</p>

        <div className="pcols">
          <div className="pblock">
            <h2>Sales by category</h2>
            <table className="ptable"><thead><tr><th>Category</th><th className="num">Items</th><th className="num">Sales</th><th className="num">Share</th></tr></thead>
              <tbody>{cats.map((c) => <tr key={c.name}><td>{c.icon} {c.name}</td><td className="num">{c.qty}</td><td className="num">{fmt(c.sales)}</td><td className="num">{pct(c.sales, sales)}%</td></tr>)}</tbody></table>
          </div>
          <div className="pblock">
            <h2>Payments</h2>
            <table className="ptable"><thead><tr><th>Method</th><th className="num">Collected</th><th className="num">Share</th></tr></thead>
              <tbody>{methods.map((m) => <tr key={m.name}><td>{m.name}</td><td className="num">{fmt(m.total)}</td><td className="num">{pct(m.total, methods.reduce((s, x) => s + x.total, 0))}%</td></tr>)}</tbody></table>
            <h3>Order types</h3>
            <table className="ptable"><tbody>{types.map(([k, n]) => <tr key={k}><td>{TYPE_LABEL[k]}</td><td className="num">{n}</td><td className="num">{pct(n, os.length)}%</td></tr>)}{svc > 0 && <tr><td>Service charge collected</td><td className="num" colSpan={2}>{fmt(svc)}</td></tr>}</tbody></table>
          </div>
        </div>

        <h2>Top 10 items</h2>
        <table className="ptable"><thead><tr><th>#</th><th>Item</th><th className="num">Sold</th><th className="num">Sales</th><th className="num">Margin</th></tr></thead>
          <tbody>{top.map((x, i) => { const it = ws.items.find((y) => y.id === x.itemId); const m = it?.cost ? pct(x.sales - it.cost * x.qty, x.sales) + "%" : "—"; return <tr key={x.itemId}><td>{i + 1}</td><td>{x.icon} {x.name}</td><td className="num">{x.qty}</td><td className="num">{fmt(x.sales)}</td><td className="num">{m}</td></tr>; })}</tbody></table>

        <div className="pcols">
          <div className="pblock"><h2>Busiest hours</h2><HourStrip hours={byHour(os)} /></div>
          <div className="pblock">
            <h2>Average sales by weekday</h2>
            <table className="ptable"><tbody>{[1, 2, 3, 4, 5, 6, 0].map((i) => <tr key={i}><td>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i]}</td><td className="num">{fmt(dow[i].avg)}</td></tr>)}</tbody></table>
          </div>
        </div>
        <p className="pfoot muted">Generated by CafeNest on {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. Net sales exclude tax, service charge and tips. Margin uses the item costs entered in the menu.</p>
      </article>
    </div>
  );
}
