import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import os from "node:os";
import path from "node:path";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {photoMotion} from "../src/documentary/Photo";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {stageImages} from "../src/spec/images";
import {Episode} from "../src/spec/schema";
import {sheetMoments} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const file = "File:Temple.jpg";
const beat = {id: "temple", say: "The temple stands in the courtyard today."};
const photoShow = {type: "photo", file, caption: "Temple and cliff"};
const pairShow = {type: "before_after", before: {file, label: "1880"}, after: {file, label: "Today"}, at_word: "today"};

test("photo shows validate copy limits, timing, files, and per-beat overlays", () => {
  const photo = Beat.parse({...beat, show: photoShow}).show;
  assert.equal(photo?.type === "photo" && photo.move, "push-in");
  assert.equal(photo?.type === "photo" && photo.focus, "center");
  assert.ok(Beat.safeParse({...beat, show: pairShow}).success);
  const search = {type: "photo", search: "  Ellora temple  "};
  const searched = Beat.parse({...beat, pictures: ["cliff", "basalt"], show: search});
  assert.deepEqual(searched.pictures, ["cliff", "basalt"]);
  assert.equal(searched.show?.type === "photo" && searched.show.search, "Ellora temple");
  assert.ok(Beat.safeParse({...beat, shows: [search, {...search, at_word: "courtyard"}]}).success);
  const cutout = {type: "cutout", search: "Portrait of the sculptor"};
  assert.ok(Beat.safeParse({...beat, show: cutout}).success);
  assert.ok(!Beat.safeParse({...beat, show: {...cutout, file}}).success);
  assert.ok(!Beat.safeParse({...beat, show: {...cutout, layout: "wall"}}).success);
  const cases: [object, string][] = [
    [{show: {...photoShow, search: "temple"}}, "show.file"],
    [{show: {type: "photo"}}, "show.file"],
    [{show: {...search, search: "  "}}, "show.search"],
    [{show: search, pictures: [""]}, "pictures.0"],
    [{show: {...photoShow, file: "https://example.com/photo.jpg"}}, "show.file"],
    [{show: {...photoShow, caption: "one two three four five six seven eight nine"}}, "show.caption"],
    [{show: {...photoShow, heading: "X".repeat(49)}}, "show.heading"],
    [{show: {...photoShow, focus: "upper-left"}}, "show.focus"],
    [{show: {...photoShow, move: "spin"}}, "show.move"],
    [{show: {...photoShow, at: 61}}, "show.at"],
    [{show: {...photoShow, at_word: "missing"}}, "show.at_word"],
    [{show: {...pairShow, before: {file, label: "one two three four"} }}, "show.before.label"],
    [{show: {...pairShow, after: {file, label: "X".repeat(21)} }}, "show.after.label"],
    [{show: {...pairShow, at: 2}}, "show"],
    [{show: {...pairShow, before: {file, label: "1880", extra: true}}}, "show.before"],
    [{show: photoShow, over: [{type: "stamp", date: "1880"}]}, "over"],
  ];
  for (const [fields, expected] of cases) {
    const parsed = Beat.safeParse({...beat, ...fields});
    assert.ok(!parsed.success, expected);
    assert.ok(parsed.error.issues.some(issue => issue.path.join(".") === expected), JSON.stringify(parsed.error.issues));
  }
});

const pictures = ["a", "b"].map((id, i) => ({
  src: `images/commons/${id.repeat(64)}.jpg`, title: file, author: `Archive ${i + 1}`,
  licence: "CC BY 4.0", licence_url: "https://creativecommons.org/licenses/by/4.0/",
  file_url: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
}));
const [before, after] = pictures.map((picture, i) => ({...picture, label: i ? "Today" : "1880"}));
const input = {scenes: [
  {id: "photo", duration: 7, photo: {...pictures[0], caption: "Temple and cliff", focus: "right"}},
  {id: "pair", duration: 7, before_after: {before, after, start: 2}},
]};

test("episode photo cards stage with relative images and missing files fail the render", t => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "photo-test-"));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  mkdirSync(path.join(folder, "images/commons"), {recursive: true});
  for (const picture of pictures) writeFileSync(path.join(folder, picture.src), "cached photo");
  const otherSource = {...input.scenes[0].photo, title: "Archival temple print", source: "Library of Congress",
    src: pictures[0].src.replace("/commons/", "/search/")};
  mkdirSync(path.join(folder, "images/search"), {recursive: true});
  writeFileSync(path.join(folder, otherSource.src), "cached photo");
  const episode = Episode.parse({scenes: [{...input.scenes[0], photo: otherSource}, input.scenes[1]]});
  const staged = stageImages(episode, folder);
  t.after(() => rmSync(staged.publicDir, {recursive: true, force: true}));
  for (const picture of [...pictures, otherSource]) assert.ok(existsSync(path.join(staged.publicDir, "episode-assets", picture.src)));
  rmSync(path.join(folder, after.src));
  assert.throws(() => stageImages(episode, folder), /scene pair: Commons image .* is missing/);
  assert.deepEqual(check(input).problems, []);
  assert.match(check({scenes: [{...input.scenes[1], duration: 3}]}).problems.join(), /before\/after.*needs/);
});

test("photo camera moves ease toward focus and stop by ten seconds", () => {
  const push = {focus: "right", move: "push-in"} as const;
  assert.equal(photoMotion(push, 0, 20).x, 1);
  assert.ok(photoMotion(push, 0, 20).scale < photoMotion(push, 5, 20).scale);
  assert.deepEqual(photoMotion(push, 10, 20), photoMotion(push, 12, 20));
  const pull = {focus: "bottom", move: "pull-out"} as const;
  assert.ok(photoMotion(pull, 0, 6).scale > photoMotion(pull, 6, 6).scale);
  for (const move of ["pan-left", "pan-right"] as const) {
    const pan = {focus: "center", move} as const;
    assert.equal(Math.sign(photoMotion(pan, 5, 5).dx), move === "pan-left" ? -1 : 1);
  }
});

test("documentary frames include photo credits and a moving wipe, and the sheet samples all three phases", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const episode = Episode.parse(input);
  const theme = resolveTheme(episode.theme);
  const html = (i: number, time: number, scene = episode.scenes[i]) => renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(episode, scene, theme, time, episode.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 168, fps: episode.fps, controls: false,
  }));
  assert.match(html(0, 3), /Temple and cliff/);
  assert.match(html(0, 3), /Photo: Archive 1, CC BY 4.0, Wikimedia Commons/);
  const sourced = {...episode.scenes[0], photo: {...episode.scenes[0].photo!, source: "Library of Congress"}};
  assert.match(html(0, 3, sourced), /Photo: Archive 1, CC BY 4.0, Library of Congress/);
  assert.doesNotMatch(html(1, 1), /data-photo-wipe/);
  assert.match(html(1, 2.6), /data-photo-wipe/);
  assert.doesNotMatch(html(1, 4), /data-photo-wipe/);
  for (const author of ["Archive 1", "Archive 2"]) assert.ok(html(1, 4).includes(author));
  const moments = sheetMoments(episode);
  assert.deepEqual(moments.map(moment => moment.kind),
    ["photo", "before_after, before", "before_after, wipe", "before_after, after"]);
  assert.deepEqual(moments.slice(1).map(moment => moment.at), [1.7, 2.6, 3.6]);
});
