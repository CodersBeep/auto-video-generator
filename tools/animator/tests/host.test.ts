import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";
import {createElement, type ReactNode} from "react";
import {StampGraphic} from "../src/documentary/Stamp";
import {HostPortrait, hostPortraitShift} from "../src/host/HostDesk";
import {hostPerformance} from "../src/host/performance";
import {check} from "../src/spec/check";
import {DEFAULT_HOST_LOOK, Episode, Stamp} from "../src/spec/schema";
import {sheetMoments} from "../src/spec/sheet";
import {checkTopic} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const fixture = JSON.parse(readFileSync(new URL("./fixtures/host-desk.episode.json", import.meta.url), "utf-8"));
const topic = JSON.parse(readFileSync(new URL("../../stickman/topics/iron-pillar-host-sample.json", import.meta.url), "utf-8"));
const preview = JSON.parse(readFileSync(new URL("../../stickman/topics/preview-dhruv-pace.json", import.meta.url), "utf-8"));

test("host topics default to medium and validate the same cast look and gesture word", () => {
  const parsed = checkTopic(topic);
  assert.deepEqual(parsed.problems, []);
  assert.equal(parsed.topic?.chapters[0].beats[0].show?.type, "host");
  assert.equal(DEFAULT_HOST_LOOK.rig, "woman");
  assert.equal(DEFAULT_HOST_LOOK.hair, "long");
  assert.equal(DEFAULT_HOST_LOOK.outfit, "jacket");
  assert.equal(DEFAULT_HOST_LOOK.beard, false);
  const custom = structuredClone(topic);
  custom.meta.host = {rig: "woman", outfit: "casual", colour: "teal"};
  assert.equal(checkTopic(custom).topic?.meta.host?.rig, "woman");
  custom.meta.host.rig = "raven";
  custom.chapters[0].beats[0].show.at_word = "missing";
  assert.match(checkTopic(custom).problems.join("\n"), /desk host needs a human front-view rig/);
  assert.match(checkTopic(custom).problems.join("\n"), /at_word "missing" is not a word of say/);
});

test("word timing controls mouth shapes and closes the mouth in pauses", () => {
  const scene = Episode.parse({scenes: [{id: "test", duration: 2, host: {},
    words: [[0.2, 0.5, "map"], {t: 0.8, end: 1.1, text: "see"}]}]}).scenes[0];
  assert.equal(scene.host?.framing, "medium");
  const {at} = hostPerformance(scene);
  assert.equal(at(0.25).mouth, 0); // m
  assert.ok(at(0.35).mouth > 0.8); // a
  assert.equal(at(0.45).mouth, 0); // p
  assert.equal(at(0.65).mouth, 0); // pause
  assert.ok(at(0.95).mouth > 0.16 && at(0.95).mouth < 0.52); // e
  assert.equal(at(1.5).mouth, 0); // tail
});

test("the cue times the gesture and the contact sheet samples an open mouth on every host", () => {
  const episode = Episode.parse(fixture);
  const [medium, close, angle] = episode.scenes.map(hostPerformance);
  assert.equal(medium.at(0).amount, 0);
  assert.equal(medium.at(1.12).gesture, "open");
  assert.equal(medium.at(1.12).amount, 1);
  assert.equal(close.at(0.72).amount, 0);
  assert.equal(angle.at(1.23).gesture, "count");
  assert.equal(angle.at(1.23).amount, 1);
  for (const moment of sheetMoments(episode)) {
    assert.equal(moment.kind, "host");
    assert.ok(hostPerformance(episode.scenes[moment.index]).at(moment.at).mouth >= 0.16);
  }
});

test("host shots are exclusive full-frame pictures with plain cuts on both sides", () => {
  assert.deepEqual(check(fixture).problems, []);
  const wrongPicture = {...fixture.scenes[0], card: {title: "A chapter", chapter: true}};
  assert.match(check({scenes: [wrongPicture]}).problems.join("\n"), /host shot is the scene's picture/);
  const other = {id: "other", duration: 4, transition_in: "dissolve"};
  assert.match(check({scenes: [fixture.scenes[0], other]}).problems.join("\n"), /plain cut at both edges/);
  assert.match(check({scenes: [other, {...fixture.scenes[0], transition_in: "dissolve"}]}).problems.join("\n"),
    /plain cut at both edges/);
});

test("a host date chip types in place, and the portrait waits for its cue", () => {
  const theme = resolveTheme(undefined);
  const stamp = Stamp.parse({start: 0.2, date: "20 Jul 1969", style: "chip"});
  const chip = (t: number) => renderToStaticMarkup(createElement(StampGraphic, {stamp, theme, t, height: 1080}));
  assert.match(chip(0.29), /border-right:0.8cqw solid #e43b3b/);
  assert.match(chip(0.29), /left:1.2cqw">20 JUL<\/span>/);
  assert.match(chip(1), /height:7.5cqh.*font-size:5cqh/);
  assert.match(chip(1), /left:1.2cqw">20 JUL 1969<\/span>/);

  const raw = {id: "speaker", duration: 5, stamp, host: {beside: {name: "Neil Armstrong", at_word: "Armstrong",
    start: 1, photo: {src: `images/commons/${"a".repeat(64)}.jpg`, title: "Portrait", author: "NASA",
      licence: "Public domain", licence_url: "", file_url: "https://example.org/portrait"}}}};
  assert.deepEqual(check({scenes: [raw]}).problems, []);
  assert.match(check({scenes: [{...raw, host: undefined}]}).problems.join("\n"), /a date chip needs a host shot/);
  const episode = Episode.parse({scenes: [raw]});
  const beside = episode.scenes[0].host!.beside!;
  assert.equal(HostPortrait({beside, theme, t: 0.99}), null);
  const portrait = HostPortrait({beside, theme, t: 1.35});
  assert.equal(portrait?.props["data-host-portrait"], true);
  assert.match(portrait?.props.style.transform, /^translateX\(0/);
  const markup = renderToStaticMarkup(createElement(Player, {
    component: () => portrait, compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 120, fps: 24,
  }));
  assert.match(markup, /height:42cqh/);
  assert.match(markup, /font-size:2.6cqh[^>]*>NEIL ARMSTRONG/);
  const left = 1200 * (1 - theme.spacing.safe_x - 0.20);
  for (const [x, zoom] of [[600, 1.045], [600, 1.405], [695, 1.045]]) {
    const shift = hostPortraitShift(x, zoom, theme.spacing.safe_x);
    assert.ok(x + shift + 310 * zoom < left);
  }
  assert.ok(sheetMoments(episode)[0].at >= beside.start + 0.35);
});

test("host portraits need one source and one spoken cue, and chips are date-only", () => {
  assert.deepEqual(checkTopic(preview).problems, []);
  const input = structuredClone(preview);
  const beat = input.chapters[0].beats[0];
  beat.show.beside.search = "NASA portrait";
  beat.show.beside.at_word = "missing";
  beat.over[0].place = "Sea of Tranquility";
  const problems = checkTopic(input).problems.join("\n");
  assert.match(problems, /give one portrait file or search/);
  assert.match(problems, /portrait|beside/);
  assert.match(problems, /at_word "missing" is not a word of say/);
  assert.match(problems, /a date chip takes only a date/);
});

const spoken = (text: string, gap = 0.32) => text.split(" ").map((word, i) => [0.2 + i * gap, 0.2 + i * gap + 0.26, word]);

test("gestures change between sentences, she blinks and breathes, and a question lifts the brows", () => {
  const scene = Episode.parse({scenes: [{id: "lively", duration: 9, host: {}, words: spoken(
    "Pakistan had lost a war in a fortnight. Then both sides chased a bigger weapon. Why would they stop now?")}]}).scenes[0];
  const {accents, at} = hostPerformance(scene);
  assert.ok(accents.length >= 2);
  for (const [a, b] of accents.slice(1).map((accent, i) => [accents[i], accent])) assert.notEqual(a.gesture, b.gesture);
  const frames = Array.from({length: 9 * 24}, (_, i) => at(i / 24));
  assert.ok(frames.some(frame => frame.blink > 0.9), "blinks");
  assert.ok(Math.max(...frames.map(frame => frame.breathe)) > 0.9 && Math.min(...frames.map(frame => frame.breathe)) < 0.1);
  assert.ok(frames.some(frame => frame.nod > 0.5), "nods on a stressed word");
  const question = scene.words!.find(word => word.text === "Why")!.t;
  assert.ok(at(question + 0.3).brow >= 0.8);
  assert.ok(frames.some(frame => frame.arms.left.x !== frames[0].arms.left.x) && frames.some(frame => frame.arms.right.y !== frames[0].arms.right.y),
    "both arms move");
});

test("Rhubarb mouth cues drive the lips, and loudness shuts the mouth in pauses", () => {
  const cues = Episode.parse({scenes: [{id: "rhubarb", duration: 2, words: spoken("map see"),
    host: {mouth: [[0, "X"], [0.2, "A"], [0.3, "D"], [0.6, "B"], [0.9, "X"]]}}]}).scenes[0];
  const lips = hostPerformance(cues).at;
  assert.equal(lips(0.1).mouth, 0);
  assert.ok(lips(0.45).mouth > lips(0.7).mouth && lips(0.7).mouth > 0);
  assert.equal(lips(1.4).mouth, 0);
  const loud = Episode.parse({scenes: [{id: "loud", duration: 2, words: [[0.2, 0.5, "map"], [1.4, 1.7, "see"]],
    host: {level: {rate: 24, values: Array.from({length: 48}, () => 0.9)}}}]}).scenes[0];
  const level = hostPerformance(loud).at;
  assert.ok(level(0.35).mouth > 0.3);
  assert.equal(level(0.95).mouth, 0, "the pause between words stays shut even with room noise");
});

test("the host glances toward the next picture only when the shot hands over", () => {
  const base = {id: "glance", duration: 3, words: spoken("look at this")};
  const handing = hostPerformance(Episode.parse({scenes: [{...base, host: {hand_over: true}}]}).scenes[0]).at;
  const staying = hostPerformance(Episode.parse({scenes: [{...base, host: {}}]}).scenes[0]).at;
  assert.equal(handing(1).glance, 0);
  assert.ok(handing(2.95).glance > 0.9);
  assert.equal(staying(2.95).glance, 0);
});

test("wave 3 framings and rooms: the wall screen takes a picture and the room is opt-in", () => {
  const photo = {src: `images/commons/${"a".repeat(64)}.jpg`, title: "File:Iron Pillar.jpg", author: "Henry Hardy Cole",
    licence: "Public domain", licence_url: "", file_url: "https://commons.wikimedia.org/wiki/File:Iron.jpg"};
  const episode = Episode.parse({host_room: "studio-night", scenes: [
    {id: "wide", duration: 2, host: {framing: "wide"}},
    {id: "screen", duration: 2, host: {framing: "screen", screen: {photo}}}]});
  assert.equal(episode.host_room, "studio-night");
  assert.equal(episode.scenes[1].host?.screen?.photo?.src, photo.src);
  assert.equal(Episode.parse({scenes: [{id: "a", duration: 2, host: {}}]}).host_room, undefined);
  assert.throws(() => Episode.parse({host_room: "neon", scenes: [{id: "a", duration: 2, host: {}}]}));
  for (const framing of ["wide", "medium", "close", "angle", "screen"]) {
    assert.equal(Episode.parse({scenes: [{id: "a", duration: 2, host: {framing}}]}).scenes[0].host?.framing, framing);
  }
});
