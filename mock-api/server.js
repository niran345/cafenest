// Zero-dependency CafeNest API (Node 18+). Same REST contract as the Spring Boot backend.
// Run:  node mock-api/server.js            → http://localhost:8081
// Env:  PORT, CAFENEST_API_KEY (staff devices send it as X-API-Key), CAFENEST_DATA_DIR, CORS_ORIGIN
//
// Staff (need the key):  GET/PUT /api/workspace · GET /api/summary
// Guests (no key):       GET /api/public/menu · POST /api/public/orders · GET /api/public/orders/{id} · POST /api/public/calls
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { priceOrder, placeOrder, publicMenu, publicOrder, addCall, mergeWorkspace, validWorkspace, daySummary, isOpen } from "../web/src/lib/cafe.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pad = (n) => String(n).padStart(2, "0");
const local = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export function createServer({ apiKey = process.env.CAFENEST_API_KEY || "", dataDir = process.env.CAFENEST_DATA_DIR || path.join(here, "data"), corsOrigin = process.env.CORS_ORIGIN || "*", now = () => new Date(), guestLimit = 30 } = {}) {
  const file = path.join(dataDir, "workspace.json");
  const load = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
  const save = (ws) => { fs.mkdirSync(dataDir, { recursive: true }); const tmp = `${file}.tmp`; fs.writeFileSync(tmp, JSON.stringify(ws)); fs.renameSync(tmp, file); };
  const hits = new Map(); // simple per-IP limit for guest writes

  const send = (res, code, body) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Headers": "Content-Type, X-API-Key",
      "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
      "Cache-Control": "no-store",
    });
    res.end(code === 204 ? "" : JSON.stringify(body));
  };
  const readBody = (req, max = 20e6) => new Promise((ok, fail) => {
    let b = "", n = 0;
    req.on("data", (c) => { n += c.length; if (n > max) { fail(Object.assign(new Error("too large"), { code: 413 })); req.destroy(); } else b += c; });
    req.on("end", () => { try { ok(b ? JSON.parse(b) : null); } catch { ok(undefined); } });
  });
  const keyOk = (req) => !apiKey || (typeof req.headers["x-api-key"] === "string" && req.headers["x-api-key"].length === apiKey.length && crypto.timingSafeEqual(Buffer.from(req.headers["x-api-key"]), Buffer.from(apiKey)));
  const limited = (req) => {
    const ip = req.socket.remoteAddress || "?"; const t = Date.now();
    const list = (hits.get(ip) || []).filter((x) => t - x < 60000); list.push(t); hits.set(ip, list);
    return list.length > guestLimit;
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const p = url.pathname.replace(/\/+$/, "");
    if (req.method === "OPTIONS") return send(res, 204);
    if (p === "/api/health") return send(res, 200, { status: "UP", app: "CafeNest", mode: "node" });
    try {
      // ---- guest endpoints ----
      if (p.startsWith("/api/public/")) {
        const ws = load();
        if (!ws) return send(res, 404, { error: "This café isn't set up yet." });
        if (req.method === "GET" && p === "/api/public/menu") return send(res, 200, publicMenu(ws));
        if (req.method === "GET" && p.startsWith("/api/public/orders/")) {
          const o = (ws.orders || []).find((x) => x.id === decodeURIComponent(p.slice(19)));
          return o ? send(res, 200, publicOrder(o)) : send(res, 404, { error: "Order not found" });
        }
        if (req.method === "POST" && (p === "/api/public/orders" || p === "/api/public/calls")) {
          if (limited(req)) return send(res, 429, { error: "Too many requests. Please wait a minute." });
          const body = await readBody(req, 64e3);
          if (!body || typeof body !== "object") return send(res, 400, { error: "invalid JSON" });
          if (p === "/api/public/calls") {
            if (!(ws.tables || []).some((t) => t.id === body.table) || !["waiter", "bill"].includes(body.kind)) return send(res, 400, { error: "unknown table or request" });
            const c = addCall(ws, body.table, body.kind, local(now()));
            save(ws);
            return send(res, 200, { ok: true, id: c.id });
          }
          const open = (ws.orders || []).filter((o) => isOpen(o) && body.table && o.table === body.table).length;
          if (open >= 20) return send(res, 429, { errors: ["This table has a lot of open orders. Please ask a team member."] });
          const r = priceOrder(ws, body);
          if (!r.ok) return send(res, 422, { errors: r.errors });
          const o = placeOrder(ws, r.order, { at: local(now()), source: body.source === "kiosk" ? "kiosk" : "qr" });
          save(ws);
          return send(res, 201, publicOrder(o));
        }
        return send(res, 404, { error: "not found" });
      }

      // ---- staff endpoints ----
      if (!keyOk(req)) return send(res, 401, { error: "invalid or missing X-API-Key" });
      if (req.method === "GET" && p === "/api/workspace") { const ws = load(); return ws ? send(res, 200, ws) : send(res, 404, { error: "no café data yet" }); }
      if (req.method === "PUT" && p === "/api/workspace") {
        const ws = await readBody(req);
        if (!validWorkspace(ws)) return send(res, 400, { error: "body must be CafeNest data with cafe, categories and items" });
        const merged = mergeWorkspace(load(), ws); // never drop guest orders the device hasn't seen yet
        save(merged);
        return send(res, 200, { ok: true, savedAt: new Date().toISOString(), orders: merged.orders.length });
      }
      if (req.method === "GET" && p === "/api/summary") {
        const ws = load();
        if (!ws) return send(res, 404, { error: "no café data yet" });
        const day = local(now()).slice(0, 10);
        return send(res, 200, { cafe: ws.cafe?.name, ...daySummary(ws, day), openOrders: (ws.orders || []).filter(isOpen).length, calls: (ws.calls || []).filter((c) => !c.done).length });
      }
      return send(res, 404, { error: "not found" });
    } catch (e) {
      return send(res, e.code === 413 ? 413 : 500, { error: e.code === 413 ? "request too large" : e.message });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const PORT = Number(process.env.PORT || 8081);
  createServer().listen(PORT, () => console.log(`CafeNest API on http://localhost:${PORT}`));
}
