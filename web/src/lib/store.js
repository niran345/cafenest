// Local persistence (localStorage) and optional sync with the café server (Spring Boot or Node API).
import { makeDemo } from "./demo.js";

export const WS_KEY = "cafenest-ws-v1";
const SET_KEY = "cafenest-settings-v1";
const pad = (n) => String(n).padStart(2, "0");
// The café's local calendar date and wall-clock time (no timezone suffix).
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const nowLocal = () => { const d = new Date(); return `${today()}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };

export function loadWorkspace() {
  try { const s = localStorage.getItem(WS_KEY); if (s) return JSON.parse(s); } catch {}
  const ws = makeDemo(today());
  saveWorkspace(ws);
  return ws;
}
export function saveWorkspace(ws) {
  try { localStorage.setItem(WS_KEY, JSON.stringify(ws)); return true; } catch { return false; }
}

export const DEFAULT_SETTINGS = { apiUrl: "", apiKey: "", aiProvider: "off", aiKey: "", aiModel: "", sound: true };
export function loadSettings() {
  const cfg = typeof window !== "undefined" ? window.CAFENEST_CONFIG || {} : {};
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SET_KEY) || "{}"); } catch {}
  return { ...DEFAULT_SETTINGS, apiUrl: cfg.apiUrl || "", ...s };
}
export function saveSettings(s) { try { localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch {} }
export const runtimeApi = () => (typeof window !== "undefined" && window.CAFENEST_CONFIG?.apiUrl) || "";

// ---- Staff sync (needs the API key) ----
const headers = (s) => ({ "content-type": "application/json", ...(s.apiKey ? { "x-api-key": s.apiKey } : {}) });
const base = (u) => String(u || "").replace(/\/$/, "");
export async function pullWorkspace(s) {
  const r = await fetch(`${base(s.apiUrl)}/api/workspace`, { headers: headers(s) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Server error ${r.status}`);
  return r.json();
}
export async function pushWorkspace(s, ws) {
  const r = await fetch(`${base(s.apiUrl)}/api/workspace`, { method: "PUT", headers: headers(s), body: JSON.stringify(ws) });
  if (!r.ok) throw new Error(`Server error ${r.status}`);
  return r.json();
}
export async function ping(s) {
  const r = await fetch(`${base(s.apiUrl)}/api/health`, { headers: headers(s) });
  return r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`));
}

// ---- Guest endpoints (no key; prices are worked out on the server) ----
const j = async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.errors?.join(" ") || d.error || `HTTP ${r.status}`), { errors: d.errors }); return d; };
export const guestApi = {
  menu: (api) => fetch(`${base(api)}/api/public/menu`).then(j),
  order: (api, req) => fetch(`${base(api)}/api/public/orders`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) }).then(j),
  status: (api, id) => fetch(`${base(api)}/api/public/orders/${encodeURIComponent(id)}`).then(j),
  call: (api, table, kind) => fetch(`${base(api)}/api/public/calls`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ table, kind }) }).then(j),
};

export function download(name, text, type = "application/json") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Resize a picked photo to a small JPEG data URL so menus stay light. */
export function photoToDataUrl(file, max = 560) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = fail;
    img.src = URL.createObjectURL(file);
  });
}
