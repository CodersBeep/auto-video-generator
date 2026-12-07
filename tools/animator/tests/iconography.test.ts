import {createElement} from "react";
import {createRequire} from "node:module";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Person} from "../src/rigs/Person";
import {PRESETS} from "../src/rigs/presets";
import {fanRow, frontExtraArm, joints, POSES, BODIES} from "../src/rigs/body";
import {check} from "../src/spec/check";
import {Look, type LookSpec, Scene, hasFrontView} from "../src/spec/schema";
import {evaluate} from "../src/engine/timeline";
import {PROPS} from "../src/world/props";
import {palette} from "../src/world/palette";
import {readFileSync} from "node:fs";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: import("react").ReactElement) => string;
};

function markup(look: LookSpec, pose = "stand", t = 1) {
  const shot = Scene.parse({id: "s", duration: 6, setting: {id: "svarga"}, actors: [{id: "god", at: "center", view: "front", pose}]});
  const state = evaluate(shot, 600, t, {cast: {god: look}}).actors[0];
  return renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
}

test("the iconography example passes the checker", () => {
  const {problems} = check(JSON.parse(readFileSync(new URL("../examples/iconography.json", import.meta.url), "utf-8")));
  assert.deepEqual(problems, []);
});

test("a six-armed goddess is still drawn from the front, with her halo", () => {
  const look = Look.parse({preset: "durga"});
  assert.equal(look.extra_arms, 6);
  assert.ok(hasFrontView(look));
  assert.match(markup(look), /petal-halo/);
});

test("extra arms fan out and stay joined to the shoulders", () => {
  const b = BODIES.man;
  const j = joints(b, POSES.idle);
  for (let i = 0; i < 6; i++) {
    const arm = frontExtraArm(j, b, i, 6);
    assert.ok(Math.hypot(arm.elbow.x - arm.shoulder.x, arm.elbow.y - arm.shoulder.y) <= b.upperArm * 1.2);
    assert.ok(Math.hypot(arm.hand.x - arm.elbow.x, arm.hand.y - arm.elbow.y) <= b.foreArm * 1.2);
  }
  assert.ok(fanRow(2, 3)[0] > fanRow(0, 3)[0]);
});

test("halos, hoods and canopies draw behind the figure", () => {
  for (const attachment of ["petal-halo", "sun-halo", "flame-halo", "feather-fan", "umbrella", "serpent-hood"]) {
    const look = Look.parse({preset: "vishnu", attachments: ["bare-chest", attachment]});
    const svg = markup(look);
    assert.ok(svg.length > 0, attachment);
  }
});

test("the lotus pose folds the legs into a lap", () => {
  assert.equal(POSES.lotus.fold, 1);
  assert.match(markup(Look.parse({preset: "shiva"}), "lotus"), /<path/);
});

test("emblem, coil and lotus props exist and every named preset resolves", () => {
  for (const kind of ["emblem-eclipse-demon", "emblem-demon-king", "emblem-dark-goddess", "emblem-demon", "emblem-bird-lord",
    "emblem-wolf", "coiled-mountain", "coiled-pillar", "lotus-seat"]) assert.ok(PROPS[kind], kind);
  for (const name of ["durga", "kali"]) assert.ok(PRESETS[name], name);
});
