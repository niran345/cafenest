# Architecture

```
 Guest phones ──(QR: /#order/T4)──┐
 Self-order kiosk ──(/#kiosk)─────┤   /api/public/*  (no key, server-side pricing, rate limits)
                                  ▼
                        CafeNest server  ── data/workspace.json (swap for a database if you like)
                        Spring Boot 3 or Node
                                  ▲
 Counter, kitchen screen, ────────┘   /api/workspace (X-API-Key, merge by id, polled every 5 s)
 owner's phone (staff app)
```

- **One React app** serves three experiences by URL: the staff app (`/#dashboard`, `/#orders`…), the guest menu (`/#order/T4`, `/#order` for pickup) and the kiosk (`/#kiosk`).
- **`web/src/lib/cafe.js`** holds every business rule: modifiers, pricing, tax/service/tips, validation, stock, kitchen flow, table state, loyalty, stats and the sync merge. The Node server imports it directly; `CafeService.java` mirrors it for Spring Boot, and both are covered by tests.
- **Offline first**: the staff app keeps the café in `localStorage` and works without a network. A server is only needed for guests' own phones and for several staff devices.
- **Same-device mode**: without a server, the guest menu and kiosk save straight into the same browser storage, and open staff tabs update instantly through the `storage` event.
- **Desktop** (Electron) and **mobile** (Capacitor) wrap the same build. No native plugins are needed.
