import {createElement} from "react";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Person} from "../src/rigs/Person";
import {PRESETS} from "../src/rigs/presets";
import {check} from "../src/spec/check";
import {Episode, Look, Scene, hasFrontView} from "../src/spec/schema";
import {evaluate} from "../src/engine/timeline";
import {palette} from "../src/world/palette";
import {setting} from "../src/world/settings";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: import("react").ReactElement) => string;
};

const NORSE = ["odin", "thor", "loki", "freyja", "frigg", "tyr", "heimdall", "baldr", "hel", "viking", "jotunn", "valkyrie", "dwarf-smith"];

function markup(preset: string, view: "front" | "profile" = "front", extra: Record<string, unknown> = {}) {
  const look = Look.parse({preset, ...extra});
  const shot = Scene.parse({id: "s", duration: 6, setting: {id: "asgard-flat"}, actors: [{id: "who", at: "center", view}]});
  const state = evaluate(shot, 600, 1, {cast: {who: look}}).actors[0];
  return renderToStaticMarkup(createElement(Person, {look, state, p: palette("aegean"), t: 1}));
}

test("every Norse preset resolves, is front-viewable and checks clean", () => {
  const found = Object.keys(PRESETS).filter(name => PRESETS[name].locked.tradition === "norse").sort();
  assert.deepEqual(found, [...NORSE].sort());
  for (const name of NORSE) {
    const look = Look.parse({preset: name});
    assert.equal(look.tradition, "norse", name);
    assert.ok(hasFrontView(look), `${name} has a front view`);
    const shot = Scene.parse({id: "s", duration: 3, setting: {id: "fjord-flat"}, actors: [{id: "who", at: "center", view: "front"}]});
    assert.deepEqual(check(Episode.parse({version: 1, cast: {who: {preset: name}}, scenes: [shot]})).problems, [], name);
  }
});

test("each preset draws its canonical iconography from the front, with no horned helmets", () => {
  const expect: Record<string, RegExp[]> = {
    odin: [/data-detail="brim-hat"/, /data-detail="eye-patch"/, /data-detail="raven"/, /data-detail="norse-beard"/],
    thor: [/data-detail="norse-beard"/, /data-detail="gauntlet"/, /data-detail="megingjord"/],
    loki: [/data-detail="goatee"/, /data-detail="circlet"/, /data-detail="loki-brooch"/],
    freyja: [/data-detail="falcon-cloak"/, /data-detail="feather-collar"/, /data-detail="brisingamen"/],
    frigg: [/data-detail="key-ring"/, /data-detail="circlet"/],
    tyr: [/data-detail="norse-helm"/, /data-detail="mail-shirt"/, /data-detail="missing-hand"/],
    heimdall: [/data-detail="norse-helm"/, /data-detail="mail-shirt"/],
    baldr: [/data-detail="gold-wreath"/, /data-detail="prabha"/],
    hel: [/data-detail="split-face"/, /data-detail="split-body"/],
    viking: [/data-detail="norse-helm"/, /data-detail="mail-shirt"/],
    jotunn: [/data-detail="ice-crown"/, /data-detail="icicles"/, /data-detail="frost-mantle"/],
    valkyrie: [/data-detail="winged-helm"/, /data-detail="helm-wing"/, /data-detail="mail-shirt"/],
    "dwarf-smith": [/data-detail="leather-cap"/, /data-detail="smith-apron"/, /data-detail="norse-beard"/],
  };
  for (const name of NORSE) {
    const svg = markup(name);
    assert.doesNotMatch(svg, /NaN|undefined/, name);
    assert.match(svg, /data-view="front"/, name);
    assert.doesNotMatch(svg, /horn/i, name);
    for (const pattern of expect[name]) assert.match(svg, pattern, `${name} ${pattern}`);
  }
  assert.equal((markup("odin").match(/data-detail="raven"/g) ?? []).length, 2);
  assert.doesNotMatch(markup("thor"), /data-detail="raven"/);
});

test("a preset's identity wins but the viking keeps the colour it was cast in", () => {
  assert.equal(Look.parse({preset: "odin", beard: false, headwear: "none"}).beard, true);
  assert.equal(Look.parse({preset: "odin"}).headwear, "hat");
  assert.equal(Look.parse({preset: "viking", colour: "blue"}).colour, "blue");
  assert.equal(Look.parse({preset: "viking"}).colour, "red");
  assert.equal(Look.parse({preset: "jotunn"}).skin, "frost");
  assert.ok(palette("aegean").skin.frost && palette("aegean").skin.ash);
});

test("Norse presets still draw in profile", () => {
  for (const name of NORSE) {
    const svg = markup(name, "profile");
    assert.match(svg, /data-detail="profile"/, name);
    assert.doesNotMatch(svg, /NaN|data-view="front"/, name);
  }
});

test("the bundled Norse lineup checks clean and covers every Norse preset", () => {
  const episode = Episode.parse(JSON.parse(readFileSync(new URL("../examples/norse.json", import.meta.url), "utf-8")));
  assert.deepEqual(check(episode).problems, []);
  const used = new Set(Object.values(episode.cast).map(look => look.preset));
  for (const name of NORSE) assert.ok(used.has(name), name);
});

test("flat Norse places draw at every time of day and are offered to the director", () => {
  const ids = ["yggdrasil-flat", "asgard-flat", "jotunheim-flat", "fjord-flat"];
  const saved = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf-8"));
  const p = palette("aegean");
  for (const id of ids) {
    assert.ok(saved.settings[id]?.description, `${id} is in the catalog`);
    assert.deepEqual(saved.settings[id].traditions, ["Norse"]);
    for (const time of ["day", "dusk", "night"]) {
      const Draw = setting(id).Draw;
      const html = renderToStaticMarkup(createElement("svg", null, createElement(Draw, {p, time, t: 1, cam: {cx: 780, cy: 410, zoom: 1.4}, children: null})));
      assert.ok(html.length > 1500 && html.includes("grain") && !html.includes("NaN"), `${id} draws at ${time}`);
    }
  }
});
