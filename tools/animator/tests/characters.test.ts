import {createElement, type ReactElement} from "react";
import {createRequire} from "node:module";
import {Person} from "../src/rigs/Person";
import {actorSeed, blinkAt} from "../src/engine/life";

import {palette} from "../src/world/palette";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Look, Scene} from "../src/spec/schema";
import {evaluate} from "../src/engine/timeline";
import {BODIES, POSES, handWorld, joints, reachAngles} from "../src/rigs/body";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

const cast = {
  ann: Look.parse({rig: "woman"}),
  ben: Look.parse({rig: "man"}),
};
const scene = (extra: object) => Scene.parse({id: "s", duration: 8, setting: {id: "ancient-courtyard"}, ...extra});
const at = (s: ReturnType<typeof scene>, t: number) => evaluate(s, 600, t, {cast});

test("standing feet touch the ground and kneeling or sitting lowers the hips", () => {
  for (const [name, body] of Object.entries(BODIES)) {
    const stand = joints(body, POSES.idle);
    assert.ok(Math.abs(Math.max(stand.ankleF.y, stand.ankleB.y)) < 1e-9, `${name} floats`);
    assert.ok(joints(body, POSES.kneel).hip.y > stand.hip.y, `${name} kneels`);
    assert.ok(joints(body, POSES.sit).hip.y > stand.hip.y, `${name} sits`);
  }
});

test("a positive lean tips the shoulders forward", () => {
  const upright = joints(BODIES.man, POSES.idle), bowed = joints(BODIES.man, POSES.bow);
  assert.ok(bowed.shoulder.x > upright.shoulder.x + 20);
});

test("inverse kinematics puts the hand on a reachable target", () => {
  const body = BODIES.woman;
  const target = {x: 60, y: -150};
  const pose = {...POSES.idle, armF: reachAngles(body, POSES.idle, target)};
  const hand = joints(body, pose).handF;
  assert.ok(Math.hypot(hand.x - target.x, hand.y - target.y) < 0.5, JSON.stringify(hand));
});

test("a picked-up prop follows the hand", () => {
  const s = scene({
    actors: [{id: "ann", at: "center-left"}],
    props: [{id: "blade", kind: "sword", at: "center", scale: 0.3}],
    timeline: [{t: 0, do: "pick-up", who: "ann", target: "blade", duration: 1}],
  });
  const later = at(s, 2);
  const ann = later.actors[0];
  assert.equal(ann.holding, "blade");
  assert.equal(ann.bothHands, false);
  const hand = handWorld(ann.body, ann.pose, {x: ann.x, y: ann.y, facing: ann.facing, scale: ann.scale});
  assert.ok(Math.abs(later.props.get("blade")!.x - hand.x) < 1e-6);
});

test("a big jar is hugged in both arms, a spear stays in one hand", () => {
  const s = scene({
    actors: [{id: "ann", at: "center-left", holding: "pot"}, {id: "ben", at: "center-right", holding: "spear"}],
    props: [{id: "pot", kind: "jar", at: "center-left", scale: 0.5}, {id: "spear", kind: "spear", at: "center-right"}],
  });
  const [ann, ben] = at(s, 0).actors;
  assert.equal(ann.bothHands, true);
  assert.equal(ben.bothHands, false);
});

test("give hands the prop to the other actor", () => {
  const s = scene({
    actors: [{id: "ann", at: "center-left", holding: "pot"}, {id: "ben", at: "center-right"}],
    props: [{id: "pot", kind: "jar", at: "center-left", scale: 0.3}],
    timeline: [{t: 0.5, do: "give", who: "ann", to: "ben", duration: 1}],
  });
  assert.equal(at(s, 0.2).actors[0].holding, "pot");
  const after = at(s, 2);
  assert.equal(after.actors[0].holding, null);
  assert.equal(after.actors[1].holding, "pot");
  assert.equal(after.actors[0].facing, 1, "giver turns to the receiver");
  assert.equal(after.actors[1].facing, -1, "receiver turns to the giver");
});

test("a gesture while sitting leaves the legs seated", () => {
  const s = scene({
    actors: [{id: "ann", at: "center", pose: "sit-ground"}],
    timeline: [{t: 0, do: "think", who: "ann", duration: 2}],
  });
  assert.deepEqual(at(s, 1).actors[0].pose.legF, POSES["sit-ground"].legF);
});

test("put-down leaves the prop resting on the surface", () => {
  const s = scene({
    actors: [{id: "ann", at: "center-left", holding: "pot"}],
    props: [{id: "pot", kind: "jar", at: "center-left", scale: 0.3}, {id: "stand", kind: "pedestal", at: "center"}],
    timeline: [{t: 0, do: "put-down", who: "ann", on: "stand"}],
  });
  const later = at(s, 3);
  assert.equal(later.actors[0].holding, null);
  assert.equal(later.props.get("pot")!.base, 600 - 92);
});

test("walking to a person stops further away than walking to an object", () => {
  const toPerson = scene({actors: [{id: "ann", at: "far-left"}, {id: "ben", at: "center"}],
    timeline: [{t: 0, do: "walk-to", who: "ann", target: "ben"}]});
  const toThing = scene({actors: [{id: "ann", at: "far-left"}], props: [{id: "pot", kind: "jar", at: "center"}],
    timeline: [{t: 0, do: "walk-to", who: "ann", target: "pot"}]});
  assert.ok(at(toPerson, 7).actors[0].x < at(toThing, 7).actors[0].x);
});

test("the speaker's mouth follows the voice", () => {
  const s = scene({actors: [{id: "ann", at: "center"}], speaker: "ann", voice_levels: [0, 0, 0, 1, 1, 1, 1, 0]});
  assert.equal(at(s, 0).actors[0].mouth, 0);
  assert.ok(at(s, 5 / 24).actors[0].mouth > 0.9);
});

test("pointing aims the arm from the shoulder at the target", () => {
  const s = scene({
    actors: [{id: "ben", at: "center-right", facing: "left"}],
    props: [{id: "pot", kind: "jar", at: "left", scale: 0.4}],
    timeline: [{t: 0, do: "point-at", who: "ben", target: "pot", duration: 0.2}],
  });
  const ben = at(s, 1).actors[0];
  const j = joints(ben.body, ben.pose);
  const pot = at(s, 1).props.get("pot")!;
  // The pot is low and to the left (forward for Ben): the hand ends below the shoulder.
  assert.ok(j.handF.y > j.shoulder.y, "points down toward the pot");
  assert.ok(j.handF.x > j.shoulder.x, "points forward");
  assert.ok(pot.x < ben.x);
});

test("a symbol icon floats at head height while a thing icon stands on the floor", () => {
  const s = scene({
    props: [{id: "hope", kind: "icon", icon: "heart", at: "center", float: true},
            {id: "beast", kind: "icon", icon: "camel", at: "left"}],
  });
  const props = at(s, 0).props;
  assert.ok(props.get("hope")!.base < props.get("beast")!.base - 100);
});

test("Pandora's reach renders one arm path on each side while the joint angles ease", () => {
  const look = Look.parse({rig: "woman", outfit: "robe", headwear: "veil"});
  const shot = scene({
    narration: "Pandora reaches toward the jar.",
    actors: [{id: "pandora", at: "center-left"}],
    props: [{id: "jar", kind: "jar", at: "center", scale: 0.65}],
    timeline: [{t: 1, do: "reach", who: "pandora", target: "jar", duration: 0.6}],
  });
  const paths = (t: number) => {
    const state = evaluate(shot, 600, t, {cast: {pandora: look}}).actors[0];
    const svg = renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
    const arms = [...svg.matchAll(/<path data-arm="(back|front)" d="([^"]+)"/g)];
    assert.deepEqual(arms.map(arm => arm[1]), ["back", "front"]);
    return arms[1][2];
  };
  assert.notEqual(paths(1), paths(1.3));
  assert.notEqual(paths(1.3), paths(1.6));
});

function rigMarkup(spec: Parameters<typeof Look.parse>[0], actor: object = {}, t = 1) {
  const look = Look.parse(spec);
  const shot = scene({actors: [{id: "figure", at: "center", ...actor}]});
  const state = evaluate(shot, 600, t, {cast: {figure: look}}).actors[0];
  return renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
}

test("myth wardrobes use distinct profile and garment details", () => {
  const examples = [
    [{rig: "woman", outfit: "sari", headwear: "mukut", hair: "long"},
      ["saree-drape", "mukut", "tilak", "braid", "necklace"]],
    [{rig: "man", outfit: "tunic", headwear: "mukut", hair: "bun"},
      ["dhoti", "angavastram", "topknot"]],
    [{rig: "woman", outfit: "robe", headwear: "laurel", hair: "curly"},
      ["chiton", "himation", "curls", "laurel"]],
    [{rig: "large", outfit: "armour", headwear: "winged-helmet", hair: "long", beard: true},
      ["norse-cloak", "braid", "buckle", "skin-bands"]],
  ] as const;
  for (const [look, details] of examples) {
    const svg = rigMarkup(look);
    for (const detail of ["profile", "ear", ...details]) assert.ok(svg.includes(`data-detail="${detail}"`), detail);
    assert.match(svg, /data-face="brow"/);
    assert.doesNotMatch(svg, /data-face="mouth"|NaN|<filter/);
  }
  assert.equal(rigMarkup(examples[3][0]).match(/data-detail="braid"/g)?.length, 2);
});

test("costume pieces sit over the richer rig in a kneeling pose", () => {
  const svg = rigMarkup({rig: "large", outfit: "armour", headwear: "winged-helmet", hair: "long", beard: true,
    costume: ["dress", "necklace", "veil"]}, {pose: "kneel"});
  assert.match(svg, /data-costume="necklace"/);
  assert.ok(svg.indexOf('data-costume="veil"') > svg.indexOf('data-detail="profile"'));
  assert.doesNotMatch(svg, /data-detail="norse-cloak"|data-detail="necklace"|NaN/);
});

test("horned, tusked and animal rigs render soft contours", () => {
  assert.match(rigMarkup({rig: "large", head: "bull"}), /data-detail="horn"/);
  assert.match(rigMarkup({rig: "large", head: "boar"}), /data-detail="tusk"/);
  for (const rig of ["goat", "horse", "ox", "deer", "wolf", "dog", "raven"]) {
    const svg = rigMarkup({rig});
    assert.match(svg, /paint-order="stroke fill"/, rig);
    assert.doesNotMatch(svg, /NaN|<filter/, rig);
  }
});

test("blinks last 120 ms on deterministic, actor-specific 3–6 second cycles", () => {
  const schedule = (id: string) => Array.from({length: 1440}, (_, frame) => frame)
    .filter(frame => blinkAt(id, frame / 48) < 0.5);
  const ann = schedule("ann");
  assert.deepEqual(ann, schedule("ann"));
  const ben = new Set(schedule("ben"));
  assert.ok(ann.length && ben.size);
  assert.ok(ann.some(frame => !ben.has(frame)));
  const period = 3 + 3 * actorSeed("ann");
  const onset = period * (1 - actorSeed("blink:ann"));
  assert.ok(period >= 3 && period <= 6);
  assert.ok(blinkAt("ann", onset + 0.06) < 1e-9);
  assert.equal(blinkAt("ann", onset + 0.121), 1);
  assert.ok(blinkAt("ann", onset + period + 0.06) < 1e-9);
});

test("idle rig markup changes deterministically and glints add at most one SVG node", () => {
  const look = Look.parse({rig: "woman", headwear: "crown", outfit: "robe", hair: "long"});
  const s = scene({actors: [{id: "ann", at: "left"}]});
  const state = at(s, 0).actors[0];
  const render = (t: number) => renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
  const still = render(0);
  assert.notEqual(still, render(0.32));
  assert.equal(still, render(0));
  const period = 7 + actorSeed("glint:ann") * 7;
  const glint = render(period * (1 - actorSeed("ann")) + 0.14);
  assert.match(glint, /data-detail="jewellery-glint"/);
  assert.doesNotMatch(still, /data-face="mouth"/);
  const nodes = (svg: string) => (svg.match(/<[a-z][a-zA-Z]*\b/g) ?? []).length;
  assert.equal(nodes(glint) - nodes(still), 1);
});
