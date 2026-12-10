import React, { useEffect, useRef, useState } from "react";
import { answerOffline, answerAI } from "../lib/assistant.js";
import { Md } from "../ui.jsx";

const SUGGEST = ["What should I do today?", "Sales today", "Best sellers", "What's low in stock?", "Busy hours", "Open orders", "How do QR codes work?", "Where is my data stored?"];

export default function Chat({ ws, today, now, settings, open, setOpen, seed, clearSeed }) {
  const [msgs, setMsgs] = useState(() => [{ role: "bot", text: answerOffline("hello", ws, today, now) }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef();
  const aiOn = settings.aiProvider !== "off" && settings.aiKey;

  const send = async (q) => {
    q = q.trim();
    if (!q || busy) return;
    const hist = msgs;
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setText("");
    let reply;
    if (aiOn) {
      setBusy(true);
      try { reply = await answerAI({ provider: settings.aiProvider, key: settings.aiKey, model: settings.aiModel, question: q, ws, today, now, history: hist }); }
      catch (e) { reply = `${answerOffline(q, ws, today, now)}\n\n(AI unavailable: ${e.message}. Showing the offline answer.)`; }
      setBusy(false);
    } else reply = answerOffline(q, ws, today, now);
    setMsgs((m) => [...m, { role: "bot", text: reply || "Sorry, I have no answer for that." }]);
  };

  useEffect(() => { if (seed && open) { send(seed); clearSeed(); } }, [seed, open]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, open]);

  if (!open) return <button className="fab" onClick={() => setOpen(true)} aria-label="Ask CafeNest">💬<span>Ask CafeNest</span></button>;
  return (
    <aside className="chat" aria-label="Ask CafeNest assistant">
      <header><b>💬 Ask CafeNest</b><small>{aiOn ? `AI mode · ${settings.aiProvider} · totals only, no customer details` : "Offline mode · nothing leaves this device"}</small><button className="btn ghost small" onClick={() => setOpen(false)} aria-label="Close chat">✕</button></header>
      <div className="msgs">
        {msgs.map((m, i) => <div key={i} className={`msg ${m.role}`}><Md text={m.text} /></div>)}
        {busy && <div className="msg bot typing">…</div>}
        <div ref={end} />
      </div>
      <div className="sugg">{SUGGEST.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about sales, stock, orders or the app…" aria-label="Your question" />
        <button className="btn primary" disabled={busy || !text.trim()}>Send</button>
      </form>
    </aside>
  );
}
