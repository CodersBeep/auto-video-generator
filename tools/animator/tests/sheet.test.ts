/** The contact sheet's moments and the safe-area check (src/spec/sheet.ts, stage 7). */
import assert from "node:assert/strict";
import {test} from "node:test";
import {momentOf, outsideSafeArea, revealTimes, safeArea, sheetMoments, OVERLAY_EXIT, SETTLE} from "../src/spec/sheet";
import {labelHalfWidth} from "../src/documentary/Timeline";

// Scenes are loose here: only the fields the sheet reads.
const scene = (fields: Record<string, unknown>) => ({id: "s", duration: 8, ...fields}) as never;

test("reveal times gather every start and at, and a quote's reading end", () => {
  assert.deepEqual(revealTimes({pins: [{start: 1}, {at: 2.5}], routes: [{start: 4}]}).sort(), [1, 2.5, 4]);
  assert.deepEqual(revealTimes({start: 1, reveal: 3}).sort(), [1, 4]);
  assert.deepEqual(revealTimes({label: "x"}), []);
});

test("a card is taken after it has settled", () => {
  assert.equal(momentOf(scene({duration: 4, card: {chapter: true, title: "One"}})), 2.8);
  assert.equal(momentOf(scene({duration: 5, card: {}})), 4);
});

test("a full-frame component is taken once its last part has appeared and settled", () => {
  assert.equal(momentOf(scene({duration: 10, map: {pins: [{start: 1}, {start: 5}]}})), 5 + SETTLE);
  // Never later than just before the cut.
  assert.equal(momentOf(scene({duration: 6, map: {pins: [{start: 5.5}]}})), 5.65);
});

test("a timed overlay is taken whole, just before it leaves", () => {
  const at = momentOf(scene({duration: 9, stamp: {start: 1, duration: 4}}));
  assert.equal(at, 1 + 4 - OVERLAY_EXIT);
  assert.equal(momentOf(scene({duration: 8})), 4.4);
});

test("the sheet has one moment per scene, with its beat and chapter", () => {
  const episode = {scenes: [
    {id: "chapter-c1", duration: 3.5, card: {chapter: true, title: "The crash"}},
    {id: "b1a", duration: 4, sequence: {group: "b1"}, shot_kind: "character", stamp: {start: 1, duration: 3}},
    {id: "b2", duration: 6, chronology: {events: [{start: 0.5}, {start: 2}]}},
  ]} as never;
  const moments = sheetMoments(episode);
  assert.deepEqual(moments.map(m => [m.beat, m.chapter, m.kind]), [
    ["chapter-c1", "The crash", "chapter card"], ["b1", "The crash", "character shot + stamp"],
    ["b2", "The crash", "timeline"]]);
});

test("text past the safe area is named with the side it crosses", () => {
  const area = safeArea({spacing: {safe_x: 0.07, safe_y: 0.08}} as never);
  assert.deepEqual(area, {x0: 134.4, y0: 86.4, x1: 1785.6, y1: 993.6});
  const inside = {text: "Inside", x0: 200, y0: 200, x1: 600, y1: 260};
  const left = {text: "Chandrayaan-1 finds water signs", x0: 60, y0: 300, x1: 500, y1: 340};
  const corner = {text: "x".repeat(50), x0: 1700, y0: 980, x1: 1900, y1: 1020};
  assert.deepEqual(outsideSafeArea([inside], area), []);
  assert.deepEqual(outsideSafeArea([inside, left, corner], area), [
    "\"Chandrayaan-1 finds water signs\" crosses the safe area at the left",
    `"${"x".repeat(39)}…" crosses the safe area at the right and bottom`]);
  // A pixel or two over the line is rounding, not a crossing.
  assert.deepEqual(outsideSafeArea([{...inside, x0: 133}], area), []);
});

test("a timeline label's width follows its longer line", () => {
  assert.equal(labelHalfWidth({year: 2019, label: "Article 370 removed"}), 19 * 15 / 2);
  assert.equal(labelHalfWidth({year: "1947", label: "Pact"}), 4 * 36 / 2);
});
