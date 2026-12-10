import React, { useEffect, useState } from "react";
import { TAGS, ALLERGENS, LOW_STOCK, money, round2, uid, topItems, rangeOrders, iso } from "../lib/cafe.js";
import { photoToDataUrl } from "../lib/store.js";
import { Modal, Field, Art, Pill, Empty } from "../ui.jsx";

const EMOJI = ["☕", "🥛", "🍵", "🫖", "🧋", "🧊", "🥤", "🍋", "🫐", "🍓", "🥑", "🍳", "🥞", "🥪", "🥐", "🥯", "🧁", "🍰", "🍪", "🍫", "🥗", "🍲", "🌯", "🍕", "🍩", "🥧", "🍞", "🧇"];

export default function Menu({ ws, update, toast, focus, setFocus, today }) {
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  const [cats, setCats] = useState(false);
  const [mods, setMods] = useState(false);
  const fmt = (n) => money(n, ws.cafe);
  useEffect(() => { if (focus) { const it = ws.items.find((i) => i.id === focus); if (it) setEdit(it); setFocus(null); } }, [focus]);
  const from = new Date(today + "T12:00:00"); from.setDate(from.getDate() - 29);
  const sold = Object.fromEntries(topItems(rangeOrders(ws, iso(from), today), 999).map((x) => [x.itemId, x.qty]));
  const list = ws.items.filter((i) => (cat === "all" || (cat === "off" ? !i.available : cat === "low" ? i.stock != null && i.stock !== "" && Number(i.stock) <= LOW_STOCK : i.catId === cat)) && (!q || i.name.toLowerCase().includes(q.toLowerCase())));
  const toggle = (i) => update((w) => { const x = w.items.find((y) => y.id === i.id); x.available = !x.available; if (x.available && x.stock === 0) x.stock = null; }, `${i.name} ${i.available ? "marked sold out" : "back on the menu"}`);
  const offCount = ws.items.filter((i) => !i.available).length;
  const lowCount = ws.items.filter((i) => i.stock != null && i.stock !== "" && Number(i.stock) <= LOW_STOCK).length;

  return (
    <div className="stack">
      <div className="card-head pagehead">
        <div><h2>Menu</h2><p className="muted">Changes show on guests' phones straight away. Switch an item off when it runs out.</p></div>
        <div className="row gap wrap">
          <button className="btn" onClick={() => setCats(true)}>🗂️ Categories</button>
          <button className="btn" onClick={() => setMods(true)}>🎛️ Options</button>
          <button className="btn primary" onClick={() => setEdit({ id: "", catId: ws.categories[0]?.id, name: "", price: "", cost: "", desc: "", icon: "☕", hue: 30, tags: [], allergens: [], modGroups: [], stock: null, prep: 3, available: true, photo: "" })}>➕ Add item</button>
        </div>
      </div>
      <div className="menu-layout">
        <aside className="card side">
          <button className={`side-item ${cat === "all" ? "on" : ""}`} onClick={() => setCat("all")}>All items <span>{ws.items.length}</span></button>
          {ws.categories.map((c) => <button key={c.id} className={`side-item ${cat === c.id ? "on" : ""}`} onClick={() => setCat(c.id)}>{c.icon} {c.name} <span>{ws.items.filter((i) => i.catId === c.id).length}</span></button>)}
          <hr />
          <button className={`side-item ${cat === "off" ? "on" : ""}`} onClick={() => setCat("off")}>⛔ Sold out <span>{offCount}</span></button>
          <button className={`side-item ${cat === "low" ? "on" : ""}`} onClick={() => setCat("low")}>📦 Low stock <span>{lowCount}</span></button>
        </aside>
        <section className="card">
          <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" aria-label="Search items" style={{ marginBottom: 10 }} />
          {list.length === 0 ? <Empty icon="📖" text="No items here." /> : (
            <ul className="menu-list">
              {list.map((i) => {
                const margin = i.cost ? Math.round(((i.price - i.cost) / i.price) * 100) : null;
                return (
                  <li key={i.id} className={i.available ? "" : "off"}>
                    <button className="menu-row" onClick={() => setEdit(i)}>
                      <Art item={i} size={52} round={14} />
                      <div className="li-main">{i.name}<small>{ws.categories.find((c) => c.id === i.catId)?.name} · {(i.tags || []).map((t) => TAGS[t]).join(" ") || "—"}</small></div>
                      <div className="menu-num"><b>{fmt(i.price)}</b><small>{margin != null ? `${margin}% margin` : ""}</small></div>
                      <div className="menu-num"><b>{sold[i.id] || 0}</b><small>sold 30d</small></div>
                      <div className="menu-num">{i.stock == null || i.stock === "" ? <small>No stock count</small> : <><b className={Number(i.stock) <= LOW_STOCK ? "t-warn" : ""}>{i.stock}</b><small>in stock</small></>}</div>
                    </button>
                    <label className="switch" title={i.available ? "On the menu" : "Sold out"}><input type="checkbox" checked={i.available} onChange={() => toggle(i)} aria-label={`${i.name} available`} /><span /></label>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      {edit && <ItemEdit it={edit} ws={ws} update={update} toast={toast} onClose={() => setEdit(null)} />}
      {cats && <CatEdit ws={ws} update={update} onClose={() => setCats(false)} />}
      {mods && <ModEdit ws={ws} update={update} onClose={() => setMods(false)} fmt={fmt} />}
    </div>
  );
}

function ItemEdit({ it, ws, update, toast, onClose }) {
  const [f, setF] = useState({ ...it, price: it.price, cost: it.cost ?? "", stock: it.stock ?? "" });
  const isNew = !it.id;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const tog = (k, v) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const valid = f.name.trim() && Number(f.price) >= 0 && f.price !== "";
  const save = () => {
    const rec = { ...f, id: it.id || uid("i"), name: f.name.trim(), price: round2(f.price), cost: f.cost === "" ? null : round2(f.cost), stock: f.stock === "" ? null : Math.max(0, Math.floor(Number(f.stock))), prep: Number(f.prep) || 3 };
    if (rec.stock === 0) rec.available = false;
    update((w) => { const i = w.items.findIndex((x) => x.id === rec.id); if (i >= 0) w.items[i] = rec; else w.items.push(rec); }, `${isNew ? "Added" : "Updated"} ${rec.name}`);
    toast(`${rec.name} saved`); onClose();
  };
  const del = () => { update((w) => { w.items = w.items.filter((x) => x.id !== it.id); }, `Deleted ${it.name}`); toast(`${it.name} removed from the menu`); onClose(); };
  const pickPhoto = async (e) => { const file = e.target.files?.[0]; if (!file) return; try { set("photo", await photoToDataUrl(file)); } catch { toast("That image couldn't be read."); } };

  return (
    <Modal title={isNew ? "Add menu item" : `Edit ${it.name}`} onClose={onClose} wide>
      <div className="split2">
        <div>
          <Field label="Name"><input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Honey Lavender Latte" /></Field>
          <div className="form2">
            <Field label="Category"><select value={f.catId} onChange={(e) => set("catId", e.target.value)}>{ws.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select></Field>
            <Field label={`Price (${ws.cafe.currency})`}><input type="number" min="0" step="0.05" value={f.price} onChange={(e) => set("price", e.target.value)} /></Field>
            <Field label="Cost to make (optional)" hint={f.cost !== "" && f.price ? `${Math.round(((f.price - f.cost) / f.price) * 100)}% margin` : "Used for margin reports"}><input type="number" min="0" step="0.05" value={f.cost} onChange={(e) => set("cost", e.target.value)} /></Field>
            <Field label="Stock count (optional)" hint="Goes down with each order. At 0 the item shows as sold out."><input type="number" min="0" value={f.stock} onChange={(e) => set("stock", e.target.value)} placeholder="Not tracked" /></Field>
          </div>
          <Field label="Description"><textarea rows={2} value={f.desc} onChange={(e) => set("desc", e.target.value)} /></Field>
          <Field label="Labels"><div className="chips">{Object.entries(TAGS).map(([k, l]) => <button type="button" key={k} className={`chip ${f.tags.includes(k) ? "on" : ""}`} onClick={() => tog("tags", k)}>{l}</button>)}</div></Field>
          <Field label="Allergens"><div className="chips">{Object.entries(ALLERGENS).map(([k, l]) => <button type="button" key={k} className={`chip ${f.allergens.includes(k) ? "on warnchip" : ""}`} onClick={() => tog("allergens", k)}>{l}</button>)}</div></Field>
          <Field label="Options guests can choose"><div className="chips">{ws.modGroups.map((g) => <button type="button" key={g.id} className={`chip ${f.modGroups.includes(g.id) ? "on" : ""}`} onClick={() => tog("modGroups", g.id)}>{g.name}{g.required ? " *" : ""}</button>)}</div></Field>
        </div>
        <div>
          <div className="center"><Art item={f} size={140} round={32} /></div>
          <Field label="Photo"><input type="file" accept="image/*" onChange={pickPhoto} />{f.photo && <button className="linkish" onClick={() => set("photo", "")}>Remove photo, use the icon</button>}</Field>
          {!f.photo && <>
            <Field label="Icon"><div className="emojis">{EMOJI.map((e) => <button type="button" key={e} className={f.icon === e ? "on" : ""} onClick={() => set("icon", e)}>{e}</button>)}</div></Field>
            <Field label="Colour"><input type="range" min="0" max="359" value={f.hue} onChange={(e) => set("hue", Number(e.target.value))} /></Field>
          </>}
          <Field label="Prep time (minutes)" hint="Tickets turn red when they wait 12+ minutes."><input type="number" min="0" max="60" value={f.prep} onChange={(e) => set("prep", e.target.value)} /></Field>
          <label className="check"><input type="checkbox" checked={f.available} onChange={(e) => set("available", e.target.checked)} /> On the menu (available to order)</label>
        </div>
      </div>
      <div className="row end gap">{!isNew && <button className="btn danger" onClick={del}>Delete item</button>}<button className="btn primary" disabled={!valid} onClick={save}>Save item</button></div>
    </Modal>
  );
}

function CatEdit({ ws, update, onClose }) {
  const [list, setList] = useState(ws.categories.map((c) => ({ ...c })));
  const move = (i, d) => setList((l) => { const n = [...l]; const [x] = n.splice(i, 1); n.splice(Math.max(0, Math.min(n.length, i + d)), 0, x); return n; });
  const save = () => { update((w) => { w.categories = list.filter((c) => c.name.trim()).map((c, i) => ({ ...c, sort: i })); }, "Categories updated"); onClose(); };
  return (
    <Modal title="Menu categories" onClose={onClose}>
      <ul className="catlist">
        {list.map((c, i) => (
          <li key={c.id}>
            <input className="emoji-in" value={c.icon} maxLength={4} onChange={(e) => setList((l) => l.map((x) => (x.id === c.id ? { ...x, icon: e.target.value } : x)))} aria-label="Icon" />
            <input value={c.name} onChange={(e) => setList((l) => l.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} aria-label="Category name" />
            <button className="btn small ghost" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
            <button className="btn small ghost" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
            <button className="btn small ghost" disabled={ws.items.some((it) => it.catId === c.id)} title={ws.items.some((it) => it.catId === c.id) ? "Move its items first" : "Delete"} onClick={() => setList((l) => l.filter((x) => x.id !== c.id))}>🗑</button>
          </li>
        ))}
      </ul>
      <button className="btn drop" onClick={() => setList((l) => [...l, { id: uid("cat"), name: "New category", icon: "🍽️", sort: l.length }])}>➕ Add category</button>
      <div className="row end"><button className="btn primary" onClick={save}>Save</button></div>
    </Modal>
  );
}

function ModEdit({ ws, update, onClose, fmt }) {
  const [list, setList] = useState(ws.modGroups.map((g) => ({ ...g, text: g.options.map((o) => (o.price ? `${o.name} | ${o.price}` : o.name)).join("\n") })));
  const set = (id, k, v) => setList((l) => l.map((g) => (g.id === id ? { ...g, [k]: v } : g)));
  const save = () => {
    update((w) => {
      w.modGroups = list.filter((g) => g.name.trim()).map(({ text, ...g }) => ({
        ...g,
        options: text.split("\n").map((s) => s.trim()).filter(Boolean).map((s) => { const [n, p] = s.split("|").map((x) => x.trim()); const old = g.options?.find((o) => o.name === n); return { id: old?.id || uid("op"), name: n, price: round2(Number(p) || 0) }; }),
      }));
    }, "Options updated");
    onClose();
  };
  return (
    <Modal title="Options & add-ons" onClose={onClose} wide>
      <p className="muted">One option per line. Add a price after a bar, e.g. <code>Oat milk | 0.75</code>. Then pick which items use each group in the item editor.</p>
      <div className="modgrid">
        {list.map((g) => (
          <div key={g.id} className="modcard">
            <input value={g.name} onChange={(e) => set(g.id, "name", e.target.value)} aria-label="Group name" />
            <div className="row gap"><label className="check"><input type="checkbox" checked={g.required} onChange={(e) => set(g.id, "required", e.target.checked)} /> Required</label><label className="check"><input type="checkbox" checked={g.multi} onChange={(e) => set(g.id, "multi", e.target.checked)} /> Pick several</label></div>
            <textarea rows={5} value={g.text} onChange={(e) => set(g.id, "text", e.target.value)} aria-label="Options" />
            <small className="muted">Used by {ws.items.filter((i) => i.modGroups.includes(g.id)).length} items</small>
          </div>
        ))}
      </div>
      <button className="btn drop" onClick={() => setList((l) => [...l, { id: uid("mg"), name: "New options", required: false, multi: false, options: [], text: "" }])}>➕ Add option group</button>
      <div className="row end"><button className="btn primary" onClick={save}>Save</button></div>
    </Modal>
  );
}
