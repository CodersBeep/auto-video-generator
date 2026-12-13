import {Player} from "@remotion/player";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createElement, type ReactElement} from "react";
import {test} from "node:test";
import {MEDIA_FRAME, isFramedMedia, mediaFrameLayout, mediaFramePush} from "../src/documentary/MediaFrame";
import {CAPTION_ZONE} from "../src/engine/Captions";
import {documentaryPicture} from "../src/engine/Episode";
import {Clip, Episode} from "../src/spec/schema";
import {FRAME, safeArea} from "../src/spec/sheet";
import {Beat} from "../src/spec/topic";
import {resolveTheme} from "../src/theme/themes";

const {renderToStaticMarkup} = createRequire(import.meta.url)("react-dom/server") as {
  renderToStaticMarkup: (node: ReactElement) => string;
};

const photo = {title: "File:Rally.jpg", src: `images/commons/${"b".repeat(64)}.jpg`, author: "Archive",
  licence: "Public domain", licence_url: "https://commons.wikimedia.org/wiki/Commons:Public_domain",
  file_url: "https://commons.wikimedia.org/wiki/File:Rally.jpg", caption: "A rally in Delhi"};
const keyword = {text: "Emergency", start: 0.2};

function render(scene: object, t = 2) {
  const episode = Episode.parse({scenes: [{id: "shot", duration: 4, ...scene}]});
  const theme = resolveTheme(episode.theme);
  return renderToStaticMarkup(createElement(Player, {
    component: () => documentaryPicture(episode, episode.scenes[0], theme, t, episode.fps, 1920, 1080),
    compositionWidth: 1920, compositionHeight: 1080, durationInFrames: 120, fps: episode.fps, controls: false,
  }));
}

test("the documentary media frame is 16:9 and centred across the stage", () => {
  const {rect} = mediaFrameLayout(resolveTheme(undefined));
  assert.equal(rect.width, MEDIA_FRAME.width);
  // A 16:9 frame inside a 16:9 stage takes the same share of the height as of the width.
  assert.equal(rect.height, rect.width);
  assert.ok(Math.abs(rect.left + rect.right - 1) < 1e-9, "centred across");
  assert.ok(rect.top + rect.height / 2 < 0.5, "centred slightly high");
  assert.equal(rect.width, 0.66);
  assert.ok(Math.abs(rect.top - 0.15) < 1e-9);
});

test("the bands above and below clear the pushed frame and the narration captions", () => {
  const {rect, above, below} = mediaFrameLayout(resolveTheme(undefined));
  const grow = rect.height * (mediaFramePush(4, 4) - 1) / 2;
  assert.ok(Math.abs(mediaFramePush(4, 4) - 1 - MEDIA_FRAME.push) < 1e-9);
  assert.equal(mediaFramePush(0, 4), 1);
  assert.ok(above.bottom < rect.top - grow, "the keyword band ends above the pushed frame");
  assert.ok(below.top > rect.bottom + grow, "the caption line starts below the pushed frame");
  assert.ok(below.bottom <= 1 - CAPTION_ZONE, "the caption line ends above the captions box");
  assert.ok(below.bottom - below.top >= 0.03, "room for one line of caption");
  assert.ok(above.bottom - above.top >= 0.05, "room for a keyword or heading");
});

test("the above-frame text band lies inside the sheet safe area", () => {
  for (const theme of [resolveTheme(undefined), resolveTheme({spacing: {safe_x: 0.2, safe_y: 0.16}})]) {
    const {rect, above, below} = mediaFrameLayout(theme);
    const area = safeArea(theme);
    assert.ok(above.top * FRAME.height >= area.y0);
    assert.ok(above.bottom * FRAME.height <= area.y1);
    assert.ok(rect.left * FRAME.width >= area.x0 && rect.right * FRAME.width <= area.x1);
    assert.ok(below.bottom * FRAME.height <= area.y1);
    assert.ok(below.bottom - below.top >= 0.03);
  }
});

test("a framed photo puts its keyword above the frame and its caption and credit below it", () => {
  const attribution = "National Archives of India, Government of India, Emergency period collection";
  const html = render({photo: {...photo, style: "framed"}, keyword: {...keyword, sub: "June 1975", source_tag: attribution}});
  assert.match(html, /data-media-frame="true"/);
  assert.match(html, /data-media-frame-above[^]*data-keyword[^]*Emergency/);
  assert.match(html, /data-media-frame-above="true"[^>]*top:8%/);
  assert.match(html, new RegExp(`Emergency[^]*June 1975[^]*Source: ${attribution}[^]*data-media-frame-below`));
  assert.match(html, /data-media-frame-below[^]*A rally in Delhi[^]*Photo: Archive, Public domain, Wikimedia Commons/);
  // The keyword is drawn once, in the band, not over the picture.
  assert.equal(html.match(/data-keyword/g)?.length, 1);
  // The frame pushes in over the shot; the picture inside does not move.
  assert.match(html, /data-media-frame="true"[^>]*transform:scale\(1\.0[0-3]/);
  assert.notEqual(render({photo: {...photo, style: "framed"}}, 1), render({photo: {...photo, style: "framed"}}, 3));
  assert.doesNotMatch(html, /data-photo-full-bleed="true"[^>]*>(?:<[^>]+>)*<img[^>]*transform:translateX/);
});

test("a heading leads the caption when a keyword takes the band above", () => {
  const alone = render({photo: {...photo, style: "framed", heading: "June 1975"}});
  assert.match(alone, /data-media-frame-above[^]*data-media-frame-heading[^]*>June 1975/);
  const both = render({photo: {...photo, style: "framed", heading: "June 1975"}, keyword});
  assert.doesNotMatch(both, /data-media-frame-heading/);
  assert.match(both, /data-media-frame-caption[^>]*>June 1975 · A rally in Delhi/);
});

test("full-bleed photos and clips keep filling the screen", () => {
  const wide = render({photo: {...photo, style: "full-bleed"}, keyword});
  assert.doesNotMatch(wide, /data-media-frame/);
  assert.match(wide, /data-photo-full-bleed/);
  // Over a full-bleed picture the scene draws the keyword itself, over the whole frame (KeywordOverlay).
  assert.doesNotMatch(wide, /data-keyword/);
  const clip = {...photo, src: `clips/prepared/${"c".repeat(64)}.mp4`, source: "Internet Archive",
    media_seconds: 4, grade: "bw"};
  assert.match(render({clip: {...clip, frame: "full-bleed"}}), /data-clip-full-bleed/);
  assert.match(render({clip}), /data-clip-full-bleed/);
  const film = render({clip: {...clip, frame: "film"}});
  assert.match(film, /data-media-frame="true"[^]*data-clip-framed/);
  assert.match(film, /data-media-frame-below[^]*Video: Archive/);
});

test("framing is decided per scene and the topic leaves photo style to the compiler", () => {
  assert.ok(isFramedMedia({photo: {style: "framed"}}));
  assert.ok(isFramedMedia({clip: {frame: "film"}}));
  assert.ok(!isFramedMedia({photo: {style: "full-bleed"}}));
  assert.ok(!isFramedMedia({clip: {frame: "full-bleed"}}));
  assert.ok(!isFramedMedia({clip: {}}));
  const beat = {id: "rally", say: "A rally filled the ground."};
  const parsed = Beat.parse({...beat, show: {type: "photo", file: "File:Rally.jpg"}});
  assert.equal(parsed.show?.type === "photo" && parsed.show.style, undefined);
  assert.ok(Beat.safeParse({...beat, show: {type: "photo", file: "File:Rally.jpg", style: "full-bleed"}}).success);
  assert.ok(Beat.safeParse({...beat, show: {type: "clip", file: "File:Rally.webm", frame: "full-bleed"}}).success);
  assert.ok(!Beat.safeParse({...beat, show: {type: "clip", file: "File:Rally.webm", frame: "wide"}}).success);
  assert.ok(Clip.safeParse({...photo, src: `clips/prepared/${"c".repeat(64)}.mp4`, source: "Internet Archive",
    media_seconds: 4, frame: "full-bleed"}).success);
});
