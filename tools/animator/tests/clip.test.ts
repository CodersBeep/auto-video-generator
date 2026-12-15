import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import os from "node:os";
import path from "node:path";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {clipFrame, clipShownFrame, clipVisible} from "../src/documentary/Photo";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {stageImages} from "../src/spec/images";
import {Episode} from "../src/spec/schema";
import {sheetMoments} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const source = "https://archive.org/details/footage";
const beat = {id: "footage", say: "The old archive shows the river rising."};
const local = {type: "clip", local: "clips/river.mp4", author: "Jane Doe", licence: "CC BY 4.0", source};
const clip = {
  src: `clips/prepared/${"a".repeat(64)}.mp4`, title: "River rising", author: local.author, licence: local.licence,
  licence_url: "https://creativecommons.org/licenses/by/4.0/", file_url: source, source: "Internet Archive",
  caption: "The river rising", grade: "bw", media_seconds: 3.1,
};
const input = {scenes: [{id: "clip", duration: 6, clip, keyword: {text: "River archive", start: 1}}]};

test("clip shows validate sources, local credits and the source start time", () => {
  assert.ok(Beat.safeParse({...beat, show: local}).success);
  assert.ok(Beat.safeParse({...beat, shows: [{type: "clip", file: "File:River.webm"},
    {type: "clip", nasa: "Artemis I – Launch", at_word: "river", start: 0}]}).success);
  for (const show of [
    {type: "clip"},
    {...local, ia: "another-source"},
    {...local, local: "clips/../river.mp4"},
    {...local, author: undefined},
    {...local, licence: "CC BY-NC 4.0"},
    {...local, licence: "CC BY-ND 4.0"},
    {...local, source: "file:///river.mp4"},
    {...local, start: -0.2},
  ]) {
    assert.ok(!Beat.safeParse({...beat, show}).success, JSON.stringify(show));
  }
});

test("courtesy show inputs require a valid ID and explicit source time or a query", () => {
  const youtube = {type: "clip", youtube: "eBy-11lucFE", start: 0, duration: 6, frame: "film"};
  assert.ok(Beat.safeParse({...beat, show: youtube}).success);
  assert.ok(Beat.safeParse({...beat, show: {type: "clip", youtube_search: "Emergency footage"}}).success);
  for (const show of [{...youtube, start: undefined}, {...youtube, youtube: "short"},
    {...youtube, duration: 6.1}, {...youtube, search: "other"}, {...local, courtesy: "Archive"}]) {
    assert.equal(Beat.safeParse({...beat, show}).success, false);
  }
  const photo = {type: "photo", url: "https://example.org/photo.jpg"};
  assert.ok(Beat.safeParse({...beat, show: {...photo, courtesy: "Local archive"}}).success);
  assert.equal(Beat.safeParse({...beat, show: photo}).success, false);
  assert.ok(Beat.safeParse({...beat, show: {type: "photo", wikipedia_file: "File:Movie.jpg"}}).success);
});

test("the episode stages required clips and the sheet labels them", t => {
  const episode = Episode.parse(input);
  assert.deepEqual(check(input).problems, []);
  // Only a framed clip shows its caption, so only a framed clip needs time to read it.
  assert.match(check({scenes: [{...input.scenes[0], duration: 1, clip: {...clip, frame: "film"}}]}).problems.join(),
    /clip caption.*needs/);
  assert.doesNotMatch(check({scenes: [{...input.scenes[0], duration: 1}]}).problems.join(), /clip caption/);
  assert.deepEqual(sheetMoments(episode).map(moment => moment.kind), ["clip"]);
  const folder = mkdtempSync(path.join(os.tmpdir(), "clip-test-"));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  assert.throws(() => stageImages(episode, folder), /scene clip: clip .* is missing/);
  mkdirSync(path.join(folder, "clips/prepared"), {recursive: true});
  writeFileSync(path.join(folder, clip.src), "cached clip");
  const staged = stageImages(episode, folder);
  t.after(() => rmSync(staged.publicDir, {recursive: true, force: true}));
  assert.ok(existsSync(path.join(staged.publicDir, "episode-assets", clip.src)));
});

test("full-screen footage carries its grade, the old-film finish and one corner credit, and holds the last frame", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const episode = Episode.parse(input);
  const markup = renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(episode, episode.scenes[0], resolveTheme(episode.theme), 1, episode.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 144, fps: episode.fps, controls: false,
  }));
  assert.match(markup, /data-clip-full-bleed/);
  assert.match(markup, /<video[^>]+muted/);
  assert.match(markup, /<video[^>]+object-fit:cover/);
  assert.match(markup, /grayscale\(1\)/);
  assert.match(markup, /data-old-film-vignette/);
  assert.match(markup, /data-old-film-flicker/);
  // No caption box over full-screen footage: the free clip's credit is the one small line in the top-right corner.
  assert.doesNotMatch(markup, /The river rising/);
  assert.match(markup, /data-corner-credit="true"[^>]*top:8%;right:10%[^>]*white-space:nowrap[^>]*>.*Video: Jane Doe, CC BY 4\.0, Internet Archive/);
  assert.equal(clipFrame(10, 24, 3.1), 10);
  assert.equal(clipFrame(100, 24, 3.1), 74);
  assert.equal(clipFrame(90, 30, 3), 89);
});

test("courtesy footage holds its last frame after its display limit and sits in the media frame with a bold courtesy credit under it", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const courtesy = {...clip, licence: "courtesy", courtesy: "Courtesy: AP Archive",
    display_seconds: 2, frame: "film"};
  const scene = {...input.scenes[0], clip: courtesy};
  const episode = Episode.parse({scenes: [scene]});
  const render = (t: number) => renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(episode, episode.scenes[0], resolveTheme(episode.theme), t, episode.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 144, fps: episode.fps, controls: false,
  }));
  const active = render(1);
  assert.match(active, /data-media-frame="true"[^>]*border-radius:1.2cqh/);
  // The keyword sits above the frame and the courtesy credit below it, not on the footage.
  assert.match(active, /data-media-frame-above[^]*data-keyword/);
  assert.match(active, /data-media-frame-below[^]*data-courtesy/);
  assert.match(active, /<video[^>]+muted/);
  assert.match(active, /<video[^>]+object-fit:cover/);
  assert.match(active, /data-courtesy[^>]*font:800 1.7cqh[^>]*text-transform:uppercase/);
  assert.match(active, /COURTESY: AP Archive/);
  // Past the limit the excerpt holds its last shown frame with its credit, never a near-black frame.
  const held = render(3);
  assert.match(held, /<video[^>]+muted/);
  assert.match(held, /COURTESY: AP Archive/);
  assert.equal(clipShownFrame(30, 24, 2), 30);
  assert.equal(clipShownFrame(47, 24, 2), 47);
  assert.equal(clipShownFrame(72, 24, 2), 47);
  assert.equal(clipShownFrame(500, 24, undefined), 500);
  assert.ok(sheetMoments(episode)[0].at < 2);
  assert.equal(clipVisible(143, 24, 6), true);
  assert.equal(clipVisible(144, 24, 6), false);
  assert.equal(Episode.safeParse({scenes: [{...scene, clip: {...courtesy, display_seconds: 6.1}}]}).success, false);
});

test("full-screen courtesy footage shows one small COURTESY line in the top-right corner and no caption", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactElement) => string;
  };
  const courtesy = {...clip, licence: "courtesy", courtesy: "Courtesy: AP Archive", display_seconds: 2};
  const episode = Episode.parse({scenes: [{...input.scenes[0], clip: courtesy}]});
  const markup = renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(episode, episode.scenes[0], resolveTheme(episode.theme), 1, episode.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 144, fps: episode.fps, controls: false,
  }));
  assert.match(markup, /data-clip-full-bleed/);
  assert.doesNotMatch(markup, /data-media-frame/);
  assert.equal(markup.match(/COURTESY:/g)?.length, 1);
  assert.match(markup, /data-corner-credit="true" data-courtesy=""[^>]*font:800 1.6cqh[^>]*>COURTESY: AP Archive</);
  assert.doesNotMatch(markup, /The river rising/);
});
