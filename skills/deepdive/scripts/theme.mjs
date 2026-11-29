// Read a running product's look so the deck can wear it.
//
// Usage: node theme.mjs URL OUT_JSON [--scheme dark|light]
//
// Opens the page and measures what it actually renders: the page background, the
// body text colour, a muted text colour, the colour of rules and borders, a surface
// colour for panels, the one accent the product uses most, and its fonts. Writes a
// theme object that deck.json takes as "theme".

import { writeFileSync } from "node:fs";
import { launch, shutdown, connect, evaluate, open } from "./cdp.mjs";

// Runs inside the page. Kept as one function so it can be sent as a string.
function measure() {
  const parse = (c) => {
    const m = c && c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
    return m && (m[4] === undefined || Number(m[4]) > 0.5) ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const hex = (rgb) => "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };

  // Background: the first opaque background from body upwards, else white.
  let bg = null;
  for (const el of [document.body, document.documentElement]) { bg = bg || parse(getComputedStyle(el).backgroundColor); }
  bg = bg || [255, 255, 255];

  // Tally colours across visible elements: text by characters, fills by area, borders by count.
  const text = new Map(), fills = new Map(), borders = new Map(), accents = new Map();
  const add = (map, rgb, w) => { if (!rgb) return; const k = hex(rgb); map.set(k, (map.get(k) || 0) + w); };
  for (const el of document.querySelectorAll("body *")) {
    if (!visible(el)) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("").length;
    const color = parse(s.color), fill = parse(s.backgroundColor), border = parse(s.borderTopColor);
    if (own) add(text, color, own);
    if (fill && hex(fill) !== hex(bg)) add(fills, fill, Math.min(r.width * r.height, 400000));
    if (border && parseFloat(s.borderTopWidth) > 0) add(borders, border, 1);
    // Accent candidates: saturated colours on text, fills and borders, weighted toward interactive elements.
    const weight = el.matches("a, button, [role=button], [class*=accent], [class*=primary], mark, strong") ? 4 : 1;
    for (const c of [color, fill, border]) if (c && sat(c) > 0.35 && contrast(c, bg) > 1.6) add(accents, c, weight);
  }
  const top = (map, keep = () => true) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).find((k) => keep(k));
  const rgbOf = (k) => k.match(/\w\w/g).map((h) => parseInt(h, 16));

  const ink = top(text, (k) => contrast(rgbOf(k), bg) > 7) || (lum(bg) > 0.5 ? "#111111" : "#f0f0f0");
  const muted = top(text, (k) => k !== ink && contrast(rgbOf(k), bg) > 3 && contrast(rgbOf(k), bg) < 7 && sat(rgbOf(k)) < 0.3);
  const panel = top(fills, (k) => sat(rgbOf(k)) < 0.25 && contrast(rgbOf(k), bg) < 1.5);
  const line = top(borders, (k) => sat(rgbOf(k)) < 0.25);
  const accent = top(accents);

  const fam = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).fontFamily : null; };
  const monoEl = document.querySelector("pre, code, kbd, samp, [class*=mono]");
  const fontLinks = [...document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis"]')].map((l) => l.href);
  return {
    mode: lum(bg) > 0.5 ? "light" : "dark",
    bg: hex(bg), ink, muted: muted || null, panel: panel || null, line: line || null, accent: accent || null,
    display: fam("h1") || fam("h2") || fam("body"), sans: fam("body"), mono: monoEl ? getComputedStyle(monoEl).fontFamily : null,
    fontLinks, source: location.href,
  };
}

/** Mix two hex colours: t = 0 gives a, t = 1 gives b. */
function mix(a, b, t) {
  const p = (h) => h.match(/\w\w/g).map((x) => parseInt(x, 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Fill anything the page did not show: derive from background and ink, mono from a loaded font. */
function fillGaps(t) {
  t.muted ||= mix(t.ink, t.bg, 0.45);
  t.line ||= mix(t.bg, t.ink, 0.22);
  t.faint = mix(t.bg, t.ink, 0.1);
  t.panel ||= mix(t.bg, t.ink, 0.04);
  t.accent ||= t.ink;
  const monoLink = t.fontLinks.join(" ").match(/family=([\w+]*Mono[\w+]*)/);
  t.mono ||= monoLink ? `"${monoLink[1].replace(/\+/g, " ")}", Menlo, monospace` : null;
}

async function main() {
  const [url, out, flag, scheme] = process.argv.slice(2);
  if (!out) throw new Error("usage: node theme.mjs URL OUT_JSON [--scheme dark|light]");
  const browser = await launch(1440, 900);
  try {
    const { send, close } = await connect(browser.port);
    await open(send, url, { width: 1440, height: 900, scheme: flag === "--scheme" ? scheme : "dark" });
    const theme = await evaluate(send, `(${measure.toString()})()`);
    if (!/^https?:|^file:/.test(theme.source)) throw new Error(`could not load ${url}; is the product running?`);
    fillGaps(theme);
    writeFileSync(out, JSON.stringify(theme, null, 2));
    console.log(JSON.stringify(theme, null, 2));
    close();
  } finally {
    await shutdown(browser);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
