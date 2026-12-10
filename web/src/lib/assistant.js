// "Ask CafeNest": answers from the café's live data and a built-in help guide.
// Offline by default. Optional AI mode sends only totals, never customer names or phones.
import { daySummary, rangeOrders, topItems, lowStock, soldOut, isOpen, isLate, elapsedMin, tableState, money, loyaltyGoal, iso, byHour, round2 } from "./cafe.js";

const HELP = [
  [/qr|scan|table code|print.*code/, "**Table QR codes**: open **Tables → 🖨 Print QR codes**. Each code opens the menu for that table, so orders arrive with the table number. For guests' own phones, host CafeNest online and set the address in **Settings → Guest ordering**."],
  [/kitchen|board|ticket|bump|kds/, "**Kitchen board**: open **Orders**. Tickets move **New → Preparing → Ready → Served** with one tap. Tickets turn red after 12 minutes, and a chime plays for new orders."],
  [/86|sold out|out of|unavailable|switch off/, "**Sold out**: in **Menu**, flip the switch next to the item. It shows as sold out on guests' phones straight away. Items with a stock count switch off by themselves at 0."],
  [/stock|inventory/, "**Stock**: give an item a stock count in **Menu → edit item**. Each order takes it down, and at 5 or fewer it shows in *Low stock*."],
  [/loyal|stamp|reward|free drink/, "**Loyalty**: guests add their phone number when ordering. Each paid order adds a stamp. When they reach the goal (set in **Settings → Money**), use the reward when taking payment or in **Loyalty**."],
  [/pay|bill|card|cash|check out/, "**Payments**: open an order or a table and choose **Mark paid** with the method. CafeNest records payments; take the money on your own card reader or POS. Guests can tap **Request bill** from their phone."],
  [/tax|service charge|tip/, "**Tax, service and tips**: set them in **Settings → Money**. Tax is added at checkout and guests pick a tip from your choices."],
  [/option|modifier|milk|size|add-on/, "**Options**: **Menu → 🎛️ Options** holds groups like Size, Milk and Extras with prices. Choose which items use them in the item editor."],
  [/photo|image|picture/, "**Photos**: in **Menu → edit item → Photo**, pick an image. It is shrunk to a small JPEG so the menu stays fast."],
  [/counter|pos|walk.?in|phone order/, "**Counter orders**: tap **➕ New order**, pick items, choose Takeaway, Table or Pickup, and **Send to kitchen**. Tick *Paid now* if they paid at the till."],
  [/kiosk|self.?order|tablet/, "**Self-order kiosk**: open the kiosk link from **Tables → Guest ordering links** on a tablet. Guests order and pay at the counter, and the screen resets after each order."],
  [/report|pdf|accountant|month/, "**Reports**: **Reports** has a printable monthly report: sales, tips, tax, best sellers, categories, payments and busy hours. Use **Print / Save PDF**, or download the orders CSV."],
  [/sync|server|several devices|multiple devices|aws/, "**Several devices**: run the included server (Docker or the $15 AWS setup) and enter its address and key in **Settings → Server sync**. Guests' phones, the kitchen screen and the counter then share one café."],
  [/data|privacy|stored|where.*save|backup/, "**Your data** stays on this device by default (and on your own server if you connect one). Export a backup any time in **Settings → Data & backups**."],
  [/install|download|app/, "**Install**: Windows, Mac, Linux and Android installers come with CafeNest. On iPhone, open the web link in Safari → Share → **Add to Home Screen**."],
];

export function contextSummary(ws, today, now) {
  const t = daySummary(ws, today);
  const from = new Date(today + "T12:00:00"); from.setDate(from.getDate() - 29);
  const month = rangeOrders(ws, iso(from), today);
  const top = topItems(month, 5).map((x) => `${x.name} (${x.qty})`).join(", ");
  const live = ws.orders.filter(isOpen);
  return [
    `Café: ${ws.cafe.name}. Currency ${ws.cafe.currency}. Tax ${ws.cafe.taxRate}%.`,
    `Today: ${t.orders} orders, sales ${t.sales}, average ${t.avg}, tips ${t.tips}.`,
    `Last 30 days: ${month.length} orders, sales ${round2(month.reduce((s, o) => s + o.subtotal, 0))}. Best sellers: ${top}.`,
    `Open tickets: ${live.length} (${live.filter((o) => isLate(o, now)).length} late). Calls waiting: ${(ws.calls || []).filter((c) => !c.done).length}.`,
    `Sold out: ${soldOut(ws).map((i) => i.name).join(", ") || "none"}. Low stock: ${lowStock(ws).map((i) => `${i.name} ${i.stock}`).join(", ") || "none"}.`,
    `Loyalty members: ${(ws.customers || []).length}.`,
  ].join("\n");
}

export function answerOffline(q, ws, today, now = today + "T12:00:00") {
  const s = String(q || "").toLowerCase().trim();
  const fmt = (n) => money(n, ws.cafe);
  const t = daySummary(ws, today);
  if (!s || /^(hi|hello|hey|hello there)\b/.test(s) || s === "hello") {
    return `Hi! I'm **Ask CafeNest** ☕ I can answer from your café's live numbers or explain any feature.\n\nTry **"What should I do today?"**, **"Sales today"**, **"Best sellers"** or **"What's low in stock?"**`;
  }
  if (/^(how|can i|where|what is|what's the way)|how (do|can|to)/.test(s)) for (const [re, a] of HELP) if (re.test(s)) return a;
  if (/what should i do|to.?do|priorit|attention|needs? me/.test(s)) {
    const calls = (ws.calls || []).filter((c) => !c.done);
    const late = ws.orders.filter((o) => isLate(o, now));
    const low = lowStock(ws).filter((i) => i.available);
    const ready = (ws.customers || []).filter((c) => c.stamps >= loyaltyGoal(ws)).length;
    const lines = [];
    calls.forEach((c) => lines.push(`• ${c.kind === "bill" ? "🧾" : "🙋"} **${ws.tables.find((x) => x.id === c.table)?.name || c.table}** ${c.kind === "bill" ? "wants the bill" : "is calling for staff"} (${elapsedMin(c, now)} min)`));
    late.forEach((o) => lines.push(`• ⏱️ Order **#${o.no}** has waited ${elapsedMin(o, now)} min. Bump it on the kitchen board.`));
    low.slice(0, 3).forEach((i) => lines.push(`• 📦 **${i.name}**: only ${i.stock} left. Bake or prep more, or switch it off.`));
    if (ready) lines.push(`• 🎁 ${ready} loyalty member${ready > 1 ? "s have" : " has"} a free drink ready. Offer it when they pay.`);
    return lines.length ? `Here's what needs you right now:\n${lines.join("\n")}` : "Nothing urgent: no calls, no late tickets, stock is fine. ✨ A good moment to check **Reports** or prep for the next rush.";
  }
  if (/sales|revenue|made|takings|how.*doing|today/.test(s) && !/month|week/.test(s)) {
    return `**Today so far**: ${fmt(t.sales)} from ${t.orders} orders (average ${fmt(t.avg)}), plus ${fmt(t.tips)} in tips. ${t.items} items sold.`;
  }
  if (/week|month|30 days/.test(s) && /sales|revenue|made|doing/.test(s)) {
    const days = /week/.test(s) ? 7 : 30;
    const from = new Date(today + "T12:00:00"); from.setDate(from.getDate() - (days - 1));
    const os = rangeOrders(ws, iso(from), today);
    const sum = round2(os.reduce((a, o) => a + o.subtotal, 0));
    return `**Last ${days} days**: ${fmt(sum)} from ${os.length} orders (average ${fmt(os.length ? sum / os.length : 0)}, about ${fmt(sum / days)} a day).`;
  }
  if (/best|top|popular|sell/.test(s)) {
    const from = new Date(today + "T12:00:00"); from.setDate(from.getDate() - 29);
    const top = topItems(rangeOrders(ws, iso(from), today), 5);
    return `**Best sellers, last 30 days**:\n${top.map((x, i) => `${i + 1}. ${x.icon} ${x.name}: ${x.qty} sold, ${fmt(x.sales)}`).join("\n")}`;
  }
  if (/stock|low|run(ning)? out|sold out|86/.test(s)) {
    const low = lowStock(ws), out = soldOut(ws);
    return `**Sold out**: ${out.map((i) => i.name).join(", ") || "nothing"}.\n**Low stock**: ${low.filter((i) => i.available).map((i) => `${i.name} (${i.stock})`).join(", ") || "nothing"}.\n\nUpdate counts in **Menu → edit item**.`;
  }
  if (/open|pending|kitchen status|orders? (now|waiting)|queue/.test(s)) {
    const live = ws.orders.filter(isOpen);
    return live.length ? `**${live.length} open orders**:\n${live.slice(0, 8).map((o) => `• #${o.no} · ${o.table ? ws.tables.find((x) => x.id === o.table)?.name : o.customer?.name || "Pickup"} · ${o.status} · ${elapsedMin(o, now)} min`).join("\n")}` : "No open orders right now.";
  }
  if (/busy|peak|rush|hour/.test(s)) {
    const from = new Date(today + "T12:00:00"); from.setDate(from.getDate() - 29);
    const hs = byHour(rangeOrders(ws, iso(from), today)).sort((a, b) => b.orders - a.orders).slice(0, 3);
    return `Your busiest hours over the last 30 days: ${hs.map((h) => `**${h.hour % 12 || 12}${h.hour < 12 ? "am" : "pm"}** (${h.orders} orders)`).join(", ")}. Schedule an extra barista then.`;
  }
  if (/table/.test(s) && !/qr|code|add/.test(s)) {
    const busy = ws.tables.map((tb) => [tb, tableState(ws, tb.id, now)]).filter(([, st]) => st.state !== "free");
    return busy.length ? `**${busy.length} of ${ws.tables.length} tables in use**:\n${busy.map(([tb, st]) => `• ${tb.name}: ${st.state}${st.due ? `, ${fmt(st.due)} due` : ""}`).join("\n")}` : "All tables are free.";
  }
  if (/customer|regular|loyal/.test(s) && !/how/.test(s)) {
    const cs = [...(ws.customers || [])].sort((a, b) => b.visits - a.visits).slice(0, 5);
    return `**${(ws.customers || []).length} loyalty members.** Top regulars:\n${cs.map((c) => `• ${c.name}: ${c.visits} visits, ${c.stamps}/${loyaltyGoal(ws)} stamps`).join("\n")}`;
  }
  for (const [re, a] of HELP) if (re.test(s)) return a;
  const item = ws.items.find((i) => s.includes(i.name.toLowerCase()));
  if (item) {
    const from = new Date(today + "T12:00:00"); from.setDate(from.getDate() - 29);
    const x = topItems(rangeOrders(ws, iso(from), today), 999).find((y) => y.itemId === item.id);
    return `${item.icon} **${item.name}**: ${fmt(item.price)}${item.cost ? `, costs ${fmt(item.cost)} to make (${Math.round(((item.price - item.cost) / item.price) * 100)}% margin)` : ""}. ${x ? `${x.qty} sold in the last 30 days.` : "No sales in the last 30 days."} ${item.available ? "On the menu." : "Currently sold out."}${item.stock != null && item.stock !== "" ? ` Stock: ${item.stock}.` : ""}`;
  }
  return "I'm not sure about that one. Try **\"Sales today\"**, **\"Best sellers\"**, **\"What's low in stock?\"**, **\"Busy hours\"**, or ask how to use a feature, like **\"How do QR codes work?\"**";
}

const SYSTEM = "You are Ask CafeNest, a friendly assistant inside a café management app. Answer briefly and practically, using the café summary. Use the café's currency. If you don't know, say so. Never invent customer names.";

export async function answerAI({ provider, key, model, question, ws, today, now, history = [] }) {
  const sys = `${SYSTEM}\n\nCafé summary:\n${contextSummary(ws, today, now)}`;
  let past = history.slice(-6).map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));
  while (past.length && past[0].role !== "user") past = past.slice(1);
  const msgs = [...past, { role: "user", content: question }];
  if (provider === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: model || "claude-haiku-5-5", max_tokens: 800, system: sys, messages: msgs }),
    });
    if (!r.ok) throw new Error(`Anthropic API error ${r.status}`);
    const d = await r.json();
    return (d.content || []).map((b) => b.text || "").join("").trim();
  }
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: model || "gpt-4.1-mini", messages: [{ role: "system", content: sys }, ...msgs] }),
  });
  if (!r.ok) throw new Error(`OpenAI API error ${r.status}`);
  const d = await r.json();
  return d.choices?.[0]?.message?.content?.trim() || "";
}
