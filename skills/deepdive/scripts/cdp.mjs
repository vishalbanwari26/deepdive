// Minimal headless Chrome over the DevTools protocol, shared by shoot.mjs and theme.mjs.
// Uses only Node's built-in fetch and WebSocket, so nothing needs installing.

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Start Chrome with a DevTools port. Returns { chrome, port, profile }. */
export async function launch(width, height) {
  const profile = mkdtempSync(join(tmpdir(), "deepdive-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); return { chrome, port, profile }; }
    catch { await sleep(100); }
  }
  throw new Error("Chrome did not start (set CHROME to its path if it is not in the default place)");
}

/** Stop Chrome and delete its temporary profile once it has exited. */
export async function shutdown({ chrome, profile }) {
  await new Promise((r) => { chrome.once("exit", r); chrome.kill(); setTimeout(r, 3000); });
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp dir */ }
}

/** Connect to the first page. Returns { send(method, params), close() }. */
export async function connect(port) {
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
export async function evaluate(send, expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

/** Open a URL at a size and colour scheme, and wait for its fonts. */
export async function open(send, url, { width, height, scheme = "dark" }) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: scheme }] });
  await send("Page.enable");
  await send("Page.navigate", { url });
  await sleep(1500);
  await evaluate(send, "document.fonts ? document.fonts.ready.then(() => true) : true");
}
