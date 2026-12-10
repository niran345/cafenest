// Runtime config: edit after deploying, no rebuild needed.
// Leave apiUrl empty to keep all data on each device (default).
// For guests to order from their own phones, run the server in /backend (or /mock-api)
// and put its address here. Staff also enter it, with the API key, in Settings → Server sync.
// window.CAFENEST_CONFIG = { apiUrl: "https://api.your-cafe.com" };
window.CAFENEST_CONFIG = window.CAFENEST_CONFIG || { apiUrl: "" };
