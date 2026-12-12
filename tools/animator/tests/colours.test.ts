import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {check} from "../src/spec/check";
import {checkTopic} from "../src/spec/topic";

// The Everest test render (2026-12-12): a surveyor written in "ivory" came out in a red coat, because a colour the
// palette does not know is drawn in clay without a word.
const everest = () => JSON.parse(readFileSync(new URL("../../stickman/topics/measuring-everest.json", import.meta.url), "utf-8"));

test("a topic names a cast colour the palette does not have", () => {
  const topic = everest();
  topic.cast.surveyor.colour = "ivory";
  const {problems} = checkTopic(topic);
  assert.ok(problems.some(line => line.startsWith("cast.surveyor.colour: ivory is not a cloth colour")), problems.join("\n"));
  topic.cast.surveyor.colour = "#f4ead6";
  assert.deepEqual(checkTopic(topic).problems, []);
});

test("an episode names a look colour the palette does not have, in its cast and in a scene's look", () => {
  const raw = JSON.parse(readFileSync(new URL("../examples/action-poses.json", import.meta.url), "utf-8"));
  assert.deepEqual(check(raw).problems, []);
  const id = Object.keys(raw.cast)[0];
  raw.cast[id].accent = "royal";
  const scene = raw.scenes.find((s: {card?: unknown}) => !s.card);
  scene.looks = {...scene.looks, [id]: {hair_colour: "silver"}};
  const {problems} = check(raw);
  assert.ok(problems.some(line => line.startsWith(`cast ${id}: accent royal is not a cloth colour`)), problems.join("\n"));
  assert.ok(problems.some(line => line.includes(`look ${id}: hair_colour silver is not a cloth colour`)), problems.join("\n"));
});

test("a look may ask for a plain wardrobe, so a modern man in a turban wears no royal earrings", () => {
  const topic = everest();
  assert.equal(checkTopic(topic).topic?.cast.surveyor.tradition, "plain");
});
