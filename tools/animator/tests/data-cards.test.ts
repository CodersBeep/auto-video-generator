import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {test} from "node:test";
import type {ReactNode} from "react";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {Episode} from "../src/spec/schema";
import {sheetMoments, SETTLE} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const chart = {type: "chart", kind: "bar", heading: "Example chart", source: "Example source",
  unit: "Million people", series: [{label: "Early", value: 100}, {label: "Late", value: -20, highlight: true}]};
const facts = {type: "facts", heading: "Example facts", items: ["First fact", {text: "Second fact", at_word: "second"},
  {text: "Third fact", icon: "lotus", at: 4}]};
const input = (show: unknown) => ({id: "beat", say: "First comes early, then the second fact, followed by the last.", show});
const stamped = {type: "stamp", date: "2020"};

test("chart topics accept all three kinds and validate each field at its path", () => {
  for (const kind of ["bar", "line", "rank"]) assert.ok(Beat.safeParse(input({...chart, kind})).success);
  assert.ok(Beat.safeParse(input({...chart, series: Array(8).fill(chart.series[0])})).success);
  for (const [patch, path] of [
    [{source: undefined}, "show.source"],
    [{source: "a ".repeat(11)}, "show.source"],
    [{heading: "a".repeat(49)}, "show.heading"],
    [{unit: "a".repeat(17)}, "show.unit"],
    [{kind: "pie"}, "show.kind"],
    [{series: chart.series.slice(0, 1)}, "show.series"],
    [{series: Array(9).fill(chart.series[0])}, "show.series"],
    [{series: [...chart.series, {label: "One two three four", value: 5}]}, "show.series.2.label"],
    [{series: [...chart.series, {label: "Third", value: Infinity}]}, "show.series.2.value"],
    [{series: [...chart.series, {label: "Third", value: 0, highlight: 1}]}, "show.series.2.highlight"],
    [{series: [...chart.series, {label: "Third", value: 0, at_word: "missing"}]}, "show.series.2.at_word"],
    [{series: [...chart.series, {label: "Third", value: 0, unexpected: true}]}, "show.series.2"],
  ] as const) {
    const result = Beat.safeParse(input({...chart, ...patch}));
    assert.ok(!result.success && result.error.issues.some(issue => issue.path.join(".") === path), path);
  }
});

test("facts validate copy, timing and item shapes, and neither card accepts overlays", () => {
  assert.ok(Beat.safeParse(input(facts)).success);
  assert.ok(Beat.safeParse(input({...facts, items: Array(5).fill("Fact")})).success);
  for (const items of [
    ["One", "Two"], Array(6).fill("Fact"), ["a".repeat(61), "Two", "Three"],
    ["One", {text: "a ".repeat(11)}, "Three"], ["One", {text: "Two", icon: "o".repeat(33)}, "Three"],
    ["One", {text: "Two", at: 3, at_word: "second"}, "Three"], ["One", {text: "Two", at_word: "missing"}, "Three"],
    ["One", {text: "Two", unexpected: true}, "Three"],
  ]) {
    const result = Beat.safeParse(input({...facts, items}));
    assert.ok(!result.success && result.error.issues.some(issue => issue.path.slice(0, 2).join(".") === "show.items"));
  }
  for (const show of [chart, facts]) {
    const result = Beat.safeParse({...input(show), over: [stamped]});
    assert.ok(!result.success && result.error.issues.some(issue => issue.path.join(".") === "over"));
  }
});

const stagedChart = {kind: "bar", heading: chart.heading, source: chart.source, unit: chart.unit,
  series: [{...chart.series[0], start: 1}, {...chart.series[1], start: 4}]};
const stagedFacts = {heading: facts.heading, items: [{text: "First fact", start: 1},
  {text: "Second fact", start: 2}, {text: "Third fact", start: 4}]};
const staged = {id: "data", duration: 8, setting: {id: "plain"}};

test("episode drawing checks rank order, starts, reading time and fact icon references", () => {
  assert.deepEqual(check({scenes: [{...staged, chart: stagedChart}, {...staged, id: "facts", facts: stagedFacts}]}).problems, []);
  const broken = check({scenes: [
    {...staged, duration: 4, chart: {...stagedChart, kind: "rank", series: [
      {...stagedChart.series[1], start: 3}, {...stagedChart.series[0], start: 3.2}]}},
    {...staged, id: "facts", facts: {...stagedFacts, items: [
      {...stagedFacts.items[0], icon: "misspelt"}, ...stagedFacts.items.slice(1)]}},
  ]}).problems.join("\n");
  for (const error of ["within 2.5s", "0.65s between starts", "descending value order", "needs 5.0s", "facts icon misspelt"]) {
    assert.ok(broken.includes(error), broken);
  }
});

test("documentary pictures reveal chart marks and facts in order and settle for their sheet tiles", () => {
  const theme = resolveTheme("myth-dark");
  const kinds = ["bar", "line", "rank"];
  const episode = Episode.parse({scenes: [
    ...kinds.map(kind => ({...staged, id: kind, chart: {...stagedChart, kind}})),
    {...staged, id: "facts", facts: stagedFacts},
  ]});
  const markup = (i: number, t: number) => renderToStaticMarkup(
    documentaryPicture(episode, episode.scenes[i], theme, t, 24, 1920, 1080));
  for (const [i, kind] of kinds.entries()) {
    assert.doesNotMatch(markup(i, 0.5), />Early</);
    assert.match(markup(i, 1.3), />Early</);
    assert.doesNotMatch(markup(i, 1.3), /tabular-nums[^>]*>(<span[^>]*>)?100</);
    assert.doesNotMatch(markup(i, 1.7), />Late</);
    const done = markup(i, 4.7);
    assert.match(done, /Source: Example source/);
    assert.match(done, /tabular-nums[^>]*>(<span[^>]*>)?100</);
    assert.match(done, /tabular-nums[^>]*>(<span[^>]*>)?-20</);
    assert.match(done, new RegExp(kind === "line" ? "<circle" : "<rect"));
    // The highlighted mark is lit with the theme gradient (action to highlight); the rest stay dim.
    if (kind === "line") assert.ok(done.includes(`stroke="${theme.palette.highlight}"`));
    else assert.match(done, /fill="url\(#chart-[^"]*-lit\)"/);
    assert.ok(done.includes(`stop-color="${theme.palette.highlight}"`));
  }
  assert.match(markup(3, 1.7), />1<.*>First fact</);
  assert.doesNotMatch(markup(3, 1.7), />Second fact</);
  assert.match(markup(3, 4.7), />3<.*>Third fact</);
  assert.deepEqual(sheetMoments(episode).map(moment => [moment.kind, moment.at]),
    [["chart", 4 + SETTLE], ["chart", 4 + SETTLE], ["chart", 4 + SETTLE], ["facts", 4 + SETTLE]]);
});

test("documentary cards draw ledger attribution above the subtitle band", () => {
  const theme = resolveTheme("myth-dark");
  const source_tag = "UNESCO";
  const episode = Episode.parse({scenes: [
    {...staged, id: "chart-credit", chart: {...stagedChart, source_tag}},
    {...staged, id: "facts-credit", facts: {...stagedFacts, source_tag}},
    {...staged, id: "number-credit", number: {value: 1600, label: "Years later", layout: "full", start: 0, source_tag}},
    {...staged, id: "timeline-credit", chronology: {events: [{year: "400", label: "Made", start: 0.5},
      {year: "1993", label: "Listed", start: 2}], source_tag}},
    {...staged, id: "title-credit", kinetic_title: {text: "1,600", style: "count", source_tag}},
  ]});
  for (const scene of episode.scenes) {
    const markup = renderToStaticMarkup(documentaryPicture(episode, scene, theme, 3, 24, 1920, 1080));
    assert.match(markup, /Source: UNESCO/);
    assert.doesNotMatch(markup, /Source: Example source/);
    assert.match(markup, /right:[\d.]+%;bottom:[\d.]+%/);
  }
});
