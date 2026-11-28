// Screenshot one element of a running web app at 2x, for a deck slide.
//
// Usage: node shoot.mjs URL SELECTOR OUT_PNG [--width 1600] [--height 1000] [--click SELECTOR] [--wait MS] [--maxHeight PX] [--keepFixed 1]
//
// Starts headless Chrome, opens URL, optionally clicks something first (to show
// the app mid-task), then saves the element matched by SELECTOR. Uses only Node's
// built-in WebSocket and Chrome's DevTools protocol, so nothing needs installing.

import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Command-line options after the three positional arguments. */
function options(argv) {
  const opts = { width: 1600, height: 1000, click: [], wait: 800 };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, ""), value = argv[i + 1];
    if (key === "click") opts.click.push(value);
    else if (key === "keepFixed") opts.keepFixed = value !== "0";
    else opts[key] = Number(value);
  }
  return opts;
}

/** Start Chrome with a DevTools port and return the process and the port. */
async function launch(width, height) {
  const profile = mkdtempSync(join(tmpdir(), "shoot-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); return { chrome, port, profile }; }
    catch { await sleep(100); }
  }
  throw new Error("Chrome did not start");
}

/** A minimal DevTools client: send(method, params) resolves with the result. */
async function connect(port) {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const waiting = new Map();
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id; waiting.set(n, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return { send, close: () => ws.close() };
}

/** Run JavaScript in the page and return its value. */
async function evaluate(send, expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.text);
  return result.value;
}

async function main() {
  const [url, selector, out, ...rest] = process.argv.slice(2);
  if (!out) throw new Error("usage: node shoot.mjs URL SELECTOR OUT_PNG [--click SELECTOR] [--width N] [--height N]");
  const opts = options(rest);
  const { chrome, port, profile } = await launch(opts.width, opts.height);
  try {
    const { send, close } = await connect(port);
    await send("Emulation.setDeviceMetricsOverride", { width: opts.width, height: opts.height, deviceScaleFactor: 2, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await send("Page.enable");
    await send("Page.navigate", { url });
    await sleep(1500);
    await evaluate(send, "document.fonts ? document.fonts.ready.then(() => true) : true");
    for (const target of opts.click) {
      const ok = await evaluate(send, `(() => { const el = document.querySelector(${JSON.stringify(target)}); if (!el) return false; el.click(); return true; })()`);
      if (!ok) throw new Error(`nothing matches --click ${target}`);
      await sleep(400);
    }
    // Hide sticky headers and other fixed chrome, which would otherwise sit over the element.
    if (!opts.keepFixed) await evaluate(send, `(() => { for (const el of document.querySelectorAll("body *")) {
      const p = getComputedStyle(el).position; if (p === "fixed" || p === "sticky") el.style.visibility = "hidden"; } })()`);
    const box = await evaluate(send, `(() => { const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect();
      return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()`);
    if (!box) throw new Error(`nothing matches ${selector}`);
    await sleep(opts.wait);
    if (opts.maxHeight && box.height > opts.maxHeight) box.height = opts.maxHeight; // keep the top of a tall element
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...box, scale: 1 } });
    writeFileSync(out, Buffer.from(data, "base64"));
    console.log(`saved ${Math.round(box.width)}x${Math.round(box.height)} at 2x -> ${out}`);
    close();
  } finally {
    // Wait for Chrome to exit before deleting its profile, or the delete races its last writes.
    await new Promise((r) => { chrome.once("exit", r); chrome.kill(); setTimeout(r, 3000); });
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp dir; the OS cleans it */ }
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
