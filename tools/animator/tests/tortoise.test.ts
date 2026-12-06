import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {createRequire} from "node:module";
import {Look, Scene} from "../src/spec/schema";
import {evaluate} from "../src/engine/timeline";
import {Person} from "../src/rigs/Person";
import {TORTOISE_BACK} from "../src/rigs/Tortoise";
import {palette} from "../src/world/palette";
const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (element: unknown) => string;
};

const scene = (extra: object) => Scene.parse({id: "s", duration: 6, setting: {id: "milk-ocean"}, ...extra});

function markup(spec: Parameters<typeof Look.parse>[0], t = 1) {
  const look = Look.parse(spec);
  const shot = scene({actors: [{id: "figure", at: "center", scale: 2}]});
  const state = evaluate(shot, 600, t, {cast: {figure: look}}).actors[0];
  return renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
}

test("Kurma is a giant divine tortoise: a plate-patterned shell, a calm head and a golden glow", () => {
  const plain = markup({rig: "tortoise"});
  assert.doesNotMatch(plain, /NaN|<filter|data-detail="glow"/);
  assert.match(plain, /paint-order="stroke fill"/);
  assert.ok((plain.match(/<path/g) ?? []).length > 15);
  const kurma = markup({rig: "tortoise", aura: true, headwear: "crown", role: "Vishnu's tortoise form"});
  assert.match(kurma, /data-detail="glow"/);
  assert.notEqual(kurma, plain);
});

test("the head bobs slowly and the flippers paddle while the tortoise walks", () => {
  assert.notEqual(markup({rig: "tortoise"}, 1), markup({rig: "tortoise"}, 2.5));
});

test("a prop standing on a tortoise sits on its shell and rides with it", () => {
  const look = Look.parse({rig: "tortoise", aura: true});
  const s = scene({
    actors: [{id: "kurma", at: "left", scale: 2}],
    props: [{id: "mandara", kind: "mountain", at: "left", scale: 3, on: "kurma"}],
    timeline: [{t: 0, do: "move", who: "kurma", to: "right", duration: 4}],
  });
  const at = (t: number) => evaluate(s, 620, t, {cast: {kurma: look}});
  for (const t of [0.5, 2, 5]) {
    const {actors: [kurma], props} = at(t);
    const mount = props.get("mandara")!;
    assert.ok(Math.abs(mount.x - kurma.x) < 1e-6, `x at ${t}`);
    assert.ok(Math.abs(mount.base - (kurma.y + TORTOISE_BACK.y * kurma.scale + 12)) < 1e-6, `base at ${t}`);
  }
  assert.ok(at(5).actors[0].x > at(0.5).actors[0].x);
});
