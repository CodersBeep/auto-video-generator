/**
 * An animated explanation (docs/plan-purulia-version-3.md part 5): a simple drawn scene of a subject from
 * explain-subjects.ts whose steps move in step with the narration. One style for every subject: a night palette,
 * flat shapes, cream line work, labels in bold capitals. No faces.
 *
 * Each drawing gets `at(step)`, the seconds since that step started (negative before it), and `label(step)`.
 */
import React from "react";
import {AbsoluteFill} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import type {ExplainSpec} from "../spec/schema";
import {EXPLAIN_STEP, EXPLAIN_SUBJECTS, type ExplainSubjectName} from "./explain-subjects";

const W = 1600, H = 900;
const INK = "#efe6d2";
const FAINT = "#93a4be";
const YELLOW = "#FFE500";
const RED = "#e0483c";
const SKY = ["#0c1524", "#1b2a42"];
const GROUND = "#202b1d";
const FONT = "800 34px Arial, sans-serif";
const clamp = (n: number) => Math.max(0, Math.min(1, n));
/** Progress 0 to 1 of something that starts `delay` s after its step and lasts `length` s. */
const run = (since: number, delay: number, length: number, kind: "inOut" | "out" | "linear" = "inOut") =>
  ease(kind, clamp((since - delay) / length));

type Draw = {at: (step: string) => number; label: (step: string) => string};

function Label({x, y, text, since, color = YELLOW, size = 34, anchor = "start"}: {
  x: number; y: number; text: string; since: number; color?: string; size?: number; anchor?: "start" | "middle" | "end";
}) {
  const p = run(since, 0, 0.35, "out");
  if (p <= 0) return null;
  return <text x={x} y={y + (1 - p) * 14} opacity={p} fill={color} textAnchor={anchor}
    style={{font: FONT, fontSize: size, textTransform: "uppercase", letterSpacing: 1.5}}
    stroke="#0008" strokeWidth={6} paintOrder="stroke">{text}</text>;
}

/** A twin-propeller cargo plane in side view, nose to the right, about 170 units long. */
function Plane({x, y, opacity = 1, dashed = false, scale = 1}: {x: number; y: number; opacity?: number; dashed?: boolean;
  scale?: number}) {
  const stroke = dashed ? {stroke: FAINT, strokeWidth: 3, strokeDasharray: "8 6", fill: "none"} : {fill: INK};
  return <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
    <path d="M-85 -6 Q-80 -16 -60 -16 L60 -16 Q88 -16 92 -2 Q88 10 60 10 L-60 10 Q-80 10 -85 -6Z" {...stroke} />
    <path d="M-78 -12 L-96 -44 L-80 -44 L-58 -14Z" {...stroke} />
    <path d="M-20 -6 L22 -6 L-6 26 L-28 26Z" {...stroke} />
    <path d="M18 -20 L34 -20 L34 -12 L18 -12Z" {...stroke} />
  </g>;
}

function Crate({x, y, size = 22, opacity = 1}: {x: number; y: number; size?: number; opacity?: number}) {
  return <g transform={`translate(${x} ${y})`} opacity={opacity}>
    <rect x={-size / 2} y={-size * 0.4} width={size} height={size * 0.8} fill="#a87a43" stroke="#4a3018" strokeWidth={2} />
    <path d={`M${-size / 2} ${-size * 0.4}L${size / 2} ${size * 0.4}M${size / 2} ${-size * 0.4}L${-size / 2} ${size * 0.4}`}
      stroke="#4a3018" strokeWidth={1.5} />
  </g>;
}

function Parachute({x, y, open}: {x: number; y: number; open: number}) {
  const r = 26 * open;
  return <g>
    {open > 0 && <>
      <path d={`M${x - r} ${y - 40} Q${x} ${y - 40 - r * 1.3} ${x + r} ${y - 40}Z`} fill={INK} opacity={0.9} />
      <path d={`M${x - r} ${y - 40}L${x - 6} ${y - 8}M${x + r} ${y - 40}L${x + 6} ${y - 8}`} stroke={INK} strokeWidth={1.5} />
    </>}
    <Crate x={x} y={y} />
  </g>;
}

function Hut({x, w = 90}: {x: number; w?: number}) {
  return <g>
    <rect x={x} y={730} width={w} height={50} fill="#6d5a42" />
    <path d={`M${x - 12} 732 L${x + w / 2} 690 L${x + w + 12} 732Z`} fill="#8f7a52" />
  </g>;
}

function Night({children}: {children: React.ReactNode}) {
  const stars = [[180, 90], [420, 60], [690, 120], [940, 70], [1230, 110], [1480, 60], [300, 210], [1100, 230],
    [1380, 300], [560, 300], [820, 250]];
  return <>
    <defs>
      <linearGradient id="explain-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={SKY[0]} /><stop offset="1" stopColor={SKY[1]} />
      </linearGradient>
    </defs>
    <rect width={W} height={H} fill="url(#explain-sky)" />
    {stars.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2} fill={INK} opacity={0.5} />)}
    {children}
  </>;
}

// --- 1. The drop ------------------------------------------------------------------------------------------------

const DROP_AT = 0.45;
const AIR = {ground: 780, perMetre: 2, low: "300 ft", lowMetres: 91.44, high: "300 m", highMetres: 300, dropX: 450,
  roof: 704};

function AirDrop({at, label}: Draw) {
  const lowY = AIR.ground - AIR.lowMetres * AIR.perMetre;
  const highY = AIR.ground - AIR.highMetres * AIR.perMetre;
  // Each plane reaches the drop point DROP_AT s into its step, so the crates are down within EXPLAIN_STEP, then
  // both are slowed so the eye can follow the fall: the last crate lands as the step's reading time ends.
  const plan = at("plan") * 0.75, real = at("real") * 0.65;
  const speed = (AIR.dropX + 100) / DROP_AT;
  const planX = -100 + speed * plan, planDrop = DROP_AT;
  const realX = -100 + speed * real, realDrop = DROP_AT;
  const faint = real > 0 ? 0.35 : 0.6;
  const drifts = [0, 1, 2].map(i => {
    const since = real - realDrop - i * 0.1;
    if (since <= 0) return null;
    const fall = clamp(since / 0.3);
    const open = run(since, 0.25, 0.3, "out");
    const glide = clamp((since - 0.3) / 0.95);
    const landX = 1005 + i * 120; // on the roofs of the first three huts
    const x = AIR.dropX + i * 8 + (landX - AIR.dropX) * ease("inOut", glide) + Math.sin(since * 3 + i) * 10 * (1 - glide);
    const y = since < 0.3 ? highY + 20 + 60 * fall * fall : highY + 80 + (AIR.roof - highY - 80) * glide;
    return <Parachute key={i} x={x} y={y} open={glide >= 1 ? 0 : open} />;
  });
  return <Night>
    <rect y={AIR.ground} width={W} height={H - AIR.ground} fill={GROUND} />
    <line x1={110} y1={AIR.ground} x2={110} y2={highY - 30} stroke={FAINT} strokeWidth={3} />
    {[[AIR.ground, "0"], [lowY, AIR.low], [highY, AIR.high]].map(([y, text]) => <g key={text}>
      <line x1={96} x2={124} y1={y} y2={y} stroke={FAINT} strokeWidth={3} />
      <text x={136} y={Number(y) + 11} fill={FAINT} style={{font: FONT, fontSize: 28}}>{text}</text>
    </g>)}
    <line x1={140} x2={W} y1={lowY} y2={lowY} stroke={FAINT} strokeWidth={1.5} strokeDasharray="6 10" opacity={0.5} />
    <line x1={140} x2={W} y1={highY} y2={highY} stroke={FAINT} strokeWidth={1.5} strokeDasharray="6 10" opacity={0.5} />
    <rect x={AIR.dropX - 70} y={700} width={140} height={80} fill="#f4f1ea" opacity={0.9} />
    <rect x={AIR.dropX - 70} y={688} width={140} height={14} fill="#d9d4c8" />
    {[960, 1080, 1200, 1320].map(x => <Hut key={x} x={x} />)}
    {plan > 0 && <Plane x={planX} y={lowY} dashed opacity={faint} />}
    {[0, 1, 2].map(i => {
      const since = plan - planDrop - i * 0.12;
      if (since <= 0) return null;
      const y = Math.min(694, lowY + 20 + 260 * since * since);
      return <Crate key={i} x={AIR.dropX - 30 + i * 30} y={y} opacity={faint + 0.2} />;
    })}
    {real > 0 && <Plane x={realX} y={highY} />}
    {drifts}
    <Label x={AIR.dropX + 110} y={lowY - 26} text={label("plan")} since={plan} color={FAINT} />
    <Label x={980} y={highY + 70} text={label("real")} since={real} />
    <Label x={1185} y={664} text="illustration" since={real - realDrop - 0.4} color={FAINT} size={22} anchor="middle" />
  </Night>;
}

// --- 2. The letter against the plane -------------------------------------------------------------------------------

const RACE = {top: 300, bottom: 640, stops: ["Bulgaria", "Karachi", "Varanasi", "Purulia"], from: "Delhi", to: "Calcutta",
  desks: 3, left: 230, right: 1390};

/** Where a mover is between `left` and `right` at progress p, pausing `pauses` times for a share `rest` of its time. */
function stepped(p: number, segments: number, rest = 0) {
  const pauses = segments - 1;
  const move = (1 - rest) / segments, hold = pauses ? rest / pauses : 0;
  let left = p;
  for (let i = 0; i < segments; i++) {
    if (left <= move) return (i + left / move) / segments;
    left -= move;
    if (i < pauses) {
      if (left <= hold) return (i + 1) / segments;
      left -= hold;
    }
  }
  return 1;
}

function LetterRace({at, label}: Draw) {
  const plane = at("plane"), letter = at("letter"), landed = at("landed"), arrived = at("arrived");
  const span = RACE.right - RACE.left;
  const flight = landed > 0 ? 1 : clamp(plane / Math.max(0.5, plane - landed));
  const planeX = RACE.left + span * stepped(flight, RACE.stops.length - 1, 0.25);
  const post = arrived > 0 ? 1 : clamp(letter / Math.max(0.5, letter - arrived));
  const letterX = RACE.left + span * stepped(post, RACE.desks + 1, 0.45);
  const desks = Array.from({length: RACE.desks}, (_, i) => RACE.left + span * (i + 1) / (RACE.desks + 1));
  return <Night>
    {[RACE.top, RACE.bottom].map(y => <line key={y} x1={RACE.left} x2={RACE.right} y1={y + 40} y2={y + 40}
      stroke={FAINT} strokeWidth={3} strokeDasharray="2 12" strokeLinecap="round" />)}
    {RACE.stops.map((stop, i) => {
      const x = RACE.left + span * i / (RACE.stops.length - 1);
      return <g key={stop} opacity={plane > 0 ? 1 : 0.4}>
        <circle cx={x} cy={RACE.top + 40} r={9} fill={i === RACE.stops.length - 1 ? RED : INK} />
        <text x={x} y={RACE.top + 92} textAnchor="middle" fill={INK} style={{font: FONT, fontSize: 26}}>{stop}</text>
      </g>;
    })}
    {[[RACE.left, RACE.from], [RACE.right, RACE.to]].map(([x, name]) => <g key={name} opacity={letter > 0 ? 1 : 0.4}>
      <circle cx={x} cy={RACE.bottom + 40} r={9} fill={INK} />
      <text x={x} y={RACE.bottom + 92} textAnchor="middle" fill={INK} style={{font: FONT, fontSize: 26}}>{name}</text>
    </g>)}
    {desks.map((x, i) => {
      const reached = letter > 0 && letterX >= x - 1;
      return <g key={i}>
        <rect x={x - 34} y={RACE.bottom + 30} width={68} height={10} fill={FAINT} opacity={0.6} />
        {reached && <circle cx={x} cy={RACE.bottom - 10} r={16} fill="none" stroke={RED} strokeWidth={4} opacity={0.85} />}
      </g>;
    })}
    {plane > 0 && <Plane x={planeX} y={RACE.top} scale={0.8} />}
    {landed > 0 && [0, 1, 2].map(i => {
      const since = landed - i * 0.15;
      const y = RACE.top + 20 + Math.min(1, since / 0.6) * 110;
      return since > 0 ? <Crate key={i} x={RACE.right - 30 + i * 30} y={y} /> : null;
    })}
    {letter > 0 && <g transform={`translate(${letterX} ${RACE.bottom}) rotate(${Math.sin(letter * 4) * 3})`}>
      <rect x={-34} y={-22} width={68} height={44} fill={INK} stroke="#6b5f4a" strokeWidth={2} />
      <path d="M-34 -22 L0 4 L34 -22" fill="none" stroke="#6b5f4a" strokeWidth={2} />
    </g>}
    <Label x={RACE.left - 20} y={RACE.top - 50} text={label("plane")} since={plane} />
    <Label x={RACE.left - 20} y={RACE.bottom - 60} text={label("letter")} since={letter} />
    <Label x={RACE.right + 80} y={RACE.top + 190} text={label("landed")} since={landed} color={RED} anchor="end" />
    <Label x={RACE.right} y={RACE.bottom - 60} text={label("arrived")} since={arrived} color={RED} size={46}
      anchor="end" />
  </Night>;
}

// --- 3. The false label --------------------------------------------------------------------------------------------

function count(text: string) {
  const found = text.replace(/,/g, "").match(/\d+/u);
  return found ? Number(found[0]) : 0;
}

function FalseLabel({at, label}: Draw) {
  const crate = at("crate"), sticker = at("label"), load = at("count");
  const close = run(crate, 0.5, 0.9);
  const stuck = run(sticker, 0, 0.45, "out");
  const total = count(label("count"));
  const loaded = Math.round(total * run(load, 0.2, EXPLAIN_STEP - 0.2, "linear"));
  const slide = run(load, 0, 0.6);
  // The labelled crate stays in view beside the plane, so the label can still be read when the voice names it.
  const cx = 560 - 190 * slide, scale = 1 - 0.15 * slide;
  const hold = {x: 760, y: 300, w: 720, h: 380};
  const columns = Math.max(1, Math.ceil(Math.sqrt(total * hold.w / hold.h)));
  const cell = Math.min((hold.w - 40) / columns, (hold.h - 40) / Math.max(1, Math.ceil(total / columns)));
  return <Night>
    <rect y={780} width={W} height={H - 780} fill={GROUND} />
    {load > 0 && <g opacity={run(load, 0, 0.3)}>
      <rect x={hold.x} y={hold.y} width={hold.w} height={hold.h} rx={140} fill="none" stroke={INK} strokeWidth={6} />
      <path d={`M${hold.x + hold.w} ${hold.y + 60} Q${hold.x + hold.w + 120} ${hold.y + hold.h / 2} ${hold.x + hold.w}
        ${hold.y + hold.h - 60}`} fill="none" stroke={INK} strokeWidth={6} />
      {Array.from({length: loaded}, (_, i) => <Crate key={i} size={cell * 0.8}
        x={hold.x + 20 + cell * (i % columns + 0.5)} y={hold.y + hold.h - 20 - cell * (Math.floor(i / columns) + 0.5)} />)}
      <text x={hold.x + hold.w / 2} y={hold.y - 60} textAnchor="middle" fill={YELLOW}
        style={{font: FONT, fontSize: 96}} stroke="#0008" strokeWidth={8} paintOrder="stroke">{loaded}</text>
    </g>}
    <g transform={`translate(${cx} 540) scale(${scale})`}>
      {/* The rifles sink into the crate as the lid closes, so none shows once it is shut. */}
      <clipPath id="explain-crate"><rect x={-200} y={-400} width={400} height={530} /></clipPath>
      <g clipPath="url(#explain-crate)">{[-120, -60, 0, 60, 120].map(dx => <g key={dx} transform={`translate(${dx} ${110 * close}) rotate(-8)`}>
        <rect x={-10} y={-130} width={20} height={190} fill="#2a2a2a" />
        <rect x={-16} y={-50} width={32} height={26} fill="#5a3b22" />
      </g>)}</g>
      <rect x={-200} y={-40} width={400} height={170} fill="#a87a43" stroke="#4a3018" strokeWidth={5} />
      <path d="M-200 -40 L200 130 M200 -40 L-200 130" stroke="#4a3018" strokeWidth={3} opacity={0.6} />
      <g transform={`translate(-200 -40) rotate(${-100 * (1 - close)})`}>
        <rect x={0} y={-24} width={400} height={24} fill="#b88a50" stroke="#4a3018" strokeWidth={5} />
      </g>
      {sticker > 0 && <g transform={`translate(0 ${45 - (1 - stuck) * 160}) rotate(-3) scale(${1 + 0.12 * (1 - stuck)})`}
        opacity={stuck}>
        <rect x={-170} y={-30} width={340} height={60} fill="#f6f2e4" stroke="#222" strokeWidth={3} />
        <text x={0} y={11} textAnchor="middle" fill="#111" style={{font: "800 30px 'Courier New', monospace"}}>
          {label("label")}</text>
      </g>}
    </g>
    <g opacity={1 - run(load, 1.2, 0.5)}><Label x={560} y={300} text={label("crate")} since={crate} anchor="middle" /></g>
    <Label x={hold.x + hold.w / 2} y={hold.y + hold.h + 70} text={label("count")} since={load + 0.3} anchor="middle" />
  </Night>;
}

const DRAWINGS: Record<ExplainSubjectName, (draw: Draw) => React.ReactElement> = {
  "air-drop": AirDrop,
  "letter-race": LetterRace,
  "false-label": FalseLabel,
};

export function ExplainGraphic({explain, t, width, height}: {explain: ExplainSpec; t: number; width: number;
  height: number}) {
  const steps = new Map(explain.steps.map(step => [step.step, step]));
  const Drawing = DRAWINGS[explain.subject];
  const draw: Draw = {
    at: step => t - (steps.get(step)?.start ?? Infinity),
    label: step => steps.get(step)?.label ??
      (EXPLAIN_SUBJECTS[explain.subject].steps as readonly {id: string; label: string}[]).find(s => s.id === step)?.label ?? "",
  };
  const top = explain.heading ? 0.06 : 0;
  return <AbsoluteFill style={{background: SKY[0]}}>
    <svg viewBox={`0 0 ${W} ${H}`} width={width} height={height * (1 - CAPTION_ZONE * 0.5)}
      preserveAspectRatio="xMidYMid slice" style={{position: "absolute", top: height * top}}>
      <Drawing {...draw} />
    </svg>
    {explain.heading && <div style={{position: "absolute", left: 0, right: 0, top: height * 0.05, textAlign: "center",
      color: INK, font: `800 ${height * 0.045}px Arial, sans-serif`, textTransform: "uppercase", letterSpacing: 2}}>
      {explain.heading}</div>}
  </AbsoluteFill>;
}
