import {gripPoint, WIELD} from "../src/engine/wield";
import {createElement, type ReactElement} from "react";
import {execFileSync} from "node:child_process";
import {mkdirSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {SceneFrame} from "../src/engine/Scene";
import {check} from "../src/spec/check";
import {propShape} from "../src/world/props";
import {createRequire} from "node:module";
import {svgBounds} from "./svg-bounds";
import {PatternContext, PatternDefs} from "../src/style/patterns";
import {Person} from "../src/rigs/Person";
import {actorSeed, blinkAt} from "../src/engine/life";

import {cloth, mix, palette} from "../src/world/palette";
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
  // A sword is held by its hilt: the grip point, not the middle, is in the hand.
  const blade = later.props.get("blade")!;
  const grip = gripPoint(WIELD.sword, blade, propShape("sword").height * blade.scale);
  assert.ok(Math.hypot(grip.x - hand.x, grip.y - hand.y) < 1e-6);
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

test("a front portrait keeps both eyes visible and follows the recorded speech", () => {
  const look = Look.parse({rig: "woman", outfit: "sari", hair: "bun"});
  const shot = scene({actors: [{id: "ann", at: "center", view: "front", facing: "left"}],
    speaker: "ann", voice_levels: [0, 0, 0, 1, 1, 1, 1, 0]});
  const markup = (t: number) => renderToStaticMarkup(createElement(Person,
    {look, state: evaluate(shot, 600, t, {cast}).actors[0], p: palette("aegean"), t}));
  const rest = markup(0);
  assert.match(rest, /data-view="front"/);
  assert.equal([...rest.matchAll(/data-detail="front-eye"/g)].length, 2);
  assert.doesNotMatch(rest, /data-detail="profile"/);
  assert.match(markup(5 / 24), /data-detail="front-mouth"[^>]*><g>/);
});

test("a view cue switches directly from profile to a straight-on face", () => {
  const look = Look.parse({rig: "man", outfit: "tunic", beard: true, glasses: true});
  const shot = scene({actors: [{id: "figure", at: "center", view: "profile"}],
    timeline: [{t: 1, do: "turn-to-view", who: "figure", view: "front"}]});
  const markup = (t: number) => renderToStaticMarkup(createElement(Person,
    {look, state: evaluate(shot, 600, t, {cast: {figure: look}}).actors[0], p: palette("aegean"), t}));

  assert.match(markup(1 - 1 / 24), /data-detail="profile"/);
  assert.doesNotMatch(markup(1 - 1 / 24), /data-detail="front-eye"/);
  for (const t of [1, 1 + 1 / 24, 1.5, 2]) {
    const svg = markup(t);
    assert.match(svg, /data-view="front"/);
    assert.equal([...svg.matchAll(/data-detail="frontal-head"/g)].length, 1);
    assert.equal([...svg.matchAll(/data-detail="front-eye"/g)].length, 2);
    assert.doesNotMatch(svg, /data-detail="profile"/);
  }
  assert.match(rigMarkup(look, {view: "front"}), /data-view="front"/);
});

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
    scene = {"id": name, "duration": 4, "narration": "Vishnu rides Garuda." if name == "vishnu" else "", "actors": [], "props": [], "timeline": []}
    if "creature" not in look:
        scene["actors"].append({"id": name, "at": {"x": .5}, "scale": look.get("scale", 1.6 if look.get("giant") else 1)})
        gods.stage_iconography([scene], {name: look}, catalog["props"])
    equipment = [part for part in (look.get("item"), entry.get("offhand"), *entry.get("extra_items", [])) if part]
    figures.append({"id": name, "tradition": entry["tradition"], "look": look, "equipment": equipment,
                    "companions": entry.get("companions", []), "scene": scene})
print(json.dumps(figures))
`], {cwd: fileURLToPath(new URL("../../stickman/", import.meta.url)), encoding: "utf8"})) as MythFigure[];

  const time = 0.7, ground = 600, cards = new Map<string, ReactElement[]>();
  assert.equal(figures.length, 55);
  for (const figure of figures) {
    const {id, scene: raw, companions, tradition} = figure;
    const artwork: ReactElement[] = [];
    const p = palette("aegean");
    const fabric = tradition === "indian" ? "Indian" : tradition === "greek" ? "Greek" : "Norse";
    let height: number;
    let actorScale = 0.74;
    let swatches: React.ComponentProps<typeof PatternDefs>["swatches"] = [];
    if (typeof figure.look.creature === "string") {
      height = propShape(figure.look.creature).height * 0.72;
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
      const scale = actor.scale > 1.5 ? 0.50 : 0.74;
      actorScale = scale;
      height = (actor.body.thigh + actor.body.shin + actor.body.torso + 2 * actor.body.headRy + actor.body.neck) * actor.scale * scale;
      const role = look.role;
      const top = cloth(p, look.colour), accent = cloth(p, look.accent);
      swatches = [{role, part: "body", baseColor: top}, {role, part: "body", baseColor: mix(top, p.shadow, 0.3)},
        {part: "skirt", baseColor: top}, {part: "skirt", baseColor: accent}, {part: "band", baseColor: accent}];
      artwork.push(createElement("g", {key: id, transform: `translate(126 269) scale(${scale}) translate(${-actor.x} ${-ground})`},
        [...state.props.values()].filter(prop => prop.spec.id === actor.seat).map(prop => drawReviewedProp(prop.spec.kind,
          `translate(${prop.x} ${prop.base}) scale(${prop.scale})`, time, prop.spec.id)),
        createElement(PatternContext.Provider, {value: {tradition: fabric, scope: id}},
          createElement(Person, {look, state: actor, p, t: time})),
        [...state.props.values()].filter(prop => prop.spec.id !== actor.seat).map(prop => drawReviewedProp(prop.spec.kind,
          `translate(${prop.x} ${prop.base}) scale(${prop.scale})`, time, prop.spec.id))));
    }
    const winged = id === "perseus" ? [...companions, "pegasus"] : companions.filter(kind => kind !== "garuda-mount");
    winged.forEach((kind, index) => {
      const prop = ["huginn", "muninn"].includes(kind) ? "raven" : kind;
      const wide = kind.includes("chariot") || kind === "bifrost" || kind === "pegasus";
      const x = wide ? 154 : winged.length === 1 ? 205 : (index ? 219 + (index - 1) * 27 : 51);
      const y = (kind === "huginn" || kind === "muninn") ? 178 + (index - 1) * 35 : 269;
      const scale = ["nandi", "buffalo"].includes(kind) ? actorScale : wide ? 0.30 : 0.47;
      artwork.unshift(drawReviewedProp(prop, `translate(${x} ${y}) scale(${scale})`, time, kind));
    });
    const markup = renderToStaticMarkup(createElement("svg", null, artwork));
    assert.ok(markup.includes("<path") && !/NaN|Infinity|undefined/.test(markup), id);
    const bounds = svgBounds(markup);
    const width = bounds.right - bounds.left, drawnHeight = bounds.bottom - bounds.top;
    assert.ok(width > 0 && width <= height * 2.6 && drawnHeight > 0 && drawnHeight <= height * 1.8,
      `${id}: ${width.toFixed(1)} × ${drawnHeight.toFixed(1)} exceeds the drawing limits for height ${height.toFixed(1)}`);
    if (id === "garuda") assert.doesNotMatch(markup, /data-prop="garuda-mount"/);
    if (id === "vishnu") assert.equal(markup.match(/data-prop="garuda-mount"/g)?.length, 1);
    if (id === "hades") assert.equal(markup.match(/data-detail="cerberus-head"/g)?.length, 3);
    if (id === "agni") assert.equal(markup.match(/data-detail="flame-crown"/g)?.length, 2);
    const fit = Math.min(1, 248 / width, 250 / drawnHeight);
    const position = `translate(${134 - (bounds.left + bounds.right) / 2 * fit} ${270 - bounds.bottom * fit}) scale(${fit})`;
    const row = cards.get(tradition) ?? [];
    const index = row.length, name = id.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
    row.push(createElement("g", {key: id, transform: `translate(${20 + index % 5 * 276} ${70 + Math.floor(index / 5) * 328})`},
      createElement("rect", {width: 268, height: 316, rx: 12, fill: "#faf5e9", stroke: "#e6dbc6"}),
      createElement("path", {d: "M14 274 H254", stroke: "#dfd2bc", strokeWidth: 1}),
      createElement("defs", null, createElement(PatternDefs, {tradition: fabric, scope: id, swatches, architecture: false})),
      createElement("g", {transform: position}, artwork),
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

test("extra heads blink in sync and figures wear plain cloth, not the costume pattern", () => {
  const look = Look.parse({rig: "man", outfit: "robe", tradition: "indian", heads: 10, extra_arms: 6});
  const actor = at(scene({actors: [{id: "ann", at: "center"}]}), 0).actors[0];
  const p = palette("aegean");
  const draw = (t: number) => renderToStaticMarkup(createElement(PatternContext.Provider,
    {value: {tradition: "Indian", scope: "deity"}},
    createElement(Person, {look, state: actor, p, t})));
  const open = draw(0);
  const blinkTime = (3 + 3 * actorSeed("ann")) * (1 - actorSeed("blink:ann")) + 0.06;
  const eyeOpacities = (svg: string) => [...svg.matchAll(/data-face="eye"><g opacity="([^"]+)"/g)]
    .map(match => Number(match[1]));
  assert.deepEqual(eyeOpacities(open), Array(10).fill(1));
  assert.deepEqual(eyeOpacities(draw(blinkTime)), Array(10).fill(0));
  assert.equal(open.match(/data-extra-arm="\d"/g)?.length, 6);
  // Printed motifs read as flowers on figures (2026-12-08): cloth is plain even where a pattern scope is set.
  assert.doesNotMatch(open, /url\(#deity-/);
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
  for (const feature of ['data-detail="eye-patch"', 'data-detail="divine-halo"']) {
    assert.ok(revealed.includes(feature));
    assert.ok(!disguised.includes(feature));
  }
});
