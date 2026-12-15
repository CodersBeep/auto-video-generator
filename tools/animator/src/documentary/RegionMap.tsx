import React, {useMemo} from "react";
import {AbsoluteFill, Img, useCurrentFrame, useVideoConfig} from "remotion";
import {imageUrl} from "../world/image-place";
import type {RegionMapSpec} from "../spec/schema";
import {ease} from "../engine/ease";
import {mix} from "../world/palette";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {MapRelief} from "./MapRelief";
import {GoldText} from "./Keyword";
import {PaperGrain} from "../style/texture";
import {CAPTION_ZONE} from "../engine/Captions";
import {CourtesyCredits} from "./Photo";

/**
 * A region map filling the frame, drawn from the Natural Earth outlines that tools/stickman/maps.py cut for the scene.
 * The camera zooms from `camera.from` to `camera.to` (wide to close, the zoom even on a log scale) and then pushes in
 * slowly. Shaded regions, borders and ceasefire lines (dashed, drawing themselves), routes (drawing themselves with
 * an arrowhead) and pins (dropping in with a label) each come in at their `start`, which the voice timing has set to
 * the word that names them.
 */
export function RegionMap({map, theme, duration}: {map: RegionMapSpec; theme: Theme; duration: number}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return <MapGraphic map={map} theme={theme} t={frame / fps} duration={duration} width={width} height={height} />;
}

type Box = [number, number, number, number];
type LonLat = [number, number];
/** A view of the plane: its centre and width in plane units (x = lon * cos(lat0), y = -lat). */
type View = {cx: number; cy: number; w: number};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** How long a region takes to change hands (maps.py TURN_SECONDS). */
export const TURN_SECONDS = 0.9;
/** How long a typed place label takes to type in (maps.py typing_seconds). */
export const typingSeconds = (text: string) => Math.min(1.4, 0.07 * [...text].length);
/** Where along a front its arrows stand: three on one line (two when its label takes the middle), two on each of
 *  several. */
export const frontArrowShares = (paths: number, labelled = false) =>
  paths > 1 || labelled ? [0.22, 0.78] : [0.2, 0.5, 0.8];
/** A side's colour on this map: gold is the accent, red the action colour. */
export const sideColour = (side: "gold" | "red", c: {accent: string; action: string}) =>
  side === "red" ? c.action : c.accent;

/** The glowing map's colours: a night-dark satellite ground, gold-lit regions and a hot red for pins and lines. */
export const GLOW = {background: "#06142a", background_edge: "#010409", muted: "#a9c2e0", ink: "#f6f8fc",
  accent: "#ffcc2e", action: "#ff4a3a", highlight: "#ff6a3d", pool: "#050d1ad9"};

/** The 16:9 (or the frame's own shape) view that holds a box. */
export function viewOf(box: Box, k: number, aspect: number): View {
  const [w, s, e, n] = box;
  const width = (e - w) * k, height = n - s;
  return {cx: (w + e) / 2 * k, cy: -(s + n) / 2, w: Math.max(width, height * aspect)};
}

/**
 * The camera at `t`: the zoom runs on a log scale, and the centre moves in step with how much of the zoom is done,
 * so the place being zoomed into stays in frame the whole way. After the move the view narrows by `push` until the
 * scene ends.
 */
export function cameraAt(map: RegionMapSpec, t: number, duration: number, aspect: number): View {
  const k = Math.cos(map.lat0 * Math.PI / 180);
  const to = viewOf(map.camera.to as Box, k, aspect);
  const {start, duration: moving, push} = map.camera;
  let view = to;
  if (map.camera.from && moving > 0) {
    const from = viewOf(map.camera.from as Box, k, aspect);
    const p = ease("travel", (t - start) / moving);
    const w = from.w * (to.w / from.w) ** p;
    const share = Math.abs(from.w - to.w) > 1e-9 ? (from.w - w) / (from.w - to.w) : p;
    view = {cx: from.cx + (to.cx - from.cx) * share, cy: from.cy + (to.cy - from.cy) * share, w};
  }
  const settled = map.camera.from ? start + moving : 0;
  const pushed = ease("inOut", (t - settled) / Math.max(0.5, duration - settled));
  return {...view, w: view.w * (1 - push * pushed)};
}

/** How long a face on a map takes to pop in, and how long a speech bubble takes to open and close. */
export const FACE_IN = 0.45;
export const BUBBLE_IN = 0.3;

/** A small plane or ship travelling along a route (docs/plan-effects-and-script.md step 2), nose along +x. */
export function vehiclePath(vehicle: "plane" | "ship", size: number) {
  const s = size / 2;
  return vehicle === "plane"
    ? `M ${s} 0 L ${s * 0.55} ${-s * 0.12} L ${s * 0.1} ${-s * 0.12} L ${-s * 0.35} ${-s * 0.9} L ${-s * 0.55} ${-s * 0.9} ` +
      `L ${-s * 0.25} ${-s * 0.12} L ${-s * 0.75} ${-s * 0.12} L ${-s * 0.95} ${-s * 0.42} L ${-s * 1.05} ${-s * 0.42} ` +
      `L ${-s * 0.92} 0 L ${-s * 1.05} ${s * 0.42} L ${-s * 0.95} ${s * 0.42} L ${-s * 0.75} ${s * 0.12} L ${-s * 0.25} ${s * 0.12} ` +
      `L ${-s * 0.55} ${s * 0.9} L ${-s * 0.35} ${s * 0.9} L ${s * 0.1} ${s * 0.12} L ${s * 0.55} ${s * 0.12} Z`
    : `M ${s} 0 L ${s * 0.45} ${-s * 0.42} L ${-s * 0.9} ${-s * 0.42} L ${-s * 0.9} ${s * 0.42} L ${s * 0.45} ${s * 0.42} Z ` +
      `M ${-s * 0.4} ${-s * 0.42} L ${-s * 0.4} ${-s * 0.75} L ${s * 0.05} ${-s * 0.75} L ${s * 0.05} ${-s * 0.42} Z`;
}

/** The box of a region's rings in plane units, for its flag to fill. */
function planeBox(rings: LonLat[][], k: number) {
  const xs = rings.flat().map(([lon]) => lon * k), ys = rings.flat().map(([, lat]) => -lat);
  return {x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys)};
}

/** SVG path data for rings in plane units. */
function ringsPath(rings: LonLat[][], k: number): string {
  let d = "";
  for (const ring of rings) {
    d += "M" + ring.map(([lon, lat]) => `${(lon * k).toFixed(3)} ${(-lat).toFixed(3)}`).join("L") + "Z";
  }
  return d;
}

/** The share 0..1 of a polyline from its start, as screen points. */
function partOf(points: [number, number][], share: number): [number, number][] {
  if (share >= 1) return points;
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const goal = lengths[lengths.length - 1] * share;
  const out: [number, number][] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    if (lengths[i] <= goal) { out.push(points[i]); continue; }
    const f = (goal - lengths[i - 1]) / Math.max(1e-9, lengths[i] - lengths[i - 1]);
    out.push([points[i - 1][0] + (points[i][0] - points[i - 1][0]) * f, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * f]);
    break;
  }
  return out;
}

const line = (points: [number, number][]) => "M" + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");

/** Graticule spacing in degrees for a view `degrees` wide: about six lines across. */
function graticuleStep(degrees: number): number {
  for (const step of [1, 2, 5, 10, 15, 30]) if (degrees / step <= 8) return step;
  return 30;
}

type Rect = {x: number; y: number; w: number; h: number};
const overlapping = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Where a pin's label goes: to the right, then left, above or below, the first spot that stays in the safe frame
 * and clear of labels already placed.
 */
export function placeLabel(at: [number, number], size: [number, number], gap: number, frame: Rect, taken: Rect[]): Rect {
  const [w, h] = size;
  const [x, y] = at;
  const spots: Rect[] = [
    {x: x + gap, y: y - h / 2, w, h}, {x: x - gap - w, y: y - h / 2, w, h},
    {x: x - w / 2, y: y - gap * 1.4 - h, w, h}, {x: x - w / 2, y: y + gap, w, h},
  ];
  const inside = (r: Rect) => r.x >= frame.x && r.y >= frame.y && r.x + r.w <= frame.x + frame.w && r.y + r.h <= frame.y + frame.h;
  return spots.find(r => inside(r) && !taken.some(o => overlapping(r, o)))
    ?? spots.find(inside) ?? spots[0];
}

/** A rough width for a line of type, so labels can be placed before the browser lays them out. */
const textWidth = (text: string, size: number, spacing = 0) => [...text].length * size * (0.56 + spacing);

export function MapGraphic({map, theme, t, duration, width, height, framing}: {map: RegionMapSpec; theme: Theme; t: number;
  duration: number; width: number; height: number; framing?: {shot: number; progress: number}}) {
  const px = scaled(height);
  const glow = map.style === "glow" && map.base !== "paper";
  const paper = map.base === "paper";
  const c = paper ? {...theme.palette, background: "#e6cda1", background_edge: "#67452e", muted: "#65462e",
    ink: "#422719", accent: "#934732", action: "#aa4030", highlight: "#bd3427", pool: "#f3dfb9ee"}
    : glow ? {...theme.palette, ...GLOW} : theme.palette;
  const k = Math.cos(map.lat0 * Math.PI / 180);
  const aspect = width / height;
  const view = cameraAt(map, t, duration, aspect);
  if (framing?.shot) {
    const detail = framing.shot % 2 === 1;
    const pin = [...map.pins].reverse().find(pin => pin.start <= t);
    if (detail && pin) {
      const [lon, lat] = pin.at;
      const limit = view.w * 0.14;
      view.cx += Math.max(-limit, Math.min(limit, (lon * k - view.cx) * 0.3));
      view.cy += Math.max(-limit / aspect, Math.min(limit / aspect, (-lat - view.cy) * 0.3));
    } else {
      view.cx += view.w * (0.07 - 0.14 * framing.progress);
    }
    view.w *= detail ? 0.82 - 0.05 * framing.progress : 0.94;
  }
  const scale = width / view.w;
  const toScreen = ([lon, lat]: LonLat): [number, number] =>
    [(lon * k - view.cx) * scale + width / 2, (-lat - view.cy) * scale + height / 2];
  const settledView = viewOf(map.camera.to as Box, k, aspect);

  const shapes = useMemo(() => ({
    land: map.land.map(country => ({focus: !!country.focus, d: ringsPath(country.rings as LonLat[][], k)})),
    detail: map.detail?.land.map(country => ({focus: !!country.focus, d: ringsPath(country.rings as LonLat[][], k)})),
    states: ringsPath(map.states as LonLat[][], k),
    regions: map.regions.map(region => ringsPath(region.rings as LonLat[][], k)),
  }), [map, k]);

  const sea = c.background;
  // A glowing map always stands on the satellite imagery, so it reads the same whatever base the topic gave.
  const relief = map.base === "relief" || glow;
  const landFill = mix(c.background, c.muted, paper ? 0.36 : 0.17);
  const focusFill = mix(c.background, c.accent, paper ? 0.48 : 0.3);
  const coast = mix(c.background, c.muted, paper ? 0.82 : 0.5);
  const id = `map-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const transform = `translate(${width / 2} ${height / 2}) scale(${scale}) translate(${-view.cx} ${-view.cy})`;

  // The detail layer fades in over the coarse one as the view narrows to the box it was cut for. The coarse land
  // stays whole beneath it (two half-faded layers would show the box's edge), and only once the detail is solid does
  // the coarse land inside the box fade, taking its rougher coastline with it.
  let detail = 0, coarseInside = 1;
  if (map.detail) {
    const [w, , e] = map.detail.clip;
    const clipWidth = (e - w) * k;
    detail = map.camera.from ? clamp01((clipWidth - view.w) / (clipWidth * 0.25)) : 1;
    coarseInside = map.camera.from ? 1 - clamp01((clipWidth * 0.75 - view.w) / (clipWidth * 0.08)) : 0;
  }
  const clip = map.detail?.clip as Box | undefined;
  const clipRect = clip && {x: clip[0] * k, y: -clip[3], width: (clip[2] - clip[0]) * k, height: clip[3] - clip[1]};
  // Country labels and state borders belong to the close view: they come in as the camera arrives.
  const near = clamp01((settledView.w * 1.5 - view.w) / (settledView.w * 0.5));

  const degreesWide = view.w / k;
  const step = graticuleStep(degreesWide);
  const graticule: string[] = [];
  const west = (view.cx - view.w / 2) / k, east = (view.cx + view.w / 2) / k;
  const north = -(view.cy - view.w / aspect / 2), south = -(view.cy + view.w / aspect / 2);
  for (let lon = Math.ceil(west / step) * step; lon <= east; lon += step) {
    graticule.push(line([toScreen([lon, Math.max(-85, south - 1)]), toScreen([lon, Math.min(85, north + 1)])]));
  }
  for (let lat = Math.ceil(south / step) * step; lat <= north; lat += step) {
    graticule.push(line([toScreen([west - 1, lat]), toScreen([east + 1, lat])]));
  }

  const countryLand = (layer: {focus: boolean; d: string}[]) => <>
    {layer.map((country, i) => <path key={i} d={country.d} fill={glow ? "none" : country.focus ? focusFill : landFill}
      stroke={coast}
      strokeWidth={px(country.focus ? 1.8 : 1.2)} vectorEffect="non-scaling-stroke"
      strokeLinejoin="round" />)}
  </>;

  const labelSize = px(30);
  const pillSize = px(32);
  const safeX = theme.spacing.safe_x * (paper ? 1 : 0.6);
  const safeY = theme.spacing.safe_y * (paper ? 1 : 0.6);
  const frameRect: Rect = {x: width * safeX, y: height * safeY, w: width * (1 - safeX * 2),
    h: height * (1 - safeY - (paper ? Math.max(safeY, CAPTION_ZONE) : safeY))};
  const taken: Rect[] = [];
  const pill = (key: string, text: string, at: [number, number], tone: string, shown: number, placed?: Rect) => {
    const w = textWidth(text, pillSize) + px(30), h = pillSize * 1.5;
    const r = placed ?? {x: at[0] - w / 2, y: at[1] - h / 2, w, h};
    taken.push(r);
    return <div key={key} style={{position: "absolute", left: r.x, top: r.y, height: h, padding: `0 ${px(15)}px`,
      display: "flex", alignItems: "center", whiteSpace: "nowrap", borderRadius: h / 2, background: c.pool,
      border: `${Math.max(1, px(2))}px solid ${tone}`, color: c.ink, fontFamily: fontStack(theme, "text"),
      fontWeight: 600, fontSize: pillSize, opacity: shown, transform: `translateY(${px(10) * (1 - shown)}px)`,
      boxShadow: "0 4px 18px rgba(0,0,0,0.45)"}}>{text}</div>;
  };

  const overlays: React.ReactNode[] = [];
  const marks: React.ReactNode[] = [];

  map.regions.forEach((region, i) => {
    const shown = ease("out", (t - region.start) / 0.7);
    if (shown <= 0) return;
    if (region.flag) {
      // A flag-filled country: the flag, cropped to the country's shape, fades in under its shade.
      const box = planeBox(region.rings as LonLat[][], k);
      marks.push(<g key={`region-${i}-flag`} data-map-flag>
        <defs><clipPath id={`${id}-flag-${i}`}><path d={shapes.regions[i]} transform={transform} /></clipPath></defs>
        <image href={imageUrl(region.flag.src)} clipPath={`url(#${id}-flag-${i})`} preserveAspectRatio="xMidYMid slice"
          opacity={0.88 * shown} x={(box.x - view.cx) * scale + width / 2} y={(box.y - view.cy) * scale + height / 2}
          width={box.width * scale} height={box.height * scale} />
      </g>);
    }
    // Wave 3 D2: a region changing hands crossfades to the other side's colour, with a brief swell of its border.
    const turning = region.turn ? ease("inOut", (t - region.turn.start) / TURN_SECONDS) : 0;
    const tone = mix(sideColour(region.side, c), sideColour(region.side === "red" ? "gold" : "red", c), turning);
    const swell = Math.sin(Math.PI * turning) * px(5);
    if (glow) {
      // Lit from within: a soft halo, a warm fill that breathes slowly once it is in, and a bright rim.
      const breath = 0.85 + 0.15 * Math.sin((t - region.start) * 2.4);
      marks.push(<g key={`region-${i}`} data-map-glow>
        <g filter={`url(#${id}-halo)`}><path d={shapes.regions[i]} transform={transform} fill="none" stroke={tone}
          strokeOpacity={0.9 * shown * breath} strokeWidth={px(18)} vectorEffect="non-scaling-stroke"
          strokeLinejoin="round" /></g>
        <path d={shapes.regions[i]} transform={transform} fill={tone} fillOpacity={0.3 * shown * breath}
          stroke={mix(tone, "#ffffff", 0.75)} strokeOpacity={shown} strokeWidth={px(3.5) + swell} vectorEffect="non-scaling-stroke"
          strokeLinejoin="round" />
      </g>);
    } else {
      marks.push(<path key={`region-${i}`} d={shapes.regions[i]} transform={transform} fill={tone}
        fillOpacity={0.36 * shown} stroke={tone} strokeOpacity={shown} strokeWidth={px(3) + swell}
        vectorEffect="non-scaling-stroke" strokeLinejoin="round" />);
    }
    const labelIn = ease("out", (t - region.start - 0.3) / 0.5);
    const relabel = region.turn?.label !== undefined;
    if (region.label) overlays.push(pill(`region-label-${i}`, region.label, toScreen(region.at as LonLat), tone,
      labelIn * (relabel ? 1 - turning : 1)));
    if (relabel && turning > 0) overlays.push(pill(`region-turn-${i}`, region.turn!.label!, toScreen(region.at as LonLat),
      tone, turning));
  });

  map.fronts.forEach((front, i) => {
    const share = ease("inOut", (t - front.start) / front.duration);
    if (share <= 0) return;
    const tone = sideColour(front.side, c);
    const paths = front.paths.map(path => (path as LonLat[]).map(toScreen));
    for (const [j, points] of paths.entries()) {
      const d = line(partOf(points, share));
      marks.push(<path key={`front-${i}-${j}-case`} d={d} fill="none" stroke={c.background_edge} strokeOpacity={0.75}
        strokeWidth={px(15)} strokeLinecap="round" strokeLinejoin="round" />);
      marks.push(<path key={`front-${i}-${j}`} d={d} fill="none" stroke={tone} strokeWidth={px(8)} strokeLinecap="round"
        strokeLinejoin="round" />);
    }
    // Once most of the line is down, arrows push off it toward the bearing, creeping forward while the map holds.
    const pushing = ease("out", (t - front.start - front.duration * 0.7) / 0.6);
    const bearing = front.push * Math.PI / 180;
    const [dx, dy] = [Math.sin(bearing), -Math.cos(bearing)];
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const creep = Math.min(1, Math.max(0, t - front.start - front.duration - 0.6) / 4);
    for (const [j, points] of pushing > 0 ? paths.entries() : []) {
      for (const at of frontArrowShares(paths.length, !!front.label)) {
        const base = partOf(points, at).at(-1)!;
        const reach = px(22) + px(46) * pushing + px(26) * creep;
        const [x, y] = [base[0] + dx * reach, base[1] + dy * reach];
        const L = px(78), W = px(36);
        marks.push(<path key={`front-${i}-${j}-arrow-${at}`} opacity={pushing}
          d={`M ${L / 2} 0 L ${L / 2 - W * 0.9} ${-W} L ${L / 2 - W * 0.9} ${-W * 0.42} L ${-L / 2} ${-W * 0.42}
            L ${-L / 2} ${W * 0.42} L ${L / 2 - W * 0.9} ${W * 0.42} L ${L / 2 - W * 0.9} ${W} Z`}
          transform={`translate(${x} ${y}) rotate(${angle})`} fill={tone} fillOpacity={0.92} stroke={c.background_edge}
          strokeWidth={px(3)} strokeLinejoin="round" />);
      }
    }
    // The label sits on the line's middle, between the arrows.
    const [lx, ly] = front.label_at ? toScreen(front.label_at as LonLat) : [0, 0];
    if (front.label && front.label_at) overlays.push(pill(`front-label-${i}`, front.label, [lx, ly], tone,
      ease("out", (t - front.start - front.duration * 0.6) / 0.5)));
  });

  map.lines.forEach((entry, i) => {
    const share = ease("inOut", (t - entry.start) / entry.duration);
    if (share <= 0) return;
    const dash = entry.style === "dashed" ? `${px(20)} ${px(13)}` : undefined;
    for (const [j, path] of entry.paths.entries()) {
      const d = line(partOf((path as LonLat[]).map(toScreen), share));
      marks.push(<path key={`line-${i}-${j}-under`} d={d} fill="none" stroke={c.background_edge} strokeOpacity={0.7}
        strokeWidth={px(10)} strokeLinecap="round" strokeLinejoin="round" />);
      marks.push(<path key={`line-${i}-${j}`} d={d} fill="none" stroke={c.action} strokeWidth={px(5)}
        strokeDasharray={dash} strokeLinejoin="round" />);
    }
    if (entry.label && entry.label_at) overlays.push(pill(`line-label-${i}`, entry.label, toScreen(entry.label_at as LonLat),
      c.action, ease("out", (t - entry.start - entry.duration * 0.6) / 0.5)));
  });

  map.routes.forEach((route, i) => {
    // The eased curve only comes within a hair of 1, so the end is decided by the clock.
    const done = t - route.start >= route.duration;
    const share = done ? 1 : ease("travel", (t - route.start) / route.duration);
    if (share <= 0) return;
    const points = (route.points as LonLat[]).map(toScreen);
    // A route ending on a pin stops short of it, so the arrowhead shows below the marker.
    const end = points[points.length - 1];
    const pinned = map.pins.some(pin => {
      const [x, y] = toScreen(pin.at as LonLat);
      return Math.hypot(x - end[0], y - end[1]) < px(24);
    });
    const length = points.slice(1).reduce((sum, p, j) => sum + Math.hypot(p[0] - points[j][0], p[1] - points[j][1]), 0);
    const reach = pinned && length > px(120) ? (length - px(20)) / length : 1;
    const drawn = partOf(points, share * reach);
    const d = line(drawn);
    const dash = route.style === "dashed" ? `${px(18)} ${px(12)}` : undefined;
    marks.push(<path key={`route-${i}-case`} d={d} fill="none" stroke={c.background_edge} strokeOpacity={0.75}
      strokeWidth={px(13)} strokeLinecap="round" strokeLinejoin="round" />);
    marks.push(<path key={`route-${i}`} d={d} fill="none" stroke={c.accent} strokeWidth={px(6)} strokeLinecap="round"
      strokeLinejoin="round" strokeDasharray={dash} />);
    const tip = drawn[drawn.length - 1];
    const before = drawn.length > 1 ? drawn[drawn.length - 2] : points[0];
    const angle = Math.atan2(tip[1] - before[1], tip[0] - before[0]) * 180 / Math.PI;
    if (route.vehicle) {
      // The plane or ship rides the tip of the line, and settles on the end once it has drawn.
      const parked = done ? clamp01(1 - (t - route.start - route.duration - 0.6) / 0.4) : 1;
      if (parked > 0) marks.push(<path key={`route-${i}-vehicle`} data-map-vehicle={route.vehicle}
        d={vehiclePath(route.vehicle, px(46))} transform={`translate(${tip[0]} ${tip[1]}) rotate(${angle})`}
        fill={c.ink} stroke={c.background_edge} strokeWidth={px(2.5)} strokeLinejoin="round" opacity={parked} />);
    }
    if (!done) {
      if (!route.vehicle) marks.push(<circle key={`route-${i}-head`} cx={tip[0]} cy={tip[1]} r={px(10)} fill={c.highlight}
        stroke={c.background_edge} strokeWidth={px(3)} />);
    } else {
      const size = px(26);
      marks.push(<path key={`route-${i}-arrow`} d={`M ${size * 0.5} 0 L ${-size * 0.55} ${-size * 0.6} L ${-size * 0.25} 0 L ${-size * 0.55} ${size * 0.6} Z`}
        transform={`translate(${tip[0]} ${tip[1]}) rotate(${angle})`} fill={c.accent} stroke={c.background_edge}
        strokeWidth={px(3)} strokeLinejoin="round" />);
    }
    if (route.label && route.label_at) overlays.push(pill(`route-label-${i}`, route.label, toScreen(route.label_at as LonLat),
      c.accent, ease("out", (t - route.start - route.duration * 0.5) / 0.5)));
  });

  // Every pin's marker is kept clear by the labels, including pins still to drop, so no label moves when they do.
  const head = px(15);
  for (const pin of map.pins) {
    const [x, y] = toScreen(pin.at as LonLat);
    taken.push({x: x - head, y: y - head * 3.3, w: head * 2, h: head * 3.4});
  }
  map.pins.forEach((pin, i) => {
    const local = t - pin.start;
    if (local <= 0) return;
    const [x, y] = toScreen(pin.at as LonLat);
    const drop = ease("out", local / 0.45);
    const bounce = local < 0.45 ? 0 : Math.sin(Math.min(1, (local - 0.45) / 0.3) * Math.PI) * px(8);
    const lift = px(70) * (1 - drop) + bounce;
    const pulse = clamp01((local - 0.35) / (paper ? 0.75 : 1.1));
    marks.push(<g key={`pin-${i}`}>
      <ellipse cx={x} cy={y} rx={px(14) * drop} ry={px(5) * drop} fill="rgba(0,0,0,0.5)" />
      {pulse > 0 && pulse < 1 && <circle cx={x} cy={y} r={px(10) + px(paper ? 30 : 48) * ease("out", pulse)} fill="none"
        stroke={c.highlight} strokeWidth={px(3)} opacity={1 - pulse} />}
      <g transform={`translate(${x} ${y - lift})`} opacity={clamp01(local / 0.15)}>
        <path d={`M 0 0 C ${-head * 0.35} ${-head * 1.1} ${-head} ${-head * 1.5} ${-head} ${-head * 2.2}
          A ${head} ${head} 0 1 1 ${head} ${-head * 2.2} C ${head} ${-head * 1.5} ${head * 0.35} ${-head * 1.1} 0 0 Z`}
          fill={c.highlight} stroke={c.background_edge} strokeWidth={px(3)} />
        <circle cx={0} cy={-head * 2.2} r={head * 0.42} fill={c.background_edge} />
      </g>
    </g>);
    if (paper && (x < 0 || x > width || y < 0 || y > height)) return;
    if (paper && local < 0.22) return;
    const size = paper ? px(45) : pillSize;
    const w = Math.min(frameRect.w, textWidth(pin.label, size, paper ? 0.07 : 0) + px(30));
    const h = size * 1.5;
    const spot = placeLabel([x, y - head * 1.3], [w, h], px(26), frameRect, taken);
    if (paper) {
      spot.x = Math.max(frameRect.x, Math.min(spot.x, frameRect.x + frameRect.w - w));
      spot.y = Math.max(frameRect.y, Math.min(spot.y, frameRect.y + frameRect.h - h));
      taken.push(spot);
      overlays.push(<div key={`pin-label-${i}`} style={{position: "absolute", left: spot.x, top: spot.y, width: w,
        height: h, display: "flex", alignItems: "center", justifyContent: "center",
        background: "radial-gradient(ellipse, #382317c9 12%, #38231700 74%)"}}>
        <GoldText text={pin.label} elapsed={local - 0.22} theme={theme} size={size} width={w - px(12)} />
      </div>);
    } else {
      overlays.push(pill(`pin-label-${i}`, pin.label, [x, y], c.highlight, ease("out", (local - 0.35) / 0.45), spot));
    }
  });

  // Faces in circles pinned to their places, popping in with a name under them.
  map.faces.forEach((face, i) => {
    const local = t - face.start;
    if (local <= 0) return;
    const [x, y] = toScreen(face.at as LonLat);
    const grown = clamp01(local / FACE_IN);
    const pop = ease("entrance", grown) * (1 + 0.1 * Math.sin(Math.PI * grown));
    const size = px(150);
    overlays.push(<div key={`face-${i}`} data-map-face style={{position: "absolute", left: x - size / 2, top: y - size * 1.15,
      width: size, opacity: clamp01(local / 0.15), transform: `scale(${pop})`, transformOrigin: "50% 100%",
      display: "flex", flexDirection: "column", alignItems: "center"}}>
      <div style={{width: size, height: size, borderRadius: "50%", overflow: "hidden", border: `${px(5)}px solid ${c.accent}`,
        boxShadow: "0 6px 22px rgba(0,0,0,0.55)", background: c.background_edge}}>
        <Img src={imageUrl(face.photo.src)} alt="" style={{width: "100%", height: "100%", objectFit: "cover",
          filter: "grayscale(1) contrast(1.08)"}} />
      </div>
      <div style={{marginTop: px(8), padding: `${px(4)}px ${px(14)}px`, borderRadius: px(6), background: c.pool,
        color: c.ink, fontFamily: fontStack(theme, "text"), fontWeight: 700, fontSize: px(28), whiteSpace: "nowrap"}}>
        {face.name}</div>
    </div>);
    taken.push({x: x - size / 2, y: y - size * 1.15, w: size, h: size * 1.4});
  });

  if (map.bubble) {
    // A short speech bubble at a place: what someone said there, opening on its word and closing after it is read.
    const {text, start, duration: held} = map.bubble;
    const local = t - start;
    const open = clamp01(local / BUBBLE_IN) * clamp01((held - local) / BUBBLE_IN);
    if (local > 0 && open > 0) {
      const [x, y] = toScreen(map.bubble.at as LonLat);
      const size = px(38);
      // Open away from the nearest face, so the bubble never covers its name.
      const near = map.faces.map(face => toScreen(face.at as LonLat)[0] - x).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      const tail = near !== undefined && near >= 0 ? 82 : near !== undefined ? 18 : 30;
      overlays.push(<div key="bubble" data-map-bubble style={{position: "absolute", left: x, top: y - px(40),
        transform: `translate(-${tail}%, -100%) scale(${0.6 + 0.4 * ease("out", open)})`, transformOrigin: `${tail}% 100%`,
        opacity: open}}>
        <div style={{position: "relative", padding: `${px(16)}px ${px(26)}px`, borderRadius: px(26), background: "#fffdf6",
          color: "#16130f", fontFamily: fontStack(theme, "text"), fontWeight: 700, fontSize: size, maxWidth: width * 0.42,
          lineHeight: 1.2, boxShadow: "0 8px 26px rgba(0,0,0,0.5)"}}>
          “{text}”
          <div style={{position: "absolute", left: `${tail - 4}%`, bottom: -px(22), width: 0, height: 0,
            borderLeft: `${px(14)}px solid transparent`, borderRight: `${px(14)}px solid transparent`,
            borderTop: `${px(24)}px solid #fffdf6`}} />
        </div>
      </div>);
    }
  }

  if (map.typed) {
    // Wave 3 D2: the place's name types itself onto the place as the camera arrives, a caret blinking behind it.
    const {text, start} = map.typed;
    const local = t - start;
    if (local > 0) {
      const [w, s, e, n] = map.camera.to;
      const [x, y] = toScreen([(w + e) / 2, (s + n) / 2]);
      const typed = [...text].slice(0, Math.ceil(clamp01(local / typingSeconds(text)) * [...text].length)).join("");
      const caret = local < typingSeconds(text) + 0.8 && Math.floor(local * 3) % 2 === 0;
      const size = px(66);
      overlays.push(<div key="typed" data-map-typed style={{position: "absolute", left: x, top: y - px(120),
        transform: "translate(-50%, -50%)", padding: `${px(10)}px ${px(26)}px`, borderRadius: px(10),
        background: c.pool, fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: size,
        letterSpacing: "0.12em", textTransform: "uppercase", whiteSpace: "nowrap", color: c.ink,
        boxShadow: "0 6px 26px rgba(0,0,0,0.45)", opacity: clamp01(local / 0.15)}}>
        {typed}<span style={{opacity: caret ? 1 : 0, color: c.accent}}>|</span>
      </div>);
    }
  }

  const heading = map.heading;
  const headingIn = ease("out", (t - 0.2) / theme.motion.enter);
  return (
    <AbsoluteFill data-paper-map={paper || undefined} style={{background: paper ? "#e6cda1" :
      `radial-gradient(ellipse at 50% 45%, ${sea} 0%, ${c.background_edge} 125%)`,
      overflow: "hidden"}}>
      <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
        <defs>
          {clipRect && <>
            <clipPath id={`${id}-in`}><rect {...clipRect} /></clipPath>
            <mask id={`${id}-out`} maskUnits="userSpaceOnUse" x={-1e5} y={-1e5} width={2e5} height={2e5}>
              <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="white" />
              <rect {...clipRect} fill="black" />
            </mask>
          </>}
        </defs>
        {!paper && <g stroke={c.muted} strokeOpacity={0.08} strokeWidth={px(1.5)} fill="none">
          {graticule.map((d, i) => <path key={i} d={d} />)}
        </g>}
        <g transform={transform}>
          {clipRect && coarseInside < 1 ? <>
            <g mask={`url(#${id}-out)`}>{countryLand(shapes.land)}</g>
            {coarseInside > 0 && <g clipPath={`url(#${id}-in)`} opacity={coarseInside}>{countryLand(shapes.land)}</g>}
          </> : countryLand(shapes.land)}
          {shapes.detail && detail > 0 && <g opacity={detail}>{countryLand(shapes.detail)}</g>}
          {shapes.states && <path d={shapes.states} fill="none" stroke={c.muted} strokeOpacity={0.38 * near}
            strokeWidth={px(1.1)} strokeDasharray={`${px(4)} ${px(4)}`} vectorEffect="non-scaling-stroke" />}
        </g>
        {paper && <g stroke={c.muted} strokeOpacity={0.18} strokeWidth={px(1.5)} strokeDasharray="5 6" fill="none">
          {graticule.map((d, i) => <path key={i} d={d} />)}
        </g>}
        {!relief && !paper && marks}
      </svg>
      {paper && <>
        <AbsoluteFill style={{background: "radial-gradient(ellipse at 30% 32%, #ffeac577, transparent 68%), " +
          "radial-gradient(ellipse at center, transparent 37%, #81401d88 100%)", mixBlendMode: "multiply"}} />
        <PaperGrain opacity={0.22} />
        <svg width={width} height={height} style={{position: "absolute", inset: 0}}>{marks}</svg>
      </>}
      {glow && <MapRelief bounds={[west, south, east, north]} toScreen={toScreen} satellite />}
      {relief && !glow && <MapRelief bounds={[west, south, east, north]} toScreen={toScreen} />}
      {/* The hillshade washes out whatever lies under it, so on relief maps the borders are drawn again above it,
          lighter and heavier: country outlines solid, state lines dashed. */}
      {relief && <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
        <g transform={transform} fill="none" strokeLinejoin="round">
          {(shapes.detail && detail > 0.5 ? shapes.detail : shapes.land).map((country, i) => <path key={i} d={country.d}
            stroke={mix(c.muted, "#ffffff", 0.35)} strokeOpacity={(country.focus ? 0.95 : 0.75) * (glow ? 0.55 : 1)}
            strokeWidth={px(country.focus ? 3 : 2.2)} vectorEffect="non-scaling-stroke" />)}
          {shapes.states && <path d={shapes.states} stroke={mix(c.muted, "#ffffff", 0.25)} strokeOpacity={0.8 * near}
            strokeWidth={px(1.8)} strokeDasharray={`${px(6)} ${px(5)}`} vectorEffect="non-scaling-stroke" />}
        </g>
      </svg>}
      {glow && <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 46%, transparent 48%, ${c.background_edge}99 100%)`}} />}
      {relief && <svg width={width} height={height} style={{position: "absolute", inset: 0}}>
        {glow && <defs><filter id={`${id}-halo`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={px(9)} />
        </filter></defs>}
        {marks}
      </svg>}
      {map.labels.map((label, i) => {
        const [x, y] = toScreen(label.at as LonLat);
        const half = textWidth(label.text, labelSize, 0.3) / 2;
        if (paper && (x - half < frameRect.x || x + half > frameRect.x + frameRect.w ||
            y - labelSize < frameRect.y || y + labelSize > frameRect.y + frameRect.h)) return null;
        // On a glow map a country name near the frame's edge fades out instead of being cut by the safe area.
        const gap = Math.min(x - half - width * theme.spacing.safe_x, width * (1 - theme.spacing.safe_x) - x - half,
          y - labelSize - height * theme.spacing.safe_y, height * (1 - theme.spacing.safe_y) - y - labelSize);
        const inside = paper ? 1 : clamp01(gap / px(24));
        if (inside <= 0) return null;
        return <div key={`country-${i}`} style={{position: "absolute", left: x, top: y, transform: "translate(-50%, -50%)",
          fontFamily: fontStack(theme, "display"), fontWeight: 600, fontSize: labelSize, letterSpacing: "0.22em",
          textTransform: "uppercase", whiteSpace: "nowrap", color: c.muted, opacity: 0.8 * near * inside,
          textShadow: paper ? "0 1px 4px #f3dfb9" : `0 2px 10px ${c.background_edge}`}}>{label.text}</div>;
      })}
      {overlays}
      <CourtesyCredits photos={map.faces.map(face => face.photo)} right={`${theme.spacing.safe_x * 100}%`} />
      {heading && <div style={{position: "absolute", left: `${theme.spacing.safe_x * 100}%`,
        top: `${theme.spacing.safe_y * 100}%`, opacity: headingIn, transform: `translateY(${px(theme.motion.slide) * (1 - headingIn)}px)`}}>
        <div style={{fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(54), letterSpacing: "0.08em",
          color: c.ink, textShadow: `0 2px 14px ${c.background_edge}`}}>{heading}</div>
        <div style={{marginTop: px(theme.spacing.unit * 1.5), height: px(3), width: px(220) * ease("entrance", (t - 0.4) / 0.7),
          background: c.accent}} />
      </div>}
    </AbsoluteFill>
  );
}
