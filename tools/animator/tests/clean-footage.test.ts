import assert from "node:assert/strict";
import {test} from "node:test";
import {COVER_CROP_MAX, coverLayout, liftFilter} from "../src/documentary/Photo";
import {Clip} from "../src/spec/schema";
import {ClipShow} from "../src/spec/topic";

test("wave 3 C5: one crop cover zooms its box off the nearest edge, the rest blur", () => {
  const top = {box: [0.4, 0.02, 0.2, 0.08] as [number, number, number, number], kind: "crop" as const};
  const {zoom, blurs} = coverLayout([top, {box: [0.1, 0.8, 0.3, 0.1], kind: "crop"}]);
  assert.equal(zoom.origin, "50% 100%");
  assert.ok(zoom.scale > 1 && zoom.scale <= COVER_CROP_MAX);
  assert.deepEqual(blurs, [[0.1, 0.8, 0.3, 0.1]]);
  // A box in the middle cannot be cropped away within the limit, so it blurs.
  assert.deepEqual(coverLayout([{box: [0.4, 0.4, 0.2, 0.2], kind: "crop"}]).zoom.scale, 1);
  assert.deepEqual(coverLayout().blurs, []);
});

test("wave 3 C4: lift comes before the grade and only when the clip needs it", () => {
  assert.equal(liftFilter(), "");
  assert.equal(liftFilter({brightness: 1.2, contrast: 1.4}), "brightness(1.2) contrast(1.4) ");
});

test("wave 3 C2-C5: clip schemas take cover boxes, wanted words and a lift", () => {
  const clip = Clip.parse({src: `clips/prepared/${"a".repeat(64)}.mp4`, title: "A", author: "B", licence: "CC BY 4.0",
    licence_url: "https://creativecommons.org/licenses/by/4.0/", file_url: "https://archive.org/details/a",
    source: "Internet Archive", media_seconds: 3, cover: [{box: [0.7, 0.8, 0.25, 0.15]}], text_ok: ["Indira"],
    lift: {brightness: 1.2, contrast: 1.3}});
  assert.equal(clip.cover?.[0].kind, "blur");
  assert.throws(() => Clip.parse({...clip, cover: [{box: [0.9, 0.9, 0.3, 0.3]}]}));
  assert.throws(() => Clip.parse({...clip, lift: {brightness: 2, contrast: 1}}));
  const show = ClipShow.parse({type: "clip", youtube: "dQw4w9WgXcQ", start: 3, cover: [{box: [0, 0, 0.2, 0.1], kind: "crop"}]});
  assert.equal(show.cover?.[0].kind, "crop");
});
