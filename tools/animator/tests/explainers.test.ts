/** Stage 6: the document, compare, process and cutaway cards. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {Comparison, Cutaway, DocumentReveal, Process} from "../src/spec/schema";
import {checkTopic} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";
import {documentLayout, documentTimes, SWEEP} from "../src/documentary/Document";
import {compareDone, compareLayout} from "../src/documentary/Compare";
import {processEdges, processLayout, processOverlaps, processTimes, ARROW} from "../src/documentary/Process";
import {cutawayDone, cutawayLayout} from "../src/documentary/Cutaway";
import {CUTAWAY_SUBJECTS, topDown} from "../src/documentary/cutaway-subjects";
import {MATERIALS} from "../src/documentary/Cutaway";

const theme = resolveTheme(undefined);
const steps = (n: number) => Array.from({length: n}, (_, i) => ({id: `s${i + 1}`, text: `Step number ${i + 1}`, start: 0.4 + i}));

test("a document highlights after the paper lands and stamps after the highlight", () => {
  const doc = DocumentReveal.parse({kind: "treaty", title: "Instrument of Accession",
    lines: ["I hereby declare that I accede to the Dominion of India.", "Given under my hand."], highlight: 0,
    stamp: "Accepted"});
  const times = documentTimes(doc);
  assert.ok(times.highlight! >= times.arrived);
  assert.ok(times.stamp! >= times.highlight! + SWEEP);
  assert.ok(documentLayout(doc, theme).fits);
  assert.throws(() => DocumentReveal.parse({...doc, highlight: 5}));
  assert.throws(() => DocumentReveal.parse({kind: "book", title: "A long title", lines: ["A line long enough here."],
    stamp_at: 2}));
});

test("comparison rows come in order and five still fit", () => {
  const rows = Array.from({length: 5}, (_, i) => ({label: "Label", left: "Left fact", right: "Right fact", start: 1 + i}));
  const compare = Comparison.parse({left: {title: "2019"}, right: {title: "2023"}, rows, heading: "Then and now"});
  assert.ok(compareLayout(compare, theme).fits);
  assert.ok(compareDone(compare) > rows[4].start);
  assert.throws(() => Comparison.parse({...compare, rows: [rows[1], rows[0]]}));
});

test("process edges default to a chain, a cycle closes, and branches stack without overlapping", () => {
  const row = Process.parse({steps: steps(4)});
  assert.deepEqual(processEdges(row).map(e => `${e.from}>${e.to}`), ["s1>s2", "s2>s3", "s3>s4"]);
  const cycle = Process.parse({steps: steps(4), layout: "cycle"});
  assert.equal(processEdges(cycle).at(-1)!.to, "s1");
  const branch = Process.parse({steps: steps(4), edges: [{from: "s1", to: "s2"}, {from: "s1", to: "s3"},
    {from: "s2", to: "s4"}, {from: "s3", to: "s4"}]});
  const boxes = processLayout(branch, theme);
  assert.equal(boxes[1].x, boxes[2].x, "the two branches share a column");
  for (const layout of ["row", "column", "cycle"] as const) {
    const result = processOverlaps(Process.parse({steps: steps(6), layout}), theme);
    assert.deepEqual(result, {overlaps: [], outside: [], cramped: []}, layout);
  }
  // A step with an arrow into it pops after the arrow has drawn.
  assert.equal(processTimes(row).pop[1], row.steps[1].start + ARROW);
  assert.throws(() => Process.parse({steps: steps(3), edges: [{from: "s3", to: "s1"}]}), /cycle/);
});

test("every cutaway subject draws with known materials and its labels stay on the card", () => {
  for (const subject of Object.values(CUTAWAY_SUBJECTS)) {
    const shapes = [...subject.under, ...subject.shell, ...subject.over, ...subject.parts.flatMap(p => p.shapes)];
    for (const shape of shapes) assert.ok(MATERIALS[shape.m], `${subject.id}: no colour for ${shape.m}`);
    const parts = subject.parts.slice(0, 6).map((part, i) => ({part: part.id, start: 1.2 + i}));
    const cutaway = Cutaway.parse({subject: subject.id, parts, heading: "A heading here"});
    const {labels, area} = cutawayLayout(cutaway, theme);
    for (const label of labels) assert.ok(label.y >= area.top && label.y <= area.bottom, `${subject.id} ${label.part}`);
    for (const which of ["left", "right"]) {
      const ys = labels.filter(l => l.side === which).map(l => l.y).sort((a, b) => a - b);
      ys.slice(1).forEach((y, i) => assert.ok(y - ys[i] >= 91.9, `${subject.id}: labels too close`));
    }
    assert.ok(cutawayDone(cutaway) > parts.at(-1)!.start);
  }
});

test("a top-down cut must name parts top to bottom", () => {
  const order = topDown(CUTAWAY_SUBJECTS.earth);
  assert.deepEqual(order, ["crust", "mantle", "outer-core", "inner-core"]);
  const parts = (names: string[]) => names.map((part, i) => ({part, start: 1 + i}));
  assert.ok(Cutaway.safeParse({subject: "earth", reveal: "top-down", parts: parts(order)}).success);
  assert.ok(!Cutaway.safeParse({subject: "earth", reveal: "top-down", parts: parts(["mantle", "crust"])}).success);
  assert.ok(!Cutaway.safeParse({subject: "earth", parts: parts(["wings"])}).success);
});

test("topics write the four cards and get readable problems", () => {
  const topic = (show: unknown, say = "One two three four five six.") => checkTopic({version: 2,
    meta: {id: "t", title: "T", publish_at: "2027-01-10T18:30:00+05:30", youtube: {title: "T"}},
    chapters: [{id: "c1", title: "One", role: "chapter", beats: [{id: "b1", say, show}]}]});
  assert.deepEqual(topic({type: "cutaway", subject: "rocket", parts: ["payload", {part: "engines", at_word: "six"}]})
    .problems, []);
  assert.ok(topic({type: "cutaway", subject: "rocket", parts: ["wings"]}).problems.some(p => p.includes("no part wings")));
  assert.ok(topic({type: "compare", left: {title: "Then"}, right: {title: "Now"}}).problems
    .some(p => p.includes("needs rows")));
  assert.ok(topic({type: "process", steps: ["First step", "Second step"], edges: [{from: 2, to: 1}]}).problems
    .some(p => p.includes("layout cycle")));
  assert.ok(topic({type: "document", kind: "order", title: "An order title", lines: ["A line of the order."],
    at_word: "two"}).problems.some(p => p.includes("give highlight")));
});
