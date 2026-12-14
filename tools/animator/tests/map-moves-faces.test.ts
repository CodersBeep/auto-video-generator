/** Wave 3 D2-D4: map moves (a region changing hands, fronts, a typed place label), brighter maps and real faces. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {Person, RegionMap} from "../src/spec/schema";
import {checkTopic} from "../src/spec/topic";
import {frontArrowShares, sideColour, TURN_SECONDS, typingSeconds} from "../src/documentary/RegionMap";
import {SATELLITE_BRIGHTNESS} from "../src/documentary/MapRelief";
import {SILHOUETTE_INK, SILHOUETTE_PAPER} from "../src/documentary/Silhouette";

const here = path.dirname(fileURLToPath(import.meta.url));
const stickman = path.join(here, "../../stickman");

function built(): Record<string, any> {
  const script = `import json, maps; print(json.dumps(maps.build({"view": "region:Jammu and Kashmir",
    "zoom_from": "country:India", "regions": [{"name": "region:Jammu and Kashmir", "label": "Princely state",
    "changes_hands": {"label": "Indian state"}}], "fronts": [{"through": [{"lat": 34.4, "lon": 73.5},
    {"lat": 33.6, "lon": 74.2}], "push": "north-east", "label": "Raiders"}], "place_label": "Kashmir"})))`;
  return JSON.parse(execFileSync("python3", ["-c", script], {cwd: stickman, encoding: "utf-8"}));
}

test("a map built with the three moves parses, with gold regions and red fronts by default", () => {
  const map = RegionMap.parse(built());
  assert.equal(map.regions[0].side, "gold");
  assert.equal(map.regions[0].turn?.label, "Indian state");
  assert.equal(map.fronts.length, 1);
  assert.equal(map.fronts[0].side, "red");
  assert.equal(map.fronts[0].push, 45);
  assert.equal(map.typed?.text, "Kashmir");
  const raw = built();
  raw.fronts = [raw.fronts[0], raw.fronts[0], raw.fronts[0], raw.fronts[0]];
  assert.equal(RegionMap.safeParse(raw).success, false, "at most three fronts");
});

test("arrows keep clear of a front's label, typing is quick and sides read as colours", () => {
  assert.deepEqual(frontArrowShares(1), [0.2, 0.5, 0.8]);
  assert.deepEqual(frontArrowShares(1, true), [0.22, 0.78]);
  assert.equal(typingSeconds("Kashmir"), 0.07 * 7);
  assert.equal(typingSeconds("x".repeat(80)), 1.4);
  assert.ok(TURN_SECONDS < 1.2);
  const c = {accent: "#e0b84a", action: "#d23b2b"};
  assert.equal(sideColour("gold", c), c.accent);
  assert.equal(sideColour("red", c), c.action);
  assert.ok(SATELLITE_BRIGHTNESS > 0.5, "the satellite base is lighter than before wave 3");
});

test("a name card takes a real face photo, and the silhouette is ink on warm paper", () => {
  const photo = {src: "images/search/" + "b".repeat(64) + ".jpg", title: "A", author: "B", licence: "CC BY 4.0",
    licence_url: "https://creativecommons.org/licenses/by/4.0/", file_url: "https://example.org/a",
    source: "Openverse", focus: [0.5, 0.35]};
  const person = Person.parse({name: "Masood Azhar", layout: "full", photo});
  assert.deepEqual(person.photo?.focus, [0.5, 0.35]);
  assert.equal(Person.safeParse({name: "Masood Azhar", photo: {...photo, focus: [2, 0]}}).success, false);
  assert.equal(SILHOUETTE_PAPER.length, 3);
  assert.match(SILHOUETTE_INK, /^#2/);
});

test("topic files ask for map moves and faces in plain words", () => {
  const topic = (show: Record<string, unknown>) => ({
    version: 2, meta: {id: "t", title: "T", publish_at: "2027-01-10T18:30:00+05:30", youtube: {title: "T"}},
    chapters: [{id: "c1", title: "One", role: "chapter", beats: [{id: "b1", say: "A line about Kashmir.", show}]}],
  });
  const map = {type: "map", view: "region:Jammu and Kashmir",
    regions: [{name: "region:Jammu and Kashmir", side: "gold", changes_hands: {label: "Indian state", at_word: "Kashmir"}}],
    fronts: [{through: [{lat: 34.4, lon: 73.5}, {lat: 33.6, lon: 74.2}], push: "north-east", label: "Raiders"}],
    place_label: "Kashmir"};
  assert.deepEqual(checkTopic(topic(map)).problems, []);
  const wrongPush = checkTopic(topic({...map, fronts: [{...map.fronts[0], push: "upward"}]})).problems;
  assert.ok(wrongPush.length > 0);
  assert.deepEqual(checkTopic(topic({type: "person", name: "Masood Azhar", face: {search: "Masood Azhar portrait"}}))
    .problems, []);
  assert.deepEqual(checkTopic(topic({type: "person", name: "Masood Azhar", face: false})).problems, []);
});

test("the timeline strip spaces years by value and keeps close ones apart", async () => {
  const {eraStops} = await import("../src/documentary/EraStrip");
  const stops = eraStops(["1947", "1965", "1971", "1999", "2025"]);
  assert.equal(stops[0], 0);
  assert.equal(stops[stops.length - 1], 1);
  assert.ok(stops.every((x, i) => i === 0 || x - stops[i - 1] >= 0.09 / 1.2));
  assert.deepEqual(eraStops(["Before", "During", "After"]), [0, 0.5, 1]);
});

test("a footage card sits over the chapter's first picture and a map card over its first map", async () => {
  const {chapterGround} = await import("../src/engine/Episode");
  const photo = {src: "x.jpg"};
  const scenes: any[] = [{id: "chapter-a", duration: 1.2, card: {chapter: true, title: "A", style: "footage"}},
    {id: "p", duration: 3, photo}, {id: "m", duration: 5, map: {}},
    {id: "chapter-b", duration: 1.2, card: {chapter: true, title: "B", style: "map"}}, {id: "h", duration: 3, host: {}}];
  const episode: any = {fps: 24, scenes};
  assert.equal(chapterGround(episode, scenes[0], "footage")?.scene.id, "p");
  assert.equal(chapterGround(episode, scenes[0], "map")?.frame, Math.round(4.8 * 24));
  assert.equal(chapterGround(episode, scenes[3], "map"), null, "no map in the chapter: the card stays dark");
  assert.equal(chapterGround(episode, scenes[0], "dark"), null);
});
