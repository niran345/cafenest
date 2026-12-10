# CafeNest — QR Menu, Table Ordering & Café Manager

CafeNest runs the floor, counter and kitchen of an **independent café, coffee shop, bakery, brunch spot or juice bar**. Guests scan the QR code on their table, browse a beautiful menu on their own phone, order and tip. Orders land on the **kitchen board** with a chime. Staff take counter orders, watch the tables, settle bills and run a digital **loyalty stamp card**.

It is a complete white-label app with full source code. One codebase runs on **Windows, macOS, Linux, Android, iPhone/iPad and any web browser**, and the staff app works offline.

There are no monthly fees and no commission per order. You own the code and your customers' data.

---

## ⚡ One-click install (end users)

| Device | How to install |
|---|---|
| **Windows 10/11** | Run `CafeNest-Setup-1.0.0.exe` (one-click, per-user, adds Start-menu and desktop shortcuts) |
| **macOS** (Intel & Apple Silicon) | Open `CafeNest-1.0.0.dmg` → drag to Applications |
| **Linux** | Double-click `CafeNest-1.0.0.AppImage` (or install the `.deb`) |
| **Android 7+** | Open `CafeNest.apk` → Install (great for a counter tablet or kitchen screen) |
| **iPhone / iPad** | Open the hosted web link in Safari → **Share → Add to Home Screen** |
| **Any laptop** (Chrome / Edge) | Open the hosted web link → click **⬇ Install app** in the header |

Unsigned installers show a one-time warning: on Windows click **More info → Run anyway**; on a Mac **right-click → Open** the first time. Add signing certificates to remove these (see `docs/INSTALLERS.md`).

**Guests never install anything.** They scan the table QR code and the menu opens in their phone's browser.

## 🚀 Go live in 3 steps

1. **Try it**: open the app. It starts with a demo café (Brew & Bloom Café, fictional) so you can click through everything.
2. **Make it yours**: **Settings → Start fresh**, then edit the menu, prices, tax, tips and tables.
3. **Let guests order from their phones**: host the web app and the CafeNest server (Docker, any VPS, or the **$15 AWS deployment add-on**, done for you within 7 days), set the address in **Settings → Guest ordering** and **Server sync**, then **Tables → 🖨 Print QR codes**.

Without a server CafeNest still works on one device: counter orders, the kitchen board, tables, loyalty and reports, plus a guest menu and self-order kiosk on the same device or tablet.

## ✨ Features

**📱 Guest QR menu (no app, no sign-up)**
- Each table's QR code opens the menu for that table, so the order arrives with the table number
- Photos or icons, descriptions, dietary labels (vegan, vegetarian, gluten-free…), allergens, "only 3 left" and "sold out"
- Options with prices: size, milk, extra shot, syrups, eggs, add-ons, warmed up… required or optional, pick one or several
- Search, category tabs and dietary filters
- Cart, eat-in or take-away, order note, **tip choices**, tax and service charge worked out at checkout
- **Live order tracker**: Received → Being made → Ready → Served
- **🙋 Call staff** and **🧾 Request bill** buttons
- **Order ahead for pickup** link for your website, Google profile or Instagram bio
- **Self-order kiosk** mode for a tablet by the door

**🔥 Kitchen & bar board**
- New → Preparing → Ready → Served, one tap per step
- Item options and notes highlighted, timers per ticket, **red after 12 minutes**
- Chime and pop-up for every new order

**➕ Counter / POS**: walk-in, phone and table orders in seconds · options · customer lookup by phone for loyalty · paid now or later · straight to the kitchen board

**🪑 Tables**: live floor view by area (free, order in progress, seated, wants the bill, calling staff) · amount due per table · settle the bill in one step · printable **table QR cards** · add, rename and move tables (printed codes keep working)

**📖 Menu**: categories, items, prices, cost and **margin**, photos (auto-resized), icons and colours, dietary labels, allergens, option groups, prep times · **stock counts** that go down with each order and switch the item off at 0 · one-tap **sold out** switch

**💛 Loyalty**: digital stamp card (9 visits = free drink by default) · guests join with their phone number · stamps on payment · use the reward at checkout · WhatsApp and text reminders · CSV export

**🏠 Dashboard**: sales today vs the same time last week, orders, average order, open tickets, tables in use, unpaid at tables, QR share, 7-day sales, **needs you now** (calls, late tickets, sold-out and low stock), live tickets, best sellers and busy hours

**📊 Reports**: printable **monthly report PDF**: net sales, orders, average order, tips, tax collected, gross margin, QR share, daily sales, categories, payment methods, order types, top 10 items, busiest hours and weekdays · orders CSV for your accountant

**💬 Ask CafeNest assistant**
- **Offline by default**: "What should I do today?", "Sales today", "Best sellers", "What's low in stock?", "Busy hours", or how to use any feature. Nothing leaves the device.
- **Optional AI mode**: add your own **Anthropic (Claude)** or **OpenAI** key. Only totals are sent, never customer names or phone numbers.

**Platform**
- Staff app works fully offline; data stays on the device by default
- Optional **café server**: the included **Spring Boot 3 (Java 21) API**, or the zero-dependency Node API, connects guests' phones, the kitchen screen, the counter and your own phone
- Guest prices are always worked out on the server from your menu, never trusted from the phone
- Receipts for 80 mm printers · export/import backups · any currency · light and dark mode · phone to 4K layouts
- React 19 + Vite PWA · Spring Boot 3 · Node API · Electron · Capacitor · Docker · GitHub Actions CI

CafeNest **records** payments (card, cash, Apple Pay, Google Pay, gift card). It doesn't charge cards, so you keep your own card reader or POS. Add a Stripe, Square or PayPal payment link in Settings if you want one.

## 🧑‍💻 Run it locally (developers)

```bash
cd web && npm install && npm run dev          # http://localhost:5173 (demo café, no server needed)
                                              # guest menu: http://localhost:5173/#order/T4  · kiosk: /#kiosk
```
Café server (optional):
```bash
docker compose up -d                          # web :8080 + Spring Boot API :8081
# or
CAFENEST_API_KEY=change-me node mock-api/server.js
cd backend && CAFENEST_API_KEY=change-me mvn spring-boot:run
```
Then in the app: **Settings → Server sync** → `http://localhost:8081` and your API key. For guests' phones, put the server address in `web/public/config.js` (or `config.js` in your hosted copy):
```js
window.CAFENEST_CONFIG = { apiUrl: "https://api.your-cafe.com" };
```

## ✅ Tests & CI

```bash
cd web && npm test            # pricing, options, tax/tips, stock, kitchen flow, tables, loyalty, sync merge, assistant
cd mock-api && npm test       # every REST endpoint, API key, rate limits, guest orders survive staff saves
cd backend && mvn verify      # Spring MockMvc API tests
```
`.github/workflows/ci.yml` runs all three on every push. `release.yml` builds every installer on each push to `main` (as artifacts) and publishes them on `v*` tags.

## 📦 Build your own installers (3 steps)

1. Create a **private** GitHub repo and push this folder to it.
2. Optional, for a hosted web link: **Settings → Pages → Source → GitHub Actions**.
3. Tag a release (or on GitHub: **Releases → Draft a new release → tag `v1.0.0` → Publish**):
   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   ```
   About 15 minutes later, **Releases** has the `.exe`, `.dmg`, `.AppImage`, `.deb` and `.apk`.

**No build tools at all?** `prebuilt/web/` is a ready-to-host copy. Upload it to any static host and it works.

## 📁 Project layout

```
web/                  React PWA (staff app + guest menu + kiosk)
  src/lib/cafe.js        menu, pricing, orders, stock, tables, loyalty, stats, sync merge
  src/lib/demo.js        demo café (Brew & Bloom Café, fictional)
  src/lib/assistant.js   Ask CafeNest (offline + optional AI)
  src/views/             Dashboard, Orders, Pos, Tables, Menu, Customers, Reports, Settings, Chat, Guest
  public/config.js       runtime server URL
backend/              Spring Boot 3 API (Java 21) + Dockerfile
mock-api/             zero-dependency Node API with the same contract
apps/desktop/         Electron → .exe / .dmg / .AppImage / .deb
apps/mobile/          Capacitor → Android APK / iOS
prebuilt/web/         ready-to-host build
docs/                 API, architecture, AWS deploy, installers, security notes, privacy template
```

## 🎨 Customise

- **Branding**: colours are CSS variables at the top of `web/src/styles.css`; the logo is in `web/src/ui.jsx` and icons in `web/public/`.
- **Menu, options, tables, tax, tips, loyalty goal, currency, payment link**: all editable in the app.
- **Starter menu for new cafés**: `web/src/lib/demo.js`.

## 📜 Licence and support

Commercial licence: see `LICENSE.md`. **Lifetime support and free updates** are included: reply to your Gumroad receipt with your question.

**AWS deployment add-on ($15):** we set CafeNest up on your own AWS account **within 7 days**. See `docs/AWS-DEPLOY.md`.
