import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {hostPerformance} from "../src/host/performance";
import {check} from "../src/spec/check";
import {DEFAULT_HOST_LOOK, Episode} from "../src/spec/schema";
import {sheetMoments} from "../src/spec/sheet";
import {checkTopic} from "../src/spec/topic";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/host-desk.episode.json", import.meta.url), "utf-8"));
const topic = JSON.parse(readFileSync(new URL("../../stickman/topics/iron-pillar-host-sample.json", import.meta.url), "utf-8"));

test("host topics default to medium and validate the same cast look and gesture word", () => {
  const parsed = checkTopic(topic);
  assert.deepEqual(parsed.problems, []);
  assert.equal(parsed.topic?.chapters[0].beats[0].show?.type, "host");
  assert.equal(DEFAULT_HOST_LOOK.colour, "red");
  assert.equal(DEFAULT_HOST_LOOK.skin, "brown");
  const custom = structuredClone(topic);
  custom.meta.host = {rig: "woman", outfit: "casual", colour: "teal"};
  assert.equal(checkTopic(custom).topic?.meta.host?.rig, "woman");
  custom.meta.host.rig = "raven";
  custom.chapters[0].beats[0].show.at_word = "missing";
  assert.match(checkTopic(custom).problems.join("\n"), /desk host needs a human front-view rig/);
  assert.match(checkTopic(custom).problems.join("\n"), /at_word "missing" is not a word of say/);
});

test("word timing controls mouth shapes and closes the mouth in pauses", () => {
  const scene = Episode.parse({scenes: [{id: "test", duration: 2, host: {},
    words: [[0.2, 0.5, "map"], {t: 0.8, end: 1.1, text: "see"}]}]}).scenes[0];
  assert.equal(scene.host?.framing, "medium");
  const {at} = hostPerformance(scene);
  assert.equal(at(0.25).mouth, 0); // m
  assert.ok(at(0.35).mouth > 0.8); // a
  assert.equal(at(0.45).mouth, 0); // p
  assert.equal(at(0.65).mouth, 0); // pause
  assert.ok(at(0.95).mouth > 0.16 && at(0.95).mouth < 0.52); // e
  assert.equal(at(1.5).mouth, 0); // tail
});

test("the cue times the gesture and the contact sheet samples an open mouth on every host", () => {
  const episode = Episode.parse(fixture);
  const [medium, close, angle] = episode.scenes.map(hostPerformance);
  assert.equal(medium.at(0).amount, 0);
  assert.equal(medium.at(1.12).gesture, "open");
  assert.equal(medium.at(1.12).amount, 1);
  assert.equal(close.at(0.72).amount, 0);
  assert.equal(angle.at(1.23).gesture, "count");
  assert.equal(angle.at(1.23).amount, 1);
  for (const moment of sheetMoments(episode)) {
    assert.equal(moment.kind, "host");
    assert.ok(hostPerformance(episode.scenes[moment.index]).at(moment.at).mouth >= 0.16);
  }
});

test("host shots are exclusive full-frame pictures with plain cuts on both sides", () => {
  assert.deepEqual(check(fixture).problems, []);
  const wrongPicture = {...fixture.scenes[0], card: {title: "A chapter", chapter: true}};
  assert.match(check({scenes: [wrongPicture]}).problems.join("\n"), /host shot is the scene's picture/);
  const other = {id: "other", duration: 4, transition_in: "dissolve"};
  assert.match(check({scenes: [fixture.scenes[0], other]}).problems.join("\n"), /plain cut at both edges/);
  assert.match(check({scenes: [other, {...fixture.scenes[0], transition_in: "dissolve"}]}).problems.join("\n"),
    /plain cut at both edges/);
});
