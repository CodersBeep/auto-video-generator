import {headlineStart} from "../src/engine/Episode";
import {Episode, Scene, type Tradition} from "../src/spec/schema";
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {gradeForTime} from "../src/engine/Finish";
import {check, manifest} from "../src/spec/check";
import {propPoint} from "../src/engine/layout";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {Sky} from "../src/world/kit";
import {AMBIENT, Ambient} from "../src/world/ambient";
import {ADDITIONAL_ROOMS} from "../src/world/furnishings";
import {ROOMS, ROOM_TRADITIONS, RoomView} from "../src/world/rooms";
import {Recipe} from "../src/world/recipe";

import {cameraAt, episodeShots, layerCamera, layerTransform} from "../src/engine/camera";
import {evaluate} from "../src/engine/timeline";
import {propEra, propShape} from "../src/world/props";
import {recolour} from "../src/world/icon";
import {palette} from "../src/world/palette";
import {setting} from "../src/world/settings";
import {HeadlineGraphic} from "../src/engine/Headline";
import {SceneFrame, sceneGround} from "../src/engine/Scene";
import {savedEpisode, savedScene} from "./saved-episode";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const episode = (scene: object, extra: object = {}) => ({
  cast: {ann: {rig: "woman"}}, scenes: [{id: "s", duration: 3, ...scene}], ...extra,
});

test("manifest.json matches what the library can draw", () => {
  const saved = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf-8"));
  assert.deepEqual(saved, JSON.parse(JSON.stringify(manifest())), "run npm run manifest");
});

test("the finishing grade follows the setting's time of day", () => {
  const day = gradeForTime("day");
  const dusk = gradeForTime("dusk");
  const night = gradeForTime("night");

  assert.equal(day.tint, "#ffe2bc");
  assert.deepEqual(gradeForTime("dawn"), dusk);
  assert.equal(dusk.tint, "linear-gradient(155deg, #ffc38e, #d695b5)");
  assert.equal(night.tint, "#92b6eb");
  assert.ok((night.desaturation ?? 0) > 0);
  assert.ok((night.shadowLift ?? 0) > 0);
  assert.equal(day.desaturation, undefined);
  assert.equal(dusk.shadowLift, undefined);
});

test("divine aura flags survive episode validation on cast and props", () => {
  const result = check(episode({
    setting: {id: "mountains", time: "night"},
    actors: [{id: "ann", at: "left"}],
    props: [{id: "cart", kind: "chariot", at: "center", aura: true}],
  }, {cast: {ann: {rig: "woman", aura: true}}}));

  assert.deepEqual(result.problems, []);
  assert.equal(result.episode?.cast.ann.aura, true);
  assert.equal(result.episode?.scenes[0].props[0].aura, true);

  const plain = check(episode({props: [{id: "cart", kind: "chariot", at: "center", aura: false}]}));
  assert.deepEqual(plain.problems, []);
  assert.equal(plain.episode?.cast.ann.aura, undefined);
  assert.equal(plain.episode?.scenes[0].props[0].aura, false);

  const invalid = check(episode({props: [{id: "cart", kind: "chariot", at: "center", aura: "true"}]},
    {cast: {ann: {rig: "woman", aura: 1}}}));
  assert.ok(invalid.problems.some((problem) => problem.startsWith("cast.ann.aura:")));
  assert.ok(invalid.problems.some((problem) => problem.startsWith("scenes.0.props.0.aura:")));
});

test("people cannot stand on water but can stand on a boat or fly", () => {
  const wet = check(episode({setting: {id: "sea"}, actors: [{id: "ann", at: "center"}]}));
  assert.ok(wet.problems.some((p) => p.includes("stand on water")), wet.problems.join("\n"));
  const aboard = check(episode({setting: {id: "sea"}, props: [{id: "b", kind: "boat", at: "center"}],
    actors: [{id: "ann", at: "center", on: "b"}]}));
  assert.deepEqual(aboard.problems, []);
  const flying = check(episode({setting: {id: "sea"}, actors: [{id: "ann", at: {x: 0.5, y: 0.4}, pose: "fly"}]}));
  assert.deepEqual(flying.problems, []);
});

test("props must belong to the setting's time", () => {
  const phone = check(episode({setting: {id: "ancient-courtyard"}, props: [{id: "p", kind: "phone", at: "center"}]}));
  assert.ok(phone.problems.some((p) => p.includes("does not exist in the time")), phone.problems.join("\n"));
  const wrongEra = check(episode({setting: {id: "city"}, props: [{id: "s", kind: "sword", at: "center", era: "modern"}]}));
  assert.ok(wrongEra.problems.some((p) => p.includes("no modern version")), wrongEra.problems.join("\n"));
  assert.equal(propEra("boat", undefined, ["ancient"]), "ancient");
  assert.equal(propEra("boat", undefined, ["modern", "future"]), "modern");
});

test("heavy props sink in water", () => {
  const sunk = check(episode({setting: {id: "sea"}, props: [{id: "c", kind: "chest", at: "center"}]}));
  assert.ok(sunk.problems.some((p) => p.includes("would sink")));
});

test("icon props need their SVG and icons take the palette's colours", () => {
  const missing = check(episode({setting: {id: "desert"}, props: [{id: "c", kind: "icon", icon: "camel", at: "center"}]}));
  assert.ok(missing.problems.some((p) => p.includes("icon prop")));
  const svg = '<path fill="#ff0000" stroke="#000000" d="M0 0"/>';
  const out = recolour(svg, palette("aegean"));
  assert.ok(!out.includes("#ff0000") && !out.includes("stroke"), out);
});

test("graphic scenes need no setting", () => {
  const graphic = check(episode({graphic: {type: "stat", items: [{label: "500", value: "sacks"}]}}));
  assert.deepEqual(graphic.problems, []);
});

test("myth terrain and the plum hall are available as walkable settings", () => {
  const places = ["snowy-mountain-path", "mount-meru", "desert-fortress", "plum-royal-hall", "chariot-battlefield"];
  for (const id of places) {
    const result = check(episode({setting: {id}, actors: [{id: "ann", at: "left"}]}));
    assert.deepEqual(result.problems, [], id);
    assert.equal(result.episode?.scenes[0].setting.id, id);
    assert.equal(setting(id).ground, 620);
  }
  assert.match(setting("snowy-mountain-path").description, /Himalaya.*final journey/);
  assert.match(setting("mount-meru").description, /snow cap/);
});

test("war and tribute props validate in an ancient scene", () => {
  const kinds = ["broken-chariot-wheel", "gold-table", "war-banner", "army-silhouette", "mace", "bow", "conch"];
  const result = check(episode({
    setting: {id: "chariot-battlefield"},
    props: kinds.map((kind, i) => ({id: `prop-${i}`, kind, at: "center"})),
  }));
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.episode?.scenes[0].props.map(({kind}) => kind), kinds);
  assert.equal(propEra("army-silhouette", undefined, ["modern"]), null);
});

test("a horse-drawn chariot carries a standing rider on the original deck anchors", () => {
  const kind = "horse-drawn-chariot";
  assert.deepEqual(propShape(kind).parts, propShape("chariot").parts);
  const result = check(episode({
    setting: {id: "chariot-battlefield"},
    props: [{id: "ride", kind, at: "left", facing: "left", scale: 1.2}],
    actors: [{id: "ann", at: "left", on: "ride", pose: "stand"}],
    timeline: [{t: 0, do: "move", who: "ride", to: "right", duration: 2, ease: "linear"}],
  }));
  assert.deepEqual(result.problems, []);
  const scene = result.episode!.scenes[0];
  for (const [time, x] of [[0, 300], [1, 640], [2, 980]]) {
    const state = evaluate(scene, 620, time);
    const chariot = state.props.get("ride")!;
    const [rider] = state.actors;
    assert.equal(chariot.x, x);
    assert.deepEqual({x: rider.x, y: rider.y}, propPoint(chariot, "deck"));
  }
});
test("celestial chariot is a rideable prop with a broad wheel and deck and seat anchors", () => {
  const shape = propShape("celestial-chariot");
  assert.ok(shape.carriesRiders && shape.coversRiders);
  assert.ok(shape.parts.seat.y < shape.parts.deck.y);
  const markup = renderToStaticMarkup(createElement("svg", null, createElement(shape.Draw, {p: palette("aegean"), era: "ancient", open: () => 0, t: 0})));
  assert.match(markup, /<circle r="43"/);
  assert.match(markup, /M-34 0 H34/);
});

test("shared sky paints large concentric discs for night, day and dusk", () => {
  for (const time of ["night", "day", "dusk"]) {
    const markup = renderToStaticMarkup(createElement("svg", null, createElement(Sky, {p: palette("aegean"), time, t: 0, id: "test"})));
    const radius = time === "night" ? 108 : 93;
    for (const r of [radius, radius + 15, radius + 34]) assert.match(markup, new RegExp(`cx="960"[^>]+r="${r}"`));
    assert.doesNotMatch(markup, /cx="976"/);
  }
});

test("an extreme wide opener keeps the landscape in frame until the first cut", () => {
  const {episode: parsed, problems} = check(episode({
    setting: {id: "mountains"}, actors: [{id: "ann", at: "left"}],
    camera: [{t: 0, shot: "extreme-wide"}, {t: 2, shot: "medium", on: "ann", ease: "cut"}],
  }));
  assert.deepEqual(problems, []);
  const s = parsed!.scenes[0];
  const zoom = (t: number) => cameraAt(s, evaluate(s, 620, t), t).zoom;
  assert.equal(zoom(0), 0.65);
  assert.ok(zoom(1.9) < 0.7);
  assert.ok(zoom(2) > 1);
});

test("saved chapter headlines use large white type and hold between their slide and fade", () => {
  for (const title of ["HE REFUSES", "DHARMA REVEALED", "A DIVINE TRIAL"]) {
    const scenes = savedEpisode.scenes.filter(scene => scene.sequence?.headline === title);
    const sequence = scenes[0]?.sequence;
    assert.ok(sequence?.subline);
    const render = (elapsed: number, remaining: number, t: number) => renderToStaticMarkup(createElement(HeadlineGraphic,
      {title, subline: sequence.subline, elapsed, remaining, fadeOut: 0.5, t, height: 1080}));
    const starting = render(0, 5, 0);
    const held = render(2, 3, 0);
    const fading = render(2, 0.5, 0.25);
    assert.match(starting, /opacity:0;transform:translateX\(-30px\)/);
    assert.match(held, /opacity:1;transform:translateX\(0px\)/);
    assert.match(held, /radial-gradient.*color:#fff/);
    assert.match(held, /font-size:60px[^>]*>[^<]+<\/div><svg[^>]*color:#ffd36a/);
    assert.match(held, /font-size:60px;font-weight:900/);
    assert.match(held, /font-size:26px;font-weight:800/);
    assert.ok(held.includes(title));
    assert.match(fading, /opacity:0\.5;/);
    assert.match(render(2, 0.5, 0.5), /opacity:0;/);
  }
});

test("the saved glowing chariot paints its riders between the canopy and front rail", () => {
  const {scene, context} = savedScene("s28");
  const markup = renderToStaticMarkup(createElement(SceneFrame, {episode: savedEpisode, scene, context,
    frame: Math.round(savedEpisode.fps * 0.7), fps: savedEpisode.fps}));
  const canopy = markup.indexOf('data-stage-element="prop-celestial-chariot-back"');
  const driver = markup.indexOf('data-stage-element="actor-indra"');
  const rider = markup.indexOf('data-stage-element="actor-yudhishthira"');
  const rail = markup.indexOf('data-stage-element="prop-celestial-chariot"');
  assert.ok(canopy > 0 && canopy < driver && canopy < rider && driver < rail && rider < rail);
  assert.match(markup.slice(canopy, driver), /M-116 -210/);
  assert.match(markup.slice(rail), /M-122 -64/);
});

test("the saved reveal stops emitting the old form's SVG once the pillar clears", () => {
  const {scene, context} = savedScene("s26");
  const render = (t: number) => renderToStaticMarkup(createElement(SceneFrame,
    {episode: savedEpisode, scene, context, frame: Math.ceil(t * savedEpisode.fps), fps: savedEpisode.fps}));
  assert.match(render(1), /data-stage-element="actor-dog"/);
  assert.doesNotMatch(render(4.1), /data-stage-element="actor-dog"/);
  assert.match(render(4.1), /data-stage-element="actor-dharma" opacity="1"/);
});

test("the saved reveal headline begins on the reveal line and the opening title stays readable", () => {
  const sequence = {id: "chariot-and-dharma", purpose: "The choice and reveal", cast: [],
    headline: "DHARMA REVEALED", subline: "THE FAITHFUL DOG WAS HIS FATHER"};
  const scenes = [
    Scene.parse({id: "s10", duration: 6, setting: {id: "snowy-mountain-path"}, sequence,
      narration: "Indra's chariot arrives to carry Yudhishthira to heaven, but he refuses to board without the dog."}),
    Scene.parse({id: "s11", duration: 6, setting: {id: "snowy-mountain-path"}, sequence, transition_in: "continue",
      narration: "The stray dog transforms into Dharma, the god of righteousness, his father, and praises him."}),
  ];
  assert.equal(headlineStart(scenes, 0, 1), 1);
  scenes[0].sequence = {...sequence, headline: "A DIVINE TEST", headline_at: "s11"};
  assert.equal(headlineStart(scenes, 0, 1), 1);
  const markup = renderToStaticMarkup(createElement(HeadlineGraphic, {title: "He Chose a Dog Over Paradise",
    opening: true, elapsed: 0, remaining: 3, fadeOut: 0.35, height: 1080, t: 2}));
  assert.match(markup, /top:37%;left:7%/);
  assert.match(markup, /linear-gradient.*opacity:1.*color:#fff/);
  assert.match(markup, /font-size:84px;font-weight:900/);
});

test("camera moves put sky, hills, actors and the near frame at increasing depths", () => {
  const cam = {cx: 840, cy: 460, zoom: 2};
  const depths = [0, 0.25, 0.5, 1, 1.5];
  const layers = depths.map(depth => layerCamera(cam, depth));
  assert.deepEqual(layers.map(layer => layer.cx), [680, 720, 760, 840, 920]);
  assert.deepEqual(layers.map(layer => layer.zoom), [1.25, 1.4375, 1.625, 2, 2.375]);
  assert.deepEqual(layers[3], cam);
  const forest = setting("forest").Draw;
  const markup = renderToStaticMarkup(createElement(forest, {p: palette("aegean"), time: "day", t: 0, cam, children: null}));
  for (const depth of [0, 0.2, 0.5, 1, 1.5]) assert.ok(markup.includes(layerTransform(cam, depth)));
  assert.match(markup, /fo-h1/);
  assert.match(markup, /feGaussianBlur/);
});

test("ambient particles suit the setting, time and recipe terrain", () => {
  const cam = {cx: 640, cy: 360, zoom: 1};
  const draw = (setting: string, time = "day", recipe?: ReturnType<typeof Recipe.parse>, weather?: string) =>
    renderToStaticMarkup(createElement(Ambient, {setting, time, recipe, weather, t: 1, p: palette("aegean"), cam}));
  const kinds = (markup: string) => Array.from(markup.matchAll(/data-ambient="([^"]+)"/g), match => match[1]);
  assert.deepEqual(kinds(draw("forest")), ["motes", "birds", "leaves"]);
  assert.deepEqual(kinds(draw("forest", "night")), ["motes", "fireflies", "leaves"]);
  assert.deepEqual(kinds(draw("forest", "day", undefined, "wind")), ["motes", "birds"]);
  assert.deepEqual(kinds(draw("mountains")), ["snow", "birds"]);
  assert.deepEqual(kinds(draw("desert")), ["sand"]);
  assert.deepEqual(kinds(draw("norse-hall", "night")), ["embers", "motes"]);
  assert.deepEqual(kinds(draw("plain")), []);
  assert.deepEqual(kinds(draw("forest", "night", Recipe.parse({structure: "hall", fire: "hearth"}))), ["motes", "embers"]);
  assert.deepEqual(kinds(draw("plain", "day", Recipe.parse({structure: "land", terrain: "snow"}))), ["birds", "snow"]);
});

test("ambient SVG stays within 65 nodes, and a campfire adds three animated nodes", test => {
  const p = palette("aegean");
  const cam = {cx: 640, cy: 360, zoom: 1};
  const count = (markup: string) => (markup.match(/<[a-z][a-zA-Z]*\b/g) ?? []).length;
  let peak = 0;
  for (const setting of Object.keys(AMBIENT)) {
    for (const time of ["day", "dusk", "night"]) {
      for (const t of [0, 4, 16, 24]) {
        const markup = renderToStaticMarkup(createElement(Ambient, {setting, time, t, cam, p}));
        peak = Math.max(peak, count(markup));
      }
    }
  }
  const recipe = Recipe.parse({structure: "temple", fire: "hearth", terrain: "snow", features: ["trees"]});
  const denseRecipe = renderToStaticMarkup(createElement(Ambient,
    {setting: "plain", recipe, time: "dusk", t: 4, cam, p}));
  peak = Math.max(peak, count(denseRecipe));
  test.diagnostic(`Peak sampled ambient layer count: ${peak}`);
  assert.ok(peak <= 65, `ambient layers emitted ${peak} nodes`);
  const fire = propShape("campfire").Draw;
  const render = (t: number) => renderToStaticMarkup(createElement(fire, {t, p, era: "ancient", open: () => 0}));
  const before = render(0);
  const after = render(0.3);
  assert.equal(count(before), 17);
  const light = (svg: string) => svg.match(/<ellipse data-detail="firelight"[^>]*>/)?.[0];
  assert.ok(light(before));
  assert.notEqual(light(before), light(after));
  assert.equal((after.match(/data-detail="fire-smoke"/g) ?? []).length, 2);
  assert.equal(before, render(0));
});


test("static SVG matches on both sides of a held-shot continue boundary", () => {
  const held = {duration: 4, sequence: {id: "woods", purpose: "hold", cast: ["ann"]}, setting: {id: "forest", time: "night"}, actors: [{id: "ann", at: "center"}]};
  const ep = Episode.parse({cast: {ann: {rig: "woman", hair: "long", headwear: "crown"}}, scenes: [
    {id: "first", ...held}, {id: "next", ...held, transition_in: "continue"},
  ]});
  const contexts = episodeShots(ep, sceneGround);
  const render = (index: number, frame: number) => renderToStaticMarkup(createElement(SceneFrame,
    {episode: ep, scene: ep.scenes[index], context: contexts[index], fps: ep.fps, frame}));
  const boundary = render(0, 4 * ep.fps);
  assert.equal(render(1, 0), boundary);
  assert.notEqual(render(1, 1), boundary);
  assert.equal(render(1, 0), boundary);
});

test("scenery settings render reusable vectors at distinct depths in all four lights", () => {
  const cam = {cx: 780, cy: 410, zoom: 1.4};
  const catalog = manifest().settings;
  const times = ["dawn", "day", "dusk", "night"];
  const landscapes = ["kailash", "norse-pine-forest", "greek-grove", "hill-road", "desert-road", "snowfield-road", "rocky-coast"];
  const upgrades = ["snowy-mountain-path", "mountains", "jotunheim", "olympus", "ashram", "forest",
    "riverbank", "sky", "sea", "sea-from-above"];
  for (const id of [...landscapes, ...upgrades]) {
    assert.ok(catalog[id].name && catalog[id].description && catalog[id].tags?.length, id);
    const draw = (time: string) => renderToStaticMarkup(createElement("svg", {xmlns: "http://www.w3.org/2000/svg"},
      createElement(setting(id).Draw, {p: palette("aegean"), time, t: 2, cam, children: null})));
    const lights = times.map(time => {
      const svg = draw(time);
      const symbols = [...svg.matchAll(/<symbol id="(scenery-[^"]+)"[^>]*>(.*?)<\/symbol>/g)];
      assert.ok(symbols.length, id);
      for (const [, symbolId] of symbols) assert.ok(svg.includes(`href="#${symbolId}"`), id);
      if (landscapes.includes(id)) {
        for (const depth of [0.08, 0.14, 0.28, 0.14 + 0.27, 1, 1.16]) {
          assert.ok(svg.includes(layerTransform(cam, depth)), `${id}, depth ${depth}`);
        }
      }
      return symbols.map(symbol => [...symbol[2].matchAll(/fill="(#[0-9a-f]{6})"/g)].map(fill => fill[1]).join()).join();
    });
    assert.equal(new Set(lights).size, times.length, id);
    assert.equal(draw("day"), draw("day"), id);
  }
  for (const [id, tradition] of [["kailash", "Indian"], ["norse-pine-forest", "Norse"], ["greek-grove", "Greek"]]) {
    assert.deepEqual(catalog[id].traditions, [tradition]);
  }
  const readme = readFileSync(path.join(root, "public/scenery/README.md"), "utf-8");
  for (const pack of ["nashki-fantasy-world", "kenney-background-elements", "kenney-background-elements-redux", "glitch-alpine-svg"]) {
    assert.ok(readme.includes(`(${pack}/`), pack);
  }
});

const roomCamera = {cx: 640, cy: 360, zoom: 1};

function roomSvg(room: string, tradition: Tradition, seed = "review-sequence", time = "day", empty = false, t = 0) {
  return renderToStaticMarkup(createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg", width: 1280, height: 720, viewBox: "0 0 1280 720",
  }, createElement(RoomView, {
    room, tradition, place: "village", seed, time, empty, t, p: palette("aegean"), cam: roomCamera, children: null,
  })));
}

test("all room traditions have furnished SVG stills with a clear staging floor", () => {
  const output = process.env.ROOM_STILLS_DIR;
  if (output) mkdirSync(output, {recursive: true});
  for (const room of Object.keys(ROOMS)) {
    const variants = ROOM_TRADITIONS.map(tradition => {
      const svg = roomSvg(room, tradition);
      const label = `${room}/${tradition}`;
      assert.ok((svg.match(/data-detail=/g) ?? []).length >= 8, label);
      assert.match(svg, /data-furnishings="wall"/, label);
      assert.match(svg, /data-furnishings="floor"/, label);
      const furniture = [...svg.matchAll(/<use[^>]*data-zone="(left|right)"[^>]*transform="translate\((\d+) (\d+)\) scale\(([\d.]+)\)"/g)];
      assert.ok(furniture.length >= (room === "garden" ? 5 : 6), label);
      for (const [, side, x, y, scale] of furniture) {
        const edge = Number(x) + 90 * Number(scale) * (side === "left" ? 1 : -1);
        assert.ok(side === "left" ? edge < 225 : edge > 1055, label);
        assert.ok(Number(y) < 600, label);
      }
      const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
      assert.equal(new Set(ids).size, ids.length, label);
      for (const [, reference] of svg.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(reference), `${label}: ${reference}`);
      if (output) writeFileSync(path.join(output, `${room}-${tradition.toLowerCase()}.svg`), svg);
      return svg;
    });
    assert.equal(new Set(variants).size, ROOM_TRADITIONS.length, room);
  }
});

test("room dressing varies by sequence, stays static between frames, and follows daylight", () => {
  const furnishings = (svg: string) => svg.match(/<use[^>]*data-detail=[^>]*>/g);
  const hall = roomSvg("feast-hall", "Norse", "first");
  assert.match(hall, /data-seating-line="225 620 1055 620"/);
  assert.match(hall, /data-detail="horn"/);
  assert.deepEqual(furnishings(hall), furnishings(roomSvg("feast-hall", "Norse", "first", "day", false, 3)));
  assert.notDeepEqual(furnishings(hall), furnishings(roomSvg("feast-hall", "Norse", "second")));
  assert.doesNotMatch(hall, /id="room-sconce-/);
  assert.match(roomSvg("feast-hall", "Norse", "first", "night"), /id="room-sconce-/);
  assert.doesNotMatch(roomSvg("treasury", "Indian", "first", "day", true), /data-detail="(?:coffer|jewels)"/);
});

test("manifest advertises the nine additional rooms in all four traditions", () => {
  for (const room of Object.keys(ADDITIONAL_ROOMS)) {
    assert.deepEqual(manifest().rooms[room].traditions, ROOM_TRADITIONS);
    assert.equal(manifest().rooms[room].outdoor, false);
  }
});

test("resting furniture draws a visible support aligned with the actor", () => {
  const kinds = ["indian-throne", "indian-cushion", "indian-bed", "greek-stool", "greek-kline",
    "norse-throne", "norse-bench", "plain-stool", "rest-rock", "rest-log"];
  for (const kind of kinds) {
    const pose = kind.endsWith("bed") ? "lie" : kind.endsWith("cushion") ? "sit-ground" : "sit";
    const result = check(episode({
      setting: {id: "palace"},
      actors: [{id: "ann", at: "center", pose, on: "support"}],
      props: [{id: "support", kind, at: "center"}],
    }));
    assert.deepEqual(result.problems, [], kind);
    const ep = result.episode!;
    const shot = ep.scenes[0];
    const ground = sceneGround(shot);
    const state = evaluate(shot, ground, 0, {cast: ep.cast});
    const support = state.props.get("support")!;
    assert.equal(state.actors[0].x, propPoint(support, "seat").x, kind);
    const markup = renderToStaticMarkup(createElement(propShape(kind).Draw,
      {p: palette(ep.palette), era: "ancient", t: 0, open: () => 0}));
    assert.match(markup, /<(rect|path|ellipse)\b/, kind);
  }
});

test("myth rooms draw their furnishings and period architecture without actors", () => {
  const hall = roomSvg("feast-hall", "Norse");
  assert.match(hall, /data-detail="smoke-hole"/);
  assert.match(hall, /data-detail="wall-shield"/);
  assert.doesNotMatch(hall, /id="fh-w\d/);
  const bedchamber = roomSvg("bedchamber", "Greek");
  assert.match(bedchamber, /data-detail="bed"/);
  assert.match(bedchamber, /data-detail="robe-peg-rail"/);
  assert.match(roomSvg("hermitage", "Indian"), /data-detail="scroll-shelf"/);
});

test("flat cut-out worlds render and are offered to the director", () => {
  const ids = ["milk-ocean", "sky-clouds", "svarga-flat", "forest-dark", "cosmic-void", "asura-camp"];
  const saved = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf-8"));
  const p = palette("aegean");
  for (const id of ids) {
    assert.ok(saved.settings[id]?.description, `${id} is in the catalog`);
    for (const time of ["day", "dusk", "night"]) {
      const Draw = setting(id).Draw;
      const html = renderToStaticMarkup(createElement("svg", null, createElement(Draw, {p, time, t: 1, cam: {cx: 780, cy: 410, zoom: 1.4}, children: null})));
      assert.ok(html.length > 800 && html.includes("grain"), `${id} draws at ${time} with grain and vignette`);
    }
  }
});
