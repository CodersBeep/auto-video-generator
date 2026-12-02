import assert from "node:assert/strict";
import {test} from "node:test";
import {cameraAt} from "../src/engine/camera";
import {propPoint, STAGE} from "../src/engine/layout";
import {evaluate, faceOf} from "../src/engine/timeline";
import {check} from "../src/spec/check";

const {episode, problems} = check({
  cast: {odin: {rig: "elder", attachments: ["eye-patch"]}},
  scenes: [{id: "payment", duration: 5, setting: {id: "world-tree-well"},
    actors: [{id: "odin", at: {x: 0.419, y: 620 / 720}, eye_patch: false, holding: "token"}],
    props: [{id: "well", kind: "water-well", at: "center"}, {id: "token", kind: "eye-token", at: "left"}],
    camera: [{t: 0, shot: "close", frame: ["odin", "well"]}],
    timeline: [{t: 1, do: "hold-up", who: "odin"}, {t: 2, do: "drop-into", who: "odin", target: "well.water"},
      {t: 2.6, do: "eye-patch", who: "odin"}]}],
});
assert.ok(episode && !problems.length, problems.join("\n"));
const scene = episode.scenes[0];
const at = (t: number) => evaluate(scene, 620, t, {cast: episode.cast});

test("payment reaches the well before Odin's patch appears", () => {
  const before = at(1.8);
  assert.equal(before.actors[0].holding, "token");
  assert.equal(before.actors[0].eyePatch, false);
  const end = at(2.55);
  const token = end.props.get("token")!;
  const water = propPoint(end.props.get("well")!, "water");
  assert.equal(end.actors[0].holding, null);
  assert.equal(token.x, water.x);
  assert.equal(token.base, water.y);
  assert.equal(token.opacity, 0);
  assert.equal(end.actors[0].eyePatch, false);
  assert.equal(at(2.6).actors[0].eyePatch, true);
});

test("a group frame keeps Odin's face and the well water in view at the same time", () => {
  for (const t of [0, 1.5, 2.25, 2.6, 4.9]) {
    const state = at(t);
    const camera = cameraAt(scene, state, t);
    for (const point of [faceOf(state.actors[0]), propPoint(state.props.get("well")!, "water")]) {
      assert.ok(Math.abs(point.x - camera.cx) * camera.zoom < STAGE.width / 2);
      assert.ok(Math.abs(point.y - camera.cy) * camera.zoom < STAGE.height / 2);
    }
  }
});

test("invalid place recipes fail before render", () => {
  const bad = check({scenes: [{id: "s", duration: 2, setting: {recipe: {structure: "attic"}}}]});
  assert.ok(bad.problems.some(problem => problem.includes("invalid place recipe")));
});
