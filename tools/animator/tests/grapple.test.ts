import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {GRAPPLE_REACH, hullContact} from "../src/engine/grapple";
import {evaluate} from "../src/engine/timeline";
import {check} from "../src/spec/check";
import {setting} from "../src/world/settings";

const example = JSON.parse(readFileSync(new URL("../examples/kraken-grapple.json", import.meta.url), "utf-8"));
const {episode, problems} = check(example);
assert.ok(episode && !problems.length, problems.join("\n"));
const scene = episode.scenes[0];
const ground = setting(scene.setting.id).ground;
const frame = (time: number) => evaluate(scene, ground, time, {cast: episode.cast});
const start = 1.45;
const seconds = 3.2;

test("the tentacle reaches, grips the rocking hull, and then releases", () => {
  assert.equal(frame(start + seconds * 0.16).grips.get("kraken")?.amount, 0.5);
  const held = frame(start + seconds * 0.41);
  const kraken = held.props.get("kraken")!;
  const boat = held.props.get("boat")!;
  const grip = held.grips.get("kraken")!;
  const hull = hullContact(boat, kraken);
  assert.equal(grip.amount, 1);
  assert.ok(Math.abs(boat.tilt) > 8);
  assert.ok(Math.abs(grip.point.x * kraken.scale + kraken.x - hull.x) < 1e-6);
  assert.ok(Math.abs(grip.point.y * kraken.scale + kraken.base - hull.y) < 1e-6);
  assert.ok(Math.abs(held.actors[0].tilt) > 4);
  const free = frame(start + seconds);
  assert.equal(free.grips.has("kraken"), false);
  assert.equal(free.props.get("boat")!.tilt, 0);
});

test("the splash starts at hull contact and unrelated props cannot grapple", () => {
  const hit = start + seconds * GRAPPLE_REACH;
  const state = frame(hit);
  const splash = state.effects.find(effect => effect.kind === "splash")!;
  assert.equal(splash.start, hit);
  const origin = splash.originAt(hit);
  const hull = hullContact(state.props.get("boat")!, state.props.get("kraken")!);
  assert.ok(Math.hypot(origin.x - hull.x, origin.y - hull.y) < 0.02);
  const invalid = structuredClone(example);
  invalid.scenes[0].timeline.find((action: {do: string}) => action.do === "grapple").target = "sailor";
  assert.ok(check(invalid).problems.some(message => message.includes("grapple requires")));
});
