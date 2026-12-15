import React from "react";
import {Img, useVideoConfig} from "remotion";
import {ClipGraphic, CourtesyCredits, Credit, PhotoGraphic} from "../documentary/Photo";
import {DarkRoomBack, DarkRoomFinish, ROOM_TONES, type DarkRoom} from "./rooms";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease, lerp} from "../engine/ease";
import type {ActorState} from "../engine/timeline";
import {POSES, stature, viewJoints, type Pose} from "../rigs/body";
import {Person} from "../rigs/Person";
import {outline} from "../rigs/finish";
import {DEFAULT_HOST_FIGURE, DEFAULT_HOST_ROOM, DEFAULT_HOST_LOOK, type EpisodeSpec, type HostGesture, type LookSpec, type SceneSpec} from "../spec/schema";
import {FIGURE_LOOKS, HostFigure} from "./HostFigure";
import {fontStack, type Theme} from "../theme/themes";
import {imageUrl} from "../world/image-place";
import {mix, palette, type Palette} from "../world/palette";
import {hostPerformance} from "./performance";

const BOOKS = ["#ce7158", "#e4a94f", "#638d8a", "#a97975", "#7e9162", "#edc87c",
  "#729fa7", "#b95c48", "#977a9e", "#dcc39a"];

function Books({x, y, count, seed}: {x: number; y: number; count: number; seed: number}) {
  let offset = 0;
  return <g transform={`translate(${x} ${y})`}>
    {Array.from({length: count}, (_, i) => {
      const width = 19 + (i * 13 + seed) % 19;
      const height = 66 + (i * 37 + seed * 19) % 69;
      const colour = BOOKS[(i + seed) % BOOKS.length];
      const left = offset;
      offset += width + 4;
      return <g key={i} transform={`translate(${left} 0) rotate(${i === count - 1 ? 8 : 0})`}>
        <rect x={0} y={-height} width={width} height={height} rx={3} fill={colour} />
        <rect x={width - 5} y={3 - height} width={3} height={height - 5} rx={1} fill="#524047" opacity={0.16} />
        <path d={`M4 ${16 - height} h${width - 8} M4 -15 h${width - 8}`}
          stroke="#fff4d9" strokeWidth={2} opacity={0.6} />
      </g>;
    })}
  </g>;
}

function Plant({x, y}: {x: number; y: number}) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M0 -30 Q-2 -94 -38 -110 M0 -25 Q4 -80 33 -100 M-1 -40 Q-9 -95 -2 -122"
      stroke="#54765a" strokeWidth={4} fill="none" />
    <path d="M-15 -84 Q-50 -82 -62 -118 Q-31 -126 -15 -84Z M8 -62 Q27 -107 58 -106 Q52 -74 8 -62Z"
      fill="#6d9571" />
    <path d="M-3 -89 Q-22 -125 0 -142 Q16 -116 -3 -89Z M-6 -60 Q-39 -55 -53 -87 Q-23 -92 -6 -60Z"
      fill="#8cac75" />
    <path d="M-29 -42 H29 L22 -5 Q0 5 -22 -5Z" fill="#c4785f" />
    <ellipse cy={-41} rx={29} ry={5} fill="#a6604e" />
  </g>;
}

function Shelves({id, angle}: {id: string; angle: boolean}) {
  return <g transform={angle ? "translate(-80 -15) skewY(2)" : undefined} style={{filter: "blur(2.3px)"}}>
    <rect x={-200} y={-180} width={1640} height={1000} fill={`url(#${id}-wall)`} />
    <rect x={-100} y={-50} width={445} height={780} rx={12} fill="#dba78a" />
    <rect x={858} y={-50} width={475} height={780} rx={12} fill="#d2a88f" />
    {[-85, 877].map(x => <g key={x}>
      <rect x={x} y={-45} width={410} height={720} rx={6} fill="#ba876e" opacity={0.32} />
      <rect x={x + 6} y={-45} width={396} height={720} rx={6} fill="#e0b79e" />
      {[156, 332, 508].map(y => <rect key={y} x={x + 6} y={y} width={396} height={29}
        fill="#a67b65" opacity={0.14} />)}
    </g>)}
    <Books x={14} y={151} count={8} seed={5} />
    <Books x={-35} y={328} count={7} seed={9} />
    <Books x={177} y={504} count={4} seed={2} />
    <Books x={901} y={151} count={8} seed={1} />
    <Books x={1013} y={328} count={7} seed={7} />
    <Books x={896} y={504} count={7} seed={4} />
    <Plant x={100} y={505} />
    <g transform="translate(938 327)">
      <path d="M-23 0 Q-40 -30 -14 -51 V-64 H14 V-51 Q40 -30 23 0Z" fill="#629391" />
      <path d="M-16 -4 Q-24 -30 -10 -46" stroke="#9fbbb0" strokeWidth={5} fill="none" />
    </g>
    {[151, 328, 504].map(y => <g key={y}>
      <path d={`M-100 ${y} H345 v14 H-100Z M858 ${y} H1333 v14 H858Z`} fill="#b47f64" />
      <path d={`M-100 ${y} H345 M858 ${y} H1333`} stroke="#f2d0ae" strokeWidth={4} />
    </g>)}
    {[327, 858].map(x => <rect key={x} x={x} y={-50} width={18} height={770} fill="#c49373" />)}
    <rect x={-150} y={-100} width={1500} height={850} fill="#fff0cf" opacity={0.13} />
  </g>;
}

function Lamp({id, angle}: {id: string; angle: boolean}) {
  return <g transform={`translate(${angle ? 302 : 368} 424)`} style={{filter: "blur(1.2px)"}}>
    <ellipse cy={-150} rx={221} ry={203} fill={`url(#${id}-glow)`} />
    <path d="M0 141 V-121" stroke="#926d52" strokeWidth={9} />
    <path d="M2 137 V-121" stroke="#e7b87a" strokeWidth={2} />
    <ellipse cy={-116} rx={58} ry={9} fill="#f1bb70" />
    <path d="M-58 -116 L-37 -190 H38 L58 -116 Q0 -106 -58 -116Z" fill={`url(#${id}-shade)`} />
    <path d="M-54 -116 Q0 -105 54 -116" stroke="#fff5c7" strokeWidth={3} fill="none" />
  </g>;
}

/** A boom-arm podcast mic: the clamp sits on the desk edge at `deskY`, the capsule at (x, y) beside the host's chin,
 *  its grille end pointing up and in at the mouth without covering it. */
function Microphone({id, x, y, deskY, angle}: {id: string; x: number; y: number; deskY: number; angle: boolean}) {
  const d = deskY - y - 4; // the clamp's foot, in the capsule's frame
  const bx = 170, elbow = {x: angle ? 128 : 150, y: d * 0.32};
  return <g transform={`translate(${x} ${y})`}>
    <path d={`M${bx} ${d} V${d - 28} L${elbow.x} ${elbow.y} 24 22`} fill="none" stroke="#393b42" strokeWidth={12}
      strokeLinecap="round" strokeLinejoin="round" />
    <path d={`M${bx - 1} ${d - 30} L${elbow.x} ${elbow.y - 5} 25 18`} fill="none" stroke="#777780" strokeWidth={2.5} />
    <path d={`M${bx + 3} ${d - 6} Q${bx + 3} ${d - 30} ${bx - 10} ${d - 36} L${elbow.x - 8} ${elbow.y - 14} 38 16`}
      fill="none" stroke="#55505a" strokeWidth={3} />
    {[elbow, {x: bx, y: d - 28}].map(joint =>
      <circle key={joint.y} cx={joint.x} cy={joint.y} r={8} fill="#575560" stroke="#33323b" strokeWidth={2} />)}
    <path d={`M${bx - 17} ${d + 5} V${d - 7} Q${bx} ${d - 13} ${bx + 13} ${d - 7} V${d + 10}Z`} fill="#33343a" />
    <g transform="rotate(32)">
      <path d="M-34 11 V25 Q-34 39 -20 39 H21 Q33 39 33 27 V14" fill="none" stroke="#44444e" strokeWidth={6} />
      <rect x={-59} y={-21} width={115} height={45} rx={21} fill={`url(#${id}-mic)`} stroke="#34323a" strokeWidth={2} />
      <path d="M-15 -20 V23" stroke="#6f6a72" strokeWidth={2} />
      {[-11, -5, 1, 7, 13].map(y => <path key={y} d={`M-48 ${y} H-22`} stroke="#a09aa0" strokeWidth={1.4} opacity={0.62} />)}
    </g>
  </g>;
}

const REST: Pose = {...POSES.idle, armF: [13, 30], armB: [-13, -30]};
const GESTURE_ARMS = {
  open: {armB: [-31, -92], armF: REST.armF},
  point: {armB: [-18, -108], armF: REST.armF},
  count: {armB: [-34, -129], armF: REST.armF},
  shrug: {armB: [-37, -89], armF: [37, 89]},
  none: REST,
} satisfies Record<string, Pick<Pose, "armB" | "armF">>;
/** The stick rig draws fewer gestures than the drawn presenter: the nearest one it has. */
const RIG_GESTURE: Record<HostGesture, keyof typeof GESTURE_ARMS> = {open: "open", both: "shrug", together: "none",
  point: "point", count: "count", chop: "point", calm: "none", shrug: "shrug", none: "none"};

function GestureHand({kind, colour}: {kind: "open" | "point" | "count"; colour: string}) {
  const fingers = {
    open: "M-5 0 L-8 -7 Q-9 -10 -6 -10 L-3 -7 L-5 -16 Q-5 -19 -2 -18 L0 -10 L0 -20 Q2 -23 4 -20 L4 -10 L6 -17 Q8 -19 9 -16 L8 -8 L10 -12 Q12 -13 13 -10 L10 2 Q8 9 2 9 Q-4 9 -5 0Z",
    point: "M-5 0 L-6 -7 Q-6 -10 -3 -9 L-1 -6 L1 -16 Q2 -20 5 -18 Q7 -17 5 -13 L4 -7 Q10 -9 11 -4 L10 3 Q8 9 2 9 Q-4 9 -5 0Z",
    count: "M-5 0 L-7 -6 Q-8 -9 -5 -10 L-2 -7 L-4 -17 Q-5 -20 -2 -21 Q0 -21 1 -17 L3 -10 L5 -19 Q6 -22 9 -21 Q11 -20 10 -17 L8 -8 Q12 -9 12 -5 L10 3 Q8 9 2 9 Q-4 9 -5 0Z",
  };
  return <path d={fingers[kind]} transform="translate(-1 -4) scale(.8)" fill={colour} {...outline(colour, 1)} />;
}

function Presenter({scene, look, p, t, x, clip}: {
  scene: SceneSpec; look: LookSpec; p: Palette; t: number; x: number; clip: string;
}) {
  const {mouth, stress, gesture: drawn, amount, blink, tilt, nod} = hostPerformance(scene).at(t);
  const gesture = RIG_GESTURE[drawn];
  const body = stature(look.rig, look.stature);
  const arms = GESTURE_ARMS[gesture];
  const pose: Pose = {...REST,
    armB: [lerp(REST.armB[0], arms.armB[0], amount), lerp(REST.armB[1], arms.armB[1], amount)],
    armF: [lerp(REST.armF[0], arms.armF[0], amount), lerp(REST.armF[1], arms.armF[1], amount)],
    head: tilt - 6 * stress - 4 * nod + (gesture === "shrug" ? 8 * amount : 0),
  };
  const joints = viewJoints(body, pose, true);
  const scale = 380 / (joints.hip.y - joints.head.y);
  const state: ActorState = {
    id: "desk-host", x, y: 555 - joints.hip.y * scale - 4 * stress, scale,
    view: "front", facing: 1, tilt: 0, mode: "stand", flight: "hover", pose, body, mouth,
    talking: mouth > 0 ? 1 : 0, gaitKind: "walk", gaitAmount: 0, gaitPhase: 0, lookAt: null,
    emotion: "neutral", emotionFrom: "neutral", emotionAt: 0, eyesClosed: blink, holding: null,
    bothHands: false, seat: null, wingLoss: 0, smear: 0, smearFrom: null, smearTip: 0,
    squash: 0, vx: 0, vy: 0, blur: 0, blurDir: 0, shake: 0, opacity: 1, turn: 0,
  };
  const handsVisible = amount > 0.22;
  const skin = p.skin[look.skin];
  return <g clipPath={clip} style={{filter: "drop-shadow(-2px 0 1px #ffd29a) drop-shadow(0 0 16px #ffdda477)"}}>
    <g data-host-gesture={handsVisible ? gesture : undefined}>
      <style>{`
        [data-host-gesture] [data-arm=far] [data-detail=hand],
        [data-host-gesture=shrug] [data-arm=near] [data-detail=hand] {display: none}
      `}</style>
      <Person look={look} state={state} p={p} t={t} />
    </g>
    {handsVisible && <g transform={`translate(${state.x} ${state.y}) scale(${state.scale})`}>
      <g transform={`translate(${joints.handB.x} ${joints.handB.y}) rotate(${lerp(-110, -24, amount)})`}>
        <GestureHand kind={gesture === "count" || gesture === "point" ? gesture : "open"}
          colour={mix(skin, mix(skin, p.shadow, 0.26), 0.4)} />
      </g>
      {gesture === "shrug" && <g transform={`translate(${joints.handF.x} ${joints.handF.y}) scale(-1 1) rotate(${lerp(-110, -24, amount)})`}>
        <GestureHand kind="open" colour={skin} />
      </g>}
    </g>}
  </g>;
}

/** The finer drawn presenter (HostFigure), placed so her desk edge meets the desk. */
function DrawnPresenter({scene, figure, t, x, clip, id}: {
  scene: SceneSpec; figure: keyof typeof FIGURE_LOOKS; t: number; x: number; clip: string; id: string;
}) {
  const pose = hostPerformance(scene).at(t);
  return <g clipPath={clip}>
    <g data-host-gesture={pose.amount > 0.22 ? pose.gesture : undefined} transform={`translate(${x} 347) scale(1.25)`}>
      <HostFigure look={FIGURE_LOOKS[figure]} pose={pose} id={`${id}-fig`} />
    </g>
  </g>;
}

const PORTRAIT_WIDTH = 0.20;

export function HostPortrait({beside, theme, t}: {
  beside: NonNullable<NonNullable<SceneSpec["host"]>["beside"]>; theme: Theme; t: number;
}) {
  if (t < beside.start) return null;
  const shown = ease("out", (t - beside.start) / 0.35);
  return <div data-host-portrait style={{position: "absolute", right: `${theme.spacing.safe_x * 100}%`,
    bottom: `${Math.max(CAPTION_ZONE + 0.015, theme.spacing.safe_y) * 100}%`, width: `${100 * PORTRAIT_WIDTH}%`, boxSizing: "border-box",
    border: "0.26cqh solid #fff", background: "#000", color: "#fff",
    boxShadow: "0 4px 18px #0005", opacity: shown, transform: `translateX(${(1 - shown) * 120}%)`,
    fontFamily: fontStack(theme, "text"), textAlign: "center", overflow: "hidden"}}>
    <div style={{height: "42cqh"}}>
      <Img src={imageUrl(beside.photo.src)} alt="" style={{width: "100%", height: "100%", objectFit: "cover",
        objectPosition: "center 30%"}} />
    </div>
    <div style={{fontSize: "2.6cqh", fontWeight: 800, padding: "0.65cqh", overflowWrap: "anywhere"}}>
      {beside.name.toUpperCase()}
    </div>
    <div style={{fontSize: "1.3cqh", padding: "0 0.65cqh 0.55cqh", overflowWrap: "anywhere"}}>
      <Credit photo={beside.photo} />
    </div>
  </div>;
}

export function hostPortraitShift(x: number, zoom: number, safe: number) {
  const portraitLeft = 1200 * (1 - safe - PORTRAIT_WIDTH);
  const micRight = x + 310 * zoom;
  return Math.min(0, portraitLeft - 16 - micRight);
}

/** Where each framing looks (wave 3 A3), in the desk's 1200 x 675 view: the zoom, and the point it centres on. */
const FRAMING_VIEW: Record<string, {zoom: number; focusY?: number; focusX?: number}> = {
  wide: {zoom: 1}, angle: {zoom: 1}, medium: {zoom: 1.45, focusY: 330}, close: {zoom: 2.15, focusY: 268},
  screen: {zoom: 1.06, focusY: 330, focusX: 600},
};
/** The wall screen of the "screen" framing, in the room's own coordinates. */
const SCREEN = {x: 640, y: 92, width: 480, height: 270};

function hostView(framing: string, x: number, t: number, duration: number) {
  const {zoom, focusY, focusX = x} = FRAMING_VIEW[framing] ?? FRAMING_VIEW.wide;
  const z = zoom * (1 + 0.045 * ease("linear", t / duration));
  // The wide view pushes in on the desk as it always has; the tighter ones centre the point they frame.
  const map = focusY === undefined
    ? (px: number, py: number) => ({x: x + z * (px - x), y: 210 + z * (py - 210)})
    : (px: number, py: number) => ({x: 600 + z * (px - focusX), y: 337.5 + z * (py - focusY)});
  const origin = map(0, 0);
  return {zoom: z, map, transform: `translate(${origin.x} ${origin.y}) scale(${z})`};
}

function WallScreen({screen, theme, t, fps, duration}: {screen: NonNullable<NonNullable<SceneSpec["host"]>["screen"]>;
  theme: Theme; t: number; fps: number; duration: number}) {
  if (screen.clip) return <ClipGraphic clip={{...screen.clip, frame: "full-bleed", marks: []}} theme={theme} t={t} fps={fps} duration={duration} />;
  if (screen.photo) return <PhotoGraphic photo={{...screen.photo, style: "full-bleed"}} theme={theme} t={t} duration={duration}
    frame={Math.round(t * fps)} />;
  return null;
}

/** How each backdrop tone treats the photo behind the host (docs/plan-effects-and-script.md step 1): grey for the
 *  past, colour for today, and grey under red for the one shock line of a video. Always blurred and darkened, so the
 *  host stays the subject and her captions stay readable. */
export const HOST_BACKDROP_LOOK = {
  past: {filter: "blur(12px) grayscale(1) contrast(1.05) brightness(.46)", tint: undefined},
  today: {filter: "blur(12px) saturate(1.15) brightness(.5)", tint: undefined},
  shock: {filter: "blur(12px) grayscale(1) contrast(1.1) brightness(.55)", tint: "#c0121c"},
} as const;

function Backdrop({backdrop, t, duration}: {backdrop: NonNullable<NonNullable<SceneSpec["host"]>["backdrop"]>;
  t: number; duration: number}) {
  const look = HOST_BACKDROP_LOOK[backdrop.tone];
  // A slow push keeps the picture alive behind a still host; the tint fades up over the first half second.
  const scale = lerp(1.08, 1.15, Math.min(1, t / Math.max(1, duration)));
  const tint = ease("out", Math.min(1, t / 0.5));
  return <div data-host-backdrop={backdrop.tone} style={{position: "absolute", inset: 0, overflow: "hidden", background: "#0b0b0d"}}>
    <Img src={imageUrl(backdrop.photo.src)} alt="" style={{position: "absolute", inset: 0, width: "100%", height: "100%",
      objectFit: "cover", filter: look.filter, transform: `scale(${scale.toFixed(4)})`}} />
    {look.tint && <div style={{position: "absolute", inset: 0, background: look.tint, mixBlendMode: "multiply", opacity: 0.85 * tint}} />}
    <div style={{position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 42%, transparent 35%, #000000a8 100%)"}} />
  </div>;
}

export function HostDesk({episode, scene, t, theme}: {episode: EpisodeSpec; scene: SceneSpec; t: number; theme: Theme}) {
  const id = `host-${React.useId().replace(/[^\w-]/g, "")}`;
  const {fps} = useVideoConfig();
  const framing = scene.host?.framing ?? "medium";
  const angle = framing === "angle";
  const screen = framing === "screen";
  const x = angle ? 695 : screen ? 390 : 600;
  const view = hostView(framing, x, t, scene.duration);
  const beside = scene.host?.beside;
  const shift = beside ? hostPortraitShift(x, view.zoom, theme.spacing.safe_x) * ease("inOut", 1 + (t - beside.start) / 0.35) : 0;
  const desk = angle ? "M-250 532 L1450 570" : "M-250 545 H1450";
  const figure = episode.host_figure ?? DEFAULT_HOST_FIGURE;
  const drawn = figure !== "rig";
  const room = episode.host_room ?? DEFAULT_HOST_ROOM;
  const dark = room !== "bookshelf" ? ROOM_TONES[room] : undefined;
  const wood = dark?.wood ?? ["#d4a184", "#c09176", "#9e705f"];
  const transform = `translate(${shift} 0) ${view.transform}`;
  const topLeft = view.map(SCREEN.x, SCREEN.y), bottomRight = view.map(SCREEN.x + SCREEN.width, SCREEN.y + SCREEN.height);
  const percent = (value: number, of: number) => `${(100 * value / of).toFixed(3)}%`;
  const backdrop = scene.host?.backdrop;
  return <div style={{position: "absolute", inset: 0, overflow: "hidden"}}>
    {backdrop && <Backdrop backdrop={backdrop} t={t} duration={scene.duration} />}
    <svg width="100%" height="100%" viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" style={{position: "absolute", inset: 0}}>
      <defs>
        <radialGradient id={`${id}-wall`} cx=".48" cy=".44" r=".78">
          <stop stopColor="#fff0c9" /><stop offset=".64" stopColor="#edc4a6" /><stop offset="1" stopColor="#b68f83" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#fff4b3" stopOpacity=".85" /><stop offset="1" stopColor="#ffdd81" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-shade`} x2="100%" y2="15%">
          <stop stopColor="#eab86c" /><stop offset=".5" stopColor="#ffe1a1" /><stop offset="1" stopColor="#edb967" />
        </linearGradient>
      </defs>
      <g transform={transform}>
        {backdrop ? null : dark ? <DarkRoomBack id={id} room={room as DarkRoom} /> : <>
          <Shelves id={id} angle={angle} />
          <Lamp id={id} angle={angle} />
        </>}
        {screen && <g>
          <rect x={SCREEN.x - 14} y={SCREEN.y - 14} width={SCREEN.width + 28} height={SCREEN.height + 28} rx={8}
            fill="#0d0d10" stroke="#3a3a42" strokeWidth={3} />
          <rect x={SCREEN.x} y={SCREEN.y} width={SCREEN.width} height={SCREEN.height} fill="#1b1d22" />
        </g>}
      </g>
    </svg>
    <CourtesyCredits photos={[backdrop?.photo]} right={`${theme.spacing.safe_x * 100}%`} />
    {screen && scene.host?.screen && <div data-host-screen style={{position: "absolute", overflow: "hidden",
      left: percent(topLeft.x + shift, 1200), top: percent(topLeft.y, 675),
      width: percent(bottomRight.x - topLeft.x, 1200), height: percent(bottomRight.y - topLeft.y, 675),
      containerType: "size", filter: "brightness(.92)"}}>
      <WallScreen screen={scene.host.screen} theme={theme} t={t} fps={fps} duration={scene.duration} />
      <div style={{position: "absolute", inset: 0, background: "linear-gradient(160deg, #ffffff14, transparent 40%)"}} />
    </div>}
    <svg width="100%" height="100%" viewBox="0 0 1200 675" preserveAspectRatio="xMidYMid slice" style={{position: "absolute", inset: 0}}>
      <defs>
        <linearGradient id={`${id}-wood`} x2="0%" y2="100%">
          <stop stopColor={wood[0]} /><stop offset=".23" stopColor={wood[1]} /><stop offset="1" stopColor={wood[2]} />
        </linearGradient>
        <linearGradient id={`${id}-mic`} x2="0%" y2="100%">
          <stop stopColor="#76737e" /><stop offset=".45" stopColor="#4b4955" /><stop offset="1" stopColor="#272932" />
        </linearGradient>
        <clipPath id={`${id}-waist`}><path d={`${desk} V-150 H-250Z`} /></clipPath>
      </defs>
      <g transform={transform}>
        <g style={dark ? {filter: `drop-shadow(-2px -1px 1.5px ${dark.rim}80)`} : undefined}>
          {figure === "rig"
            ? <Presenter scene={scene} look={episode.host ?? DEFAULT_HOST_LOOK} p={palette(episode.palette)} t={t}
              x={x} clip={`url(#${id}-waist)`} />
            : <DrawnPresenter scene={scene} figure={figure as keyof typeof FIGURE_LOOKS}
              t={t} x={x} clip={`url(#${id}-waist)`} id={id} />}
        </g>
        <path d={`${desk} V785 H-250Z`} fill={`url(#${id}-wood)`} />
        <path d={desk} fill="none" stroke={dark?.edge ?? "#edbd96"} strokeWidth={5} />
        <path d={desk} transform="translate(0 22)" fill="none" stroke="#936653" opacity={0.32} strokeWidth={3} />
        <Microphone id={id} x={x + (drawn ? 150 : 118)} y={(angle ? 286 : 280) + (drawn ? 34 : 0)} deskY={angle ? 552 : 545} angle={angle} />
      </g>
    </svg>
    {dark && <DarkRoomFinish />}
  </div>;
}
