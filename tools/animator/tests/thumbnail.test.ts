import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import React from "react";
import {createRequire} from "node:module";
import {Thumbnail, thumbnailMoment} from "../src/engine/Thumbnail";
import {ThumbnailView} from "../src/Root";
import {Episode} from "../src/spec/schema";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: React.ReactNode) => string;
};

const episode = Episode.parse(JSON.parse(readFileSync(
  new URL("../../stickman/fixtures/thor-hammer.episode.json", import.meta.url), "utf8")));

test("the thumbnail uses a marked climax and falls back to the staged action", () => {
  const inferred = thumbnailMoment(episode);
  assert.ok(inferred?.cue || inferred?.scene.key);
  const alternate = episode.scenes.find(scene => !scene.graphic && scene.actors.length && scene !== inferred.scene)!;
  assert.ok(alternate);
  assert.equal(thumbnailMoment({...episode, packaging: {climax: alternate.id}})?.scene.id, alternate.id);
  const markup = renderToStaticMarkup(React.createElement(Thumbnail, {episode, words: "HE WORE A VEIL?!"}));
  assert.match(markup, /viewBox="0 0 1280 720"/);
  assert.match(markup, /data-thumbnail-actor=/);
  assert.match(markup, /HE WORE A VEIL/);
});

function json(path: string) {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
}

function assertPortrait(markup: string, words: string) {
  const setting = markup.indexOf('data-thumbnail-layer="setting"');
  const foreground = /<svg[^>]*style="position:absolute;inset:0;z-index:1"[^>]*>/.exec(markup);
  const shade = markup.indexOf('data-thumbnail-layer="shade"');
  const burst = markup.indexOf('data-thumbnail-layer="burst"');
  const actor = markup.indexOf("data-thumbnail-actor=");
  const copy = [...markup.matchAll(/<text[^>]*font-size="117"[^>]*stroke-width="14"[^>]*>([^<]*)<\/text>/g)];
  assert.ok(foreground);
  assert.ok(setting >= 0 && setting < foreground.index);
  assert.match(markup.slice(0, foreground.index), /z-index:0;filter:saturate/);
  assert.ok(foreground.index < shade && shade < burst && burst < actor && actor < copy[0]?.index);
  assert.equal(copy.map(line => line[1]).join(" "), words);
  const actorTags = markup.slice(actor, copy[0].index).match(/data-thumbnail-actor="[^"]+"[^>]*>/g) ?? [];
  assert.ok(actorTags.length >= 1 && actorTags.length <= 2);
  for (const tag of actorTags) assert.match(tag, /drop-shadow.*translate\([\d.]+ [\d.]+\) scale\([\d.]+\)/);
  // The title ends the artwork. There is no later full-frame overlay.
  assert.match(markup.slice(copy.at(-1)!.index), /<\/text><\/svg><\/div>$/);
}

test("the saved race stages three distinct portraits with the supplied YouTube words", () => {
  const fixture = json("./fixtures/ganesha-race-thumbnail.json");
  const saved = process.env.THUMBNAIL_REPLAY === "1";
  const staged = saved ? json("../../../ref/ganesha-race.episode.json") : fixture.episode;
  const metadata = saved ? json("../../../ref/ganesha-race.youtube.json") : fixture;
  const race = Episode.parse(staged);
  const pictures = metadata.thumbnail_words.map((words: string, i: number) => {
    const markup = renderToStaticMarkup(React.createElement(ThumbnailView, {episode: race, words, variant: i + 1}));
    assertPortrait(markup, words);
    assert.match(markup, /data-thumbnail-actor="ganesha"/);
    assert.match(markup, /data-detail="trunk"/);
    return markup;
  });
  assert.match(pictures[0], /data-thumbnail-scene="s19"/);
  assert.match(pictures[0], /data-thumbnail-actor="shiva"/);
  assert.match(pictures[1], /data-thumbnail-scene="s16"/);
  assert.equal(pictures[2].match(/data-thumbnail-actor=/g)?.length, 1);
  assert.equal(new Set(pictures).size, 3);
});

test("Greek and Norse stories use their staged cast in the same foreground layers", () => {
  const greek = Episode.parse(json("../examples/pandora-jar.json"));
  for (const [story, actor, words] of [
    [greek, "pandora", "SHE OPENED IT"],
    [episode, "thor", "HE WORE A VEIL"],
  ] as const) {
    const markup = renderToStaticMarkup(React.createElement(ThumbnailView, {episode: story, words, variant: 1}));
    assertPortrait(markup, words);
    assert.ok(markup.includes(`data-thumbnail-actor="${actor}"`));
  }
});
