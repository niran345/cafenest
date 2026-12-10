// QR codes for table cards (guest menu links). Drawn locally, no internet needed.
import QRCode from "qrcode";

export const qrDataUrl = (text, size = 240) =>
  QRCode.toDataURL(String(text), { width: size, margin: 1, errorCorrectionLevel: "M", color: { dark: "#2A1A12", light: "#FFFFFF" } });

/** The link printed on a table's QR card. */
export function tableLink(guestUrl, tableId) {
  const base = (guestUrl || (typeof location !== "undefined" ? location.origin + location.pathname : "")).replace(/#.*$/, "");
  return `${base}#order/${encodeURIComponent(tableId)}`;
}
