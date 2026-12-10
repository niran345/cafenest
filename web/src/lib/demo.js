// Demo café "Brew & Bloom Café" (fictional) with a month of realistic orders.
import { lineUnit, totals, round2, iso, normPhone } from "./cafe.js";

const CATS = [
  ["coffee", "Coffee", "☕"], ["tea", "Tea & more", "🍵"], ["cold", "Cold drinks", "🧊"],
  ["breakfast", "All-day breakfast", "🍳"], ["bakery", "Bakery", "🥐"], ["bowls", "Bowls & toasts", "🥑"], ["sweets", "Sweets", "🍰"],
];

const MODS = [
  { id: "size", name: "Size", required: true, multi: false, options: [{ id: "size-s", name: "Small 8 oz", price: 0 }, { id: "size-m", name: "Medium 12 oz", price: 0.6 }, { id: "size-l", name: "Large 16 oz", price: 1.1 }] },
  { id: "milk", name: "Milk", required: false, multi: false, options: [{ id: "milk-whole", name: "Whole milk", price: 0 }, { id: "milk-oat", name: "Oat milk", price: 0.75 }, { id: "milk-almond", name: "Almond milk", price: 0.75 }, { id: "milk-skim", name: "Skim milk", price: 0 }] },
  { id: "extras", name: "Extras", required: false, multi: true, options: [{ id: "x-shot", name: "Extra shot", price: 1 }, { id: "x-vanilla", name: "Vanilla syrup", price: 0.6 }, { id: "x-caramel", name: "Caramel syrup", price: 0.6 }, { id: "x-decaf", name: "Make it decaf", price: 0 }] },
  { id: "eggs", name: "Eggs", required: true, multi: false, options: [{ id: "eggs-scr", name: "Scrambled", price: 0 }, { id: "eggs-fried", name: "Fried", price: 0 }, { id: "eggs-poached", name: "Poached", price: 0 }] },
  { id: "add", name: "Add-ons", required: false, multi: true, options: [{ id: "add-bacon", name: "Bacon", price: 2.5 }, { id: "add-avo", name: "Avocado", price: 2 }, { id: "add-salmon", name: "Smoked salmon", price: 3.5 }, { id: "add-gf", name: "Gluten-free bread", price: 1.5 }] },
  { id: "warm", name: "Serve", required: false, multi: false, options: [{ id: "warm-yes", name: "Warmed up", price: 0 }, { id: "warm-no", name: "As is", price: 0 }] },
];

// id, cat, name, price, icon, hue, desc, mods, tags, allergens, stock, cost, prep
const ITEMS = [
  ["espresso", "coffee", "Espresso", 3.25, "☕", 25, "A double shot of our house blend, notes of cocoa and cherry.", ["extras"], ["vegan"], [], null, 0.55, 2],
  ["latte", "coffee", "Caffè Latte", 4.95, "🥛", 30, "Double espresso with silky steamed milk.", ["size", "milk", "extras"], ["popular"], ["milk"], null, 1.1, 3],
  ["cappuccino", "coffee", "Cappuccino", 4.75, "☕", 28, "Equal parts espresso, steamed milk and velvety foam.", ["size", "milk", "extras"], ["popular"], ["milk"], null, 1.05, 3],
  ["flatwhite", "coffee", "Flat White", 4.85, "☕", 22, "Ristretto shots with a thin layer of microfoam.", ["milk", "extras"], [], ["milk"], null, 1.05, 3],
  ["mocha", "coffee", "Mocha", 5.45, "🍫", 15, "Espresso, dark chocolate and steamed milk.", ["size", "milk", "extras"], [], ["milk"], null, 1.3, 4],
  ["americano", "coffee", "Americano", 3.75, "☕", 20, "Double espresso topped with hot water.", ["size", "extras"], ["vegan"], [], null, 0.6, 2],
  ["matcha", "tea", "Matcha Latte", 5.25, "🍵", 95, "Ceremonial-grade matcha whisked with your choice of milk.", ["size", "milk"], ["new"], ["milk"], null, 1.4, 4],
  ["chai", "tea", "Spiced Chai Latte", 4.95, "🫖", 35, "House-brewed masala chai with steamed milk.", ["size", "milk"], ["popular"], ["milk"], null, 1.1, 3],
  ["tea", "tea", "Loose-leaf Tea", 3.5, "🍃", 110, "Earl Grey, English Breakfast, Jasmine Green or Chamomile.", ["size"], ["vegan"], [], null, 0.45, 2],
  ["hotchoc", "tea", "Hot Chocolate", 4.5, "🍫", 12, "Rich Belgian chocolate, whipped cream optional.", ["size", "milk"], ["vegetarian"], ["milk"], null, 1.0, 3],
  ["coldbrew", "cold", "Cold Brew", 4.75, "🧊", 210, "Steeped for 18 hours, smooth and bold.", ["size", "milk", "extras"], ["vegan", "popular"], [], null, 0.8, 1],
  ["icedlatte", "cold", "Iced Vanilla Latte", 5.5, "🥤", 200, "Espresso, vanilla and milk over ice.", ["size", "milk", "extras"], [], ["milk"], null, 1.25, 3],
  ["lemonade", "cold", "Mint Lemonade", 4.25, "🍋", 55, "Fresh-squeezed lemons, mint and a little cane sugar.", ["size"], ["vegan", "gf"], [], 24, 0.7, 2],
  ["smoothie", "cold", "Berry Smoothie", 6.5, "🫐", 300, "Mixed berries, banana, Greek yogurt and honey.", [], ["gf", "vegetarian"], ["milk"], 18, 1.9, 4],
  ["avotoast", "bowls", "Avocado Toast", 11.5, "🥑", 100, "Smashed avocado, chili flakes, lemon and feta on sourdough.", ["add"], ["popular", "vegetarian"], ["gluten", "milk"], 22, 3.2, 8],
  ["acai", "bowls", "Açaí Bowl", 12.25, "🫐", 280, "Açaí, granola, banana, berries and almond butter.", [], ["vegan", "gf"], ["nuts"], 14, 3.6, 6],
  ["breakfastsand", "breakfast", "Breakfast Sandwich", 9.75, "🥪", 40, "Egg, cheddar and chipotle mayo on a brioche bun.", ["eggs", "add"], ["popular"], ["egg", "gluten", "milk"], 20, 2.6, 7],
  ["pancakes", "breakfast", "Buttermilk Pancakes", 12.5, "🥞", 38, "Three fluffy pancakes, maple syrup and berries.", ["add"], ["vegetarian"], ["egg", "gluten", "milk"], null, 2.4, 10],
  ["eggsbene", "breakfast", "Eggs Benedict", 14.5, "🍳", 45, "Poached eggs, ham and hollandaise on English muffins.", ["add"], [], ["egg", "gluten", "milk"], 16, 3.9, 12],
  ["omelette", "breakfast", "Garden Omelette", 12.75, "🍳", 80, "Three eggs, spinach, mushrooms, tomato and goat cheese.", ["add"], ["gf", "vegetarian"], ["egg", "milk"], null, 3.0, 10],
  ["croissant", "bakery", "Butter Croissant", 3.95, "🥐", 35, "Flaky, all-butter, baked every morning.", ["warm"], ["vegetarian"], ["gluten", "milk", "egg"], 30, 0.9, 1],
  ["almondcroissant", "bakery", "Almond Croissant", 4.75, "🥐", 30, "Filled with almond frangipane and toasted almonds.", ["warm"], ["vegetarian"], ["gluten", "milk", "egg", "nuts"], 4, 1.2, 1],
  ["muffin", "bakery", "Blueberry Muffin", 3.75, "🧁", 260, "Bursting with blueberries and a crumble top.", ["warm"], ["vegetarian"], ["gluten", "milk", "egg"], 20, 0.8, 1],
  ["bagel", "bakery", "Everything Bagel", 4.25, "🥯", 32, "With cream cheese or butter.", ["warm"], ["vegetarian"], ["gluten", "milk", "sesame"], 3, 0.9, 2],
  ["cheesecake", "sweets", "NY Cheesecake", 6.75, "🍰", 345, "Classic baked cheesecake with berry compote.", [], ["vegetarian"], ["gluten", "milk", "egg"], 10, 1.8, 2],
  ["cookie", "sweets", "Choc Chip Cookie", 2.95, "🍪", 28, "Brown-butter cookie with sea salt.", ["warm"], ["vegetarian", "popular"], ["gluten", "milk", "egg"], 26, 0.5, 1],
  ["brownie", "sweets", "Fudge Brownie", 3.95, "🍫", 20, "Dense dark-chocolate brownie, gluten-free.", ["warm"], ["gf", "vegetarian"], ["egg", "milk"], 0, 0.7, 1],
];

const TABLES = [
  ["T1", "Table 1", 2, "Window"], ["T2", "Table 2", 2, "Window"], ["T3", "Table 3", 4, "Window"], ["T4", "Table 4", 4, "Main room"],
  ["T5", "Table 5", 4, "Main room"], ["T6", "Table 6", 6, "Main room"], ["B1", "Bar 1", 1, "Coffee bar"], ["B2", "Bar 2", 1, "Coffee bar"],
  ["P1", "Patio 1", 4, "Patio"], ["P2", "Patio 2", 2, "Patio"],
];

const FIRST = ["Olivia", "Liam", "Emma", "Noah", "Ava", "Mason", "Sophia", "Lucas", "Mia", "Ethan", "Harper", "Aiden", "Ella", "James", "Chloe", "Leo", "Grace", "Mateo", "Zoe", "Nora", "Isaac", "Lily", "Owen", "Aria"];
const LAST = ["Johnson", "Garcia", "Miller", "Davis", "Martinez", "Lee", "Walker", "Hall", "Young", "King", "Wright", "Lopez", "Hill", "Scott", "Green", "Adams", "Baker", "Nelson", "Carter", "Rivera"];

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function makeDemo(today) {
  const r = rng(20261210);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const ws = {
    version: 1,
    demo: true,
    cafe: {
      name: "Brew & Bloom Café", tagline: "Specialty coffee & all-day breakfast", currency: "USD", locale: "en-US",
      taxRate: 8.875, serviceCharge: 0, tips: [0, 15, 18, 20], loyaltyGoal: 9, hours: "Mon–Fri 7am–6pm · Sat–Sun 8am–5pm",
      phone: "(212) 555-0148", address: "214 Bloom Street, Brooklyn, NY 11201", wifi: "BrewBloom-Guest / latteart",
      payLink: "", kitchenSound: true, guestUrl: "",
    },
    categories: CATS.map(([id, name, icon], i) => ({ id, name, icon, sort: i })),
    modGroups: MODS,
    items: ITEMS.map(([id, catId, name, price, icon, hue, desc, modGroups, tags, allergens, stock, cost, prep]) => ({ id, catId, name, price, icon, hue, desc, modGroups, tags, allergens, stock, cost, prep, available: stock !== 0, photo: "" })),
    tables: TABLES.map(([id, name, seats, area]) => ({ id, name, seats, area })),
    staff: [{ id: "s1", name: "Maya Chen", role: "Owner" }, { id: "s2", name: "Diego Ruiz", role: "Barista" }, { id: "s3", name: "Priya Shah", role: "Kitchen" }],
    customers: [], orders: [], calls: [], activity: [],
  };

  // Regulars with phone numbers (fictional 555 numbers).
  const regulars = Array.from({ length: 22 }, (_, i) => ({ id: "c" + (i + 1), name: `${FIRST[i]} ${LAST[i % LAST.length]}`, phone: `(917) 555-${String(1100 + i * 37).slice(-4)}`, stamps: 0, rewards: 0, visits: 0, spent: 0, joined: "" }));
  ws.customers = regulars;

  const menu = ws.items.filter((i) => i.id !== "brownie");
  const weights = { latte: 9, cappuccino: 7, coldbrew: 6, americano: 5, croissant: 6, avotoast: 5, chai: 4, matcha: 4, breakfastsand: 5, flatwhite: 4, muffin: 3, cookie: 4, icedlatte: 4, espresso: 3 };
  const bag = menu.flatMap((i) => Array(weights[i.id] || 2).fill(i));
  const hourW = [7, 7, 8, 8, 8, 9, 9, 9, 10, 10, 11, 11, 12, 12, 12, 13, 13, 14, 15, 15, 16, 17];
  const base = new Date(today + "T12:00:00");
  let no = 100;
  const orders = [];

  for (let back = 34; back >= 0; back--) {
    const d = new Date(base); d.setDate(base.getDate() - back);
    const day = iso(d);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const growth = 1 + (34 - back) * 0.006;
    let count = Math.round((weekend ? 62 : 48) * growth + r() * 10);
    const dayOrders = [];
    const nowH = back === 0 ? Math.min(new Date().getHours(), 17) : 24;
    for (let k = 0; k < count; k++) {
      const h = pick(hourW);
      if (back === 0 && h >= nowH) continue;
      const at = `${day}T${String(h).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}`;
      const lines = [];
      const n = 1 + Math.floor(r() * r() * 4);
      for (let j = 0; j < n; j++) {
        const it = pick(bag);
        const options = [];
        for (const gid of it.modGroups) {
          const g = MODS.find((x) => x.id === gid);
          if (g.required || r() < 0.35) options.push(g.multi ? pick(g.options).id : g.options[Math.floor(r() * g.options.length)].id);
        }
        const mods = it.modGroups.flatMap((gid) => MODS.find((x) => x.id === gid).options.filter((o) => options.includes(o.id)).map((o) => ({ group: MODS.find((x) => x.id === gid).name, optionId: o.id, name: o.name, price: o.price })));
        lines.push({ itemId: it.id, name: it.name, icon: it.icon, catId: it.catId, qty: r() < 0.15 ? 2 : 1, unit: lineUnit(it.price, mods), mods, note: "" });
      }
      const qr = r() < 0.58;
      const type = qr ? (r() < 0.85 ? "dine_in" : "pickup") : r() < 0.55 ? "takeaway" : "dine_in";
      const table = type === "dine_in" ? pick(TABLES)[0] : null;
      const tipPct = qr ? pick([0, 15, 18, 18, 20]) : pick([0, 0, 10, 15]);
      const t = totals(ws.cafe, lines, { pct: tipPct });
      const cust = r() < 0.32 ? pick(regulars) : null;
      const prep = 3 + Math.floor(r() * 9);
      const addMin = (m) => { const x = new Date(at); x.setMinutes(x.getMinutes() + m); return `${iso(x)}T${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}:${String(x.getSeconds()).padStart(2, "0")}`; };
      const method = pick(["Card", "Card", "Card", "Card", "Apple Pay", "Apple Pay", "Google Pay", "Cash", "Cash"]);
      dayOrders.push({
        id: `o-${day}-${k}`, no: 0, at, source: qr ? "qr" : "pos", type, table, lines, ...t,
        customer: cust ? { name: cust.name, phone: cust.phone } : { name: type === "pickup" || type === "takeaway" ? pick(FIRST) : "", phone: "" },
        note: "", status: "served", statusAt: { new: at, preparing: addMin(1), ready: addMin(prep), served: addMin(prep + 2) }, updatedAt: addMin(prep + 2),
        paid: true, payMethod: method, paidAt: addMin(prep + 15),
      });
      if (cust) { cust.visits++; cust.spent = round2(cust.spent + t.total); cust.stamps++; cust.lastVisit = day; cust.joined ||= day; if (cust.stamps >= 10) { cust.stamps -= 10; cust.rewards++; } }
    }
    dayOrders.sort((a, b) => a.at.localeCompare(b.at)).forEach((o) => { o.no = ++no; orders.push(o); });
    if (r() < 0.06 && orders.length) { const o = orders[orders.length - 1]; o.status = "cancelled"; o.paid = false; o.payMethod = ""; o.paidAt = ""; }
  }

  // A busy "right now": live tickets on the kitchen board.
  const now = new Date();
  const stamp = (minsAgo) => { const x = new Date(now.getTime() - minsAgo * 60000); return `${iso(x)}T${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}:${String(x.getSeconds()).padStart(2, "0")}`; };
  const live = [
    { mins: 14, table: "T4", status: "preparing", items: [["eggsbene", ["add-salmon"]], ["latte", ["size-m", "milk-oat"]], ["latte", ["size-m"]]], cust: regulars[0], tip: 18, note: "Hollandaise on the side please" },
    { mins: 9, table: "P1", status: "preparing", items: [["avotoast", ["add-avo"]], ["coldbrew", ["size-l"]], ["smoothie", []]], tip: 20 },
    { mins: 6, table: "T2", status: "new", items: [["cappuccino", ["size-s", "milk-almond"]], ["croissant", ["warm-yes"]]], tip: 15 },
    { mins: 4, table: null, type: "pickup", status: "ready", items: [["icedlatte", ["size-l", "milk-oat", "x-caramel"]], ["muffin", ["warm-no"]]], name: "Jordan", tip: 0 },
    { mins: 3, table: "T6", status: "new", items: [["pancakes", ["add-bacon"]], ["omelette", ["add-gf"]], ["chai", ["size-m"]], ["hotchoc", ["size-s"]]], cust: regulars[3], tip: 18 },
    { mins: 1, table: "B1", status: "new", items: [["matcha", ["size-m", "milk-oat"]]], tip: 15, src: "qr" },
    { mins: 22, table: "T3", status: "served", items: [["breakfastsand", ["eggs-fried"]], ["americano", ["size-m"]], ["cookie", []]], tip: 18, unpaid: true },
  ];
  live.sort((a, b) => b.mins - a.mins);
  for (const L of live) {
    const at = stamp(L.mins);
    const lines = L.items.map(([id, opts]) => {
      const it = ws.items.find((x) => x.id === id);
      const mods = it.modGroups.flatMap((gid) => { const g = MODS.find((x) => x.id === gid); return g.options.filter((o) => opts.includes(o.id)).map((o) => ({ group: g.name, optionId: o.id, name: o.name, price: o.price })); });
      return { itemId: id, name: it.name, icon: it.icon, catId: it.catId, qty: 1, unit: lineUnit(it.price, mods), mods, note: "" };
    });
    const t = totals(ws.cafe, lines, { pct: L.tip });
    const statusAt = { new: at };
    if (["preparing", "ready", "served"].includes(L.status)) statusAt.preparing = stamp(L.mins - 1);
    if (["ready", "served"].includes(L.status)) statusAt.ready = stamp(Math.max(0, L.mins - 3));
    if (L.status === "served") statusAt.served = stamp(L.mins - 8);
    orders.push({
      id: "o-live-" + L.mins, no: ++no, at, source: L.src || (L.type === "pickup" ? "qr" : "qr"), type: L.type || "dine_in", table: L.table, lines, ...t,
      customer: L.cust ? { name: L.cust.name, phone: L.cust.phone } : { name: L.name || "", phone: "" }, note: L.note || "",
      status: L.status, statusAt, updatedAt: at, paid: L.status !== "served" && !L.unpaid ? L.type === "pickup" : false, payMethod: L.type === "pickup" ? "Apple Pay" : "", paidAt: L.type === "pickup" ? at : "",
    });
  }
  ws.orders = orders.sort((a, b) => b.at.localeCompare(a.at));
  ws.calls = [{ id: "k-demo-1", table: "T3", kind: "bill", at: stamp(2), done: false, updatedAt: stamp(2) }, { id: "k-demo-2", table: "P2", kind: "waiter", at: stamp(1), done: false, updatedAt: stamp(1) }];
  regulars[0].stamps = 8; regulars[1].stamps = 9; regulars[2].stamps = 4;
  ws.customers = regulars.map((c) => ({ ...c, phone: c.phone, joined: c.joined || iso(new Date(base.getTime() - 40 * 864e5)) })).filter((c) => normPhone(c.phone));
  ws.activity = [{ at: new Date().toISOString(), text: "Demo café loaded" }];
  return ws;
}
