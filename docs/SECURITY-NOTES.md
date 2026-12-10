# Security notes

- Café data stays on the device unless you connect your own server. Use HTTPS for any server and set a long random `CAFENEST_API_KEY`.
- Staff endpoints need the API key (compared in constant time). Guest endpoints (`/api/public/*`) are open by design and can only: read the public menu, place an order, read an order's status by its random id, and call staff or request the bill.
- Guest orders are **priced on the server** from your menu. Quantities, options, table codes and stock are validated, text is cleaned and shortened, request bodies are capped, and guest writes are rate limited per IP (30/min) and per table (20 open orders).
- The public menu never includes item costs or exact stock counts, and guest order status never includes customer names, phone numbers or payment methods.
- Restrict `CORS_ORIGINS` to your web app's URL in production. Consider AWS WAF or Cloudflare in front of the server.
- The desktop app grants no device permissions. External links open in the system browser.
- AI mode (optional) sends totals only: sales, order counts, item names and stock. No customer names or phone numbers.
- CafeNest does not store card numbers and does not process payments.
- Export backups regularly (Settings → Export backup). On a server, back up the `CAFENEST_DATA_DIR` volume.
