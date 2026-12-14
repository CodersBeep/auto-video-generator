/** Wave 3 E2: the ending holds the closing line over a picture, then leaves clear end-screen space. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {Scene} from "../src/spec/schema";
import {END_SCREEN, END_SLOTS, endScreenAt} from "../src/documentary/EndScreen";

test("the end-screen space lasts YouTube's minimum and the slots sit on either side of the frame", () => {
  assert.ok(END_SCREEN >= 5 && END_SCREEN <= 20);
  assert.ok(END_SLOTS.video.x + END_SLOTS.video.w < END_SLOTS.subscribe.cx - END_SLOTS.subscribe.d / 2);
});

test("the end screen starts when the voice ends, or a little in when it is not timed", () => {
  assert.equal(endScreenAt(3.2, 10), 3.2);
  assert.equal(endScreenAt(undefined, 9.5), 2.5);
  assert.equal(endScreenAt(undefined, 8), 1.5);
});

test("an end card names its picture, end screen and pointer, and a short pointer is refused", () => {
  const scene = {id: "end", duration: 9.5, card: {title: "Will it end?", picture: "c1", end_screen: true,
    pointer: "And there's another story waiting for you, right there on your screen."}};
  assert.ok(Scene.safeParse(scene).success);
  assert.ok(!Scene.safeParse({...scene, card: {...scene.card, pointer: "Hi"}}).success);
});
