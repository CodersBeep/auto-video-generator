/** Topic files (version 2): the schema the compiler (tools/stickman/compile_topic.py) builds episodes from. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {checkTopic, topicManifest} from "../src/spec/topic";
import {overlayRoom} from "../src/spec/check";
import {Episode} from "../src/spec/schema";

const here = path.dirname(fileURLToPath(import.meta.url));
const topics = path.join(here, "../../stickman/topics");
const read = (name: string) => JSON.parse(readFileSync(path.join(topics, name), "utf-8"));

const minimal = (beats: unknown[], extra: Record<string, unknown> = {}) => ({
  version: 2,
  meta: {id: "t", title: "T", publish_at: "2027-01-10T18:30:00+05:30", youtube: {title: "T"}},
  chapters: [{id: "c1", title: "One", role: "chapter", beats}],
  ...extra,
});

test("the worked example and the myth pass, with defaults filled in", () => {
  for (const name of ["moon-south-pole.json", "dog-over-paradise.json"]) {
    const {topic, problems} = checkTopic(read(name));
    assert.deepEqual(problems, [], name);
    assert.equal(topic!.voice.engine, "google-gemini");
    assert.equal(checkTopic({...read(name), voice: {engine: "sarvam"}}).topic!.voice.engine, "google-gemini");
  }
  const {topic} = checkTopic(minimal([{id: "b1", say: "A line.", show: {type: "story"}}]));
  assert.equal(topic!.theme, "myth-dark");
  assert.deepEqual(topic!.meta.youtube.tags, []);
  assert.equal(topic!.voice.pace, 0.93);
});

test("a broken topic gets one readable line per problem, with its path", () => {
  const {topic, problems} = checkTopic(read("broken-example.json"));
  assert.equal(topic, undefined);
  assert.ok(problems.includes('chapters.0.beats.0.over.0.at_word: at_word "2020" is not a word of say'));
  assert.ok(problems.includes("chapters.1.role: the cold open comes first"));
  assert.ok(problems.includes("chapters.0.beats.0.show: ravi is not in the cast"));
});

test("beats keep to three sentences, and text goes over story and map pictures only", () => {
  const long = checkTopic(minimal([{id: "b1", say: "One. Two. Three. Four.", show: {type: "story"}}]));
  assert.ok(long.problems.some(p => p.includes("say has 4 sentences")));
  const overGraphic = checkTopic(minimal([{id: "b1", say: "Two steps.", show: {type: "process", steps: ["a", "b"]},
    over: [{type: "stamp", date: "2023"}]}]));
  assert.ok(overGraphic.problems.some(p => p.includes("not over a process")));
  const both = checkTopic(minimal([{id: "b1", say: "In 2023.", show: {type: "story"},
    over: [{type: "stamp", date: "2023", at_word: "2023", at: 1}]}]));
  assert.ok(both.problems.some(p => p.includes("give at_word or at, not both")));
});

test("beats accept optional delivery settings with bounded intensity", () => {
  const beat = {id: "b1", say: "A line.", show: {type: "story"}};
  const delivery = {tone: "empathetic", intensity: 1, pace: "slow"};
  const {topic, problems} = checkTopic(minimal([{...beat, ...delivery}]));
  assert.deepEqual(problems, []);
  const parsed = topic!.chapters[0].beats[0];
  assert.deepEqual({tone: parsed.tone, intensity: parsed.intensity, pace: parsed.pace}, delivery);
  for (const override of [{tone: "happy"}, {intensity: -0.01}, {intensity: "0.5"}, {pace: "fast"}]) {
    const invalid = checkTopic(minimal([{...beat, ...override}]));
    assert.ok(invalid.problems[0].startsWith(`chapters.0.beats.0.${Object.keys(override)[0]}:`));
  }
  const episode = Episode.parse({version: 1, cast: {}, scenes: [
    {id: "b1", narration: "A line.", duration: 2, setting: {id: "plain"}, voice: delivery},
  ]});
  assert.deepEqual(episode.scenes[0].voice, delivery);
});

test("figures are written as digits with a short unit", () => {
  const good = checkTopic(minimal([{id: "b1", say: "Just 2.1 kilometres.", show: {type: "number", value: "2.1 km", label: "up"}}]));
  assert.deepEqual(good.problems, []);
  const bad = checkTopic(minimal([{id: "b1", say: "Many.", show: {type: "number", value: "about two", label: "up"}}]));
  assert.ok(bad.problems.some(p => p.includes("write the figure as digits")));
});

test("the end is one question with nothing laid over it", () => {
  const raw = minimal([{id: "b1", say: "A line.", show: {type: "story"}}]);
  (raw.chapters as unknown[]).push({id: "end", role: "end", beats: [{id: "q", say: "Would you?", show: {type: "story"}}]});
  assert.ok(checkTopic(raw).problems.some(p => p.includes("the end card shows the line itself")));
});

test("an overlay may run on through the sentence shots of its line", () => {
  const shot = (id: string, duration: number, line: string) => ({id, narration: "A line.", duration,
    setting: {id: "plain"}, sequence: {id, purpose: "a line", cast: [], group: line}});
  const episode = Episode.parse({version: 1, cast: {}, scenes: [shot("a", 2, "b1"), shot("b", 3, "b1"), shot("c", 4, "b2")]});
  assert.equal(overlayRoom(episode, 0), 5);
  assert.equal(overlayRoom(episode, 2), 4);
});

test("the manifest describes topic files", () => {
  const manifest = topicManifest();
  assert.equal(manifest.version, 2);
  assert.ok(manifest.show.includes("map"));
});

test("a map beat names places and times each element on a word of the line", () => {
  const say = "In the far north lies Kashmir, with Srinagar and the Line of Control.";
  const map = {type: "map", view: "region:Jammu and Kashmir", zoom_from: "country:India",
    regions: ["region:Jammu and Kashmir"], pins: [{label: "Srinagar", at_word: "Srinagar"}, {label: "Pahalgam", lat: 34.02, lon: 75.32}],
    lines: [{boundary: "Line of control", between: ["India", "Pakistan"], at_word: "control"}],
    routes: [{from: "Delhi", to: {lat: 34.08, lon: 74.8}, style: "dashed"}]};
  assert.deepEqual(checkTopic(minimal([{id: "b1", say, show: map}])).problems, []);
  const {problems} = checkTopic(minimal([{id: "b1", say, show: {...map, view: "Kashmir",
    pins: [{label: "Leh", lat: 34.1}, {label: "Jammu", at_word: "Jammu"}],
    lines: [{boundary: "Line of control", through: ["Srinagar", "Jammu"]}]}}]));
  assert.ok(problems.some(p => p.startsWith("chapters.0.beats.0.show.view: use world, country:")), problems.join("\n"));
  assert.ok(problems.includes("chapters.0.beats.0.show.pins.0: give lat and lon together"), problems.join("\n"));
  assert.ok(problems.includes('chapters.0.beats.0.show.pins.1.at_word: at_word "Jammu" is not a word of say'), problems.join("\n"));
  assert.ok(problems.includes("chapters.0.beats.0.show.lines.0: give a boundary or points to run through, not both"), problems.join("\n"));
});

test("zoom_from previous and boxes are views a map can take", () => {
  const beats = [{id: "b1", say: "India.", show: {type: "map", view: "country:India"}},
    {id: "b2", say: "The north.", show: {type: "map", view: [72, 30, 80, 37], zoom_from: "previous"}}];
  assert.deepEqual(checkTopic(minimal(beats)).problems, []);
  const {problems} = checkTopic(minimal([{id: "b1", say: "x.", show: {type: "map", view: [80, 30, 72, 37]}}]));
  assert.ok(problems.length > 0);
});

test("map base accepts flat and relief and names the field for other values", () => {
  const withBase = (base?: string) => minimal([{id: "b1", say: "India.", show: {type: "map", view: "country:India",
    ...(base === undefined ? {} : {base})}}]);
  for (const base of [undefined, "flat", "relief"]) {
    assert.deepEqual(checkTopic(withBase(base)).problems, []);
  }
  assert.match(checkTopic(withBase("satellite")).problems.join("\n"), /chapters\.0\.beats\.0\.show\.base:/);
});

test("a beat can cut between existing show types on a spoken word", () => {
  const beat = {id: "b1", say: "The scene opens on a hill. Here the map takes over.",
    shows: [{type: "story", place: "mountains"}, {type: "map", view: "country:India", at_word: "Here"}]};
  const result = checkTopic(minimal([beat]));
  assert.deepEqual(result.problems, []);
  assert.equal(result.topic?.chapters[0].beats[0].shows?.[1].at_word, "Here");
  assert.ok(checkTopic(minimal([{...beat, show: {type: "story"}}])).problems.some(p => p.includes("give show or shows")));
  beat.shows[1].at_word = "missing";
  assert.ok(checkTopic(minimal([beat])).problems.some(p => p.startsWith("chapters.0.beats.0.shows.1.at_word:")));
});
