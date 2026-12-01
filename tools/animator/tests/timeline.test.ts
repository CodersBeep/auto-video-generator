import {test} from "node:test";
import assert from "node:assert/strict";
import {Scene} from "../src/spec/schema";
import {evaluate} from "../src/engine/timeline";
import {pathPoint} from "../src/engine/paths";

const scene = (extra: object) => Scene.parse({id: "s", duration: 6, setting: {id: "sea"}, ...extra});

test("a fall accelerates: it covers a quarter of the drop at half time", () => {
  const at = pathPoint("fall", {x: 0, y: 0}, {x: 100, y: 400}, 0.5, 0.5, 0, []);
  assert.deepEqual(at, {x: 50, y: 100});
});

test("an arc with negative height dips below the straight line", () => {
  const at = pathPoint("arc", {x: 0, y: 100}, {x: 100, y: 100}, 0.5, 0.5, -0.1, []);
  assert.ok(at.y > 100);
});

test("a curve passes through its via points", () => {
  const at = pathPoint("curve", {x: 0, y: 0}, {x: 300, y: 0}, 0.5, 0.5, 0, [{x: 150, y: 90}]);
  assert.ok(Math.abs(at.x - 150) < 1e-6 && Math.abs(at.y - 90) < 1e-6);
});

test("moves start from wherever the actor is and can be delayed", () => {
  const s = scene({
    actors: [{id: "a", pose: "fly", at: {x: 0.1, y: 0.5}}],
    timeline: [{t: 2, do: "move", who: "a", to: {x: 0.9, y: 0.5}, duration: 2, ease: "linear"}],
  });
  assert.equal(evaluate(s, 760, 1).actors[0].x, 128);
  assert.equal(evaluate(s, 760, 3).actors[0].x, 640);
  assert.equal(evaluate(s, 760, 5).actors[0].x, 1152);
});

test("hide fades an actor out and show brings it back", () => {
  const s = scene({
    actors: [{id: "a", at: "center"}],
    timeline: [{t: 1, do: "hide", who: "a", duration: 0.5}, {t: 3, do: "show", who: "a", duration: 0.5}],
  });
  assert.equal(evaluate(s, 760, 0.5).actors[0].opacity, 1);
  assert.equal(evaluate(s, 760, 2).actors[0].opacity, 0);
  assert.equal(evaluate(s, 760, 4).actors[0].opacity, 1);
});

test("shedding wings loses feathers and lets them fall from the wing", () => {
  const s = scene({
    actors: [{id: "a", pose: "fly", at: {x: 0.5, y: 0.5}}],
    timeline: [{t: 0, do: "shed", who: "a", duration: 2}],
  });
  const later = evaluate(s, 760, 2);
  assert.equal(later.actors[0].wingLoss, 1);
  const feathers = later.effects.find((e) => e.kind === "feathers")!;
  assert.ok(feathers.originAt(1).x < 640, "feathers come off behind a flyer facing right");
});

test("an actor standing on a prop stands on its top", () => {
  const s = scene({
    props: [{id: "cliff", kind: "cliff", at: "left"}],
    actors: [{id: "a", at: "left", on: "cliff"}],
  });
  const state = evaluate(s, 760, 0);
  assert.equal(state.actors[0].y, 760 - 429);
});
