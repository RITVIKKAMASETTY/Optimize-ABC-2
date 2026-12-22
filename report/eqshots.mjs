// Saves every equation of report.html as a 3x PNG (eq01.png ...) plus eqs.json with sizes, for the Word version.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const prof = fs.mkdtempSync("/tmp/eqprof-");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--disable-gpu", "--remote-debugging-port=9351", `--user-data-dir=${prof}`, "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms)); let u;
for (let i = 0; i < 40 && !u; i++){ try { u = (await (await fetch("http://127.0.0.1:9351/json")).json()).find(x => x.type === "page")?.webSocketDebuggerUrl; } catch {} await sleep(250); }
const ws = new WebSocket(u); await new Promise(r => ws.onopen = r); let id = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (pend.has(m.id)){ pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { pend.set(++id, r); ws.send(JSON.stringify({id, method, params})); });
const ev = async x => (await send("Runtime.evaluate", {expression: x, awaitPromise: true, returnByValue: true})).result?.result?.value;
await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", {width: 900, height: 1200, deviceScaleFactor: 3, mobile: false});
await send("Page.navigate", {url: "file://" + path.join(here, "report.html")});
for (let i = 0; i < 60 && !(await ev("window.LAYOUT_DONE === true")); i++) await sleep(250);
const boxes = await ev(`[...document.querySelectorAll('#out .eq math')].map(m => { const r = m.getBoundingClientRect(); return {x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height}; })`);
const meta = [];
for (let i = 0; i < boxes.length; i++){
  const b = boxes[i], pad = 2;
  const s = await send("Page.captureScreenshot", {format: "png", captureBeyondViewport: true, clip: {x: b.x - pad, y: b.y - pad, width: b.w + 2 * pad, height: b.h + 2 * pad, scale: 1}});
  const name = `eq${String(i + 1).padStart(2, "0")}.png`; fs.writeFileSync(path.join(here, name), Buffer.from(s.result.data, "base64"));
  meta.push({file: name, w: b.w + 2 * pad, h: b.h + 2 * pad});
}
fs.writeFileSync(path.join(here, "eqs.json"), JSON.stringify(meta, null, 1));
console.log(`saved ${meta.length} equations`); ws.close(); chrome.kill();
