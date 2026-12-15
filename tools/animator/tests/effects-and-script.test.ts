import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {test} from "node:test";
import {rowSlots} from "../src/documentary/Cutout";
import {circlePath} from "../src/documentary/Page";
import {HANGING_PHOTO, labelBoxes, overlappingLabels, PHOTO_GAP, photoTimeline, timelineLayout} from "../src/documentary/Timeline";
import {stageImages} from "../src/spec/images";
import {PAGE_SWAP, pageInset, phraseRows} from "../src/spec/page";
import {Chronology, type EpisodeSpec, HostShot, NumberReveal, Page, RegionMap} from "../src/spec/schema";
import {Beat} from "../src/spec/topic";

const photo = {src: `images/commons/${"a".repeat(64)}.jpg`, title: "File:A.jpg", author: "A", licence: "CC0",
  licence_url: "https://creativecommons.org/publicdomain/zero/1.0/", file_url: "https://example.org/a",
  source: "Wikimedia Commons"};

test("an extra page mark finds its phrase across rows", () => {
  const lines = ["The warning was passed to the ", "state, but it was not acted ", "upon until too late."];
  assert.deepEqual(phraseRows(lines, "not acted upon"), [[1, 18, 27], [2, 0, 4]]);
  assert.deepEqual(phraseRows(lines, "never written"), []);
});

test("a ring is one closed-ish stroke a little wider than its words", () => {
  const path = circlePath({left: 100, top: 50, width: 120, height: 40});
  const xs = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(match => Number(match[1]));
  assert.ok(path.startsWith("M"));
  assert.ok(Math.min(...xs) < 100 && Math.max(...xs) > 220, "the ring reaches past both ends of the words");
});

test("swapping page photos cross-fade in their order", () => {
  const page = {photos: [{...photo, start: 0.5}, {...photo, title: "File:B.jpg", start: 2}, {...photo, title: "File:C.jpg", start: 4}]};
  assert.equal(pageInset(page, 0)!.current.title, "File:A.jpg");
  const halfway = pageInset(page, 2 + PAGE_SWAP / 2)!;
  assert.equal(halfway.current.title, "File:B.jpg");
  assert.equal(halfway.previous!.title, "File:A.jpg");
  assert.ok(Math.abs(halfway.fade - 0.5) < 1e-9);
  assert.equal(pageInset(page, 9)!.fade, 1);
  assert.equal(pageInset({}, 1), undefined);
});

test("page photos and marks keep to their limits", () => {
  const base = {source: "BBC", lines: ["The warning was passed to the state."], highlight: "warning", start: 0.5};
  assert.ok(Page.safeParse({...base, marks: [{text: "the state", start: 2}]}).success);
  assert.ok(!Page.safeParse({...base, marks: [1, 2, 3].map(start => ({text: "state", start}))}).success);
  assert.ok(Page.safeParse({...base, photos: [{...photo, start: 0.5}, {...photo, start: 2}]}).success);
  assert.ok(!Page.safeParse({...base, photos: [{...photo, start: 0.5}]}).success, "one photo is the inset, not a swap");
});

test("a photo timeline spaces its events evenly with every label below the axis", () => {
  const events = [1995, 2000, 2004, 2011].map((year, i) => ({year: String(year), label: "Back in court, again and again",
    photo, start: 0.5 + i}));
  const chronology = {events};
  assert.ok(photoTimeline(chronology));
  const layout = timelineLayout(chronology);
  assert.deepEqual(layout.x, [0, 1, 2, 3].map(i => i * PHOTO_GAP));
  assert.ok(layout.side.every(side => side === "below"));
  assert.deepEqual(overlappingLabels(layout), []);
  assert.ok(PHOTO_GAP > HANGING_PHOTO.width, "hanging photos never touch");
  assert.ok(labelBoxes(layout).length === 4);
  assert.ok(!Chronology.safeParse({events: [events[0], {year: 2000, label: "No photo"}]}).success, "all photos or none");
});

test("the object row fits its things side by side inside the area", () => {
  const area = {left: 100, right: 1820, top: 200, bottom: 900};
  for (const count of [2, 3, 5]) {
    const slots = rowSlots(count, area);
    slots.forEach((slot, i) => {
      assert.ok(slot.x - slot.width / 2 >= area.left - 0.5 && slot.x + slot.width / 2 <= area.right + 0.5);
      assert.ok(slot.y - slot.height / 2 >= area.top - 0.5 && slot.y + slot.height / 2 <= area.bottom + 0.5);
      if (i) assert.ok(slot.x - slots[i - 1].x >= slot.width);
    });
  }
});

test("a number's backdrop is for a full-screen number only", () => {
  const number = {value: 2500, label: "rifles", layout: "full", start: 0.5};
  assert.ok(NumberReveal.safeParse({...number, behind: {photo}}).success);
  assert.ok(!NumberReveal.safeParse({...number, layout: "inset", behind: {photo}}).success);
});

test("the living map takes flags, vehicles, up to three faces and one short bubble", () => {
  const ring = [[66, 25], [75, 25], [75, 35], [66, 35]];
  const base = {lat0: 25, camera: {to: [60, 5, 100, 38]}, land: [{name: "Pakistan", rings: [ring]}],
    regions: [{name: "Pakistan", at: [70, 30], rings: [ring], start: 0.5, flag: photo}],
    routes: [{points: [[67, 25], [88, 22]], vehicle: "plane", start: 1}],
    faces: [{name: "Kim Davy", at: [88, 22], photo, start: 2}],
    bubble: {text: "Not one army gets these guns", at: [88, 22], start: 3}};
  const parsed = RegionMap.safeParse(base);
  assert.ok(parsed.success, parsed.error?.message);
  assert.equal(parsed.data.bubble!.duration, 3.5);
  assert.ok(!RegionMap.safeParse({...base, routes: [{...base.routes[0], vehicle: "train"}]}).success);
  assert.ok(!RegionMap.safeParse({...base, faces: [1, 2, 3, 4].map(i => ({...base.faces[0], name: `P${i}`}))}).success);
  assert.ok(!RegionMap.safeParse({...base, bubble: {...base.bubble, text: "one two three four five six seven eight nine"}}).success);
});

test("the host backdrop keeps its tones", () => {
  assert.ok(HostShot.shape.backdrop.safeParse({photo, tone: "shock"}).success);
  assert.ok(!HostShot.shape.backdrop.safeParse({photo, tone: "neon"}).success);
});

test("writer checks: one circle rings two words at most, marks quote the page", () => {
  const show = {type: "page", source: "BBC", text: "The warning was passed to the state, but it was not acted upon.",
    highlight: "warning was passed", at_word: "warning"};
  const beat = (changes: Record<string, unknown>) => Beat.safeParse({id: "w", say: "The warning was passed to the state.",
    show: {...show, ...changes}});
  assert.ok(beat({marks: [{text: "not acted upon", at_word: "state"}]}).success);
  assert.match(beat({marks: [{text: "not acted upon", kind: "circle"}]}).error!.message, /one or two words/);
  assert.match(beat({marks: [{text: "never acted"}]}).error!.message, /exact substring/);
});

test("every picture an effect adds is staged for the browser, and a missing one stops the render", t => {
  const named = (name: string) => ({...photo, src: `images/commons/${name.repeat(64)}.jpg`});
  const clip = {src: "clips/behind.mp4"};
  const scenes = [
    {id: "host", setting: {}, host: {backdrop: {photo: named("1"), tone: "past"}}},
    {id: "page", setting: {}, page: {photos: [named("2"), named("3")]}},
    {id: "map", setting: {}, map: {regions: [{flag: named("4")}, {}], faces: [{photo: named("5")}]}},
    {id: "years", setting: {}, chronology: {events: [{photo: named("6")}, {photo: named("7")}]}},
    {id: "number", setting: {}, number: {behind: {photo: named("8")}}},
    {id: "clip", setting: {}, number: {behind: {clip}}},
  ];
  const episode = {scenes} as unknown as EpisodeSpec;
  const folder = mkdtempSync(path.join(os.tmpdir(), "effects-test-"));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  mkdirSync(path.join(folder, "images/commons"), {recursive: true});
  mkdirSync(path.join(folder, "clips"));
  const files = [...["1", "2", "3", "4", "5", "6", "7", "8"].map(name => named(name).src), clip.src];
  files.forEach(file => writeFileSync(path.join(folder, file), "picture"));
  const staged = stageImages(episode, folder);
  t.after(() => rmSync(staged.publicDir, {recursive: true, force: true}));
  files.forEach(file => assert.ok(existsSync(path.join(staged.publicDir, "episode-assets", file)), file));
  rmSync(path.join(folder, named("5").src));
  assert.throws(() => stageImages(episode, folder), /scene map: Commons image .* is missing/);
});
