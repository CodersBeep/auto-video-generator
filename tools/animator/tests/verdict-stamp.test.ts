import assert from "node:assert/strict";
import {test} from "node:test";
import {createElement, type ReactElement} from "react";
import {createRequire} from "node:module";
import {countsUp, formatFigure} from "../src/documentary/NumberReveal";
import {LAND, VerdictGraphic, verdictMotion, verdictTilt} from "../src/documentary/VerdictStamp";
import {NumberReveal, Verdict} from "../src/spec/schema";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const require = createRequire(import.meta.url);

// docs/plan-purulia-version-4.md part 1: verdict stamps
test("a verdict is 1 to 3 words in red or green, at least 1.5 s on screen", () => {
  const denied = Verdict.parse({text: "Denied", start: 1});
  assert.equal(denied.colour, "red");
  assert.equal(denied.place, "top-right");
  assert.equal(denied.duration, 2.5);
  assert.ok(Verdict.safeParse({text: "Refused 2024", colour: "green", start: 0}).success);
  assert.ok(!Verdict.safeParse({text: "Far far too late now", start: 0}).success);
  assert.ok(!Verdict.safeParse({text: "Denied", start: 0, duration: 1}).success);
  assert.ok(!Verdict.safeParse({text: "Denied", colour: "blue", start: 0}).success);
});

test("it tilts 6 to 10 degrees, lands with a scale-down and a small shake", () => {
  for (const text of ["Denied", "Pardoned", "Too late", "Technical equipment"]) {
    const tilt = Math.abs(verdictTilt(text));
    assert.ok(tilt >= 6 && tilt <= 10, `${text}: ${tilt}`);
    assert.equal(Math.sign(verdictTilt(text, 1)), -Math.sign(verdictTilt(text, 0)));
  }
  assert.ok(verdictMotion(0).scale > 1.5);
  assert.equal(verdictMotion(LAND).scale, 1);
  assert.notEqual(verdictMotion(LAND + 0.05).shake, 0);
  assert.equal(verdictMotion(1).shake, 0);
  const {renderToStaticMarkup} = require("react-dom/server") as {renderToStaticMarkup: (node: ReactElement) => string};
  const html = renderToStaticMarkup(createElement(VerdictGraphic,
    {verdict: Verdict.parse({text: "Pardoned", colour: "green", start: 0}), t: 1, width: 1920, height: 1080}));
  assert.ok(html.includes("PARDONED") && html.includes('data-verdict="green"'));
});

const page = {type: "page", source: "Politiken", text: "Retten: Niels Holck skal ikke udleveres", highlight: "Niels Holck",
  image: "captures/holck.png"};

test("a topic stamps a verdict over a page, photo, clip, map, split or host, never a date with it", () => {
  const verdict = {type: "stamp", style: "verdict", text: "Denied", colour: "red", at_word: "deny"};
  const ok = Beat.safeParse({id: "warned", say: "The police deny it.", show: page, over: [verdict]});
  assert.ok(ok.success, ok.error?.message);
  const both = Beat.safeParse({id: "warned", say: "The police deny it.", show: page,
    over: [verdict, {...verdict, text: "Refused"}, {type: "stamp", style: "verdict", text: "Again", at_word: "it"}]});
  assert.match(both.error!.message, /at most 2 verdict stamps/);
  const dated = Beat.safeParse({id: "warned", say: "The police deny it.", show: page, over: [{...verdict, date: "1995"}]});
  assert.match(dated.error!.message, /not a date/);
  const story = Beat.safeParse({id: "warned", say: "The police deny it.", show: {type: "story", place: "office"},
    over: [verdict]});
  assert.ok(!story.success);
  const dateless = Beat.safeParse({id: "warned", say: "The police deny it.", show: page, over: [{type: "stamp", at: 0}]});
  assert.match(dateless.error!.message, /takes a date/);
});

// docs/plan-purulia-version-4.md part 5.3
test("dates and figures of 12 or less appear whole; bigger figures count up", () => {
  const theme = resolveTheme(undefined);
  const hours = NumberReveal.parse({start: 0, value: 4, unit: "hours", label: "on an Indian runway"});
  assert.equal(countsUp(hours), false);
  assert.equal(formatFigure(hours, theme, 0), "4");
  const year = NumberReveal.parse({start: 0, value: 1995, label: "the year the guns fell"});
  assert.equal(countsUp(year), false);
  assert.equal(formatFigure(year, theme, 0.2), "1,995");
  const rifles = NumberReveal.parse({start: 0, value: 2500, unit: "rifles", label: "assault rifles ordered"});
  assert.equal(countsUp(rifles), true);
  assert.equal(formatFigure(rifles, theme, 0), "0");
});
