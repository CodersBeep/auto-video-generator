import assert from "node:assert/strict";
import {test} from "node:test";
import {joinedWords, quoteBox, realCamera, realPageMove, realWordTimes} from "../src/documentary/RealPage";
import {Page} from "../src/spec/schema";
import {Beat} from "../src/spec/topic";

const real = {src: `images/pages/${"a".repeat(64)}.png`, width: 1000, height: 1400,
  words: [[[0.1, 0.5, 0.1, 0.02]], [[0.22, 0.5, 0.08, 0.02]], [[0.8, 0.5, 0.1, 0.02], [0.1, 0.53, 0.05, 0.02]]] as
    [number, number, number, number][][]};
const page = {source: "Court", lines: ["it will be too much to hold that all"], highlight: "too much to hold", start: 2.6,
  real};

test("a real page is part of the episode page and keeps its typed stand-in", () => {
  assert.ok(Page.safeParse(page).success);
  assert.match(Page.safeParse({...page, real: {...real, src: "images/x.png"}}).error!.message, /staged by compile_topic/);
  const beat = {id: "judge", say: "It was too much to hold.", show: {type: "page", source: "Court",
    text: "it will be too much to hold", highlight: "too much to hold", image: "captures/judge.png",
    capture: {from: "https://example.com/judgment.pdf", page: 34}}};
  assert.ok(Beat.safeParse(beat).success);
  assert.ok(!Beat.safeParse({...beat, show: {...beat.show, image: "judge.jpg"}}).success);
});

test("the whole page holds, then the camera arrives on the quote as it is spoken", () => {
  assert.deepEqual(realPageMove(2.6), {leave: 1.5, arrive: 2.6});
  const early = realPageMove(1.2);
  assert.ok(early.leave >= 0.3 && early.arrive === 1.2);
  const whole = realCamera(real, 1920, 1080, 0);
  const close = realCamera(real, 1920, 1080, 1);
  assert.ok(whole.scale * real.height <= 1080 * 0.88 + 1e-6);
  assert.ok(close.scale > whole.scale);
  const box = quoteBox(real);
  const centre = close.y + (box.top + box.bottom) / 2 * close.scale;
  assert.ok(Math.abs(centre - 540) < 1);
});

test("marked words sweep in spoken order and join into one stroke on a line", () => {
  assert.deepEqual(realWordTimes({word_times: [[0, 0.4], [0.4, 0.8], [0.8, 1.1]]}, 3)[2], [0.8, 1.1]);
  assert.equal(realWordTimes({}, 3).length, 3);
  const joined = joinedWords(real.words);
  assert.ok(Math.abs(joined[0][0][2] - 0.12) < 1e-9);
  assert.deepEqual(joined[2], real.words[2]);
});
