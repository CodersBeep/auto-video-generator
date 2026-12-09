import {test} from "node:test";
import assert from "node:assert/strict";
import {Scene} from "../src/spec/schema";
import {arrowFlight, evaluate, SHOOT_RELEASE, STRIKE_IMPACT} from "../src/engine/timeline";
import {flightTilt, weaponAngle, WIELD} from "../src/engine/wield";

const GROUND = 600;
const scene = (extra: object) => Scene.parse({id: "s", duration: 6, setting: {id: "battlefield"}, ...extra});

/** The screen direction a sword's blade points (degrees, 0 right, -90 up): it is drawn point down from its hilt. */
const bladeDirection = (tilt: number) => tilt + 90;

test("a held sword points up and forward at rest, and along the arm at the moment a blow lands", () => {
  const s = scene({
    actors: [{id: "a", at: "center-left", facing: "right", holding: "blade"}],
    props: [{id: "blade", kind: "sword", at: "center-left"}],
    timeline: [{t: 1, do: "strike", who: "a", duration: 1.2}],
  });
  const rest = bladeDirection(evaluate(s, GROUND, 0.5).props.get("blade")!.tilt);
  assert.ok(rest < -5 && rest > -110, `rest blade points ${rest}`);
  const hit = bladeDirection(evaluate(s, GROUND, 1 + 1.2 * STRIKE_IMPACT).props.get("blade")!.tilt);
  assert.ok(Math.abs(hit) < 45, `the blade at impact points ${hit}, not forward`);
  // Facing left mirrors it.
  const left = scene({...s, actors: [{id: "a", at: "center-left", facing: "left", holding: "blade"}]});
  const mirrored = bladeDirection(evaluate(left, GROUND, 0.5).props.get("blade")!.tilt);
  const wrap = (a: number) => ((a % 360) + 540) % 360 - 180;
  assert.ok(Math.abs(wrap(mirrored - (180 - rest))) < 1e-6, `mirrored ${mirrored} vs ${rest}`);
});

test("a spear stands upright in a resting hand", () => {
  const s = scene({actors: [{id: "a", at: "center", holding: "pike"}], props: [{id: "pike", kind: "spear", at: "center"}]});
  const tilt = evaluate(s, GROUND, 0.5).props.get("pike")!.tilt;
  assert.ok(Math.abs(tilt) < 20, `spear tilted ${tilt}`);
  assert.ok(Math.abs(weaponAngle(90, WIELD.spear) + 90) < 1e-9);
});

test("a fighter knocked down loses the weapon, which lands on the ground instead of hanging in the air", () => {
  const s = scene({
    actors: [{id: "a", at: "center", facing: "left", holding: "blade"}],
    props: [{id: "blade", kind: "sword", at: "center"}],
    timeline: [{t: 1, do: "knock-back", who: "a", duration: 1}],
  });
  const later = evaluate(s, GROUND, 3);
  assert.equal(later.actors[0].holding, null);
  const blade = later.props.get("blade")!;
  assert.ok(Math.abs(blade.base - GROUND) < 1e-6, `sword rests at ${blade.base}`);
  assert.ok(Math.abs(Math.abs(blade.tilt % 180) - 90) < 1e-6, `sword lies flat (tilt ${blade.tilt})`);
});

test("a thrown spear flies point first", () => {
  const s = scene({
    actors: [{id: "a", at: "left", facing: "right", holding: "pike"}],
    props: [{id: "pike", kind: "spear", at: "left"}],
    timeline: [{t: 0.5, do: "throw", who: "a", to: "far-right", duration: 1.2}],
  });
  const a = evaluate(s, GROUND, 1.5).props.get("pike")!, b = evaluate(s, GROUND, 1.55).props.get("pike")!;
  assert.ok(b.x > a.x, "the spear travels right");
  const heading = Math.atan2(b.base - a.base, b.x - a.x) * 180 / Math.PI;
  assert.ok(Math.abs(b.tilt - flightTilt("spear", b.x - a.x, b.base - a.base)) < 8, `spear tilt ${b.tilt} vs heading ${heading}`);
  assert.ok(Math.abs(b.tilt - 90) < 60, "the point leads, to the right");
});

test("a shot draws the bow, looses an arrow that flies point first and sticks in its mark", () => {
  const s = scene({
    actors: [{id: "archer", at: "left", facing: "right", holding: "longbow"}],
    props: [{id: "longbow", kind: "bow", at: "left"}, {id: "mark", kind: "shield", at: "far-right"}],
    timeline: [{t: 0.5, do: "shoot", who: "archer", target: "mark", duration: 1.6}],
  });
  // No arrow was named: one is added for the shot.
  const arrow = s.props.find(prop => prop.kind === "arrow");
  assert.ok(arrow && arrow.hidden);
  const release = 0.5 + 1.6 * SHOOT_RELEASE;
  const drawn = evaluate(s, GROUND, release - 0.05);
  assert.equal(drawn.parts.get("longbow.draw"), 1);
  assert.equal(drawn.parts.get("longbow.nock"), 1);
  assert.equal(drawn.props.get(arrow.id)!.opacity, 0);
  const loosed = evaluate(s, GROUND, release + 0.05);
  assert.equal(loosed.parts.get("longbow.draw"), 0);
  assert.ok(loosed.parts.get("longbow.snap")! > 0);
  const flying = loosed.props.get(arrow.id)!;
  assert.equal(flying.opacity, 1);
  assert.ok(Math.abs(flying.tilt) < 20, `arrow points along its flight (${flying.tilt})`);
  const mark = evaluate(s, GROUND, 5).props.get("mark")!;
  const landed = evaluate(s, GROUND, 5).props.get(arrow.id)!;
  assert.ok(Math.abs(landed.x - mark.x) < 90, `arrow ends at ${landed.x}, mark at ${mark.x}`);
  assert.ok(arrowFlight({x: 0, y: 0}, {x: 1500, y: 0}) > 0.5);
});
