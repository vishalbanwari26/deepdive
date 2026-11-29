// Screenshot one element of a running web app at 2x, for a deck slide.
//
// Usage: node shoot.mjs URL SELECTOR OUT_PNG [--width 1600] [--height 1000] [--click SELECTOR]
//          [--wait MS] [--maxHeight PX] [--keepFixed 1] [--scheme dark|light]
//
// Opens URL in headless Chrome, optionally clicks something first (to show the app
// mid-task), hides sticky headers, then saves the element matched by SELECTOR.

import { writeFileSync } from "node:fs";
import { launch, shutdown, connect, evaluate, open, sleep } from "./cdp.mjs";

/** Command-line options after the three positional arguments. */
function options(argv) {
  const opts = { width: 1600, height: 1000, click: [], wait: 800, scheme: "dark" };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, ""), value = argv[i + 1];
    if (key === "click") opts.click.push(value);
    else if (key === "keepFixed") opts.keepFixed = value !== "0";
    else if (key === "scheme") opts.scheme = value;
    else opts[key] = Number(value);
  }
  return opts;
}

async function main() {
  const [url, selector, out, ...rest] = process.argv.slice(2);
  if (!out) throw new Error("usage: node shoot.mjs URL SELECTOR OUT_PNG [--click SELECTOR] [--width N] [--height N]");
  const opts = options(rest);
  const browser = await launch(opts.width, opts.height);
  try {
    const { send, close } = await connect(browser.port);
    await open(send, url, opts);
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
    await shutdown(browser);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
