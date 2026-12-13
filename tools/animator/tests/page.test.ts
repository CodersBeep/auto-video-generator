import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {PageGraphic} from "../src/documentary/Page";
import {check} from "../src/spec/check";
import {pageDisplayText, pageRows, pageSpokenPosition, pageSweepSeconds, pageWordSpacing} from "../src/spec/page";
import {Page} from "../src/spec/schema";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const lines = [
  "The field notebook records how the rainwater was ",
  "guided from the settlement into channels beside the path. ",
  ...Array(4).fill("A margin sketch traces the course of the old channel below the road. "),
];
const text = lines.join("").trimEnd();
const highlight = "rainwater was guided";
const show = {type: "page", source: "Field Notebook", text, highlight, at_word: "rainwater"};
const beat = {id: "excerpt", say: "The rainwater was guided away.", show};

test("page beats require a sourced excerpt, exact phrase, and a single valid background", () => {
  assert.ok(Beat.safeParse(beat).success);
  const problems = (changes: Record<string, unknown>) => Beat.safeParse({...beat, show: {...show, ...changes}}).error?.message;
  assert.match(problems({source: ""})!, /at least 1 character/);
  assert.ok(Beat.safeParse({...beat, show: {...show, text: "The rainwater was guided away."}}).success);
  assert.match(problems({text: text.repeat(3)})!, /at most 420/);
  assert.match(Page.safeParse({source: show.source, lines: [text.repeat(3)], highlight, start: 1}).error!.message, /up to 420/);
  assert.match(problems({highlight: "Rainwater was guided"})!, /exact substring/);
  assert.match(problems({at_word: "missing"})!, /is not a word of say/);
  assert.match(problems({photo: {file: "File:Site.jpg", search: "site"}})!, /unrecognized/i);
  assert.match(problems({over_photo: {file: "File:Site.jpg"}, over_clip: {ia: "archive"}})!, /one page background/);
  assert.match(problems({over_clip: {local: "clips/site.mp4"}})!, /author, licence and source/);
});

test("page marks keep their positions across rows and advance on the narration clock", () => {
  const page = Page.parse({source: "Field Notebook", lines, highlight, start: 1});
  const marked = pageRows(page).filter(row => row.mark);
  assert.deepEqual(marked.map(({text, mark}) => text.slice(mark!.start, mark!.end)), ["rainwater was", "guided"]);
  assert.equal(pageSweepSeconds(page), 2.4);
  const timed = Page.parse({...page, word_times: [[0, 0.4], [0.5, 0.7], [0.8, 1.2]]});
  assert.equal(pageSpokenPosition(timed, 0.2), 4.5);
  assert.equal(pageSpokenPosition(timed, 0.45), "rainwater".length);
  assert.equal(pageSpokenPosition(timed, 0.8), marked[1].mark!.phraseStart);
  assert.equal(pageSpokenPosition(timed, 1.2), highlight.length);
  assert.equal(pageSweepSeconds(timed), 1.2);
  assert.match(check({scenes: [{id: "excerpt", duration: 2, page}]}).problems.join(), /the page needs/);
});

test("book rows use discretionary hyphens and cap added word spacing", () => {
  const lines = ["The archaeolo\u00ad", "gical notes"];
  assert.equal(pageDisplayText({lines, style: "book"}, 0), "The archaeolo‐");
  assert.equal(pageDisplayText({lines, style: "article"}, 0), lines[0]);
  assert.equal(pageWordSpacing("four words fit here", 330, 315, 48), 5);
  assert.equal(pageWordSpacing("a short row", 600, 220, 48), 0.16 * 48);
  assert.equal(pageWordSpacing("one", 600, 220, 48), 0);
});

test("pages fill the frame and photo-backed pages keep a readable inset card", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const photo = {src: `images/commons/${"a".repeat(64)}.jpg`, title: "Site", author: "Archive",
    licence: "Public domain", licence_url: "", file_url: "https://example.org/site"};
  const render = (style: "book" | "article" | "scan", card = false) => renderToStaticMarkup(createElement(Player, {
    component: () => createElement(PageGraphic, {
      page: Page.parse({source: show.source, lines, highlight, style, start: 1, ...(card ? {over_photo: photo} : {photo})}),
      theme: resolveTheme(undefined), t: 4, duration: 4, width: 1920, height: 1080, fps: 24,
    }),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 96, fps: 24,
  }));
  const book = render("book");
  assert.ok(Number(book.match(/<article[^>]*width:([\d.]+)px/)?.[1]) >= 1920);
  assert.ok(Number(book.match(/<figure[^>]*width:([\d.]+)px/)?.[1]) > 300);
  assert.match(book, /scale\(1.07\)/);
  assert.match(book, /data-courtesy[^>]*font:800 1.9cqh[^>]*>COURTESY: Field Notebook/);
  const article = render("article");
  const card = render("scan", true);
  assert.match(card, /<article[^>]*width:1344px/);
  for (const html of [book, article, card]) {
    assert.match(html, /width:1228\.8px;font-family:Georgia/);
    assert.ok(Math.abs(Number(html.match(/font-family:Georgia[^>]*font-size:([\d.]+)/)?.[1]) - 64.8) < 0.01);
    assert.match(html, /white-space:nowrap;text-align:left;word-spacing:normal/);
    assert.doesNotMatch(html, /text-align-last:justify/);
  }
});
