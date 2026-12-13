import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";
import type {ReactNode} from "react";
import {typedQuery} from "../src/documentary/Evidence";
import {documentaryPicture} from "../src/engine/Episode";
import {check} from "../src/spec/check";
import {wikiExcerpt} from "../src/spec/evidence";
import {Episode} from "../src/spec/schema";
import {sheetMoments} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const input = JSON.parse(readFileSync(new URL("fixtures/evidence-cards.json", import.meta.url), "utf8"));

test("evidence cards validate in topic beats and require sources for sourced episode fields", () => {
  assert.deepEqual(check(input).problems, []);
  const beat = {id: "find", say: "Search for the iron pillar."};
  assert.ok(Beat.safeParse({...beat, show: {type: "search", query: "iron pillar", at_word: "iron"}}).success);
  assert.match(Beat.safeParse({...beat, show: {type: "search", query: "A".repeat(49)}}).error!.message, /48 characters/);
  assert.match(Beat.safeParse({...beat, show: {type: "search", query: "iron pillar", at_word: "Delhi"}}).error!.message,
    /is not a word of say/);
  const news = input.scenes.find((scene: {headline?: unknown}) => scene.headline);
  const {url, start, ...headline} = news.headline;
  assert.ok(Beat.safeParse({...beat, show: {type: "headline", ...headline, url}}).success);
  assert.ok(Beat.safeParse({...beat, show: {type: "headline", ...headline, url, retrospective: true}}).success);
  assert.match(Beat.safeParse({...beat, show: {type: "headline", ...headline, url, highlight: "not in headline"}}).error!.message,
    /exact substring/);
  for (const kind of ["wiki", "headline", "post"] as const) {
    const scene = input.scenes.find((entry: Record<string, unknown>) => entry[kind]);
    for (const source of [undefined, "file:///tmp/source.txt"]) {
      assert.match(check({scenes: [{...scene, [kind]: {...scene[kind], url: source}}]}).problems.join(), /url/);
    }
  }
  assert.match(check({scenes: [{...news, duration: start + 0.1}]}).problems.join(), /headline card needs/);
  const wiki = input.scenes[0];
  assert.match(check({scenes: [{...news, wiki: wiki.wiki}]}).problems.join(), /cannot share a scene/);
});

test("evidence pictures have a readable settled still and animate their cue", () => {
  const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
    renderToStaticMarkup: (node: ReactNode) => string;
  };
  const episode = Episode.parse(input);
  const theme = resolveTheme(episode.theme);
  const moments = sheetMoments(episode);
  assert.deepEqual(moments.map(moment => moment.kind), ["wiki", "search", "headline", "headline", "post"]);
  const frame = (i: number, t: number) =>
    renderToStaticMarkup(documentaryPicture(episode, episode.scenes[i], theme, t, episode.fps, 1920, 1080)!);
  assert.match(frame(0, 0), /background-size:0% 85%/);
  assert.match(frame(0, moments[0].at), /background-size:100% 85%/);
  assert.match(frame(0, moments[0].at), /Wikipedia · CC BY-SA 4.0 · Iron pillar of Delhi/);
  assert.doesNotMatch(frame(1, 0), /Delhi iron pillar rust/);
  assert.match(frame(1, moments[1].at), /Delhi iron pillar rust/);
  assert.match(frame(2, moments[2].at), /Example Daily/);
  assert.doesNotMatch(frame(2, moments[2].at), /RETROSPECTIVE/);
  const news = episode.scenes[2];
  const retrospective = {...news, headline: {...news.headline!, retrospective: true}};
  assert.match(renderToStaticMarkup(documentaryPicture(episode, retrospective, theme, 2, episode.fps, 1920, 1080)!),
    /RETROSPECTIVE/);
  assert.match(frame(4, moments[4].at), /@example/);
  assert.equal(typedQuery({query: "e\u0301x", start: 1}, 0.5), "e\u0301");
  assert.equal(typedQuery({query: "e\u0301x", start: 1}, 1), "e\u0301x");
  assert.equal(typedQuery({query: "first word cue", start: 0}, 0), "first word cue");
});

test("an encyclopedia excerpt keeps an exact phrase near the end of a long intro", () => {
  const highlight = "weighs more than six tonnes";
  const intro = `${"The iron pillar stands in Delhi. ".repeat(50)}The pillar ${highlight}.`;
  const excerpt = wikiExcerpt(intro, highlight, 220);
  assert.ok(excerpt.startsWith("… "));
  assert.ok(excerpt.endsWith(`${highlight}.`));
  assert.ok(intro.includes(excerpt.slice(2)));
  assert.ok(excerpt.length <= 222);
});
