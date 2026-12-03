// Number formatting shared by templates, drafts and the grounding check.
export function usd(n) {
  if (n == null || !Number.isFinite(n)) return "n/a";
  const a = Math.abs(n);
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${Math.round(n).toLocaleString("en-US")}`;
  if (a >= 1) return `$${n.toFixed(2)}`;
  if (a === 0) return "$0";
  return `$${n.toPrecision(3)}`;
}
export const pct = (n, d = 1) => (n == null || !Number.isFinite(n) ? "n/a" : `${n > 0 ? "+" : ""}${n.toFixed(d)}%`);
export const plainPct = (n, d = 1) => (n == null || !Number.isFinite(n) ? "n/a" : `${n.toFixed(d)}%`);
export const int = (n) => (n == null || !Number.isFinite(n) ? "n/a" : Math.round(n).toLocaleString("en-US"));
export const shortAddr = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");

/** Digit sequences in a text ("$12,345.6" -> "123456"); used to check an LLM text only repeats numbers from the facts. */
export function numberTokens(text) {
  return (String(text).match(/\d[\d.,]*\d|\d/g) || []).map((t) => t.replace(/[.,]/g, "").replace(/^0+(?=\d)/, ""));
}
