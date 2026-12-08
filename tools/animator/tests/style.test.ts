import assert from "node:assert/strict";
import {test} from "node:test";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {SceneFrame} from "../src/engine/Scene";
import {Episode, MythTradition} from "../src/spec/schema";
import {motifs, PatternDefs, patternFill, traditionMotifs} from "../src/style/patterns";
import {textureOptions} from "../src/style/texture";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

test("every tradition has reusable fabric, border and architecture tiles", () => {
  for (const tradition of MythTradition.options) {
    for (const name of Object.values(traditionMotifs[tradition])) assert.ok(motifs[name].path);
    const baseColor = "#3f6fa3";
    const swatch = {role: "queen", part: "body" as const, baseColor};
    const defs = renderToStaticMarkup(createElement(PatternDefs, {
      tradition, scope: "test", swatches: [swatch, swatch], architecture: true,
    }));
    const id = `test-${traditionMotifs[tradition].formal}-3f6fa3`;
    assert.equal(patternFill(tradition, swatch.role, "body", baseColor, "test"), `url(#${id}) ${baseColor}`);
    assert.equal(defs.split(`id="${id}"`).length, 2);
    assert.match(defs, /fill="#3f6fa3"/);
    assert.match(defs, /color="#6989a5"/);
    assert.match(defs, /id="test-architecture"/);
  }
  assert.equal(patternFill(undefined, undefined, "body", "#3f6fa3"), "#3f6fa3");
});

test("story texture defaults and independent episode overrides", () => {
  const input = {scenes: [{id: "s", duration: 3}]};
  assert.deepEqual(textureOptions(Episode.parse(input)), {grain: false, vignette: false});
  assert.deepEqual(textureOptions(Episode.parse({...input, format: "story"})), {grain: true, vignette: true});
  assert.deepEqual(textureOptions(Episode.parse({...input, format: "story", paper_grain: false})), {grain: false, vignette: true});
  assert.deepEqual(textureOptions(Episode.parse({...input, format: "story", warm_vignette: false})), {grain: true, vignette: false});
  assert.equal(Episode.safeParse({...input, paper_grain: "off"}).success, false);
});

test("scene paints the hall from scoped definitions and the disguise in plain cloth", () => {
  const episode = Episode.parse({
    tradition: "Norse", cast: {actor: {rig: "woman", role: "queen", colour: "blue"}},
    scenes: [{id: "s", duration: 3, setting: {id: "norse-hall"}, actors: [{id: "actor", at: "center", costume: ["dress"]}]}],
  });
  const scene = episode.scenes[0];
  const html = renderToStaticMarkup(createElement(SceneFrame, {episode, scene, frame: 0, fps: 24}));
  // Figures wear plain cloth (2026-12-08); places keep their scoped architecture pattern.
  assert.doesNotMatch(html, /fill="url\(#[^"]+-urnes-f4ead6\) #f4ead6"/);
  assert.match(html, /fill="#f4ead6"/);
  assert.match(html, /fill="url\(#[^"]+-architecture\)"/);
});

test("a silhouette actor is drawn flat through the silhouette filter and carries its label", () => {
  const episode = Episode.parse({
    cast: {a: {rig: "man"}, b: {rig: "man"}},
    scenes: [{id: "s", duration: 3, setting: {id: "plain"}, actors: [
      {id: "a", at: "left", silhouette: true, label: "Matsya"}, {id: "b", at: "right", label: "Parashurama"}]}],
  });
  const html = renderToStaticMarkup(createElement(SceneFrame, {episode, scene: episode.scenes[0], frame: 0, fps: 24}));
  assert.match(html, /<filter id="[^"]+-silhouette"/);
  assert.equal(html.match(/filter="url\(#[^"]+-silhouette\)"/g)?.length, 1);
  assert.match(html, />MATSYA</);
  assert.match(html, />PARASHURAMA</);
});
