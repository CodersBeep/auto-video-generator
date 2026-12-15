/**
 * The browser half of tools/stickman/capture_page.py (docs/plan-purulia-version-3.md part 2).
 *
 *   npx tsx capture-page.ts URL OUT.png OUT.json [--quote "words" ...] [--hide "css selector" ...] [--width 1280]
 *
 * Opens the page in the same headless Chrome Remotion renders with, hides what sits over the article (cookie and
 * consent boxes, adverts, sticky bars, pop-ups) unless it holds a quoted word, waits for late pictures, and saves the
 * whole page as a picture. The JSON lists every visible word with its boxes in CSS pixels, so the Python side can find
 * the quote, crop the picture and fail when the words are not there. The article's own text and layout are never
 * changed: hidden elements are only overlays and advert slots.
 */
import {writeFileSync} from "node:fs";
import {openBrowser} from "@remotion/renderer";

const HIDE = [
  "[id*=cookie i]", "[class*=cookie i]", "[id*=consent i]", "[class*=consent i]", "[id*=gdpr i]", "[class*=gdpr i]",
  "[id^=sp_message]", "[class*=sp_message]", "[id*=onetrust i]", "[class*=cmp-]", "[id*=didomi i]", "[class*=paywall i]",
  "[id*=newsletter i]", "[class*=newsletter i]", "[class*=popup i]", "[class*=modal i]", "[role=dialog]",
  "[id*=google_ads]", "[id^=div-gpt-ad]", "[class*=advert i]", "[class*=ad-slot i]", "[class*=adslot i]",
  "[data-ad]", "[data-ad-slot]", "ins.adsbygoogle", "iframe",
];

// Runs inside the page, as a plain string so the TypeScript loader adds nothing to it.
const PREPARE = (hide: string[], quotes: string[]) => `(async () => {
  const norm = s => (s || "").toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, "");
  const quotes = ${JSON.stringify(quotes)}.map(norm).filter(Boolean);
  const keeps = el => quotes.some(q => norm(el.innerText).includes(q.slice(0, 24)));
  const keep = new Set(["HTML", "BODY", "MAIN", "ARTICLE"]);
  const hidden = [];
  const hideEl = el => { if (keep.has(el.tagName) || keeps(el)) return; el.style.setProperty("display", "none", "important"); hidden.push(el.tagName); };
  for (const sel of ${JSON.stringify(hide)}) {
    let found = [];
    try { found = document.querySelectorAll(sel); } catch { continue; }
    for (const el of found) hideEl(el);
  }
  for (const el of document.querySelectorAll("body *")) {
    const style = getComputedStyle(el);
    if (style.position !== "fixed" && style.position !== "sticky") continue;
    const box = el.getBoundingClientRect();
    if (box.height <= 0) continue;
    // A masthead that sticks to the top names the paper: it stays, at the top of the page. Other sticky bars go.
    if (box.top < 120 && box.height < 260 && box.width > innerWidth * 0.6 && el.querySelector("img, svg")) {
      el.style.setProperty("position", style.position === "fixed" ? "absolute" : "static", "important");
    } else hideEl(el);
  }
  for (const el of [document.documentElement, document.body]) {
    el.style.setProperty("overflow", "visible", "important");
    el.style.setProperty("height", "auto", "important");
  }
  const step = innerHeight * 0.8;
  for (let y = 0; y < Math.min(document.body.scrollHeight, 20000); y += step) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
  scrollTo(0, 0);
  // Late pictures get up to 8 s; one that never loads leaves a broken icon or a grey box, so its empty slot is hidden.
  const shown = img => img.complete && img.naturalWidth > 1;
  for (let i = 0; i < 40 && [...document.images].some(img => img.getClientRects().length && !shown(img)); i++) {
    await new Promise(r => setTimeout(r, 200));
  }
  for (const img of [...document.images].filter(img => img.getClientRects().length && !shown(img))) {
    let slot = img;
    while (slot.parentElement && !keep.has(slot.parentElement.tagName) && !norm(slot.parentElement.innerText)) slot = slot.parentElement;
    hideEl(slot);
  }
  await new Promise(r => setTimeout(r, 600));
  return {hidden: hidden.length, height: Math.ceil(document.documentElement.scrollHeight)};
})()`;

const WORDS = `(() => {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(parent.tagName)) continue;
    const style = getComputedStyle(parent);
    if (style.visibility === "hidden" || Number(style.opacity) === 0) continue;
    for (const match of node.data.matchAll(/\\S+/gu)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0)
        .map(r => [r.left + scrollX, r.top + scrollY, r.width, r.height].map(n => Math.round(n * 10) / 10));
      if (rects.length) out.push({t: match[0], r: rects});
    }
  }
  return out;
})()`;

function args(argv: string[]) {
  const [url, png, json, ...rest] = argv;
  if (!url || !png || !json) throw new Error("usage: capture-page.ts URL OUT.png OUT.json [--quote WORDS] [--hide SELECTOR] [--width PX]");
  const quotes: string[] = [];
  const hide: string[] = [];
  let width = 1280;
  for (let i = 0; i < rest.length; i += 2) {
    const value = rest[i + 1];
    if (value === undefined) throw new Error(`${rest[i]} needs a value`);
    if (rest[i] === "--quote") quotes.push(value);
    else if (rest[i] === "--hide") hide.push(value);
    else if (rest[i] === "--width") width = Number(value);
    else throw new Error(`unknown option ${rest[i]}`);
  }
  return {url, png, json, quotes, hide, width};
}

async function main() {
  const {url, png, json, quotes, hide, width} = args(process.argv.slice(2));
  const maxHeight = 8000;
  const browser = await openBrowser("chrome", {chromiumOptions: {gl: "angle"}});
  try {
    const page = await browser.newPage({context: () => null, logLevel: "error", indent: false, pageIndex: 0,
      onBrowserLog: null, onLog: () => undefined});
    const client = page._client();
    await client.send("Emulation.setDeviceMetricsOverride", {width, height: 900, deviceScaleFactor: 2, mobile: false});
    // A news page's trackers can keep it "loading" for ever; carry on once the article is there. A page that never came
    // has no words, so the quote is not found and the capture fails.
    await page.goto({url, timeout: 45000}).catch(error => { if (!/timeout/i.test(String(error))) throw error; });
    const run = async <T>(expression: string): Promise<T> => {
      const {value} = await client.send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
      if (value.exceptionDetails) throw new Error(`page script failed: ${value.exceptionDetails.text}`);
      return value.result.value as T;
    };
    const {hidden, height} = await run<{hidden: number; height: number}>(PREPARE([...HIDE, ...hide], quotes));
    const words = await run<{t: string; r: number[][]}[]>(WORDS);
    const shot = Math.min(height, maxHeight);
    // Three times the page's own size keeps the print sharp under the close camera; Chrome's pictures stop at 16384 px.
    const scale = Math.min(3, Math.floor(160 * 100 / shot * 10) / 10);
    await client.send("Emulation.setDeviceMetricsOverride", {width, height: shot, deviceScaleFactor: scale, mobile: false});
    const {value} = await client.send("Page.captureScreenshot", {format: "png", captureBeyondViewport: true,
      clip: {x: 0, y: 0, width, height: shot, scale: 1}});
    writeFileSync(png, Buffer.from(value.data, "base64"));
    writeFileSync(json, JSON.stringify({url, width, height: shot, scale, hidden, words}));
  } finally {
    await browser.close({silent: true});
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
