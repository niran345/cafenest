import React, { useState } from "react";
import { download, ping, pullWorkspace, pushWorkspace } from "../lib/store.js";
import { makeDemo } from "../lib/demo.js";
import { validWorkspace, uid } from "../lib/cafe.js";
import { Field, Pill } from "../ui.jsx";

const CURRENCIES = [["USD", "en-US", "US dollar ($)"], ["CAD", "en-CA", "Canadian dollar"], ["GBP", "en-GB", "British pound (£)"], ["EUR", "en-IE", "Euro (€)"], ["AUD", "en-AU", "Australian dollar"], ["INR", "en-IN", "Indian rupee (₹)"], ["AED", "en-AE", "UAE dirham"], ["SGD", "en-SG", "Singapore dollar"]];

export default function Settings({ ws, update, replace, settings, setSettings, today, toast }) {
  const [c, setC] = useState({ ...ws.cafe, tipsText: (ws.cafe.tips || []).join(", ") });
  const [s, setS] = useState({ ...settings });
  const [test, setTest] = useState("");
  const [sure, setSure] = useState(false);
  const [staff, setStaff] = useState({ name: "", role: "Barista" });
  const set = (k, v) => setC((x) => ({ ...x, [k]: v }));

  const saveCafe = () => {
    const tips = c.tipsText.split(/[ ,]+/).map(Number).filter((n) => n >= 0 && n <= 50).slice(0, 5);
    const { tipsText, ...rest } = c;
    update((w) => { w.cafe = { ...w.cafe, ...rest, taxRate: Number(rest.taxRate) || 0, serviceCharge: Number(rest.serviceCharge) || 0, loyaltyGoal: Math.max(2, Number(rest.loyaltyGoal) || 9), tips: tips.length ? tips : [0, 15, 18, 20], guestUrl: String(rest.guestUrl || "").trim() }; }, "Café settings saved");
    toast("Café settings saved");
  };
  const saveConn = async () => {
    setSettings(s);
    if (!s.apiUrl) return toast("Server sync turned off. Data stays on this device.");
    setTest("Testing…");
    try {
      await ping(s);
      const remote = await pullWorkspace(s);
      if (!remote) { await pushWorkspace(s, ws); setTest("✓ Connected. This device's café was uploaded to the server."); }
      else { replace(remote); setTest("✓ Connected. Loaded the café from the server."); }
    } catch (e) { setTest(`✗ Could not connect: ${e.message}`); }
  };
  const importFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    f.text().then((t) => { const d = JSON.parse(t); if (!validWorkspace(d)) throw new Error(); replace(d); toast("Backup restored"); }).catch(() => toast("That file isn't a CafeNest backup."));
  };
  const fresh = () => {
    const d = makeDemo(today);
    replace({ ...d, demo: false, cafe: { ...d.cafe, name: "My Café", tagline: "", address: "", phone: "", wifi: "" }, orders: [], calls: [], customers: [], activity: [{ at: new Date().toISOString(), text: "Started fresh" }] });
    toast("Started fresh with a sample menu you can edit");
  };

  return (
    <div className="grid two">
      <section className="card">
        <h3>☕ Your café</h3>
        <Field label="Café name"><input value={c.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Tagline"><input value={c.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Specialty coffee & brunch" /></Field>
        <div className="form2">
          <Field label="Phone"><input value={c.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Opening hours"><input value={c.hours} onChange={(e) => set("hours", e.target.value)} /></Field>
        </div>
        <Field label="Address"><input value={c.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <Field label="Guest Wi-Fi (shown on the menu)" hint="Leave empty to hide it."><input value={c.wifi} onChange={(e) => set("wifi", e.target.value)} /></Field>
        <h3>💵 Money</h3>
        <div className="form2">
          <Field label="Currency"><select value={c.currency} onChange={(e) => { const x = CURRENCIES.find((y) => y[0] === e.target.value); setC((v) => ({ ...v, currency: x[0], locale: x[1] })); }}>{CURRENCIES.map(([k, , l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Sales tax %" hint="Added at checkout (e.g. 8.875 for NYC)"><input type="number" min="0" max="30" step="0.001" value={c.taxRate} onChange={(e) => set("taxRate", e.target.value)} /></Field>
          <Field label="Service charge %" hint="0 to turn off"><input type="number" min="0" max="30" step="0.5" value={c.serviceCharge} onChange={(e) => set("serviceCharge", e.target.value)} /></Field>
          <Field label="Tip choices %" hint="Up to 5, e.g. 0, 15, 18, 20"><input value={c.tipsText} onChange={(e) => set("tipsText", e.target.value)} /></Field>
          <Field label="Stamps for a free drink"><input type="number" min="2" max="20" value={c.loyaltyGoal} onChange={(e) => set("loyaltyGoal", e.target.value)} /></Field>
          <Field label="Payment link (optional)" hint="Stripe, Square or PayPal link"><input value={c.payLink} onChange={(e) => set("payLink", e.target.value)} placeholder="https://buy.stripe.com/…" /></Field>
        </div>
        <h3>📱 Guest ordering</h3>
        <Field label="Public address of your CafeNest web app" hint="Table QR codes point here, e.g. https://order.yourcafe.com. Leave empty to use this device's address."><input value={c.guestUrl} onChange={(e) => set("guestUrl", e.target.value)} placeholder="https://order.yourcafe.com" /></Field>
        <button className="btn primary wide" onClick={saveCafe}>Save café settings</button>
      </section>

      <div className="stack">
        <section className="card">
          <h3>🔄 Server sync & live guest orders</h3>
          <p className="muted small">Connect the included CafeNest server so guests' phones, the kitchen screen, the counter and your own phone share one café. Without a server everything stays on this device.</p>
          <Field label="Server address"><input value={s.apiUrl} onChange={(e) => setS({ ...s, apiUrl: e.target.value.trim() })} placeholder="https://api.yourcafe.com" /></Field>
          <Field label="Staff API key"><input type="password" value={s.apiKey} onChange={(e) => setS({ ...s, apiKey: e.target.value })} autoComplete="off" /></Field>
          <button className="btn wide" onClick={saveConn}>Save & test connection</button>
          {test && <p className={test.startsWith("✓") ? "okbox" : "warnbox"}>{test}</p>}
        </section>

        <section className="card">
          <h3>💬 Ask CafeNest assistant</h3>
          <p className="muted small">Works offline by default. For free-form answers add your own AI key. Only totals are sent (sales, order counts, item names). Customer names and phone numbers are never sent.</p>
          <Field label="AI mode"><select value={s.aiProvider} onChange={(e) => setS({ ...s, aiProvider: e.target.value })}><option value="off">Off (offline answers)</option><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI</option></select></Field>
          {s.aiProvider !== "off" && <><Field label="API key"><input type="password" value={s.aiKey} onChange={(e) => setS({ ...s, aiKey: e.target.value })} autoComplete="off" /></Field><Field label="Model (optional)"><input value={s.aiModel} onChange={(e) => setS({ ...s, aiModel: e.target.value })} placeholder={s.aiProvider === "anthropic" ? "claude-haiku-5-5" : "gpt-4.1-mini"} /></Field></>}
          <label className="check"><input type="checkbox" checked={s.sound !== false} onChange={(e) => setS({ ...s, sound: e.target.checked })} /> 🔔 Chime when a new order arrives</label>
          <button className="btn wide" onClick={() => { setSettings(s); toast("Saved"); }}>Save</button>
        </section>

        <section className="card">
          <h3>👥 Team</h3>
          <ul className="list compact">{(ws.staff || []).map((m) => <li key={m.id}><span className="li-ic">👤</span><div className="li-main">{m.name}<small>{m.role}</small></div><button className="btn small ghost" onClick={() => update((w) => { w.staff = w.staff.filter((x) => x.id !== m.id); }, `Removed ${m.name}`)}>Remove</button></li>)}</ul>
          <div className="row gap staff-add"><input value={staff.name} onChange={(e) => setStaff({ ...staff, name: e.target.value })} placeholder="Name" /><select value={staff.role} onChange={(e) => setStaff({ ...staff, role: e.target.value })}>{["Owner", "Manager", "Barista", "Kitchen", "Server"].map((r) => <option key={r}>{r}</option>)}</select><button className="btn" disabled={!staff.name.trim()} onClick={() => { update((w) => { w.staff.push({ id: uid("s"), ...staff, name: staff.name.trim() }); }, `Added ${staff.name}`); setStaff({ name: "", role: "Barista" }); }}>Add</button></div>
        </section>

        <section className="card">
          <h3>💾 Data & backups</h3>
          <p className="muted small">{ws.orders.length.toLocaleString()} orders · {ws.items.length} menu items · {ws.customers.length} loyalty members {ws.demo && <Pill tone="warn">Demo data</Pill>}</p>
          <div className="row gap wrap">
            <button className="btn" onClick={() => download(`cafenest-backup-${today}.json`, JSON.stringify(ws))}>⬇ Export backup</button>
            <label className="btn">⬆ Restore backup<input type="file" accept="application/json,.json" onChange={importFile} hidden /></label>
            <button className="btn" onClick={() => { replace(makeDemo(today)); toast("Demo café reloaded"); }}>↺ Reload demo</button>
            <button className="btn danger" onClick={() => (sure ? (fresh(), setSure(false)) : setSure(true))}>{sure ? "Tap again: erase orders & customers" : "Start fresh"}</button>
          </div>
          <h4 className="grp">Recent activity</h4>
          <ul className="activity">{(ws.activity || []).slice(0, 8).map((a, i) => <li key={i}><span className="muted">{new Date(a.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span> · {a.text}</li>)}</ul>
        </section>
      </div>
    </div>
  );
}
