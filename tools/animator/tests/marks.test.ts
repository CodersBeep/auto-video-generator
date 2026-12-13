import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {mediaFrameLayout, mediaFramePush} from "../src/documentary/MediaFrame";
import {MarkGroupLabel, MarkOverlay, markProgress} from "../src/documentary/Marks";
import {MARK_TAG, layoutMarkTags, markMotion, markProblems, markView, projectMark} from "../src/documentary/mark-geometry";
import {Photo, Clip} from "../src/spec/schema";
import {safeArea} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

const file = "File:Cabinet.jpg";
const circle = {kind: "circle", x: 0.5, y: 0.4, r: 0.035, label: "Cabinet", at_word: "cabinet"};
const bounds = {kind: "box", x: 0.61, y: 0.5, w: 0.12, h: 0.16};
const arrow = {kind: "arrow", x: 0.5, y: 0.3, to_x: 0.53, to_y: 0.48, color: "yellow", at: 2};
const group = {text: "Ministers", at_word: "ministers"};
const beat = {id: "names", say: "The cabinet included several ministers."};
const record = {title: file, src: `images/commons/${"a".repeat(64)}.jpg`, author: "Archive",
  licence: "Public domain", licence_url: "https://commons.wikimedia.org/wiki/Commons:Public_domain",
  file_url: "https://commons.wikimedia.org/wiki/File:Cabinet.jpg"};
const theme = resolveTheme(undefined);

test("topic mark shapes, cue words and counts are validated for photos and clips", () => {
  for (const show of [{type: "photo", file}, {type: "clip", file}]) {
    const parse = (marks: unknown[], group_label = group) =>
      Beat.safeParse({...beat, show: {...show, marks, group_label}});
    assert.equal(parse([circle, {...bounds, at: 1.5}, arrow]).success, true);
    const invalid = [
      {...circle, at_word: "missing"}, {...circle, x: -0.05}, {...circle, at: 1}, {...circle, r: 0},
      {...bounds, w: 1.1}, {...arrow, to_y: 2}, {...arrow, to_x: arrow.x, to_y: arrow.y},
    ];
    for (const mark of invalid) assert.equal(parse([mark]).success, false, JSON.stringify(mark));
    assert.equal(parse(Array(7).fill(circle)).success, false);
    assert.equal(parse([circle], {...group, at_word: "absent"}).success, false);
  }
});

test("source projections account for the cover crop, the media frame and camera motion", () => {
  const base = {...record, source_size: [1200, 1000], marks: [{...circle, start: 0.5}] };
  const push = Photo.parse(base);
  const view = markView(push, theme.spacing);
  assert.deepEqual(view.crop, {x: 1, y: 0.675});
  const a = projectMark(view, markMotion(push, view, 0), circle.x, circle.y);
  const b = projectMark(view, markMotion(push, view, 1), circle.x, circle.y);
  assert.deepEqual(a, b);
  assert.ok(markMotion(push, view, 1).scale > 1);
  // A framed photo is drawn at stage size and scaled into the media frame, so its marks use the stage projection;
  // only the frame itself pushes in, so the picture (and its marks) hold still inside it.
  const framed = Photo.parse({...base, style: "framed", move: "pan-left"});
  const frame = markView(framed, theme.spacing);
  assert.equal(frame.width, view.width);
  assert.equal(frame.height, view.height);
  assert.ok(frame.safe.bottom > view.safe.bottom, "no caption sits on a framed picture");
  assert.deepEqual(projectMark(frame, markMotion(framed, frame, 0), circle.x, circle.y),
    projectMark(frame, markMotion(framed, frame, 1), circle.x, circle.y));
  assert.deepEqual(markProblems(framed, theme.spacing, 5), []);
  const {rect} = mediaFrameLayout(theme);
  const scale = rect.width * mediaFramePush(5, 5);
  const area = safeArea(theme);
  // The frame's centred push scales the picture and mark layer together.
  const x = (rect.left + rect.width / 2) * frame.width;
  const y = (rect.top + rect.height / 2) * frame.height;
  assert.ok(x + (frame.safe.left - frame.width / 2) * scale >= area.x0);
  assert.ok(x + (frame.safe.right - frame.width / 2) * scale <= area.x1);
  assert.ok(y + (frame.safe.top - frame.height / 2) * scale >= area.y0);
  assert.ok(y + (frame.safe.bottom - frame.height / 2) * scale <= area.y1);
  // With depth parallax the picture keeps its own move inside the frame, and the marks follow it.
  const depth = Photo.parse({...base, style: "framed", move: "pan-left", motion: "parallax"});
  const first = projectMark(frame, markMotion(depth, frame, 0), circle.x, circle.y);
  const last = projectMark(frame, markMotion(depth, frame, 1), circle.x, circle.y);
  assert.ok(first.x - last.x > frame.width * 0.059);

  const clip = Clip.parse({...base, src: `clips/prepared/${"a".repeat(64)}.mp4`,
    source: "Wikimedia Commons", media_seconds: 4});
  assert.deepEqual(projectMark(markView(clip, theme.spacing), markMotion(clip, view, 1), circle.x, circle.y), a);
});

test("safe-area validation checks movement endpoints, full marks and late cues", () => {
  const media = Photo.parse({...record, source_size: [1920, 1080], marks: [{...bounds,
    x: 0.104, w: 0.01, start: 1}]});
  assert.deepEqual(markProblems(media, theme.spacing, 5), []);
  assert.match(markProblems({...media, move: "pan-right"}, theme.spacing, 5)[0], /mark 1 leaves/);
  const wideTag = Photo.parse({...media, marks: [{...media.marks![0], label: "A LONG LABEL NEAR THE EDGE"}]});
  const view = markView(wideTag, theme.spacing);
  const tag = layoutMarkTags(wideTag.marks!, view, markMotion(wideTag, view, 0)).get(wideTag.marks![0])!;
  assert.ok(Math.abs(tag.x - tag.width / 2 - view.safe.left) < 0.01);
  assert.ok(tag.leader);
  assert.deepEqual(markProblems(wideTag, theme.spacing, 5), []);
  assert.match(markProblems(media, theme.spacing, 1.1)[0], /finish drawing/);
});

test("three close circle labels use separate rows and stay inside the safe area", () => {
  for (const y of [0.49, 0.75]) {
    const photo = Photo.parse({...record, source_size: [1920, 1080], marks: ["Nehru", "Rajendra Prasad", "Patel"]
      .map((label, i) => ({...circle, x: 0.48 + i * 0.06, y, r: 0.02, label, start: i}))});
    const view = markView(photo, theme.spacing);
    for (const progress of [0, 0.5, 1]) {
      const motion = markMotion(photo, view, progress);
      const marks = photo.marks!;
      const tags = [...layoutMarkTags(marks, view, motion).values()];
      assert.equal(tags.length, 3);
      assert.deepEqual(tags[0], layoutMarkTags(marks.slice(0, 1), view, motion).get(marks[0]));
      const [first, second, third] = tags;
      assert.equal(third.y, first.y);
      assert.ok(second.leader);
      assert.ok(y < 0.7 ? second.y >= first.y + MARK_TAG.height : second.y + MARK_TAG.height <= first.y);
      for (const [i, tag] of tags.entries()) {
        assert.ok(tag.x - tag.width / 2 >= view.safe.left && tag.x + tag.width / 2 <= view.safe.right);
        assert.ok(tag.y >= view.safe.top && tag.y + MARK_TAG.height <= view.safe.bottom);
        for (const other of tags.slice(0, i)) {
          assert.ok(Math.abs(tag.x - other.x) >= (tag.width + other.width) / 2 ||
            Math.abs(tag.y - other.y) >= MARK_TAG.height);
        }
      }
    }
    const html = renderToStaticMarkup(createElement(MarkOverlay, {media: photo, view, motion: markMotion(photo, view, 0), t: 3}));
    assert.match(html, /data-mark-leader="true"/);
    assert.equal(html.match(/data-mark-label=/g)?.length, 3);
  }
});

test("marks draw, pop their tags, and fade earlier strokes as later marks arrive", () => {
  const {at, ...arrowShape} = arrow;
  const photo = Photo.parse({...record, source_size: [1920, 1080], dim_previous: true,
    marks: [{...circle, start: 1}, {...bounds, start: 2}, {...arrowShape, start: at + 1}],
    group_label: {...group, start: 2.5}});
  const view = markView(photo, theme.spacing);
  const motion = markMotion(photo, view, 0);
  const html = (t: number) => renderToStaticMarkup(createElement(MarkOverlay, {media: photo, view, motion, t}));
  assert.doesNotMatch(html(0.9), /data-mark="circle"/);
  assert.match(html(1.2), /stroke-dashoffset=/);
  assert.doesNotMatch(html(1.2), /data-mark-label/);
  assert.ok(Math.abs(Number(html(1.7).match(/stroke-width="([\d.]+)"/)?.[1]) - 5.94) < 0.01);
  assert.match(html(1.7), /#FFD400.*font-size="25.92.*CABINET/);
  assert.match(html(3.5), /data-mark="arrow".*stroke-width="6.48".*data-arrowhead="true" fill="[^"]+" stroke="none"/s);
  assert.match(html(2.4), /data-mark="circle".*255, 255, 255.*data-mark="box"/s);
  assert.equal(markProgress(photo.marks![0], 2, 2, true).dim, 0);
  const groupHtml = (t: number) => renderToStaticMarkup(createElement(MarkGroupLabel, {media: photo, t, theme}));
  assert.equal(groupHtml(2.4), "");
  assert.match(groupHtml(2.8), /data-mark-group.*MINISTERS/);
});
