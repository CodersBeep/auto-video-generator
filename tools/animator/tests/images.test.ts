/** Image-model backdrops (setting.image) and full-frame set pieces (setpiece). No network: pictures are generated here. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync, mkdirSync, mkdtempSync, writeFileSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {PNG} from "pngjs";
import {Episode} from "../src/spec/schema";
import {check} from "../src/spec/check";
import {stageImages} from "../src/spec/images";
import {IMAGE_ROOT} from "../src/spec/images-root";
import {SceneFrame, sceneGround} from "../src/engine/Scene";
import {episodeShots} from "../src/engine/camera";
import {evaluate} from "../src/engine/timeline";
import {PAN_SCALE, PAN_SHARE, PUSH_TO, setpieceMotion} from "../src/engine/setpiece";
import {STAGE} from "../src/engine/layout";

/** A 1920x1080 gradient with a darker ground band starting at `ground` of the height. */
function png(ground: number): Buffer {
  const image = new PNG({width: 1920, height: 1080});
  for (let y = 0; y < 1080; y++) for (let x = 0; x < 1920; x++) {
    const i = (y * 1920 + x) * 4;
    const band = y >= ground * 1080;
    image.data.set(band ? [90, 70, 50, 255] : [40 + (y / 1080) * 150, 90 + (x / 1920) * 80, 170, 255], i);
  }
  return PNG.sync.write(image);
}

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

const scene = (extra: object) => ({id: "s", duration: 4, actors: [{id: "ann", at: "center"}], ...extra});
const cast = {ann: {rig: "woman"}};

test("schema accepts setting.image and setpiece with defaults", () => {
  const ep = Episode.parse({cast, scenes: [
    scene({setting: {id: "forest", image: {src: "images/a.png"}}}),
    scene({id: "p", setpiece: {src: "images/b.png"}}),
    scene({id: "q", setpiece: {src: "images/c.png", move: "pan-left", focus: {x: 0.3, y: 0.6}}}),
  ]});
  assert.equal(ep.scenes[0].setting.image?.ground, 0.78);
  assert.deepEqual(ep.scenes[1].setpiece, {src: "images/b.png", move: "push-in", focus: {x: 0.5, y: 0.45}});
  assert.equal(ep.scenes[2].setpiece?.move, "pan-left");
  assert.equal(ep.scenes[0].setpiece, undefined);
  assert.throws(() => Episode.parse({cast, scenes: [scene({setpiece: {src: "x.png", move: "spin"}})]}));
  assert.throws(() => Episode.parse({cast, scenes: [scene({setting: {image: {src: "x.png", ground: 1.4}}})]}));
  assert.deepEqual(check({cast, scenes: [scene({setting: {id: "forest", image: {src: "images/a.png", ground: 0.7}}})]}).problems, []);
});

test("a missing image drops to the library setting with a warning; present files are staged", () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "episode-"));
  mkdirSync(path.join(folder, "images"));
  writeFileSync(path.join(folder, "images", "here.png"), png(0.78));
  const ep = Episode.parse({cast, scenes: [
    scene({id: "ok", setting: {id: "forest", image: {src: "images/here.png"}}}),
    scene({id: "gone", setting: {id: "forest", image: {src: "images/gone.png", ground: 0.6}}}),
    scene({id: "gone-piece", setpiece: {src: "images/nope.png"}}),
    scene({id: "escape", setting: {id: "forest", image: {src: "../outside.png"}}}),
  ]});
  const warnings: string[] = [];
  const staged = stageImages(ep, folder, message => warnings.push(message));
  assert.equal(staged.episode.scenes[0].setting.image?.src, "images/here.png");
  assert.ok(existsSync(path.join(staged.publicDir, IMAGE_ROOT, "images", "here.png")));
  assert.equal(staged.episode.scenes[1].setting.image, undefined);
  assert.equal(staged.episode.scenes[1].setting.id, "forest");
  assert.equal(staged.episode.scenes[2].setpiece, undefined);
  assert.equal(staged.episode.scenes[3].setting.image, undefined);
  assert.equal(warnings.length, 3);
  // The fallback scene stands on the library ground, not the declared one.
  assert.notEqual(sceneGround(staged.episode.scenes[1]), 0.6 * STAGE.height);
  assert.equal(sceneGround(staged.episode.scenes[0]), 0.78 * STAGE.height);
});

test("actors stand on the ground line the image declares", () => {
  const ep = Episode.parse({cast, scenes: [scene({setting: {id: "forest", image: {src: "images/a.png", ground: 0.8}}})]});
  const s = ep.scenes[0];
  assert.equal(sceneGround(s), 576);
  const state = evaluate(s, sceneGround(s), 0, {cast: ep.cast});
  assert.ok(Math.abs(state.actors[0].y - 576) < 1, `feet at ${state.actors[0].y}`);
  const library = Episode.parse({cast, scenes: [scene({setting: {id: "forest"}})]});
  assert.notEqual(sceneGround(library.scenes[0]), 576);
});

test("the backdrop is one image layer; the set piece replaces the library place", () => {
  const ep = Episode.parse({cast, scenes: [
    scene({setting: {id: "forest", time: "dusk", image: {src: "images/a.png"}}}),
    scene({id: "p", setpiece: {src: "images/b.png", move: "push-in"}, actors: []}),
  ]});
  const contexts = episodeShots(ep, sceneGround);
  const html = (i: number, frame: number) => renderToStaticMarkup(createElement(SceneFrame,
    {episode: ep, scene: ep.scenes[i], context: contexts[i], fps: ep.fps, frame}));
  const backdrop = html(0, 10);
  assert.match(backdrop, /data-image-place="images\/a\.png"/);
  assert.match(backdrop, /episode-assets\/images\/a\.png/);
  assert.doesNotMatch(backdrop, /data-ambient/);
  assert.match(backdrop, /multiply/, "the dusk tint still applies");
  const early = html(1, 0), late = html(1, 80);
  assert.match(early, /data-setpiece="images\/b\.png"/);
  assert.notEqual(early, late);
});

test("set piece motion: eased push-in toward the focus, pans of about 6% of the width, still holds", () => {
  const focus = {x: 0.3, y: 0.6};
  const start = setpieceMotion("push-in", focus, 0, 10);
  const mid = setpieceMotion("push-in", focus, 5, 10);
  const end = setpieceMotion("push-in", focus, 10, 10);
  assert.equal(start.scale, 1);
  assert.ok(Math.abs(end.scale - PUSH_TO) < 1e-9);
  assert.ok(Math.abs(mid.scale - (1 + PUSH_TO) / 2) < 1e-9);
  assert.ok(setpieceMotion("push-in", focus, 1, 10).scale - 1 < 0.1 * (PUSH_TO - 1), "slow start (eased)");
  assert.equal(end.ox, 0.3 * STAGE.width);
  assert.equal(end.oy, 0.6 * STAGE.height);
  const left = [0, 10].map(t => setpieceMotion("pan-left", focus, t, 10).dx);
  const right = [0, 10].map(t => setpieceMotion("pan-right", focus, t, 10).dx);
  assert.ok(Math.abs(left[0] - left[1] - PAN_SHARE * STAGE.width) < 1e-9 && left[1] < left[0]);
  assert.ok(right[1] > right[0]);
  // The overscan always covers the largest shift, so no edge shows.
  assert.ok((PAN_SCALE - 1) / 2 * STAGE.width >= PAN_SHARE * STAGE.width / 2);
  assert.deepEqual(setpieceMotion("still", focus, 0, 10).scale, setpieceMotion("still", focus, 10, 10).scale);
});
