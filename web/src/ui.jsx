import React, { useEffect, useState } from "react";
import { qrDataUrl } from "./lib/qr.js";
import { STATUS_LABEL, STATUS_TONE } from "./lib/cafe.js";

export const Pill = ({ tone = "muted", children }) => <span className={`pill ${tone}`}>{children}</span>;
export const StatusPill = ({ st }) => <Pill tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Pill>;

export function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Modal({ title, onClose, children, wide, className = "" }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal" onClick={onClose}>
      <div className={`sheet ${wide ? "wide" : ""} ${className}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sheet-head"><h3>{title}</h3><button className="btn ghost small" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon, text, children }) {
  return <div className="empty"><div className="empty-ic">{icon}</div><p>{text}</p>{children}</div>;
}

/** Item artwork: the café's own photo, or an emoji on a warm gradient. */
export function Art({ item, size = 64, round = 16 }) {
  const h = item?.hue ?? 30;
  if (item?.photo) return <img className="art" src={item.photo} alt="" style={{ width: size, height: size, borderRadius: round }} />;
  return (
    <span className="art" aria-hidden="true" style={{ width: size, height: size, borderRadius: round, fontSize: size * 0.5, background: `radial-gradient(circle at 30% 25%, hsl(${h} 85% 93%), hsl(${h} 55% 80%) 70%, hsl(${h} 45% 70%))` }}>
      {item?.icon || "☕"}
    </span>
  );
}

const HUES = [12, 32, 160, 200, 220, 262, 290, 330];
export function Avatar({ name = "", id = "", size = 36 }) {
  const h = HUES[String(id || name).split("").reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "☕";
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${h} 60% 92%)`, color: `hsl(${h} 50% 30%)` }}>{ini}</span>;
}

export function QR({ text, size = 160 }) {
  const [src, setSrc] = useState("");
  useEffect(() => { let on = true; qrDataUrl(text, size * 2).then((u) => on && setSrc(u)); return () => { on = false; }; }, [text, size]);
  return src ? <img src={src} width={size} height={size} alt="QR code" className="qr" /> : <div style={{ width: size, height: size }} />;
}

// Simple column chart (no chart library).
export function Columns({ data, fmt, height = 160 }) {
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <div className="cols" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.key} className="col" title={`${d.label}: ${fmt(d.total)}`}>
          <small>{d.total ? fmt(d.total) : ""}</small>
          <div className={`col-bar ${i === data.length - 1 ? "now" : ""}`} style={{ height: `${Math.max(2, (d.total / max) * 100)}%` }} />
          <span>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Bar({ value, tone = "brand" }) {
  return <div className="bar"><div className={`bar-fill ${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

/** Busy hours as a soft heat strip. */
export function HourStrip({ hours, from = 6, to = 20 }) {
  const slice = hours.slice(from, to + 1);
  const max = Math.max(1, ...slice.map((h) => h.orders));
  return (
    <div className="hours">
      {slice.map((h) => (
        <div key={h.hour} className="hour" title={`${h.hour}:00 · ${h.orders} orders`}>
          <i style={{ opacity: 0.12 + (h.orders / max) * 0.88, height: `${18 + (h.orders / max) * 62}px` }} />
          <span>{h.hour % 12 || 12}{h.hour < 12 ? "a" : "p"}</span>
        </div>
      ))}
    </div>
  );
}

// Tiny markdown: **bold**, `code`, line breaks. Used by the chat.
export function Md({ text }) {
  return (
    <div className="md">
      {String(text).split("\n").map((line, i) => {
        const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, j) =>
          p.startsWith("**") ? <b key={j}>{p.slice(2, -2)}</b> : p.startsWith("`") ? <code key={j}>{p.slice(1, -1)}</code> : p);
        return line.trim() === "" ? <div key={i} className="md-gap" /> : <div key={i}>{parts}</div>;
      })}
    </div>
  );
}

export const fmtTime = (at) => { if (!at) return ""; const [h, m] = at.slice(11, 16).split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const fmtDate = (d) => new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Short two-tone beep for new orders (no audio file needed). */
export function chime() {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = chime.ctx || (chime.ctx = new C());
    [0, 0.18].forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = i ? 1046 : 784; o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.3);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.32);
    });
  } catch {}
}

export const Logo = ({ size = 38 }) => (
  <svg viewBox="0 0 48 48" width={size} height={size} className="logo" aria-hidden="true">
    <rect width="48" height="48" rx="14" fill="#C8773A" />
    <path d="M12 20h20v7a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9z" fill="#FFF8EE" />
    <path d="M32 22h2.5a4 4 0 0 1 0 8H31" fill="none" stroke="#FFF8EE" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M18 9c-1.5 2 1.5 3.4 0 6M23 8c-1.6 2.2 1.6 3.6 0 6.6M28 9c-1.5 2 1.5 3.4 0 6" fill="none" stroke="#FFF8EE" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M14 39h20" stroke="#2A1A12" strokeOpacity=".35" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
