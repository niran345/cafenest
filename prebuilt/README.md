# Prebuilt web app (no build tools needed)

Upload the contents of `web/` to any static host (S3 + CloudFront, Netlify, cPanel, Nginx, IIS, GitHub Pages). Open the URL and click **Install app**. It starts with a demo café. Use **Settings → Start fresh** for your own.

- Staff app: `https://your-host/`
- Guest menu for a table: `https://your-host/#order/T4` (print these from **Tables → Print QR codes**)
- Pickup ordering: `https://your-host/#order` · Self-order kiosk: `https://your-host/#kiosk`

For guests to order from their own phones, run the CafeNest server and set its address in `web/config.js`:
`window.CAFENEST_CONFIG = { apiUrl: "https://api.your-cafe.com" };`

Test locally: `cd web && python3 -m http.server 8080` → http://localhost:8080
