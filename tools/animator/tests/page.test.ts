import assert from "node:assert/strict";
import {test} from "node:test";
import {check} from "../src/spec/check";
import {pageRows, pageSpokenPosition, pageSweepSeconds} from "../src/spec/page";
import {Page} from "../src/spec/schema";
import {Beat} from "../src/spec/topic";

const lines = [
  "The field notebook records how the rainwater was ",
  "guided from the settlement into channels beside the path. ",
  ...Array(4).fill("A margin sketch traces the course of the old channel below the road. "),
];
const text = lines.join("").trimEnd();
const highlight = "rainwater was guided";
const show = {type: "page", source: "Field Notebook", text, highlight, at_word: "rainwater"};
const beat = {id: "excerpt", say: "The rainwater was guided away.", show};

test("page beats require a sourced excerpt, exact phrase, and a single valid background", () => {
  assert.ok(Beat.safeParse(beat).success);
  const problems = (changes: Record<string, unknown>) => Beat.safeParse({...beat, show: {...show, ...changes}}).error?.message;
  assert.match(problems({source: ""})!, /at least 1 character/);
  assert.match(problems({text: "Too short"})!, /at least 300/);
  assert.match(problems({text: text.repeat(3)})!, /at most 700/);
  assert.match(problems({highlight: "Rainwater was guided"})!, /exact substring/);
  assert.match(problems({at_word: "missing"})!, /is not a word of say/);
  assert.match(problems({photo: {file: "File:Site.jpg", search: "site"}})!, /unrecognized/i);
  assert.match(problems({over_photo: {file: "File:Site.jpg"}, over_clip: {ia: "archive"}})!, /one page background/);
  assert.match(problems({over_clip: {local: "clips/site.mp4"}})!, /author, licence and source/);
});

test("page marks keep their positions across rows and advance on the narration clock", () => {
  const page = Page.parse({source: "Field Notebook", lines, highlight, start: 1});
  const marked = pageRows(page).filter(row => row.mark);
  assert.deepEqual(marked.map(({text, mark}) => text.slice(mark!.start, mark!.end)), ["rainwater was", "guided"]);
  assert.equal(pageSweepSeconds(page), 2.4);
  const timed = Page.parse({...page, word_times: [[0, 0.4], [0.5, 0.7], [0.8, 1.2]]});
  assert.equal(pageSpokenPosition(timed, 0.2), 4.5);
  assert.equal(pageSpokenPosition(timed, 0.45), "rainwater".length);
  assert.equal(pageSpokenPosition(timed, 0.8), marked[1].mark!.phraseStart);
  assert.equal(pageSpokenPosition(timed, 1.2), highlight.length);
  assert.equal(pageSweepSeconds(timed), 1.2);
  assert.match(check({scenes: [{id: "excerpt", duration: 2, page}]}).problems.join(), /the page needs/);
});
