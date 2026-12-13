import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";
import {createElement as h, type ReactNode} from "react";
import {DarkChapter} from "../src/documentary/DarkChapter";
import {NumberGraphic} from "../src/documentary/NumberReveal";
import {PersonGraphic} from "../src/documentary/PersonCard";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {Episode} from "../src/spec/schema";
import {resolveTheme} from "../src/theme/themes";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

// Staged scenes for the documentary motion graphics: a ring over a photo, a red name strap, a magazine cover and a
// front page on a wooden table, a vote-share donut and the black chapter card.
const fixture = JSON.parse(readFileSync(new URL("./fixtures/motion-graphics.json", import.meta.url), "utf8"));
const episode = Episode.parse(fixture);
const theme = resolveTheme("myth-dark");
const scene = (id: string) => episode.scenes.find(s => s.id === id)!;
// Photos need a running composition, so markup checks draw each graphic without its picture.
const bare = Episode.parse({scenes: fixture.scenes.map(({photo, ...rest}: Record<string, any>) =>
  rest.headline ? {...rest, headline: {...rest.headline, photo: undefined}} : rest)});
const markup = (id: string, t: number) => renderToStaticMarkup(
  documentaryPicture(bare, bare.scenes.find(s => s.id === id)!, theme, t, 24, 1920, 1080));

test("the motion graphics scenes pass the episode check", () => {
  assert.deepEqual(check(fixture).problems, []);
});

test("the vote-share ring counts up over its photo", () => {
  const number = scene("ring").number!;
  const ring = (t: number) => renderToStaticMarkup(h(NumberGraphic, {number, theme, t, width: 1920, height: 1080}));
  const early = ring(1.4);
  const done = ring(5);
  assert.match(done, /data-number-ring/);
  assert.match(done, />41\.3</);
  assert.doesNotMatch(early, />41\.3</);
  assert.match(done, /Janata vote share, 1977/);
});

test("a person strap is a red band with the name, role and years", () => {
  const person = scene("strap").person!;
  const done = renderToStaticMarkup(h(PersonGraphic, {person, episode, theme, t: 3, fps: 24, width: 1920, height: 1080}));
  assert.match(done, /data-name-strap/);
  for (const text of ["Jayaprakash Narayan", "Opposition leader", "1902–1979"]) assert.ok(done.includes(text), text);
});

test("cover and front headlines lie on a wooden table with the highlighted words marked", () => {
  for (const id of ["cover", "front"]) {
    const done = markup(id, 4);
    assert.match(done, /data-wood-table/, id);
    assert.match(done, /data-table-cover/, id);
    assert.match(done, /data-evidence-highlight/, id);
    assert.ok(done.includes(scene(id).headline!.outlet), id);
  }
});

test("a share chart draws one slice per party and names the leader in the centre", () => {
  const done = markup("cshare", 6);
  const chart = scene("cshare").chart!;
  assert.equal(done.match(/data-share-slice/g)?.length, chart.series.length);
  for (const point of chart.series) assert.ok(done.includes(point.label), point.label);
  assert.match(done, /Source: ECI/);
  assert.ok(markup("cshare", 0.2).match(/data-share-slice/g) === null);
});

test("share charts refuse negative values", () => {
  const broken = structuredClone(fixture);
  broken.scenes.find((s: {id: string}) => s.id === "cshare").chart.series[0].value = -5;
  assert.ok(check(broken).problems.some((p: string) => p.includes("chart.share values cannot be negative")));
});

test("the dark chapter card shows its number large behind the title", () => {
  const done = renderToStaticMarkup(h(DarkChapter, {title: "The Midnight Proclamation", number: 2, t: 3, theme, width: 1920, height: 1080}));
  assert.match(done, /data-chapter-number[^>]*>02</);
  assert.match(done, /The Midnight Proclamation/);
});
