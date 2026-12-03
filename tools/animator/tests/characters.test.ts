import {createElement, type ReactElement} from "react";
import {execFileSync} from "node:child_process";
import {mkdirSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {SceneFrame} from "../src/engine/Scene";
import {check} from "../src/spec/check";
import {propShape} from "../src/world/props";
import {createRequire} from "node:module";
import {Person} from "../src/rigs/Person";
import {palette} from "../src/world/palette";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Look, Scene} from "../src/spec/schema";
import {evaluate, standingFrame} from "../src/engine/timeline";
import {BODIES, POSES, extraArm, handWorld, joints, reachAngles} from "../src/rigs/body";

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

type MythFigure = {
  id: string; tradition: string; look: Record<string, unknown>;
  companions: string[]; equipment: string[]; scene: Record<string, unknown>;
};

function drawReviewedProp(kind: string, transform: string, t: number, key = kind) {
  const Draw = propShape(kind).Draw;
  return createElement("g", {key, transform, "data-prop": kind},
    createElement(Draw, {p: palette("aegean"), era: "ancient", t, open: () => 0}));
}

test("every myth figure and creature renders as SVG with its held regalia", () => {
  const figures = JSON.parse(execFileSync("python3", ["-c", `
import json
import director
import gods
catalog = director.manifest()
figures = []
for name, entry in gods.ICONOGRAPHY.items():
    look = gods.creature(name, rigs=catalog["rig_options"]["rigs"])
    look = look if look and "creature" in look else gods.apply(name, look or {"rig": "man"}, catalog["rig_options"])
    scene = {"id": name, "duration": 4, "narration": "", "actors": [], "props": [], "timeline": []}
    if "creature" not in look:
        scene["actors"].append({"id": name, "at": {"x": .5}, "scale": look.get("scale", 1.6 if look.get("giant") else 1)})
        gods.stage_iconography([scene], {name: look}, catalog["props"])
    equipment = [part for part in (look.get("item"), entry.get("offhand"), *entry.get("extra_items", [])) if part]
    figures.append({"id": name, "tradition": entry["tradition"], "look": look, "equipment": equipment,
                    "companions": entry.get("companions", []), "scene": scene})
print(json.dumps(figures))
`], {cwd: fileURLToPath(new URL("../../stickman/", import.meta.url)), encoding: "utf8"})) as MythFigure[];

  const time = 0.7, ground = 600, cards = new Map<string, ReactElement[]>();
  for (const figure of figures) {
    const {id, scene: raw, companions, tradition} = figure;
    const artwork: ReactElement[] = [];
    if (typeof figure.look.creature === "string") {
      artwork.push(drawReviewedProp(figure.look.creature, "translate(135 269) scale(.72)", time));
    } else {
      const shot = Scene.parse(raw);
      const look = Look.parse(figure.look);
      const state = evaluate(shot, ground, time, {cast: {[id]: look}});
      const actor = state.actors[0];
      const main = shot.actors[0].holding;
      assert.equal(actor.holding, main ?? null, id);
      const declared = shot.actors[0].extra_holding.filter(id => id !== null);
      assert.deepEqual([...state.extraHolders!.keys()], declared, id);
      const held = [main, ...declared].flatMap(pid => pid ? [state.props.get(pid)!.spec.kind] : []);
      assert.deepEqual(held, figure.equipment, id);
      const markup = renderToStaticMarkup(createElement(Person, {look, state: actor, p: palette("aegean"), t: time}));
      assert.equal([...markup.matchAll(/data-extra-head=/g)].length, look.heads - 1, id);
      assert.equal([...markup.matchAll(/data-extra-arm=/g)].length, look.extra_arms, id);
      const scale = look.heads === 10 || actor.scale > 1.5 ? 0.50 : 0.74;
      artwork.push(createElement("g", {key: id, transform: `translate(126 269) scale(${scale}) translate(${-actor.x} ${-ground})`},
        createElement(Person, {look, state: actor, p: palette("aegean"), t: time}),
        [...state.props.values()].map(prop => drawReviewedProp(prop.spec.kind,
          `translate(${prop.x} ${prop.base}) scale(${prop.scale})`, time, prop.spec.id))));
    }
    const winged = id === "perseus" ? [...companions, "pegasus"] : companions;
    winged.forEach((kind, index) => {
      const prop = ["huginn", "muninn"].includes(kind) ? "raven" : kind;
      const wide = kind.includes("chariot") || kind === "bifrost" || kind === "pegasus";
      const x = wide ? 154 : winged.length === 1 ? 205 : (index ? 219 + (index - 1) * 27 : 51);
      const y = (kind === "huginn" || kind === "muninn") ? 178 + (index - 1) * 35 : 280;
      const scale = wide ? 0.30 : 0.47;
      artwork.unshift(drawReviewedProp(prop, `translate(${x} ${y}) scale(${scale})`, time, kind));
    });
    const markup = renderToStaticMarkup(createElement("svg", null, artwork));
    assert.ok(markup.includes("<path") && !/NaN|Infinity|undefined/.test(markup), id);
    const row = cards.get(tradition) ?? [];
    const index = row.length, name = id.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
    row.push(createElement("g", {key: id, transform: `translate(${20 + index % 5 * 276} ${70 + Math.floor(index / 5) * 328})`},
      createElement("rect", {width: 268, height: 316, rx: 12, fill: "#faf5e9", stroke: "#e6dbc6"}),
      createElement("path", {d: "M14 274 H254", stroke: "#dfd2bc", strokeWidth: 1}),
      artwork,
      createElement("text", {x: 134, y: 300, fill: "#29394a", textAnchor: "middle", fontSize: 17}, name)));
    cards.set(tradition, row);
  }
  for (const [tradition, row] of cards) {
    const height = 94 + Math.ceil(row.length / 5) * 328;
    const svg = renderToStaticMarkup(createElement("svg",
      {xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 1412 ${height}`, width: 1412, height,
        fontFamily: "system-ui, sans-serif"},
      createElement("rect", {width: "100%", height: "100%", fill: "#efe5d2"}),
      createElement("text", {x: 24, y: 44, fill: "#29394a", fontSize: 29, fontWeight: 600},
        tradition[0].toUpperCase() + tradition.slice(1) + " mythology"),
      row));
    if (process.env.WRITE_ICONOGRAPHY_LINEUPS === "1") {
      const output = new URL("../../../ref-out/", import.meta.url);
      mkdirSync(output, {recursive: true});
      writeFileSync(new URL(`${tradition}.svg`, output), svg + "\n");
    }
  }
});

test("extra arms and their props follow the pose through strike and give", () => {
  const vishnu = Look.parse({rig: "man", extra_arms: 2});
  const shot = scene({
    actors: [{id: "vishnu", at: "center-left", holding: "chakra", extra_holding: [null, "conch", "mace"]},
      {id: "receiver", at: "center-right"}],
    props: [{id: "chakra", kind: "chakra", at: "center-left"},
      {id: "conch", kind: "shankha", at: "center-left"}, {id: "mace", kind: "mace", at: "center-left"}],
    timeline: [{t: 1, do: "strike", who: "vishnu", duration: 0.8},
      {t: 3, do: "give", who: "vishnu", to: "receiver", duration: 1}],
  });
  const cast = {vishnu, receiver: Look.parse({rig: "man"})};
  const handPositions = [0.5, 1.1, 1.45, 3.25, 3.6, 4.5].map(t => {
    const state = evaluate(shot, 600, t, {cast});
    const actor = state.actors[0];
    const j = joints(actor.body, actor.pose);
    const frame = standingFrame(actor, t);
    const tilt = frame.tilt * Math.PI / 180;
    const hit = (x: number, y: number) => ({x: frame.x + x * frame.sx * Math.cos(tilt) - y * frame.sy * Math.sin(tilt),
      y: frame.y + x * frame.sx * Math.sin(tilt) + y * frame.sy * Math.cos(tilt)});
    for (const [i, id] of ["conch", "mace"].entries()) {
      const prop = state.props.get(id)!;
      const hand = extraArm(j, i).hand;
      assert.equal(state.extraHolders?.get(id)?.id, "vishnu");
      const point = hit(hand.x, hand.y);
      assert.ok(Math.abs(prop.x - point.x) < 1e-6);
      assert.ok(Math.abs(prop.base - propShape(prop.spec.kind).height * prop.scale / 2 - point.y) < 1e-6);
    }
    const svg = renderToStaticMarkup(createElement(Person, {look: vishnu, state: actor, p: palette("aegean"), t}));
    assert.equal(svg.match(/data-extra-arm=/g)?.length, 2);
    if (t === 4.5) assert.equal(state.actors[1].holding, "chakra");
    return state.props.get("conch")!.x;
  });
  assert.ok(new Set(handPositions.map(Math.round)).size > 3);
});


test("human disguise removes deity adornments in the actual scene renderer", () => {
  const raw = {version: 1, fps: 24, cast: {odin: {rig: "elder", tradition: "norse", headwear: "hat",
    attachments: ["eye-patch"], aura: true}}, scenes: [
    {id: "disguise", duration: 3, setting: {id: "ancient-courtyard"},
      actors: [{id: "odin", at: "center", aura: true, eye_patch: true}],
      looks: {odin: {disguised: true, outfit: "coat", colour: "brown", headwear: "hood"}}},
  ]};
  const {episode, problems} = check(raw);
  assert.deepEqual(problems, []);
  const disguised = renderToStaticMarkup(createElement(SceneFrame, {episode: episode!, scene: episode!.scenes[0], frame: 24, fps: 24}));
  const revealed = renderToStaticMarkup(createElement(SceneFrame, {episode: episode!,
    scene: {...episode!.scenes[0], looks: {}}, frame: 24, fps: 24}));
  for (const feature of ['data-detail="eye-patch"', 'stop-color="#fff1bd"']) {
    assert.ok(revealed.includes(feature));
    assert.ok(!disguised.includes(feature));
  }
});
