import React, { useCallback, useEffect, useRef, useState } from "react";
import { loadWorkspace, saveWorkspace, loadSettings, saveSettings, pushWorkspace, pullWorkspace, today as todayFn, nowLocal, WS_KEY } from "./lib/store.js";
import { mergeWorkspace, isOpen, money } from "./lib/cafe.js";
import { chime, Logo } from "./ui.jsx";
import Dashboard from "./views/Dashboard.jsx";
import Orders from "./views/Orders.jsx";
import Pos from "./views/Pos.jsx";
import Tables from "./views/Tables.jsx";
import Menu from "./views/Menu.jsx";
import Customers from "./views/Customers.jsx";
import Reports from "./views/Reports.jsx";
import Settings from "./views/Settings.jsx";
import Chat from "./views/Chat.jsx";
import Guest from "./views/Guest.jsx";

const TABS = [
  ["dashboard", "🏠", "Dashboard", "Home"],
  ["orders", "🧾", "Orders"],
  ["pos", "➕", "New order", "New"],
  ["tables", "🪑", "Tables"],
  ["menu", "📖", "Menu"],
  ["customers", "💛", "Loyalty"],
  ["reports", "📊", "Reports"],
  ["settings", "⚙️", "Settings", "More"],
];

function useInstall() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia?.("(display-mode: standalone)").matches);
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const shell = /Electron|Capacitor/i.test(navigator.userAgent) || !!window.Capacitor;
  return { canInstall: !!prompt && !installed, ios: ios && !installed && !shell, install: async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice; setPrompt(null); } };
}


const route = () => {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("order/")) return { guest: true, table: h.slice(6) || null };
  if (h === "order" || h === "pickup") return { guest: true, table: null };
  if (h === "kiosk") return { guest: true, table: null, kiosk: true };
  return { guest: false, tab: TABS.some(([k]) => k === h) ? h : "dashboard" };
};

export default function App() {
  const [r, setR] = useState(route);
  useEffect(() => { const f = () => setR(route()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  if (r.guest) return <Guest table={r.table} kiosk={r.kiosk} />;
  return <Staff initialTab={r.tab} />;
}

function Staff({ initialTab }) {
  const [ws, setWs] = useState(loadWorkspace);
  const [settings, setSettingsState] = useState(loadSettings);
  const [tab, setTab] = useState(initialTab);
  const [focus, setFocus] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [seed, setSeed] = useState(null);
  const [iosHelp, setIosHelp] = useState(false);
  const [today, setToday] = useState(todayFn);
  const [now, setNow] = useState(nowLocal);
  const [sync, setSync] = useState("");
  const inst = useInstall();
  const pushTimer = useRef();
  const seen = useRef(new Set(ws.orders.filter(isOpen).map((o) => o.id)));
  const wsRef = useRef(ws);
  wsRef.current = ws;

  const toast = useCallback((m) => { setToastMsg(m); clearTimeout(toast.t); toast.t = setTimeout(() => setToastMsg(null), 3400); }, []);

  const persist = useCallback((next) => {
    if (!saveWorkspace(next)) toast("This device's storage is full. Export a backup in Settings.");
    if (settings.apiUrl) {
      clearTimeout(pushTimer.current);
      pushTimer.current = setTimeout(() => pushWorkspace(settings, next).then(() => setSync("ok")).catch(() => { setSync("fail"); toast("Saved on this device. Server sync failed."); }), 600);
    }
  }, [settings, toast]);

  const update = useCallback((fn, log) => {
    setWs((prev) => {
      let next = structuredClone(prev);
      // Pick up guest orders another tab saved in the meantime.
      try { const stored = JSON.parse(localStorage.getItem(WS_KEY) || "null"); if (stored) next = mergeWorkspace(stored, next); } catch {}
      for (const k of ["categories", "items", "modGroups", "tables", "orders", "calls", "customers", "staff", "activity"]) next[k] ||= [];
      next.cafe ||= {};
      fn(next);
      if (log) next.activity = [{ at: new Date().toISOString(), text: log }, ...next.activity].slice(0, 300);
      persist(next);
      return next;
    });
  }, [persist]);
  const replace = useCallback((data) => { setWs(data); seen.current = new Set((data.orders || []).filter(isOpen).map((o) => o.id)); persist(data); }, [persist]);
  const setSettings = (s) => { setSettingsState(s); saveSettings(s); };

  // Alert staff about orders they have not seen yet.
  const announce = useCallback((next) => {
    const fresh = (next.orders || []).filter((o) => o.status === "new" && !seen.current.has(o.id));
    fresh.forEach((o) => seen.current.add(o.id));
    if (fresh.length) {
      if (settings.sound !== false) chime();
      const o = fresh[0];
      toast(`🔔 New order #${o.no}${o.table ? ` · ${(next.tables || []).find((t) => t.id === o.table)?.name || o.table}` : ` · ${o.type === "pickup" ? "Pickup" : "Takeaway"}`} · ${money(o.total, next.cafe)}`);
    }
  }, [settings.sound, toast]);

  // Same device: a guest/kiosk tab saved an order.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== WS_KEY || !e.newValue) return;
      try { const other = JSON.parse(e.newValue); setWs((prev) => { const m = mergeWorkspace(prev, other); m.items = other.items; announce(m); return m; }); } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [announce]);

  // Server: fetch guest orders every 5 seconds.
  useEffect(() => {
    if (!settings.apiUrl) { setSync(""); return; }
    let stop = false;
    const tick = async () => {
      try {
        const remote = await pullWorkspace(settings);
        if (stop) return;
        if (!remote) { await pushWorkspace(settings, wsRef.current); setSync("ok"); return; }
        setWs((prev) => { const m = mergeWorkspace(remote, prev); m.items = remote.items.length ? mergeStock(prev.items, remote.items) : prev.items; saveWorkspace(m); announce(m); return m; });
        setSync("ok");
      } catch { setSync("fail"); }
    };
    tick();
    const t = setInterval(tick, 5000);
    return () => { stop = true; clearInterval(t); };
  }, [settings.apiUrl, settings.apiKey, announce]);

  const go = (t, f = null) => { setTab(t); setFocus(f); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const ask = (q) => { setSeed(q); setChatOpen(true); };

  useEffect(() => { history.replaceState(null, "", "#" + tab); }, [tab]);
  useEffect(() => {
    const onHash = () => { const h = location.hash.slice(1); if (TABS.some(([k]) => k === h)) setTab(h); };
    window.addEventListener("hashchange", onHash);
    const tick = setInterval(() => { setToday(todayFn()); setNow(nowLocal()); }, 20000);
    return () => { window.removeEventListener("hashchange", onHash); clearInterval(tick); };
  }, []);

  const live = ws.orders.filter((o) => o.status === "new" || o.status === "preparing").length;
  const calls = (ws.calls || []).filter((c) => !c.done).length;
  const props = { ws, update, today, now, go, toast, ask, focus, setFocus, settings };

  return (
    <div className="app">
      <header className="top noprint">
        <div className="brand">
          <Logo />
          <div><b>Cafe<span className="accent">Nest</span></b><small>{ws.cafe?.name || "Café manager"}</small></div>
        </div>
        {ws.demo && <span className="demo">● Demo café</span>}
        {sync && <span className={`syncdot ${sync}`} title={sync === "ok" ? "Synced with your server" : "Server unreachable, saving on this device"}>{sync === "ok" ? "● Synced" : "● Offline"}</span>}
        <div className="tools">
          {inst.canInstall && <button className="btn install" onClick={inst.install}>⬇ Install app</button>}
          {inst.ios && <button className="btn install" onClick={() => setIosHelp(true)}>⬇ Install app</button>}
          <button className="btn topbtn" onClick={() => go("pos")}>➕ New order</button>
        </div>
      </header>
      <nav className="tabs noprint" aria-label="Sections">
        {TABS.map(([k, ic, lbl, short]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}>
            <span className="ic">{ic}</span><span className="lbl">{lbl}</span><span className="lbls">{short || lbl}</span>
            {k === "orders" && live > 0 && <span className="badge">{live}</span>}
            {k === "tables" && calls > 0 && <span className="badge pulse">{calls}</span>}
          </button>
        ))}
      </nav>
      <main>
        {tab === "dashboard" && <Dashboard {...props} />}
        {tab === "orders" && <Orders {...props} />}
        {tab === "pos" && <Pos {...props} />}
        {tab === "tables" && <Tables {...props} />}
        {tab === "menu" && <Menu {...props} />}
        {tab === "customers" && <Customers {...props} />}
        {tab === "reports" && <Reports {...props} />}
        {tab === "settings" && <Settings {...props} replace={replace} setSettings={setSettings} />}
      </main>
      <footer className="foot noprint">CafeNest · your café's data stays on your devices unless you connect your own server</footer>
      <div className="noprint"><Chat ws={ws} today={today} now={now} settings={settings} open={chatOpen} setOpen={setChatOpen} seed={seed} clearSeed={() => setSeed(null)} /></div>
      {toastMsg && <div className="toast noprint" role="status">{toastMsg}</div>}
      {iosHelp && (
        <div className="modal" onClick={() => setIosHelp(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h3>⬇ Install on iPhone / iPad</h3>
            <p>In Safari, tap <b>Share</b> ⬆️ then <b>Add to Home Screen</b> ➕. CafeNest then opens full-screen and works offline.</p>
            <button className="btn primary wide" onClick={() => setIosHelp(false)}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Stock counts change on the server when guests order; keep the server's counts.
function mergeStock(local, remote) {
  const byId = new Map(remote.map((i) => [i.id, i]));
  return local.map((i) => { const r = byId.get(i.id); return r ? { ...i, stock: r.stock, available: r.available } : i; }).concat(remote.filter((i) => !local.some((l) => l.id === i.id)));
}
