import React from "react";
import type {LookSpec} from "../spec/schema";
import type {ActorState} from "../engine/timeline";
import {type Palette, cloth, mix} from "../world/palette";
import {FLYER_SCALE, Flyer, FoldedWing} from "./Flyer";

/**
 * Phase 0 rig: flat shapes in the Icarus style, feet at (0, 0), facing +x.
 * Two-bone arm IK reaches for targets; legs swing on the walk cycle. Phase 2 replaces this with SVG part rigs.
 */
const SHOULDER = {x: 4, y: -170};
const UPPER = 54;
const FORE = 52;

type Joint = {x: number; y: number};

/** Elbow and hand positions for a hand trying to reach `goal` from `shoulder`. */
function solveArm(shoulder: Joint, goal: Joint): [Joint, Joint] {
  const dx = goal.x - shoulder.x;
  const dy = goal.y - shoulder.y;
  const dist = Math.min(Math.hypot(dx, dy), UPPER + FORE - 0.5);
  const base = Math.atan2(dy, dx);
  const cos = (UPPER ** 2 + dist ** 2 - FORE ** 2) / (2 * UPPER * dist);
  const bend = Math.acos(Math.max(-1, Math.min(1, cos)));
  const upper = base + bend; // elbow bends downward
  const elbow = {x: shoulder.x + UPPER * Math.cos(upper), y: shoulder.y + UPPER * Math.sin(upper)};
  const hand = {x: shoulder.x + dist * Math.cos(base), y: shoulder.y + dist * Math.sin(base)};
  return [elbow, hand];
}

function Limb({a, b, c, colour, width}: {a: Joint; b: Joint; c: Joint; colour: string; width: number}) {
  return <path d={`M${a.x} ${a.y} L${b.x} ${b.y} L${c.x} ${c.y}`} stroke={colour} strokeWidth={width}
    strokeLinecap="round" strokeLinejoin="round" fill="none" />;
}

function Face({emotion, blink, p}: {emotion: string; blink: boolean; p: Palette}) {
  const ink = p.night;
  const eyeY = -218;
  const brow: Record<string, string> = {
    angry: "M8 -229 L22 -224", sad: "M8 -224 L22 -229", shock: "M8 -233 L22 -233", fear: "M8 -226 L22 -232",
    curious: "M8 -230 L22 -233", determined: "M8 -228 L22 -225",
  };
  const mouth: Record<string, React.ReactElement> = {
    happy: <path d="M14 -202 Q22 -195 29 -203" stroke={ink} strokeWidth={2.4} fill="none" strokeLinecap="round" />,
    sad: <path d="M14 -198 Q21 -204 28 -199" stroke={ink} strokeWidth={2.4} fill="none" strokeLinecap="round" />,
    shock: <ellipse cx={22} cy={-199} rx={4.5} ry={6.5} fill={ink} />,
    fear: <ellipse cx={22} cy={-200} rx={4} ry={3.5} fill={ink} />,
    angry: <path d="M15 -199 L28 -200" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />,
  };
  return (
    <g>
      {blink
        ? <path d={`M11 ${eyeY} L19 ${eyeY}`} stroke={ink} strokeWidth={2} strokeLinecap="round" />
        : <ellipse cx={15} cy={eyeY} rx={2.6} ry={emotion === "shock" || emotion === "fear" ? 4 : 3} fill={ink} />}
      {brow[emotion] && <path d={brow[emotion]} stroke={ink} strokeWidth={2.4} strokeLinecap="round" />}
      {mouth[emotion] ?? <path d="M15 -200 L26 -201" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />}
    </g>
  );
}

/** Places, sizes, tilts and shakes an actor, then draws the rig for its pose. */
export function Person({look, state, p, t}: {look: LookSpec; state: ActorState; p: Palette; t: number}) {
  const scale = (look.rig === "child" ? 0.72 : look.rig === "man" ? 1.06 : 1) * state.scale;
  const shake = state.shake * 9;
  const dx = shake * Math.sin(t * 61), dy = shake * Math.sin(t * 47 + 1);
  if (state.pose === "fly") {
    const size = FLYER_SCALE * scale;
    return (
      <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * size} ${size})`}>
        <Flyer look={look} state={state} p={p} t={t} />
      </g>
    );
  }
  return (
    <g transform={`translate(${state.x + dx} ${state.y + dy}) rotate(${state.tilt}) scale(${state.facing * scale} ${scale})`}>
      <Standing look={look} state={state} p={p} t={t} scale={scale} />
    </g>
  );
}

function Standing({look, state, p, t, scale}: {look: LookSpec; state: ActorState; p: Palette; t: number; scale: number}) {
  const skin = p.skin[look.skin];
  const robe = cloth(p, look.colour);
  const robeShade = mix(robe, p.shadow, 0.3);
  const hair = look.rig === "elder" ? "#e7e2d6" : p.night;

  const swing = state.walking * Math.sin(state.walkPhase);
  const bob = state.walking * Math.abs(Math.cos(state.walkPhase)) * 5;
  const breathe = Math.sin(t * 2.1) * 1.4;
  const lean = -9 * state.recoil;

  // Hip at y = -100. Legs swing opposite each other while walking.
  const hip = {x: 0, y: -100};
  const leg = (dir: number) => {
    const a = dir * swing * 0.45;
    const knee = {x: hip.x + 50 * Math.sin(a), y: hip.y + 50 * Math.cos(a)};
    const foot = {x: knee.x + 50 * Math.sin(a - Math.max(0, -dir * swing) * 0.5), y: Math.min(0, knee.y + 50)};
    return [knee, foot] as const;
  };
  const [kneeB, footB] = leg(-1);
  const [kneeF, footF] = leg(1);

  // Local target for the reaching hand, in this rig's unflipped, unscaled coordinates.
  const toLocal = (pt: {x: number; y: number}) => ({
    x: ((pt.x - state.x) * state.facing) / scale,
    y: (pt.y - state.y) / scale + bob,
  });
  const restFront = {x: SHOULDER.x + 22 + swing * -18, y: SHOULDER.y + 92};
  const restBack = {x: SHOULDER.x - 16 + swing * 18, y: SHOULDER.y + 92};
  let goal = restFront;
  if (state.reachTo && state.reach > 0) {
    const target = toLocal(state.reachTo);
    goal = {x: restFront.x + (target.x - restFront.x) * state.reach, y: restFront.y + (target.y - restFront.y) * state.reach};
  }
  if (state.recoil > 0) {
    goal = {x: goal.x + (34 - goal.x) * state.recoil * 0.8, y: goal.y + (-215 - goal.y) * state.recoil * 0.8};
  }
  const frontShoulder = {x: SHOULDER.x + 6, y: SHOULDER.y + breathe};
  const backShoulder = {x: SHOULDER.x - 8, y: SHOULDER.y + breathe};
  const [elbowF, handF] = solveArm(frontShoulder, goal);
  const [elbowB, handB] = solveArm(backShoulder,
    state.recoil > 0 ? {x: 26, y: -205} : restBack);

  const blink = (t + state.id.length * 0.9) % 3.4 < 0.12;
  const robeLength = look.outfit === "robe" || look.outfit === "dress" ? -18 : -70;

  return (
    <g>
      <ellipse cx={0} cy={2} rx={44} ry={8} fill={p.shadow} opacity={0.25} />
      <g transform={`translate(0 ${-bob}) rotate(${lean} 0 0)`}>
        {look.attachments.includes("wings") && <FoldedWing p={p} loss={state.wingLoss} />}
        <Limb a={backShoulder} b={elbowB} c={handB} colour={mix(skin, p.shadow, 0.25)} width={11} />
        <Limb a={hip} b={kneeB} c={footB} colour={mix(skin, p.shadow, 0.3)} width={13} />
        <Limb a={hip} b={kneeF} c={footF} colour={skin} width={13} />
        {/* Robe or tunic over the legs. */}
        <path fill={robe} d={`M-22 -186 L20 -186 L30 -120 L${34 + swing * 6} ${robeLength}
          L${-36 + swing * 6} ${robeLength} L-28 -120 Z`} />
        <path fill={robeShade} opacity={0.6} d={`M6 -186 L20 -186 L30 -120 L${34 + swing * 6} ${robeLength}
          L${12 + swing * 4} ${robeLength} Z`} />
        <path fill="none" stroke={cloth(p, look.accent)} strokeWidth={6} d="M-24 -132 L28 -136" />
        {/* Head. */}
        <rect x={-6} y={-196} width={14} height={14} fill={skin} />
        <ellipse cx={6} cy={-216} rx={25} ry={28} fill={skin} />
        <path fill={skin} d="M28 -218 L38 -208 L27 -205 Z" />
        <path fill={hair} d={look.hair === "long"
          ? "M-22 -226 C-20 -252 26 -256 30 -230 C14 -238 0 -232 -4 -220 C-10 -190 -18 -170 -30 -160 C-34 -190 -30 -212 -22 -226 Z"
          : "M-20 -222 C-20 -252 28 -254 30 -230 C14 -236 -2 -232 -8 -214 Z"} />
        {look.beard && <path fill={hair} d="M2 -206 C10 -190 30 -186 34 -200 L30 -206 C22 -198 12 -200 6 -210 Z" />}
        <Face emotion={state.emotion} blink={blink} p={p} />
        <Limb a={frontShoulder} b={elbowF} c={handF} colour={skin} width={11} />
        <circle cx={handF.x} cy={handF.y} r={6.5} fill={skin} />
      </g>
    </g>
  );
}
