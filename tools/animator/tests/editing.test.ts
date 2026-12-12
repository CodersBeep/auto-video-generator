/** The editing pass's pieces on the animator side: camera moves, the topic's `about` rule, and two sheet stills for a cut. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {moved} from "../src/engine/camera";
import {STAGE} from "../src/engine/layout";
import {ABOUT_NEEDED, checkTopic} from "../src/spec/topic";
import {AFTER_CUT, sheetMoments} from "../src/spec/sheet";

const cam = {cx: STAGE.width / 2, cy: STAGE.height / 2, zoom: 1.2};

test("a move in closes in, a move out ends where it started, and side moves stay inside the stage", () => {
  assert.ok(moved(cam, 0.1, 1, "in").zoom > moved(cam, 0.1, 0, "in").zoom);
  assert.ok(moved(cam, 0.1, 0, "out").zoom > moved(cam, 0.1, 1, "out").zoom);
  assert.equal(moved(cam, 0.1, 1, "out").zoom, cam.zoom);
  const start = moved(cam, 0.2, 0, "right");
  const end = moved(cam, 0.2, 1, "right");
  assert.ok(end.cx > start.cx);
  for (const shot of [start, end]) {
    const half = STAGE.width / shot.zoom / 2;
    assert.ok(shot.cx - half >= -0.01 && shot.cx + half <= STAGE.width + 0.01);
  }
  assert.ok(moved({...cam, zoom: 0.8}, 0.1, 1, "left").zoom > 0.8);
});

const topic = (show: Record<string, unknown>) => ({
  version: 2,
  meta: {id: "t", title: "T", publish_at: "2027-01-10T18:30:00+05:30", youtube: {title: "T"}},
  cast: {ravi: {rig: "man", outfit: "tunic", colour: "teal", skin: "brown", hair: "short"}},
  chapters: [{id: "c1", title: "One", role: "chapter", beats: [{id: "b1", say: "A line.", show}]}],
});

test("a story beat with a person on screen names what the picture shows", () => {
  const {problems} = checkTopic(topic({type: "story", subject: "ravi"}));
  assert.ok(problems.some(problem => problem.includes(ABOUT_NEEDED)), problems.join("\n"));
  assert.deepEqual(checkTopic(topic({type: "story", subject: "ravi", about: "sundial"})).problems, []);
  assert.deepEqual(checkTopic(topic({type: "story"})).problems, []);
});

test("a story shot that cuts away mid-line gives the sheet a still either side of the cut", () => {
  const scene = {id: "a", duration: 6, sequence: {group: "b1"}, camera: [{t: 0, shot: "close"}, {t: 3, shot: "object", ease: "cut"}]};
  const moments = sheetMoments({scenes: [scene]} as never);
  assert.equal(moments.length, 2);
  assert.ok(moments[0].at < 3);
  assert.equal(moments[1].at, 3 + AFTER_CUT);
  assert.match(moments[1].kind, /cut to object/);
});
