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

test("walking legs cycle with the ground covered, so feet do not skate as the walker slows", () => {
  const s = scene({
    setting: {id: "palace"},
    actors: [{id: "a", at: "far-left"}, {id: "b", at: "far-right"}],
    timeline: [{t: 0, do: "walk-to", who: "a", target: "b"}],
  });
  for (const t of [0.6, 1.5, 2.4]) {
    const a = evaluate(s, 600, t).actors[0];
    const start = evaluate(s, 600, 0).actors[0].x;
    assert.ok(Math.abs(a.gaitPhase - (Math.abs(a.x - start) / 70) * Math.PI) < 1e-6, `phase at ${t}`);
  }
});

test("a person moved along the ground walks there instead of gliding", () => {
  const s = scene({
    setting: {id: "palace"},
    actors: [{id: "a", at: "left"}],
    timeline: [{t: 0, do: "move", who: "a", to: "right", duration: 4}],
  });
  const a = evaluate(s, 600, 2).actors[0];
  assert.equal(a.gaitKind, "walk");
  assert.ok(a.gaitAmount > 0.5 && a.gaitPhase > 0);
});

test("faces rest in a 3/4 view, turn further for a shock, stay 3/4 looking at someone, and go side-on to walk", () => {
  const s = scene({
    actors: [{id: "a", at: "left"}, {id: "b", at: "right"}],
    timeline: [{t: 1, do: "emote", who: "a", emotion: "shock"}, {t: 3, do: "look-at", who: "a", target: "b"},
      {t: 1.5, do: "walk-to", who: "b", target: "a", duration: 1.5}],
  });
  const turn = (t: number, i = 0) => evaluate(s, 600, t).actors[i].turn;
  assert.ok(Math.abs(turn(0.5) - 0.65) < 0.01, "at rest: 3/4");
  assert.ok(turn(2) > 0.75, "a shock turns the face to the viewer");
  assert.ok(turn(4) > 0.3 && turn(4) <= 0.46, "looking at someone: still 3/4, turned toward them");
  assert.ok(turn(2.5, 1) < 0.05, "walking: side-on");
  assert.ok(turn(5.8, 1) > 0.6, "after the walk (slowed to a natural pace): back to 3/4");
});

test("a giant keeps his head in a medium on the hero beside him, and in a low close-up on himself", async () => {
  const {cameraAt} = await import("../src/engine/camera");
  const {faceOf} = await import("../src/engine/timeline");
  const actors = [{id: "thor", at: "center-left"}, {id: "thrym", at: "center-right", scale: 2}];
  const top = (cam: {cy: number; zoom: number}) => cam.cy - 720 / cam.zoom / 2;
  for (const camera of [[{t: 0, shot: "medium", on: "thor"}], [{t: 0, shot: "close", on: "thrym", angle: "low"}]]) {
    const s = scene({actors, camera});
    const state = evaluate(s, 600, 0.5);
    const giant = state.actors.find((a) => a.id === "thrym")!;
    const cam = cameraAt(s, state, 0.5);
    assert.ok(top(cam) <= faceOf(giant).y - 48 * giant.scale, `${camera[0].shot}: crown at ${faceOf(giant).y - 96}, frame top ${top(cam)}`);
  }
});
