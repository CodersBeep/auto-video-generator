import assert from "node:assert/strict";
import {test} from "node:test";
import {cameraAt} from "../src/engine/camera";
import {overprint, sceneFrames} from "../src/engine/Episode";
import {evaluate} from "../src/engine/timeline";
import {check} from "../src/spec/check";
import {STAGE} from "../src/engine/layout";
import {Episode, Scene, TRANSITIONS, type SceneSpec} from "../src/spec/schema";

const GROUND = 620;

test("an object shot centres one prop at about half the frame height whatever stands beside it", () => {
  const scene = Scene.parse({id: "s", duration: 5, setting: {id: "cosmic-void"},
    actors: [{id: "a", at: "far-left"}], props: [{id: "pot", kind: "amrita-pot", at: "center"}],
    camera: [{t: 0, shot: "object", on: "pot"}]});
  const cam = cameraAt(scene, evaluate(scene, GROUND, 1), 1);
  const share = 142 * cam.zoom / STAGE.height;
  assert.ok(share > 0.4 && share < 0.65, `the pot fills ${share} of the frame`);
  assert.ok(Math.abs(cam.cx - STAGE.width / 2) < 4, "centred on the pot");
});

test("a detail shot fills the frame with a throat despite the neighbouring head, and the checker accepts it", () => {
  const spec = {cast: {shiva: {preset: "shiva"}, indra: {preset: "indra"}},
    scenes: [{id: "s", duration: 4, setting: {id: "svarga-flat"},
      actors: [{id: "shiva", at: "center", view: "front"}, {id: "indra", at: "center-right", view: "front"}],
      camera: [{t: 0, shot: "detail", on: "shiva.throat"}]}]};
  assert.deepEqual(check(spec).problems, []);
  const episode = Episode.parse(spec);
  const scene = episode.scenes[0];
  const closeScene = Scene.parse({...spec.scenes[0], camera: [{t: 0, shot: "close", on: "shiva"}]});
  const options = {cast: episode.cast};
  const detail = cameraAt(scene, evaluate(scene, GROUND, 1, options), 1, {options});
  const close = cameraAt(closeScene, evaluate(closeScene, GROUND, 1, options), 1, {options});
  assert.ok(detail.zoom > close.zoom * 1.3, `detail ${detail.zoom} against close ${close.zoom}`);
});

test("a detail shot can frame a prop part, and object and detail shots need a target", () => {
  const scene = Scene.parse({id: "s", duration: 4, setting: {id: "svarga-flat"},
    props: [{id: "elephant", kind: "airavata", at: "center"}],
    camera: [{t: 0, shot: "detail", on: "elephant.foot", fill: 0.6}]});
  const whole = Scene.parse({...scene, camera: [{t: 0, shot: "object", on: "elephant"}]});
  const zoom = (s: SceneSpec) => cameraAt(s, evaluate(s, GROUND, 1), 1).zoom;
  assert.ok(zoom(scene) > zoom(whole));
  const {problems} = check({scenes: [{id: "s", duration: 2, camera: [{t: 0, shot: "detail"}]}]});
  assert.ok(JSON.stringify(problems).includes("needs"), JSON.stringify(problems));
});

test("push grows the zoom slowly over the key's span", () => {
  const base = {id: "s", duration: 6, setting: {id: "plain"}, actors: [{id: "odin", at: "center"}]};
  const still = Scene.parse({...base, camera: [{t: 0, shot: "medium", on: "odin"}]});
  const pushed = Scene.parse({...base, camera: [{t: 0, shot: "medium", on: "odin", push: 0.06}]});
  const zoom = (scene: SceneSpec, t: number) => cameraAt(scene, evaluate(scene, GROUND, t), t).zoom;
  assert.ok(Math.abs(zoom(pushed, 0) - zoom(still, 0)) < 1e-9);
  assert.ok(Math.abs(zoom(pushed, 6) / zoom(still, 6) - 1.06) < 1e-6);
  assert.ok(zoom(pushed, 3) > zoom(still, 3));
});

test("double-exposure is a transition the episode accepts", () => {
  assert.ok(TRANSITIONS.includes("double-exposure"));
  const {problems} = check({scenes: [{id: "a", duration: 3}, {id: "b", duration: 3, transition_in: "double-exposure"}]});
  assert.deepEqual(problems, []);
  const episode = Episode.parse({scenes: [{id: "a", duration: 3}, {id: "b", duration: 3, transition_in: "double-exposure"}]});
  assert.equal(sceneFrames(episode).length, 2);
});

test("slide is a transition the episode accepts and a double exposure holds both pictures half-visible", () => {
  assert.ok(TRANSITIONS.includes("slide"));
  const {problems} = check({scenes: [{id: "a", duration: 3}, {id: "b", duration: 3, transition_in: "slide"}]});
  assert.deepEqual(problems, []);
  assert.equal(overprint(0), 0);
  assert.equal(overprint(1), 1);
  assert.equal(overprint(0.35), 0.5);
  assert.equal(overprint(0.5), 0.5);
  assert.equal(overprint(0.65), 0.5);
  // A plain dissolve would be near 0.9 or 0.1 at these points: the overprint keeps both pictures in view.
  assert.ok(overprint(0.2) < 0.5 && overprint(0.8) > 0.5);
});

test("body-part detail shots frame the part, never a bare hand ball, and the checker accepts them", () => {
  const spec = {cast: {hero: {preset: "indra"}}, scenes: ["hand", "hands", "eyes", "chest", "feet", "face"].map(part => ({
    id: part, duration: 4, setting: {id: "svarga-flat"}, actors: [{id: "hero", at: "center"}],
    camera: [{t: 0, shot: "detail", on: `hero.${part}`}]}))};
  assert.deepEqual(check(spec).problems, []);
  const episode = Episode.parse(spec);
  const options = {cast: episode.cast};
  const zoom = (id: string) => {
    const scene = episode.scenes.find(s => s.id === id)!;
    return cameraAt(scene, evaluate(scene, GROUND, 1, options), 1, {options}).zoom;
  };
  // The hands come with their forearms; a frame on the bare hand would zoom far past this.
  assert.ok(zoom("hand") < 5, `hand zoom ${zoom("hand")}`);
  assert.ok(zoom("eyes") > zoom("face"), "the eyes are tighter than the face");
  assert.ok(zoom("chest") > 1 && zoom("chest") < 8);
});
