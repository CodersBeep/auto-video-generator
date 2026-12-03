import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import React from "react";
import {createRequire} from "node:module";
import {Thumbnail, thumbnailMoment} from "../src/engine/Thumbnail";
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
