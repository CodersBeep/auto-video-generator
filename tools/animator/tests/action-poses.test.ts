import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {createElement} from "react";
import {createRequire} from "node:module";
import {POSES, joints, BODIES} from "../src/rigs/body";
import {evaluate} from "../src/engine/timeline";
import {check} from "../src/spec/check";
import {Effect} from "../src/world/effects";
import {palette} from "../src/world/palette";
import {PROPS} from "../src/world/props";
import {setting} from "../src/world/settings";
import {AIRBORNE_POSES, EFFECTS, POSES as POSE_NAMES} from "../src/spec/schema";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReturnType<typeof createElement>) => string;
};
const load = (name: string) => JSON.parse(readFileSync(new URL(`../examples/${name}.json`, import.meta.url), "utf-8"));

test("every pose the schema names has a drawn pose, and the action poses differ from standing", () => {
  for (const name of POSE_NAMES.filter(name => name !== "stand" && name !== "fly")) assert.ok(POSES[name], `${name} has no pose`);
  for (const name of ["leap", "fall", "hurl", "reach-up", "grow"]) {
    const pose = POSES[name], idle = POSES.idle;
    const moved = Math.abs(pose.armF[0] - idle.armF[0]) + Math.abs(pose.legF[0] - idle.legF[0]) + Math.abs(pose.lean - idle.lean);
    assert.ok(moved > 30, `${name} looks like standing`);
  }
});

test("a leap lifts the body off the ground and a reach-up lifts the hand above the head", () => {
  const body = BODIES.man;
  const leap = joints(body, POSES.leap);
  assert.ok(Math.max(leap.ankleF.y, leap.ankleB.y) < -40, "the feet are still on the ground");
  const reach = joints(body, POSES["reach-up"]);
  assert.ok(reach.handF.y < reach.head.y, "the hand is not above the head");
});

test("airborne poses over open sea or sky pass the checker; standing there still fails", () => {
  const {episode, problems} = check(load("action-poses"));
  assert.ok(episode, problems.join("\n"));
  assert.deepEqual(problems, []);
  const standing = structuredClone(load("action-poses"));
  const named = standing.scenes.find((scene: {id: string}) => scene.id === "leap-named-place");
  assert.ok(AIRBORNE_POSES.includes(named.actors[0].pose));
  named.actors[0].pose = "stand";
  assert.ok(check(standing).problems.some(message => message.includes("would stand on water")));
});

test("a leap at a named place over the sea hangs in the air, above the waterline", () => {
  const {episode} = check(load("action-poses"));
  const scene = episode!.scenes.find(item => item.id === "leap-named-place")!;
  const ground = setting(scene.setting.id).ground;
  const hero = evaluate(scene, ground, 1, {cast: episode!.cast}).actors[0];
  assert.ok(hero.y < ground - 120, `feet at ${hero.y}, ground ${ground}`);
});

test("grow scales the actor up to the asked size and keeps it there, in the grow pose", () => {
  const {episode} = check(load("action-poses"));
  const scene = episode!.scenes.find(item => item.id === "grow")!;
  const ground = setting(scene.setting.id).ground;
  const at = (t: number) => evaluate(scene, ground, t, {cast: episode!.cast}).actors.find(a => a.id === "hero")!;
  assert.equal(at(0.2).scale, 1);
  assert.ok(at(2.5).scale > 1.4 && at(2.5).scale < 2.6);
  assert.ok(Math.abs(at(5.5).scale - 2.6) < 1e-6);
  assert.deepEqual(at(5.5).pose.armF, POSES.grow.armF);
  const sage = evaluate(scene, ground, 5.5, {cast: episode!.cast}).actors.find(a => a.id === "sage")!;
  assert.ok(at(5.5).scale > 2 * sage.scale, "the others do not look small beside the grown figure");
});

test("a fall carries the actor through the air with the trail's path following it", () => {
  const {episode} = check(load("action-poses"));
  const scene = episode!.scenes.find(item => item.id === "fall")!;
  const ground = setting(scene.setting.id).ground;
  const state = (t: number) => evaluate(scene, ground, t, {cast: episode!.cast});
  assert.ok(state(2.5).actors[0].y > state(0.5).actors[0].y + 150, "the figure does not drop");
  assert.ok(Math.abs(state(1.8).actors[0].tilt) > 20, "the figure does not tumble");
  const trail = state(2).effects.find(effect => effect.kind === "motion-trail")!;
  const actor = state(2.4).actors[0];
  const head = trail.originAt(2.4);
  assert.ok(Math.hypot(head.x - actor.x, head.y - actor.y) < 200, "the trail does not start at the figure");
});

test("the new effects are accepted and draw something", () => {
  for (const kind of ["lightning-strike", "sun-disc", "motion-trail"]) assert.ok((EFFECTS as readonly string[]).includes(kind));
  const {episode} = check(load("action-poses"));
  const cases: [string, string, number][] = [["reach-sun", "sun-disc", 2], ["hurl", "lightning-strike", 1.2], ["fall", "motion-trail", 1.8]];
  for (const [sceneId, kind, time] of cases) {
    const scene = episode!.scenes.find(item => item.id === sceneId)!;
    const state = evaluate(scene, setting(scene.setting.id).ground, time, {cast: episode!.cast});
    const effect = state.effects.find(item => item.kind === kind)!;
    assert.ok(effect, `${sceneId} has no ${kind}`);
    const svg = renderToStaticMarkup(createElement("svg", null, createElement(Effect, {effect, t: time, p: palette("aegean")})));
    assert.ok(svg.includes("<path") || svg.includes("<circle"), `${kind} drew nothing`);
  }
});

test("the sun can be drawn as a ripe fruit with a stem and a leaf", () => {
  const {episode} = check(load("action-poses"));
  const scene = episode!.scenes[0];
  const effect = evaluate(scene, setting(scene.setting.id).ground, 2, {cast: episode!.cast}).effects.find(e => e.kind === "sun-disc")!;
  assert.equal(effect.look, "fruit");
  const fruit = renderToStaticMarkup(createElement("svg", null, createElement(Effect, {effect, t: 2, p: palette("aegean")})));
  const disc = renderToStaticMarkup(createElement("svg", null, createElement(Effect,
    {effect: {...effect, look: "disc"}, t: 2, p: palette("aegean")})));
  assert.ok(fruit.includes("#4f8a3a"), "no leaf");
  assert.ok(!disc.includes("#4f8a3a"));
});

test("the Norse giants are props that render, float on water, and the ship carries riders", () => {
  const {episode, problems} = check(load("giant-creatures"));
  assert.ok(episode, problems.join("\n"));
  assert.deepEqual(problems, []);
  for (const kind of ["giant-wolf", "world-serpent", "nidhogg", "ship-of-nails"]) {
    assert.ok(PROPS[kind], `${kind} is not a prop`);
    assert.ok(PROPS[kind].height >= 300, `${kind} is not giant`);
    const svg = renderToStaticMarkup(createElement("svg", null, createElement(PROPS[kind].Draw,
      {p: palette("aegean"), era: "ancient", open: () => 0, t: 1})));
    assert.ok((svg.match(/<path/g) ?? []).length > 12, `${kind} is too plain`);
  }
  assert.equal(PROPS["ship-of-nails"].carriesRiders, true);
  assert.ok(PROPS["giant-wolf"].parts.jaw && PROPS.nidhogg.parts.jaw);
});
