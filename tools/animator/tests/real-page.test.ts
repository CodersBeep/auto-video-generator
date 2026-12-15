import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {createRequire} from "node:module";
import {joinedWords, mastheadBox, quoteBox, realCamera, realDrift, RealPageGraphic, realWordTimes} from "../src/documentary/RealPage";
import {Page} from "../src/spec/schema";
import {Beat} from "../src/spec/topic";

const require = createRequire(import.meta.url);
const real = {src: `images/pages/${"a".repeat(64)}.png`, width: 1000, height: 1400,
  words: [[[0.1, 0.5, 0.1, 0.02]], [[0.22, 0.5, 0.08, 0.02]], [[0.8, 0.5, 0.1, 0.02], [0.1, 0.53, 0.05, 0.02]]] as
    [number, number, number, number][][]};
const page = {source: "Court", lines: ["it will be too much to hold that all"], highlight: "too much to hold", start: 2.6,
  real};

test("a real page is part of the episode page and keeps its typed stand-in", () => {
  assert.ok(Page.safeParse(page).success);
  assert.match(Page.safeParse({...page, real: {...real, src: "images/x.png"}}).error!.message, /staged by compile_topic/);
  const beat = {id: "judge", say: "It was too much to hold.", show: {type: "page", source: "Court",
    text: "it will be too much to hold", highlight: "too much to hold", image: "captures/judge.png",
    capture: {from: "https://example.com/judgment.pdf", page: 34}}};
  assert.ok(Beat.safeParse(beat).success);
  assert.ok(!Beat.safeParse({...beat, show: {...beat.show, image: "judge.jpg"}}).success);
});

test("the page opens close on the sentence and only drifts 2% over the shot", () => {
  // docs/plan-purulia-version-4.md part 2: no whole page, no zoom, no dissolve
  const close = realCamera(real, 1920, 1080, 1);
  const box = quoteBox(real);
  const centre = close.y + (box.top + box.bottom) / 2 * close.scale;
  assert.ok(Math.abs(centre - 540) < 1);
  assert.equal(realDrift(0, 6), 1);
  assert.ok(Math.abs(realDrift(6, 6) - 1.02) < 1e-9);
  const {renderToStaticMarkup} = require("react-dom/server") as {renderToStaticMarkup: (node: ReactElement) => string};
  const draw = (t: number, spec = page) => renderToStaticMarkup(createElement(Player, {
    component: () => createElement(RealPageGraphic, {page: Page.parse(spec), t, duration: 6, width: 1920, height: 1080}),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 180, fps: 30, controls: false,
  }));
  const first = draw(0);
  assert.ok(first.includes(`scale(${close.scale})`), "the first frame is already at reading size");
  assert.ok(first.includes("data-masthead"), "the page's own top stands at the top of the frame");
  assert.ok(!first.includes("data-page-top"));
  const danish = {...page, translation: "Court: Niels Holck must not be handed over for prosecution in India"};
  assert.ok(Page.safeParse(danish).success);
  assert.ok(!draw(0.5, danish).includes("data-translation"));
  assert.ok(draw(5, danish).includes("Niels Holck must not be handed over"));
});

test("the masthead strip shows the capture's box, or the page's top", () => {
  assert.deepEqual(mastheadBox(real), [0, 0, 1, 0.1 * 1000 / 1400]);
  const found = {...real, masthead: [0, 0.02, 1, 0.05] as [number, number, number, number]};
  assert.ok(Page.safeParse({...page, real: found}).success);
  assert.deepEqual(mastheadBox(found), [0, 0.02, 1, 0.05]);
});

test("marked words sweep in spoken order and join into one stroke on a line", () => {
  assert.deepEqual(realWordTimes({word_times: [[0, 0.4], [0.4, 0.8], [0.8, 1.1]]}, 3)[2], [0.8, 1.1]);
  assert.equal(realWordTimes({}, 3).length, 3);
  const joined = joinedWords(real.words);
  assert.ok(Math.abs(joined[0][0][2] - 0.12) < 1e-9);
  assert.deepEqual(joined[2], real.words[2]);
});

test("an extra mark is drawn on the real page where the capture found it, and stays in view", () => {
  const {renderToStaticMarkup} = require("react-dom/server") as {renderToStaticMarkup: (node: ReactElement) => string};
  const marked = {...page, lines: ["it will be too much to hold that all the members"],
    marks: [{text: "all the members", colour: "red" as const, kind: "underline" as const, start: 4}],
    real: {...real, marks: [{text: "all the members", words: [[[0.5, 0.7, 0.2, 0.02]]] as [number, number, number, number][][]}]}};
  assert.ok(Page.safeParse(marked).success);
  assert.ok(quoteBox(marked.real).bottom >= 0.72 * real.height - 1e-6);
  const draw = (t: number) => renderToStaticMarkup(createElement(Player, {
    component: () => createElement(RealPageGraphic, {page: Page.parse(marked), t, duration: 7, width: 1920, height: 1080}),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 210, fps: 30, controls: false,
  }));
  assert.ok(!draw(3).includes('data-page-mark="underline"'));
  assert.ok(draw(5).includes('data-page-mark="underline"'));
});
