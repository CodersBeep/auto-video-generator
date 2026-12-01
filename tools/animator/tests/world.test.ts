import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {check, manifest} from "../src/spec/check";
import {propEra} from "../src/world/props";
import {recolour} from "../src/world/icon";
import {palette} from "../src/world/palette";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const episode = (scene: object, extra: object = {}) => ({
  cast: {ann: {rig: "woman"}}, scenes: [{id: "s", duration: 3, ...scene}], ...extra,
});

test("manifest.json matches what the library can draw", () => {
  const saved = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf-8"));
  assert.deepEqual(saved, JSON.parse(JSON.stringify(manifest())), "run npm run manifest");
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
