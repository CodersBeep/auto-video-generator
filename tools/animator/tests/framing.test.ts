import assert from "node:assert/strict";
import {test} from "node:test";
import {cameraAt, clipsFrame} from "../src/engine/camera";
import {evaluate} from "../src/engine/timeline";
import {check} from "../src/spec/check";
import {Scene} from "../src/spec/schema";

const GROUND = 620;
const setting = {id: "world-tree-well"};

test("a travelling camera retains the actor and well until the next shot begins", () => {
  const group = ["odin", "well"];
  const scene = Scene.parse({id: "s", duration: 5, setting, actors: [{id: "odin", at: "left"}, {id: "mimir", at: "far-right"}],
    props: [{id: "well", kind: "water-well", at: "center-left"}],
    camera: [{t: 0, shot: "close", frame: group}, {t: 3, shot: "close", on: "mimir", ease: "travel"}]});
  for (const time of [1.5, 2.5, 2.96]) {
    assert.equal(clipsFrame(scene, evaluate(scene, GROUND, time), group, time), false);
  }
  const state = evaluate(scene, GROUND, 3);
  assert.ok(cameraAt(scene, state, 3).cx > 900, "the scheduled close-up may leave Odin and the well");
});

test("a prop part can frame the point of contact while omitting the base", () => {
  const camera = (ref: string) => {
    const scene = Scene.parse({id: "s", duration: 5, setting, props: [{id: "root", kind: "world-root", at: "center"}],
      camera: [{t: 0, shot: "insert", frame: [ref]}]});
    return cameraAt(scene, evaluate(scene, GROUND, 0), 0);
  };
  assert.ok(camera("root.top").zoom > camera("root").zoom);
  assert.ok(camera("root.top").cy < camera("root").cy);
});

test("preflight sees a brief movement offstage between regular samples", () => {
  const {problems} = check({cast: {odin: {rig: "elder"}},
    scenes: [{id: "s", duration: 2, setting, actors: [{id: "odin", at: "left"}],
      camera: [{t: 0, shot: "close", frame: ["odin"]}], timeline: [
        {t: 1.08, do: "move", who: "odin", to: "center", path: "arc", height: 0.88, duration: 0.36},
      ]}]});
  assert.match(problems[0], /action frame clips odin/);
});

test("preflight flags a foreground prop on a framed face while allowing background overlap", () => {
  const scene = (z: number) => ({id: "s", duration: 2, setting, actors: [{id: "odin", at: "center"}],
    camera: [{t: 0, shot: "close", frame: ["odin.face"]}],
    props: [{id: "well", kind: "water-well", at: {x: 0.5, y: 0.66}, scale: 1.8, z}]});
  const cast = {odin: {rig: "elder"}};
  assert.match(check({cast, scenes: [scene(2)]}).problems[0], /well blocks odin.face/);
  assert.deepEqual(check({cast, scenes: [scene(-1)]}).problems, []);
});

test("a prop positioned closer to the camera can block a face at the default layer", () => {
  const {problems} = check({cast: {odin: {rig: "elder"}},
    scenes: [{id: "s", duration: 2, setting, actors: [{id: "odin", at: "center"}],
      camera: [{t: 0, shot: "close", frame: ["odin.face"]}],
      props: [{id: "root", kind: "world-root", at: {x: 0.5, y: 0.94}}],
    }]});
  assert.match(problems[0], /root blocks odin.face/);
});
