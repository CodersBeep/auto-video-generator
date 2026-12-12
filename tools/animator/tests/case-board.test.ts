import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import os from "node:os";
import path from "node:path";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {Player} from "@remotion/player";
import {tornPoints} from "../src/documentary/evidence-paper";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {stageImages} from "../src/spec/images";
import {Episode, type EpisodeSpec} from "../src/spec/schema";
import {sheetMoments} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/case-board.episode.json", import.meta.url), "utf-8"));
const file = "File:Iron Pillar at Qutab.jpg";
const clip = {id: "entry", kind: "clipping", text: "Qutb Minar and its Monuments, Delhi", highlight: "Qutb Minar",
  source: "https://whc.unesco.org/en/list/233/"};
const note = {id: "date", kind: "note", text: "Published in 1872", at_word: "published"};
const board = {type: "board", items: [clip, note], strings: [["entry", "date"]], circles: [{id: "date", word: "1872"}]};
const cutout = {type: "cutout", file, eye_bar: true, eyes: {x: 0.3, y: 0.4, w: 0.4}};
const wall = {type: "cutout", layout: "wall", items: Array(3).fill({file})};
const beat = {id: "iron", say: "The photograph was published in 1872."};

test("board and cutout beats validate references, sourcing, coordinates and spoken cues", () => {
  for (const show of [board, cutout, wall]) assert.ok(Beat.safeParse({...beat, show}).success);
  const invalid = [
    [{...board, items: [{...clip, source: undefined}, note]}, "items.0.source"],
    [{...board, items: [{...clip, highlight: "missing"}, note]}, "items.0.highlight"],
    [{...board, items: [clip, clip]}, "items"],
    [{...board, strings: [["entry", "missing"]]}, "strings.0"],
    [{...board, circles: [{id: "date", word: "London"}]}, "circles.0.word"],
    [{...board, items: [clip, {...note, at_word: "missing"}]}, "items.1.at_word"],
    [{...cutout, eyes: undefined}, "eyes"],
    [{...cutout, eyes: {...cutout.eyes, x: 0.9}}, "eyes.w"],
    [{...cutout, file: undefined}, "file"],
    [{...cutout, icons: [{icon: "camera", at: 1, at_word: "published"}]}, "icons.0"],
    [{...wall, items: [{file}]}, "items"],
  ] as const;
  for (const [show, field] of invalid) {
    const parsed = Beat.safeParse({...beat, show});
    assert.ok(!parsed.success && parsed.error.issues.some(issue => issue.path.join(".") === `show.${field}`), field);
  }
});

test("renders cues, credits, marks and the optional bar at independent scene times", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const episode = Episode.parse(fixture);
  const theme = resolveTheme(episode.theme);
  const markup = (i: number, t: number, scene: EpisodeSpec["scenes"][number] = episode.scenes[i]) =>
    renderToStaticMarkup(createElement(Player, {
      component: () => documentaryPicture(episode, scene, theme, t, 24, 1920, 1080),
      compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 240, fps: 24, controls: false, acknowledgeRemotionLicense: true,
    }));
  assert.doesNotMatch(markup(0, 0.2), /Henry Hardy Cole|BULLETIN/);
  assert.match(markup(0, 0.9), /Henry Hardy Cole/);
  assert.ok(!/data-evidence="date"|BULLETIN/.test(markup(0, 0.9)));
  assert.ok(/stroke-dashoffset="0\.[0-9]+"/.test(markup(0, 1.55)));
  assert.match(markup(0, 0.9), /translate\([^)]*\) scale\(1\.\d+\)/);
  assert.ok(/BULLETIN.*its Monuments.*whc.unesco.org/.test(markup(0, 5)));
  assert.match(markup(0, 7.75), /translate\(0px,0px\) scale\(1\)/);
  assert.match(markup(1, 4), /Shaili Yadav/);
  const subject = episode.scenes[1];
  assert.ok(subject.cutout?.layout === "subject");
  const bar = {...subject, cutout: {...subject.cutout, eye_bar: true, eyes: cutout.eyes}};
  assert.match(markup(1, 4, bar), /data-eye-bar="true".*left:30%;top:40%;width:40%/);
  const sourced = {...subject, cutout: {...subject.cutout, photo: {...subject.cutout.photo, source: "Art Institute of Chicago"}}};
  assert.match(markup(1, 4, sourced), /Art Institute of Chicago/);
  assert.doesNotMatch(markup(2, 1), /Parth.rkt/);
  const wallMarkup = markup(2, 8.5);
  const titleWidth = /top:[\d.]+px;left:[\d.]+px;width:([\d.]+)px"><div style="text-align:center[^>]*><span>Three views of the pillar/.exec(wallMarkup);
  assert.ok(titleWidth && Number(titleWidth[1]) > 1400);
  assert.match(wallMarkup, /Parth.rkt/);
  assert.deepEqual(tornPoints(file), tornPoints(file));
  assert.notDeepEqual(tornPoints(file), tornPoints("another print"));
  assert.deepEqual(sheetMoments(episode).map(({scene}) => scene),
    ["evidence", "evidence", "evidence", "pillar-cutout", "pillar-cutout", "pillar-wall", "pillar-wall", "pillar-wall"]);
});

test("episode checks reject short reveals and unknown icons, and image staging walks every layout", t => {
  assert.deepEqual(check(fixture).problems, []);
  const broken = structuredClone(fixture);
  broken.scenes[1].cutout.icons[0].icon = "missing";
  broken.scenes[2].duration = 3;
  assert.match(check(broken).problems.join("\n"), /cutout icon missing.*\n.*photo wall.*needs/);
  const episode = Episode.parse(fixture);
  const folder = mkdtempSync(path.join(os.tmpdir(), "case-board-test-"));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  const images = new Set<string>([
    ...fixture.scenes[0].board.items.flatMap((item: {photo?: {src: string}}) => item.photo ? [item.photo.src] : []),
    fixture.scenes[1].cutout.photo.src,
    ...fixture.scenes[2].cutout.items.map((item: {photo: {src: string}}) => item.photo.src),
  ]);
  mkdirSync(path.join(folder, "images/commons"), {recursive: true});
  for (const src of images) writeFileSync(path.join(folder, src), "cached JPEG");
  const staged = stageImages(episode, folder);
  t.after(() => rmSync(staged.publicDir, {recursive: true, force: true}));
  for (const src of images) assert.ok(existsSync(path.join(staged.publicDir, "episode-assets", src)));
  rmSync(path.join(folder, fixture.scenes[2].cutout.items[2].photo.src));
  assert.throws(() => stageImages(episode, folder), /scene pillar-wall: Commons image .* is missing/);
});
