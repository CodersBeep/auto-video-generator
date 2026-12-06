import {createElement} from "react";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Person} from "../src/rigs/Person";
import {PRESETS} from "../src/rigs/presets";
import {check} from "../src/spec/check";
import {Episode, Look, Scene, hasFrontView} from "../src/spec/schema";
import {evaluate, facesFront} from "../src/engine/timeline";
import {palette} from "../src/world/palette";
import {setting} from "../src/world/settings";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: import("react").ReactElement) => string;
};

const GREEK = Object.keys(PRESETS).filter(name => PRESETS[name].locked.tradition === "greek");
const scene = (extra: object) => Scene.parse({id: "s", duration: 6, setting: {id: "olympus-flat"}, ...extra});

function markup(preset: string, actor: object = {}, t = 1) {
  const look = Look.parse({preset});
  const shot = scene({actors: [{id: "god", at: "center", view: "front", ...actor}]});
  const state = evaluate(shot, 600, t, {cast: {god: look}}).actors[0];
  return renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t}));
}

test("every Greek preset resolves, draws from the front and checks clean", () => {
  assert.deepEqual(GREEK.sort(), ["aphrodite", "apollo", "ares", "artemis", "athena", "citizen", "demeter", "dionysus",
    "hades", "hera", "hermes", "heracles", "hero", "nymph", "persephone", "poseidon", "prometheus", "titan", "zeus"].sort());
  for (const name of GREEK) {
    const look = Look.parse({preset: name});
    assert.equal(look.preset, name);
    assert.equal(look.tradition, "greek");
    assert.ok(hasFrontView(look), `${name} has a front view`);
    const shot = scene({actors: [{id: "god", at: "center", view: "front"}]});
    assert.ok(facesFront(evaluate(shot, 600, 1, {cast: {god: look}}).actors[0]), name);
    assert.deepEqual(check(Episode.parse({version: 1, cast: {god: {preset: name}}, scenes: [shot]})).problems, []);
    const svg = markup(name);
    assert.match(svg, /data-detail="frontal-head"/, name);
    assert.doesNotMatch(svg, /NaN/, name);
    assert.match(markup(name, {view: "profile"}), /data-detail="profile"/, `${name} also draws in profile`);
  }
});

test("each god carries the marks that make them recognisable at a glance", () => {
  const marks: Record<string, string[]> = {
    zeus: ["gold-laurel", "himation"],
    hera: ["stephane", "peacock-fan", "himation"],
    athena: ["corinthian", "aegis"],
    poseidon: ["crown", "bare-chest", "himation"],
    hades: ["iron-crown", "himation"],
    apollo: ["gold-laurel", "sunburst"],
    artemis: ["crescent", "quiver-top", "quiver-strap"],
    hermes: ["petasos", "winged-sandal"],
    aphrodite: ["flower-wreath"],
    ares: ["corinthian"],
    demeter: ["wheat-crown"],
    dionysus: ["ivy-wreath", "bare-chest"],
    persephone: ["flower-wreath"],
    prometheus: ["bare-chest", "himation"],
    heracles: ["lion-hood", "lion-mane", "lion-skin"],
    hero: ["corinthian"],
    nymph: ["flower-wreath"],
  };
  for (const [name, details] of Object.entries(marks)) {
    const svg = markup(name);
    for (const detail of details) assert.ok(svg.includes(`data-detail="${detail}"`), `${name} lacks ${detail}`);
  }
  // Gods are not drawn with the Indian halo's earring and forehead mark.
  assert.doesNotMatch(markup("zeus"), /data-detail="necklace"/);
  assert.doesNotMatch(markup("citizen"), /data-detail="(?:corinthian|gold-laurel|himation|aegis)"/);
});

test("Greek presets keep their identity but generic figures take their colour from the cast", () => {
  const ares = Look.parse({preset: "ares", colour: "green", beard: false});
  assert.equal(ares.colour, "#4a1620");
  assert.equal(ares.beard, true);
  assert.equal(Look.parse({preset: "hero", colour: "blue"}).colour, "blue");
  assert.equal(Look.parse({preset: "citizen", rig: "woman", colour: "rose"}).rig, "woman");
  assert.equal(Look.parse({preset: "citizen"}).rig, "man");
  assert.ok(Look.parse({preset: "titan"}).stature > Look.parse({preset: "zeus"}).stature);
});

test("the Greek flat places draw at every time of day", () => {
  const p = palette("aegean");
  const saved = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf-8"));
  for (const id of ["olympus-flat", "underworld-flat", "aegean-sea-flat"]) {
    assert.ok(saved.settings[id]?.description, `${id} is in the catalog`);
    assert.deepEqual(saved.settings[id].traditions, ["Greek"]);
    for (const time of ["day", "dusk", "night"]) {
      const Draw = setting(id).Draw;
      const html = renderToStaticMarkup(createElement("svg", null, createElement(Draw, {p, time, t: 1, cam: {cx: 780, cy: 410, zoom: 1.4}, children: null})));
      assert.ok(html.length > 1500 && html.includes("grain"), `${id} draws at ${time}`);
      assert.doesNotMatch(html, /NaN/, id);
    }
  }
  assert.equal(setting("aegean-sea-flat").ground, 620);
});

test("the bundled Greek lineup checks clean and covers every Greek preset", () => {
  const episode = Episode.parse(JSON.parse(readFileSync(new URL("../examples/greek-gods.json", import.meta.url), "utf-8")));
  assert.deepEqual(check(episode).problems, []);
  const used = new Set(Object.values(episode.cast).map(look => look.preset));
  for (const name of GREEK) assert.ok(used.has(name), name);
});
