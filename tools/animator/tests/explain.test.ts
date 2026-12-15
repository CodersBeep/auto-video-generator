/** Animated explanations (docs/plan-purulia-version-3.md part 5). */
import assert from "node:assert/strict";
import {test} from "node:test";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {Explain} from "../src/spec/schema";
import {checkTopic} from "../src/spec/topic";
import {EXPLAIN_GAP, EXPLAIN_STEP, EXPLAIN_SUBJECTS, explainStepProblem} from "../src/documentary/explain-subjects";
import {ExplainGraphic} from "../src/documentary/Explain";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

const spec = (id: string) => Explain.parse({subject: id,
  steps: EXPLAIN_SUBJECTS[id as keyof typeof EXPLAIN_SUBJECTS].steps.map((step, i) => ({step: step.id, start: 0.4 + i * 1.5}))});

test("every subject draws at every moment without faces and labels its steps", () => {
  for (const subject of Object.values(EXPLAIN_SUBJECTS)) {
    const explain = spec(subject.id);
    const end = explain.steps.at(-1)!.start + EXPLAIN_STEP + 1;
    for (const t of [0, 0.5, 1.5, 3, end]) {
      const svg = renderToStaticMarkup(createElement(ExplainGraphic, {explain, t, width: 1920, height: 1080}));
      assert.match(svg, /<svg/, `${subject.id} at ${t}`);
      assert.doesNotMatch(svg, /NaN/, `${subject.id} at ${t}`);
    }
    const last = renderToStaticMarkup(createElement(ExplainGraphic, {explain, t: end, width: 1920, height: 1080}));
    for (const step of subject.steps) assert.ok(last.includes(step.label), `${subject.id}: ${step.label}`);
  }
});

test("the drawing's own honesty marks show: the drift is an illustration, the counter reaches the count", () => {
  const drop = renderToStaticMarkup(createElement(ExplainGraphic, {explain: spec("air-drop"), t: 6, width: 1920, height: 1080}));
  assert.match(drop, /illustration/i);
  const label = Explain.parse({subject: "false-label", steps: [{step: "crate", start: 0.4},
    {step: "label", start: 1.4}, {step: "count", label: "77 cases", start: 2.4}]});
  const done = renderToStaticMarkup(createElement(ExplainGraphic, {explain: label, t: 8, width: 1920, height: 1080}));
  assert.match(done, />77</);
});

test("steps play once each, in order and apart", () => {
  assert.equal(explainStepProblem("letter-race", ["plane", "letter", "landed", "arrived"]), undefined);
  assert.ok(explainStepProblem("letter-race", ["letter", "plane", "landed", "arrived"]));
  assert.ok(explainStepProblem("air-drop", ["plan"]));
  assert.ok(!Explain.safeParse({subject: "air-drop", steps: [{step: "plan", start: 2}, {step: "real", start: 1}]}).success);
  assert.ok(EXPLAIN_GAP < EXPLAIN_STEP);
});

test("topics write an explanation timed on words and get readable problems", () => {
  const topic = (show: unknown, say = "The plan was low. It dropped from three hundred metres.") => checkTopic({version: 2,
    meta: {id: "t", title: "T", publish_at: "2027-01-10T18:30:00+05:30", youtube: {title: "T"}},
    chapters: [{id: "c1", title: "One", role: "chapter", beats: [{id: "b1", say, show}]}]});
  assert.deepEqual(topic({type: "explain", subject: "air-drop",
    steps: [{step: "plan", at_word: "plan"}, {step: "real", at_word: "metres"}]}).problems, []);
  assert.ok(topic({type: "explain", subject: "air-drop", steps: ["real", "plan"]}).problems.length);
  assert.ok(topic({type: "explain", subject: "air-drop",
    steps: ["plan", {step: "real", at_word: "kilometres"}]}).problems.some(p => p.includes("kilometres")));
});
