/** Stage 5: the series opening and ending (cold-open stamp, series card, corner mark, end card). */
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {checkTopic, topicManifest} from "../src/spec/topic";
import {Episode} from "../src/spec/schema";
import {cornerLogoRuns} from "../src/engine/Episode";

const here = path.dirname(fileURLToPath(import.meta.url));
const example = JSON.parse(readFileSync(path.join(here, "../examples/documentary-series.json"), "utf-8"));

const topic = (chapters: unknown[], meta: Record<string, unknown> = {}) => ({
  version: 2,
  meta: {id: "t", title: "T", publish_at: "2027-01-10T18:30:00+05:30", youtube: {title: "T"}, ...meta},
  chapters,
});
const story = (id: string, say: string, over: unknown[] = []) => ({id, say, show: {type: "story"}, over});
const body = {id: "c1", title: "One", role: "chapter", beats: [story("b2", "A line.")]};

test("a cold open takes its own date and place stamp; no other chapter does", () => {
  const good = checkTopic(topic([{id: "open", role: "cold_open", stamp: {date: "23 August 2023", place: "Bengaluru"},
    beats: [story("b1", "On 23 August 2023, a room goes quiet.")]}, body]));
  assert.deepEqual(good.problems, []);
  const elsewhere = checkTopic(topic([{...body, stamp: {date: "1947"}}]));
  assert.ok(elsewhere.problems.some(p => p.includes("only the cold open takes a stamp")), elsewhere.problems.join("\n"));
  const twice = checkTopic(topic([{id: "open", role: "cold_open", stamp: {date: "23 August 2023"},
    beats: [story("b1", "In 2023.", [{type: "stamp", date: "2023"}])]}, body]));
  assert.ok(twice.problems.some(p => p.includes("give the stamp once")), twice.problems.join("\n"));
});

test("the series line can be set or switched off, and the id series is kept for its card", () => {
  assert.deepEqual(checkTopic(topic([body], {series: "Science Stories", series_line: false})).problems, []);
  assert.deepEqual(checkTopic(topic([body], {series_line: "This is Science Stories, from the start."})).problems, []);
  const taken = checkTopic(topic([{...body, beats: [story("series", "A line.")]}]));
  assert.ok(taken.problems.some(p => p.includes("kept for the series card")), taken.problems.join("\n"));
  assert.match(topicManifest().series, /series card/);
});

test("the series example passes the schema", () => {
  const parsed = Episode.safeParse(example);
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  assert.equal(parsed.data!.series!.corner_logo, true);
});

test("the corner mark shows after the series card, never on a card", () => {
  const parsed = Episode.parse(example);
  assert.deepEqual(cornerLogoRuns(parsed), [[3, 3]]);
  const longer = Episode.parse({...example, scenes: [...example.scenes.slice(0, 4),
    {...example.scenes[3], id: "again"}, ...example.scenes.slice(2, 3).map((s: {id: string}) => ({...s, id: "two"})),
    {...example.scenes[3], id: "after"}, example.scenes[4]]});
  assert.deepEqual(cornerLogoRuns(longer), [[3, 4], [6, 6]]);
  assert.deepEqual(cornerLogoRuns(Episode.parse({...example, series: {...example.series, corner_logo: false}})), []);
  const {series: _, ...plain} = example;
  assert.deepEqual(cornerLogoRuns(Episode.parse(plain)), []);
});
