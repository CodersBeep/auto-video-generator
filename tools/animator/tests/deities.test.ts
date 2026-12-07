import {createElement} from "react";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Person} from "../src/rigs/Person";
import {PRESETS} from "../src/rigs/presets";
import {frontExtraArm, joints, POSES, BODIES, stature} from "../src/rigs/body";
import {check} from "../src/spec/check";
import {Episode, Look, Scene, hasFrontView} from "../src/spec/schema";
import {evaluate, facesFront} from "../src/engine/timeline";
import {palette} from "../src/world/palette";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: import("react").ReactElement) => string;
};

/** The Indian deity presets; the Greek ones are covered in greek.test.ts. */
const INDIAN = Object.keys(PRESETS).filter(name => PRESETS[name].locked.tradition === "indian");

const scene = (extra: object) => Scene.parse({id: "s", duration: 6, setting: {id: "svarga"}, ...extra});

function markup(preset: string, actor: object = {}, extra: Record<string, unknown> = {}, t = 1) {
  const look = Look.parse({preset, ...extra});
  const shot = scene({actors: [{id: "god", at: "center", view: "front", ...actor}]});
  const state = evaluate(shot, 600, t, {cast: {god: look}}).actors[0];
  return renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
}

test("every deity preset resolves and may be drawn from the front", () => {
  const indian = Object.keys(PRESETS).filter(name => PRESETS[name].locked.tradition === "indian");
  assert.deepEqual(indian.sort(), ["agni", "angad", "asura", "brahma", "deva", "dhanvantari", "durga", "ganesha", "garuda", "hanuman",
    "hanuman-child", "indra", "jambavan", "kali", "kartikeya", "kesari", "lakshmi", "rama", "ravana", "sage", "shiva", "sita",
    "sugriva", "surya", "vanara", "varuna", "vayu", "vishnu", "vishnu-shesha", "yama"]);
  for (const name of indian) {
    const look = Look.parse({preset: name});
    assert.equal(look.preset, name);
    assert.equal(look.tradition, "indian");
    assert.ok(hasFrontView(look), `${name} has a front view`);
    const shot = scene({actors: [{id: "god", at: "center", view: "front"}]});
    assert.ok(facesFront(evaluate(shot, 600, 1, {cast: {god: look}}).actors[0]), name);
    assert.deepEqual(check(Episode.parse({version: 1, cast: {god: {preset: name}}, scenes: [shot]})).problems, []);
  }
});

test("a preset's identity wins but generic gods keep the colour they were cast in", () => {
  const vishnu = Look.parse({preset: "vishnu", skin: "light", colour: "red", extra_arms: 0});
  assert.equal(vishnu.skin, "deep-blue");
  assert.equal(vishnu.extra_arms, 2);
  assert.equal(vishnu.colour, "yellow");
  assert.equal(Look.parse({preset: "deva", colour: "red"}).colour, "red");
  assert.equal(Look.parse({preset: "deva"}).colour, "teal");
  assert.equal(Look.parse({preset: "asura", colour: "green"}).rig, "large");
  assert.equal(Look.parse({rig: "man"}).preset, undefined);
});

test("the front rig is for up to six extra arms, not extra heads or creatures", () => {
  assert.ok(hasFrontView(Look.parse({rig: "man", extra_arms: 2})));
  assert.ok(hasFrontView(Look.parse({rig: "man", extra_arms: 6})));
  assert.ok(hasFrontView(Look.parse({rig: "man", heads: 3, extra_arms: 2})));  // a fan of faces
  assert.ok(hasFrontView(Look.parse({rig: "man", head: "elephant"})));
  assert.ok(hasFrontView(Look.parse({rig: "man", head: "monkey"})));
  assert.ok(hasFrontView(Look.parse({rig: "large", head: "bear"})));
  assert.ok(!hasFrontView(Look.parse({rig: "man", head: "lion"})));
  assert.ok(!hasFrontView(Look.parse({rig: "wolf"})));
});

test("Vishnu draws four arms from the front, holds props in the raised hands and keeps his profile arms too", () => {
  const svg = markup("vishnu-shesha");
  assert.equal([...svg.matchAll(/data-extra-arm="[01]"/g)].length, 2);
  assert.equal([...svg.matchAll(/data-arm="(near|far)"/g)].length, 4);
  for (const detail of ["kirita", "shesha", "petal-halo", "shesha-coils-front", "bare-chest", "frontal-head"]) {
    assert.ok(svg.includes(`data-detail="${detail}"`), detail);
  }
  assert.equal([...svg.matchAll(/data-hood-head=/g)].length, 7);
  assert.doesNotMatch(svg, /NaN/);

  const look = Look.parse({preset: "vishnu"});
  const shot = scene({
    actors: [{id: "god", at: "center", view: "front", holding: "mace", extra_holding: ["lotus", "conch", "disc"]}],
    props: [{id: "mace", kind: "mace", at: "center"}, {id: "lotus", kind: "lotus", at: "center"},
      {id: "conch", kind: "shankha", at: "center"}, {id: "disc", kind: "chakra", at: "center"}],
  });
  const state = evaluate(shot, 600, 1, {cast: {god: look}});
  const god = state.actors[0];
  const raised = frontExtraArm(joints(god.body, god.pose), god.body, 0).hand;
  const head = joints(god.body, god.pose).head;
  assert.ok(raised.y < head.y + god.body.headRy, "the extra hand is lifted beside the head");
  const conch = state.props.get("conch")!, disc = state.props.get("disc")!, lotus = state.props.get("lotus")!;
  assert.ok(conch.base < lotus.base, "the conch is held higher than the lotus");
  assert.ok(conch.x > god.x && disc.x < god.x, "extra arms spread to each side");
});

test("each god carries the marks that make them recognisable", () => {
  const expectations: Record<string, string[]> = {
    shiva: ["jata", "jata-locks", "blue-throat", "serpent", "tilak", "tiger-skin", "rudraksha"],
    indra: ["kirita", "royal-armour"],
    lakshmi: ["kirita", "saree-drape"],
    sage: ["tilak", "angavastram"],
    deva: ["kirita", "bare-chest", "angavastram"],
    asura: ["kirita", "fangs", "bare-chest"],
    dhanvantari: ["kirita", "bare-chest"],
  };
  for (const [name, details] of Object.entries(expectations)) {
    const svg = markup(name);
    for (const detail of details) assert.ok(svg.includes(`data-detail="${detail}"`), `${name} lacks ${detail}`);
    assert.doesNotMatch(svg, /NaN/);
  }
  assert.doesNotMatch(markup("deva"), /data-detail="fangs"/);
});

test("deities are drawn larger than life and in profile too", () => {
  assert.ok(stature("man", 1.2).thigh > BODIES.man.thigh * 1.19);
  assert.equal(stature("man", 1), BODIES.man);
  assert.equal(stature("man", 1.2), stature("man", 1.2));
  const shot = scene({actors: [{id: "god", at: "center"}, {id: "mortal", at: "right"}]});
  const [god, mortal] = evaluate(shot, 600, 1, {cast: {god: Look.parse({preset: "vishnu"}), mortal: Look.parse({rig: "man"})}}).actors;
  assert.ok(god.body.torso > mortal.body.torso * 1.15);
  assert.equal(god.headroom, 3.1);
  for (const name of INDIAN) {
    const svg = markup(name, {view: "profile"});
    if (PRESETS[name].locked.head === undefined) assert.match(svg, /data-detail="profile"/, name);
    assert.doesNotMatch(svg, /NaN|data-view="front"/, name);
  }
});

test("the bundled deity lineup checks clean and covers every preset", () => {
  const episode = Episode.parse(JSON.parse(readFileSync(new URL("../examples/deities.json", import.meta.url), "utf-8")));
  assert.deepEqual(check(episode).problems, []);
  const used = new Set(Object.values(episode.cast).map(look => look.preset));
  for (const name of Object.keys(PRESETS).filter(name => PRESETS[name].locked.tradition === "indian")) assert.ok(used.has(name), name);
  assert.ok(Object.values(POSES).length > 0);
});

test("animal-headed and many-headed figures are drawn from the front", () => {
  for (const [name, detail] of [["hanuman", "monkey-front"], ["jambavan", "bear-front"], ["ganesha", "elephant-front"],
    ["ravana", "head-fan"], ["brahma", "head-fan"], ["vayu", "wind-sash"]]) {
    const svg = markup(name);
    assert.ok(svg.includes(`data-detail="${detail}"`), `${name} draws ${detail}`);
    assert.doesNotMatch(svg, /NaN/);
  }
  assert.ok(markup("hanuman").includes('data-detail="tail"'));
  assert.equal(Look.parse({preset: "hanuman-child"}).rig, "child");
});
