import React from "react";
import type {Arm, Arms, Hand, Lips} from "./performance";

/**
 * The finer drawn presenter (docs/plan-host-natural-narration.md 1d): a soft oval face with almond eyes, shaped brows,
 * a light nose line and coloured lips; hair with volume, a side part and a highlight; a real neck and shoulders; arms
 * with upper arm, forearm and hands; a fitted blazer over a coloured top. A warm key light comes from the lamp side
 * (the left of the frame), with a soft rim on the hair and shoulder.
 *
 * Drawn in its own space: the origin is the base of the neck, x to the right of the frame, y down; the desk edge sits
 * at about y = 173. The four looks share the pose and differ in face, hair and outfit.
 */
export type FigureLook = {
  skin: string; shade: string; blush: string; lips: string; iris: string; brow: string;
  hair: string; hairDark: string; shine: string;
  hairStyle: "waves" | "straight" | "shoulder" | "sweep"; part: 1 | -1;
  blazer: string; blazerDark: string; top: string; earrings: "studs" | "drops" | "hoops"; jewel: string; necklace: boolean;
};

export const FIGURE_LOOKS: Record<"a" | "b" | "c" | "d", FigureLook> = {
  // A: long soft waves with a side part, warm brown skin, a charcoal blazer over teal, gold studs.
  a: {skin: "#c98f6b", shade: "#a66f52", blush: "#d9786a", lips: "#a8474c", iris: "#5a3a22", brow: "#2a1a14",
    hair: "#2b1b16", hairDark: "#160d0b", shine: "#6d4a3a", hairStyle: "waves", part: 1,
    blazer: "#3a3d46", blazerDark: "#24262d", top: "#2f7f7a", earrings: "studs", jewel: "#e6c06a", necklace: false},
  // B: long straight hair, a navy blazer over maroon, a thin gold necklace and small drops.
  b: {skin: "#b9805e", shade: "#966248", blush: "#cf6e62", lips: "#9c3f48", iris: "#4a2f1c", brow: "#1f1410",
    hair: "#1d1413", hairDark: "#0d0908", shine: "#5a4040", hairStyle: "straight", part: -1,
    blazer: "#283553", blazerDark: "#18213a", top: "#8a2f3c", earrings: "drops", jewel: "#e9c873", necklace: true},
  // C: shoulder-length waves, a cream blazer over rust, lighter skin, pearl studs.
  c: {skin: "#d8a27e", shade: "#b5815f", blush: "#e08070", lips: "#b2505a", iris: "#3e5a3a", brow: "#3a2418",
    hair: "#4a2c1e", hairDark: "#2a170f", shine: "#8a5c42", hairStyle: "shoulder", part: 1,
    blazer: "#e8dcc6", blazerDark: "#c9b99c", top: "#b5532e", earrings: "studs", jewel: "#f4efe6", necklace: true},
  // D: long hair swept over one shoulder, a black blazer over emerald, deeper skin, small gold hoops.
  d: {skin: "#a8704f", shade: "#87563b", blush: "#c66556", lips: "#8e3a40", iris: "#3b2414", brow: "#1a100c",
    hair: "#181010", hairDark: "#080505", shine: "#4f3836", hairStyle: "sweep", part: -1,
    blazer: "#1f1f24", blazerDark: "#0f0f12", top: "#1f6a4c", earrings: "hoops", jewel: "#dcb45c", necklace: false},
};

export type FigurePose = {lips: Lips; blink: number; brow: number; tilt: number; nod: number; breathe: number;
  glance: number; shoulders: number; arms: Arms};

const SHOULDER = {x: 84, y: 54};
const FORE = 112;

/**
 * Where the elbow goes for a hand: hanging down beside the body while the hand is low (the forearm then comes toward
 * the camera, foreshortened), lifting outward as the hand rises to shoulder height.
 */
export function elbowFor(shoulder: {x: number; y: number}, hand: {x: number; y: number}, side: 1 | -1) {
  const k = Math.max(0, Math.min(1, (90 - hand.y) / 90));
  const out = Math.max(0, side * (hand.x - shoulder.x)) * 0.35;
  const elbow = {x: shoulder.x + side * (16 + 30 * k + out), y: shoulder.y + 80 - 42 * k};
  const reach = Math.hypot(hand.x - elbow.x, hand.y - elbow.y);
  const scale = reach > FORE ? FORE / reach : 1;
  return {elbow, wrist: {x: elbow.x + (hand.x - elbow.x) * scale, y: elbow.y + (hand.y - elbow.y) * scale}};
}

function HandShape({hand, skin, shade}: {hand: Hand; skin: string; shade: string}) {
  // Fingers point up (-y); the palm's base is at the origin.
  const palm = "M-9 2 Q-11 -10 -8 -16 L8 -16 Q11 -10 9 2 Q0 8 -9 2Z";
  const finger = (x: number, length: number, bend = 0) =>
    <path key={x} d={`M${x} -14 q${bend} ${-length / 2} ${bend * 1.5} ${-length}`} stroke={skin} strokeWidth={4.6} strokeLinecap="round" fill="none" />;
  const lines = {stroke: shade, strokeWidth: 0.8, fill: "none", opacity: 0.7};
  let fingers: React.ReactNode;
  switch (hand) {
    case "open":
      fingers = <>{finger(-6, 13, -2)}{finger(-2, 15, -0.5)}{finger(2.5, 15, 0.5)}{finger(6.5, 12, 2)}
        <path d="M-9 -4 q-8 -3 -11 -10" stroke={skin} strokeWidth={5} strokeLinecap="round" fill="none" /></>;
      break;
    case "point":
      fingers = <>{finger(-3, 18, 0)}<path d="M-1 -15 q6 -2 9 3 M1 -12 q7 0 8 5" stroke={skin} strokeWidth={4.6} strokeLinecap="round" fill="none" />
        <path d="M-9 -4 q-6 -4 -7 -10" stroke={skin} strokeWidth={5} strokeLinecap="round" fill="none" /></>;
      break;
    case "count":
      fingers = <>{finger(-4, 16, -2)}{finger(1, 17, 1)}<path d="M4 -14 q5 2 4 7" stroke={skin} strokeWidth={4.6} strokeLinecap="round" fill="none" />
        <path d="M-9 -4 q-6 -2 -6 -9" stroke={skin} strokeWidth={5} strokeLinecap="round" fill="none" /></>;
      break;
    case "chop":
      fingers = <><path d="M-5 -14 L-4 -29 M0 -15 L0 -30 M4 -14 L4 -28" stroke={skin} strokeWidth={4.6} strokeLinecap="round" />
        <path d="M-9 -4 q-5 -5 -5 -12" stroke={skin} strokeWidth={5} strokeLinecap="round" fill="none" /></>;
      break;
    case "down":
      fingers = <>{finger(-6, 12, -1)}{finger(-2, 14, 0)}{finger(2.5, 14, 0)}{finger(6.5, 11, 1)}</>;
      break;
    default:
      fingers = <path d="M-8 -15 q0 -9 7 -10 q8 0 9 9" stroke={skin} strokeWidth={6} strokeLinecap="round" fill="none" />;
  }
  return <g>
    {fingers}
    <path d={palm} fill={skin} />
    <path d="M-6 -12 q6 3 12 0" {...lines} />
  </g>;
}

/** A limb segment from a to b that tapers from width wa to wb, with round ends (drawn in `fill`, or `edge` widened by 3). */
function limbShape(a: {x: number; y: number}, b: {x: number; y: number}, wa: number, wb: number, fill: string, key: string) {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length;
  const d = `M${a.x + nx * wa / 2} ${a.y + ny * wa / 2} L${b.x + nx * wb / 2} ${b.y + ny * wb / 2} L${b.x - nx * wb / 2} ${b.y - ny * wb / 2} L${a.x - nx * wa / 2} ${a.y - ny * wa / 2}Z`;
  return <g key={key} fill={fill}><path d={d} /><circle cx={a.x} cy={a.y} r={wa / 2} /><circle cx={b.x} cy={b.y} r={wb / 2} /></g>;
}

function ArmShape({arm, side, look, lift}: {arm: Arm; side: 1 | -1; look: FigureLook & {id: string}; lift: number}) {
  const shoulder = {x: side * SHOULDER.x, y: SHOULDER.y - lift};
  const {elbow, wrist} = elbowFor(shoulder, arm, side);
  const angle = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) * 180 / Math.PI + 90 + arm.tilt * 0.35;
  const cloth = side < 0 ? mix(look.blazer, "#ffe7c4", 0.08) : look.blazer;
  const cuffAngle = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) * 180 / Math.PI;
  return <g>
    {/* the upper arm, wide at the shoulder, then the forearm narrowing to a cuff at the wrist */}
    {limbShape(shoulder, elbow, 35, 27, look.blazerDark, "upper-edge")}
    {limbShape(elbow, wrist, 26, 21, look.blazerDark, "fore-edge")}
    {limbShape(shoulder, elbow, 32, 24, cloth, "upper")}
    {limbShape(elbow, wrist, 23, 18, cloth, "fore")}
    <path d={`M${shoulder.x - side * 8} ${shoulder.y - 8} Q${(shoulder.x + elbow.x) / 2 - side * 10} ${(shoulder.y + elbow.y) / 2} ${elbow.x - side * 8} ${elbow.y - 4}`}
      stroke="#fff6e0" strokeWidth={4} opacity={side < 0 ? 0.14 : 0.05} strokeLinecap="round" fill="none" />
    <ellipse cx={wrist.x} cy={wrist.y} rx={4} ry={9} transform={`rotate(${cuffAngle} ${wrist.x} ${wrist.y})`} fill={look.top} />
    <g transform={`translate(${wrist.x} ${wrist.y}) rotate(${angle}) translate(0 -3) scale(1.1)`}>
      <HandShape hand={arm.hand} skin={look.skin} shade={look.shade} />
    </g>
  </g>;
}

function Eye({x, look, blink, glance, side}: {x: number; look: FigureLook & {id: string}; blink: number; glance: number; side: 1 | -1}) {
  // A rounded eye, mostly iris, with a soft upper lid and one small flick at the outer corner: a clean, friendly
  // illustrated eye rather than a realistic one (thin almond eyes and spiky lashes read as odd at this size).
  const open = 1 - blink;
  const top = -8.5 * open, bottom = 5.5 * open;
  const shape = `M-11 0 C-10 ${top} 10 ${top} 11 0 C9 ${bottom} -9 ${bottom} -11 0Z`;
  const id = `${look.id}-eye${side}`;
  return <g transform={`translate(${x} 0) scale(${side} 1)`}>
    <defs><clipPath id={id}><path d={shape} /></clipPath></defs>
    {open > 0.12 && <>
      <path d={shape} fill="#fbf6f1" />
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${side * glance * 3.5} -0.8)`}>
          <circle r={6.4} fill={look.iris} />
          <circle r={3.3} fill="#140c08" />
          <circle cx={-2.2} cy={-2.4} r={1.9} fill="#fff" />
          <circle cx={2.2} cy={1.8} r={0.9} fill="#fff" opacity={0.7} />
        </g>
        <path d={`M-11 0 C-10 ${top} 10 ${top} 11 0`} stroke="#000" strokeWidth={4} fill="none" opacity={0.12} />
      </g>
    </>}
    {/* the upper lid with one soft flick at the outer corner */}
    <path d={`M-11.5 0.6 C-10 ${top - 0.6} 10 ${top - 0.6} 11.8 -0.4 Q14 ${-1.6 - open} 15 ${-3 - open}`}
      stroke="#20120d" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>;
}

function Mouth({lips, look}: {lips: Lips; look: FigureLook & {id: string}}) {
  // Small and simple: a soft closed line with a tinted lower lip, or an open mouth with a band of white teeth.
  const w = 8 + 7 * lips.width - 3 * lips.round;
  const open = 9 * lips.open;
  const dark = mix(look.lips, "#000000", 0.45);
  if (open <= 0.8) {
    return <g>
      <path d={`M${-w} 0 Q0 ${2.4 - lips.round} ${w} 0`} stroke={dark} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <path d={`M${-w * 0.6} 2.2 Q0 ${6.2} ${w * 0.6} 2.2 Q0 ${3.4} ${-w * 0.6} 2.2Z`} fill={look.lips} opacity={0.75} />
    </g>;
  }
  const teeth = Math.min(open * 0.45, 3.2);
  return <g>
    <path d={`M${-w} 0 Q0 ${-1.5 - lips.round} ${w} 0 Q${w * 0.7} ${open} 0 ${open + 1} Q${-w * 0.7} ${open} ${-w} 0Z`} fill="#4a1a1d" />
    {lips.teeth > 0.05 && <path d={`M${-w * 0.78} -0.2 Q0 ${-1.4 - lips.round} ${w * 0.78} -0.2 L${w * 0.66} ${teeth} Q0 ${teeth + 0.8} ${-w * 0.66} ${teeth}Z`}
      fill="#fbf7f2" />}
    <path d={`M${-w * 0.55} ${open * 0.9} Q0 ${open + 1} ${w * 0.55} ${open * 0.9} Q0 ${open + 4.2} ${-w * 0.55} ${open * 0.9}Z`} fill={look.lips} opacity={0.8} />
    <path d={`M${-w} 0 Q0 ${-1.5 - lips.round} ${w} 0`} stroke={dark} strokeWidth={1.4} fill="none" strokeLinecap="round" />
  </g>;
}

function mix(a: string, b: string, k: number) {
  const parse = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [parse(a), parse(b)];
  return "#" + x.map((value, i) => Math.round(value + (y[i] - value) * k).toString(16).padStart(2, "0")).join("");
}

/** Hair behind the head and body, by style. */
function BackHair({look}: {look: FigureLook & {id: string}}) {
  const fill = `url(#${look.id}-hair)`;
  switch (look.hairStyle) {
    case "shoulder":
      return <path d="M-62 -128 Q-74 -60 -70 -10 Q-66 22 -50 26 Q-30 12 -24 -30 L24 -30 Q30 12 50 26 Q66 22 70 -10 Q74 -60 62 -128Z" fill={fill} />;
    case "sweep":
      return <path transform={`scale(${look.part} 1)`} d="M60 -130 Q70 -70 60 -30 Q50 -10 30 -26 L-30 -26 Q-40 0 -58 30 Q-74 70 -70 110 Q-92 70 -86 20 Q-80 -40 -66 -126Z" fill={fill} />;
    case "straight":
      return <path d="M-64 -126 Q-70 -40 -74 40 Q-76 86 -60 104 Q-44 80 -34 -20 L34 -20 Q44 80 60 104 Q76 86 74 40 Q70 -40 64 -126Z" fill={fill} />;
    default:
      return <path d="M-64 -128 Q-80 -60 -76 0 Q-84 40 -70 76 Q-76 96 -58 108 Q-48 90 -40 60 Q-30 20 -30 -24 L30 -24 Q30 20 40 60 Q48 90 58 108 Q76 96 70 76 Q84 40 76 0 Q80 -60 64 -128Z" fill={fill} />;
  }
}

/** Hair over the head: the crown with its side part, locks framing the face and falling in front of the shoulders. */
function FrontHair({look}: {look: FigureLook & {id: string}}) {
  const s = look.part;
  const fill = `url(#${look.id}-hair)`;
  const crown = `M${-68 * s} -104 Q${-78 * s} -178 ${-16 * s} -198 Q${52 * s} -208 ${72 * s} -144 Q${76 * s} -118 ${60 * s} -94
    Q${53 * s} -92 ${50 * s} -104 Q${53 * s} -124 ${48 * s} -136 Q${40 * s} -158 ${22 * s} -164 Q${-14 * s} -152 ${-44 * s} -132 Q${-56 * s} -118 ${-58 * s} -94Z`;
  const sweep = `M${24 * s} -168 Q${-26 * s} -164 ${-52 * s} -124 Q${-60 * s} -108 ${-60 * s} -88 Q${-48 * s} -128 ${-24 * s} -146
    Q${-4 * s} -158 ${24 * s} -160Z`;
  const locks = look.hairStyle === "shoulder"
    ? `M-56 -112 Q-64 -60 -58 -20 Q-54 6 -40 14 Q-48 -30 -46 -94Z M56 -100 Q64 -54 60 -18 Q56 6 44 12 Q50 -30 48 -90Z`
    : look.hairStyle === "sweep"
      ? `M${56 * s} -102 Q${66 * s} -40 ${62 * s} 10 Q${60 * s} 60 ${50 * s} 96 Q${74 * s} 70 ${78 * s} 20 Q${80 * s} -50 ${62 * s} -118Z`
      : look.hairStyle === "straight"
        ? `M-56 -108 Q-60 -40 -60 10 Q-60 60 -52 92 Q-42 50 -44 -10 Q-46 -60 -46 -98Z M56 -100 Q60 -40 60 10 Q60 60 52 92 Q42 50 44 -10 Q46 -60 46 -92Z`
        : `M-56 -110 Q-66 -60 -56 -20 Q-48 10 -62 44 Q-66 70 -48 96 Q-36 60 -42 30 Q-48 0 -46 -96Z M56 -100 Q66 -58 56 -18 Q48 12 62 46 Q66 72 48 96 Q36 60 42 30 Q48 0 46 -90Z`;
  return <g>
    <path d={locks} fill={fill} />
    <path d={crown} fill={fill} />
    <path d={sweep} fill={look.hair} opacity={0.9} />
    {/* strands and a soft highlight on the lamp side */}
    <path d={`M${22 * s} -166 L${18 * s} -196`} stroke={look.hairDark} strokeWidth={1.6} opacity={0.8} />
    <path d={`M${-8 * s} -192 Q${-50 * s} -176 ${-62 * s} -120 M${30 * s} -190 Q${58 * s} -176 ${64 * s} -130 M${-6 * s} -164 Q${-40 * s} -146 ${-54 * s} -104 M${-30 * s} -184 Q${-62 * s} -160 ${-66 * s} -110`}
      stroke={look.shine} strokeWidth={1.6} fill="none" opacity={0.55} />
    <path d="M-50 -172 Q-34 -190 -8 -194" stroke={look.shine} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.5} />
    <path d="M-60 -126 Q-66 -150 -50 -170" stroke="#ffd9a0" strokeWidth={2.4} fill="none" opacity={0.45} />
  </g>;
}

export function HostFigure({look: drawn, pose, id}: {look: FigureLook; pose: FigurePose; id: string}) {
  const look = {...drawn, id};
  const breathe = pose.breathe * 1.6;
  const lift = breathe + pose.shoulders;
  const head = `translate(${pose.tilt * 0.6} ${24 + pose.nod * 4 - breathe * 0.5}) rotate(${pose.tilt} 0 -40)`;
  const browLift = -3.2 * pose.brow;
  return <g>
    <defs>
      <linearGradient id={`${look.id}-hair`} x1="0" x2="1" y1="0" y2="1">
        <stop stopColor={look.shine} /><stop offset=".28" stopColor={look.hair} /><stop offset="1" stopColor={look.hairDark} />
      </linearGradient>
      <radialGradient id={`${look.id}-face`} cx=".38" cy=".42" r=".75">
        <stop stopColor={mix(look.skin, "#fff1d6", 0.22)} /><stop offset=".62" stopColor={look.skin} /><stop offset="1" stopColor={look.shade} />
      </radialGradient>
      <linearGradient id={`${look.id}-blazer`} x2="1">
        <stop stopColor={mix(look.blazer, "#ffe7c4", 0.12)} /><stop offset=".5" stopColor={look.blazer} /><stop offset="1" stopColor={look.blazerDark} />
      </linearGradient>
      <radialGradient id={`${look.id}-glow`} cx=".5" cy=".5" r=".5">
        <stop stopColor="#ffe3a6" stopOpacity=".55" /><stop offset="1" stopColor="#ffe3a6" stopOpacity="0" />
      </radialGradient>
    </defs>
    {/* a warm glow behind her head */}
    <ellipse cx={-10} cy={-110} rx={190} ry={170} fill={`url(#${look.id}-glow)`} />
    <g transform={head}><BackHair look={look} /></g>
    {/* neck and the shadow under the chin */}
    <path d={`M-19 -60 L-21 ${4 - lift} Q0 ${12 - lift} 21 ${4 - lift} L19 -60Z`} fill={look.skin} />
    <path d="M-19 -54 Q0 -34 19 -54 L19 -44 Q0 -26 -19 -44Z" fill={look.shade} opacity={0.5} />
    {/* body: the top under a fitted blazer */}
    <g transform={`translate(0 ${-lift * 0.6})`}>
      {/* sloping shoulders, then a torso that narrows to the waist */}
      <path d={`M-21 -2 Q-48 6 -76 ${20 - lift * 0.3} Q-98 ${28 - lift * 0.4} -101 ${54 - lift * 0.4} L-97 96 Q-88 140 -80 178 L-84 232 L84 232 L80 178 Q88 140 97 96 L101 ${54 - lift * 0.4} Q98 ${28 - lift * 0.4} 76 ${20 - lift * 0.3} Q48 6 21 -2Z`}
        fill={`url(#${look.id}-blazer)`} stroke={look.blazerDark} strokeWidth={1.6} />
      <path d="M-24 -2 L0 64 L24 -2 Q0 8 -24 -2Z" fill={look.top} />
      <path d="M-24 -2 Q-10 6 0 6 Q10 6 24 -2" stroke={mix(look.top, "#000000", 0.25)} strokeWidth={2} fill="none" />
      {/* lapels */}
      <path d="M-24 -2 L-6 78 L-14 120 L-40 60 L-30 30Z" fill={look.blazerDark} opacity={0.85} />
      <path d="M24 -2 L6 78 L14 120 L40 60 L30 30Z" fill={look.blazerDark} opacity={0.85} />
      <path d="M-24 -2 L-6 78 M24 -2 L6 78" stroke={mix(look.blazer, "#ffffff", 0.18)} strokeWidth={1.4} opacity={0.6} />
      {/* rim light on the lamp-side shoulder */}
      <path d={`M-30 3 Q-62 10 -84 ${24 - lift * 0.4}`} stroke="#ffe0a8" strokeWidth={3} fill="none" opacity={0.55} strokeLinecap="round" />
      {look.necklace && <><path d="M-20 0 Q0 30 20 0" stroke={look.jewel} strokeWidth={1.3} fill="none" />
        <circle cx={0} cy={22} r={2.6} fill={look.jewel} /></>}
    </g>
    <g transform={head}>
      {/* ears and earrings */}
      {[-1, 1].map(side => <g key={side}>
        <ellipse cx={side * 50} cy={-104} rx={6} ry={9.5} fill={look.shade} />
        {look.earrings === "studs" && <circle cx={side * 52} cy={-93} r={2.6} fill={look.jewel} />}
        {look.earrings === "drops" && <path d={`M${side * 52} -94 v6`} stroke={look.jewel} strokeWidth={1.2} />}
        {look.earrings === "drops" && <circle cx={side * 52} cy={-86} r={2.8} fill={look.jewel} />}
        {look.earrings === "hoops" && <circle cx={side * 53} cy={-86} r={6.5} fill="none" stroke={look.jewel} strokeWidth={1.8} />}
      </g>)}
      {/* face: a soft rounded oval, features set a little low so the face reads young and friendly */}
      <path d="M0 -172 C34 -172 51 -148 51 -116 C51 -86 41 -64 23 -54 Q11 -47 0 -47 Q-11 -47 -23 -54 C-41 -64 -51 -86 -51 -116 C-51 -148 -34 -172 0 -172Z"
        fill={`url(#${look.id}-face)`} />
      {/* a light blush */}
      <ellipse cx={-29} cy={-84} rx={10} ry={5.5} fill={look.blush} opacity={0.16} />
      <ellipse cx={29} cy={-84} rx={10} ry={5.5} fill={look.blush} opacity={0.14} />
      {/* brows: soft, slightly arched */}
      <g transform={`translate(0 ${browLift})`}>
        <path d="M-31 -121 Q-22 -128 -10 -124" stroke={look.brow} strokeWidth={2.8} strokeLinecap="round" fill="none" />
        <path d="M31 -121 Q22 -128 10 -124" stroke={look.brow} strokeWidth={2.8} strokeLinecap="round" fill="none" />
      </g>
      {/* eyes */}
      <g transform="translate(0 -105)">
        <Eye x={-20} look={look} blink={pose.blink} glance={pose.glance} side={-1} />
        <Eye x={20} look={look} blink={pose.blink} glance={pose.glance} side={1} />
      </g>
      {/* the nose: just its tip, a small curve with a soft shadow */}
      <path d="M-4 -84 Q0 -81 4 -84" stroke={look.shade} strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M2 -96 Q5 -90 3 -86" stroke={look.shade} strokeWidth={1.4} fill="none" opacity={0.45} strokeLinecap="round" />
      <g transform="translate(0 -69)"><Mouth lips={pose.lips} look={look} /></g>
      <FrontHair look={look} />
    </g>
    <ArmShape arm={pose.arms.left} side={-1} look={look} lift={lift} />
    <ArmShape arm={pose.arms.right} side={1} look={look} lift={lift} />
  </g>;
}
