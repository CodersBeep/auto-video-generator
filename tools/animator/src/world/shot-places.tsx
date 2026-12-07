import React from "react";
import {random} from "remotion";
import {Layer, type SettingProps} from "./kit";
import {mix} from "./palette";
import type {Setting} from "./settings";
import {FlatOverlay, Gradient, Stars, Streaks, tone, W0, W1} from "./flat-places";
import {FloatingLamp, SilhouetteCrowd} from "./silhouette-crowd";

/**
 * Places for the shot types the reference uses that a plain set cannot give: cosmic diagrams (a zodiac ring, an
 * eclipse), views from above (the ocean's ripples, the bare ground), the underwater cross-section, a cosmic nebula,
 * and a festival shore with a silhouette crowd. All flat cut-outs: a few shapes, two to four tones, the shared grain.
 * They hold no myth-specific figures, so any story can stand in them.
 */

const ANCIENT = ["ancient", "medieval"];
const GOLD = "#e8b84a", GOLD_DARK = "#9c6a1c";
const CX = 640, CY = 360;

/** The twelve zodiac marks, drawn as simple strokes rather than letterforms so they read at any size. */
function ZodiacMark({i}: {i: number}) {
  const shapes: React.ReactNode[] = [
    <path key="a" d="M-7 6 Q-8 -8 0 -8 Q8 -8 7 6 M0 -8 V8" />,
    <path key="b" d="M-8 -2 Q-8 -9 0 -9 Q8 -9 8 -2 Q8 6 0 6 Q-8 6 -8 -2 M-6 8 H6" />,
    <path key="c" d="M-3 -9 V9 M3 -9 V9 M-8 -6 H8 M-8 6 H8" />,
    <path key="d" d="M-8 -3 Q-2 -9 2 -3 Q-2 3 -8 -3 M8 3 Q2 9 -2 3 Q2 -3 8 3" />,
    <path key="e" d="M-8 6 Q-8 -8 2 -8 Q8 -8 8 -2 Q8 3 2 3 Q-4 3 -2 -3" />,
    <path key="f" d="M-8 -8 Q-2 8 0 -8 Q2 8 8 -8 M0 8 V0" />,
    <path key="g" d="M-9 6 H9 M-6 0 Q0 -10 6 0" />,
    <path key="h" d="M-8 -8 V4 Q-8 8 -4 8 M-2 -8 V4 Q-2 8 2 8 M4 -8 V8 L9 4" />,
    <path key="i" d="M-8 8 L8 -8 M2 -8 H8 V-2 M-3 3 L3 9" />,
    <path key="j" d="M-8 -8 Q-4 -2 -4 4 Q-2 10 4 8 Q8 2 2 0" />,
    <path key="k" d="M-8 -3 Q-4 -7 0 -3 Q4 1 8 -3 M-8 3 Q-4 -1 0 3 Q4 7 8 3" />,
    <path key="l" d="M-8 -8 Q-2 0 -8 8 M8 -8 Q2 0 8 8 M-6 0 H6" />,
  ];
  return <g fill="none" stroke={GOLD} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{shapes[i % 12]}</g>;
}

/** A sun: a soft disc of light, two turns of petals and a bright core. */
export function SunDisc({x, y, r, t, face = false}: {x: number; y: number; r: number; t: number; face?: boolean}) {
  return <g transform={`translate(${x} ${y})`}>
    <circle r={r * 2.6} fill="url(#sd-glow)" />
    <g transform={`rotate(${t * 6})`}>
      {Array.from({length: 16}, (_, i) => <path key={i} transform={`rotate(${i * 22.5})`}
        d={`M${-r * 0.2} ${-r * 0.92} Q0 ${-r * 1.55} ${r * 0.2} ${-r * 0.92} Z`} fill={i % 2 ? "#f5a623" : GOLD} />)}
    </g>
    <g transform={`rotate(${-t * 4 + 11})`}>
      {Array.from({length: 12}, (_, i) => <path key={i} transform={`rotate(${i * 30})`}
        d={`M${-r * 0.16} ${-r * 0.88} Q0 ${-r * 1.28} ${r * 0.16} ${-r * 0.88} Z`} fill="#ffd36a" />)}
    </g>
    <circle r={r} fill="url(#sd-core)" stroke={GOLD_DARK} strokeWidth={2} />
    <circle r={r * 0.78} fill="none" stroke="#fff3c4" strokeWidth={1.5} opacity={0.7} />
    {face && <g fill="#7a4a12"><path d={`M${-r * 0.42} ${-r * 0.1} q${r * 0.16} ${-r * 0.14} ${r * 0.32} 0 M${r * 0.1} ${-r * 0.1} q${r * 0.16} ${-r * 0.14} ${r * 0.32} 0`}
      fill="none" stroke="#7a4a12" strokeWidth={2.4} strokeLinecap="round" /></g>}
  </g>;
}

const SUN_DEFS = <defs>
  <radialGradient id="sd-glow"><stop stopColor="#ffd36a" stopOpacity={0.5} /><stop offset="1" stopColor="#ffb040" stopOpacity={0} /></radialGradient>
  <radialGradient id="sd-core" cx="0.42" cy="0.38"><stop stopColor="#fff6cf" /><stop offset="0.6" stopColor="#ffd36a" /><stop offset="1" stopColor="#e8a030" /></radialGradient>
</defs>;

const Night = ({id, time, t, glow = "#3a2a78"}: {id: string; time: string; t: number; glow?: string}) => <>
  <Gradient id={`${id}-sky`} top={tone("#05061a", time, 0.02)} bottom={tone("#161446", time, 0.03)} y0={-300} y1={1000} />
  <defs>
    <radialGradient id={`${id}-haze`} cx="0.5" cy="0.5" r="0.6"><stop stopColor={glow} stopOpacity={0.35} /><stop offset="1" stopColor={glow} stopOpacity={0} /></radialGradient>
    <filter id={`${id}-soft`} x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="16" /></filter>
  </defs>
  <rect x={W0} y={-300} width={W1 - W0} height={1300} fill={`url(#${id}-haze)`} />
  <g filter={`url(#${id}-soft)`} fill="none" strokeLinecap="round" opacity={0.5}>
    {[0, 1, 2, 3].map(i => <path key={i} stroke={i % 2 ? "#241a5a" : "#14103a"} strokeWidth={46}
      d={`M${W0} ${120 + i * 150} Q${300} ${60 + i * 150 + Math.sin(t * 0.1 + i) * 40} ${700} ${150 + i * 150} T${W1} ${110 + i * 150}`} />)}
  </g>
  <Stars count={70} bottom={700} t={t} colour="#d9d2ff" seed={id} />
</>;

// ---------------------------------------------------------------- zodiac diagram

function ZodiacDiagram({time, t, cam, children}: SettingProps) {
  const planets = [{r: 92, size: 8, c: "#d9d2ff", sp: 0.5, a0: 0.4}, {r: 138, size: 11, c: "#ff9a62", sp: 0.34, a0: 2.4},
    {r: 182, size: 13, c: "#6fd0c4", sp: 0.22, a0: 4.2}, {r: 226, size: 9, c: "#f2c45a", sp: 0.14, a0: 5.4}];
  return <>
    <Layer cam={cam} depth={0}>
      <Night id="zd" time={time} t={t} />
      {SUN_DEFS}
    </Layer>
    <Layer cam={cam} depth={0.12}>
      <g transform={`translate(${CX} ${CY}) scale(1 0.98)`}>
        <circle r={318} fill="none" stroke={GOLD} strokeWidth={3} />
        <circle r={262} fill="none" stroke={GOLD} strokeWidth={2} opacity={0.9} />
        <circle r={324} fill="none" stroke={GOLD_DARK} strokeWidth={1.2} opacity={0.8} />
        {Array.from({length: 72}, (_, i) => <path key={i} transform={`rotate(${i * 5})`} d={`M0 -318 V${i % 6 === 0 ? -300 : -308}`}
          stroke={GOLD} strokeWidth={i % 6 === 0 ? 2.2 : 1} opacity={0.85} />)}
        {Array.from({length: 12}, (_, i) => <g key={i} transform={`rotate(${i * 30 + 15}) translate(0 -290)`}><g transform={`rotate(${-(i * 30 + 15)})`}><ZodiacMark i={i} /></g></g>)}
        {Array.from({length: 12}, (_, i) => <path key={i} transform={`rotate(${i * 30})`} d="M0 -262 V-318" stroke={GOLD} strokeWidth={1.4} opacity={0.8} />)}
        {planets.map((pl, i) => {
          const a = pl.a0 + t * pl.sp * 0.5;
          return <g key={i}>
            <circle r={pl.r} fill="none" stroke="#a89ae0" strokeWidth={1.2} strokeDasharray="3 7" opacity={0.55} />
            <g transform={`translate(${Math.cos(a) * pl.r} ${Math.sin(a) * pl.r})`}>
              <circle r={pl.size * 2.2} fill={pl.c} opacity={0.18} />
              <circle r={pl.size} fill={pl.c} stroke="#ffffff" strokeOpacity={0.4} strokeWidth={1.2} />
              {i === 2 && <ellipse rx={pl.size * 1.9} ry={pl.size * 0.5} fill="none" stroke="#fff1c4" strokeWidth={1.6} transform="rotate(-18)" />}
            </g>
          </g>;
        })}
        <SunDisc x={0} y={0} r={34} t={t} />
      </g>
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="zd" strength={1.2} />
  </>;
}

// ---------------------------------------------------------------- eclipse diagram

function EclipseDiagram({time, t, cam, children}: SettingProps) {
  // The moon crosses the sun and the shadow cone falls behind it; the loop eases so a held frame is never mid-jerk.
  const cycle = (t % 14) / 14, slide = 0.5 - 0.5 * Math.cos(Math.min(1, cycle * 1.25) * Math.PI);
  const sunX = 430, sunY = 250, moonX = sunX + 340 - slide * 340, moonY = sunY - 8 + slide * 8, r = 74;
  const covered = Math.max(0, 1 - Math.abs(moonX - sunX) / 64);
  return <>
    <Layer cam={cam} depth={0}>
      <Night id="ed" time={time} t={t} glow="#2a2272" />
      {SUN_DEFS}
    </Layer>
    <Layer cam={cam} depth={0.12}>
      <defs>
        <radialGradient id="ed-moon" cx="0.38" cy="0.34"><stop stopColor="#fffbe8" /><stop offset="0.7" stopColor="#e6ddc0" /><stop offset="1" stopColor="#b9b093" /></radialGradient>
        <linearGradient id="ed-shadow" x1="0" x2="1"><stop stopColor="#000000" stopOpacity={0.7} /><stop offset="1" stopColor="#000000" stopOpacity={0} /></linearGradient>
        <radialGradient id="ed-corona"><stop offset="0.55" stopColor="#fff1c4" stopOpacity={0} /><stop offset="0.7" stopColor="#ffd36a" stopOpacity={0.8} /><stop offset="1" stopColor="#ffb040" stopOpacity={0} /></radialGradient>
      </defs>
      <path d={`M${moonX + r * 0.2} ${moonY - r * 0.95} L${moonX + 520} ${moonY - r * 0.2 + 120} L${moonX + 520} ${moonY + r * 0.2 + 150} L${moonX + r * 0.2} ${moonY + r * 0.95} Z`}
        fill="url(#ed-shadow)" opacity={0.5 + 0.3 * covered} />
      <SunDisc x={sunX} y={sunY} r={r} t={t} face />
      <circle cx={sunX} cy={sunY} r={r * 2.1} fill="url(#ed-corona)" opacity={covered} />
      <circle cx={moonX} cy={moonY} r={r * 0.98} fill="url(#ed-moon)" />
      {[[-18, -22, 12], [14, 16, 9], [-6, 30, 6], [24, -12, 7]].map(([dx, dy, rr], i) =>
        <circle key={i} cx={moonX + dx} cy={moonY + dy} r={rr} fill="#b9b093" opacity={0.45} />)}
      <circle cx={moonX} cy={moonY} r={r * 0.98} fill="#05061a" opacity={0.55 * covered} />
      {/* the small eclipse mark on the left, as in the reference's diagram */}
      <g transform="translate(110 300)">
        <circle r={56} fill="none" stroke={GOLD} strokeWidth={2} opacity={0.9} />
        <circle r={44} fill="#05050f" stroke="#ffd36a" strokeWidth={3} />
        {Array.from({length: 24}, (_, i) => <path key={i} transform={`rotate(${i * 15})`} d={`M0 -48 V${-54 - (i % 2) * 6}`} stroke="#ffd36a" strokeWidth={1.6} />)}
      </g>
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="ed" strength={1.2} />
  </>;
}

// ---------------------------------------------------------------- underwater

function OceanDepths({time, t, cam, children}: SettingProps) {
  const surface = 190, ground = 630;
  const skyTop = tone("#2a3270", time, 0.12), skyLow = tone("#8c96cc", time, 0.12);
  const fish = Array.from({length: 11}, (_, i) => {
    const dir = i % 2 ? 1 : -1, y = surface + 60 + random(`of-y${i}`) * (ground - surface - 150);
    const x = ((random(`of-x${i}`) * 1500 + t * (14 + 10 * random(`of-s${i}`)) * dir) % 1600 + 1600) % 1600 - 160;
    return {x, y, dir, s: 0.7 + 0.8 * random(`of-z${i}`), i};
  });
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="od-sky" top={skyTop} bottom={skyLow} y1={surface} y0={-300} />
      <defs>
        <linearGradient id="od-water" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#1f7a96" /><stop offset="0.4" stopColor="#0f4d6e" /><stop offset="1" stopColor="#06182e" /></linearGradient>
        <linearGradient id="od-shaft" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#bff0ff" stopOpacity={0.5} /><stop offset="1" stopColor="#bff0ff" stopOpacity={0} /></linearGradient>
      </defs>
      <rect x={W0} y={surface} width={W1 - W0} height={1000} fill="url(#od-water)" />
      <ellipse cx={640} cy={surface - 40} rx={260} ry={28} fill="#e6e8ff" opacity={0.22} />
      <path d={`M${W0} ${surface} ${Array.from({length: 30}, (_, i) => `Q${W0 + i * 76 + 38} ${surface + Math.sin(t * 1.4 + i) * 3.4} ${W0 + (i + 1) * 76} ${surface}`).join(" ")}`}
        fill="none" stroke="#e8fbff" strokeWidth={3} opacity={0.9} />
    </Layer>
    <Layer cam={cam} depth={0.2}>
      {/* light shafts fan out from the surface, swaying and breathing */}
      {Array.from({length: 9}, (_, i) => {
        const x0 = 380 + i * 65, sway = Math.sin(t * 0.35 + i * 1.3) * 22, w = 22 + (i % 3) * 14;
        return <path key={i} d={`M${x0 - w} ${surface} L${x0 + w} ${surface} L${x0 + (x0 - 640) * 1.2 + sway + w * 3} ${ground + 40} L${x0 + (x0 - 640) * 1.2 + sway - w * 3} ${ground + 40} Z`}
          fill="url(#od-shaft)" opacity={0.3 + 0.2 * Math.sin(t * 0.6 + i * 2.1) ** 2} />;
      })}
    </Layer>
    <Layer cam={cam} depth={0.42}>
      {fish.map(f => <g key={f.i} transform={`translate(${f.x} ${f.y}) scale(${f.dir * f.s} ${f.s})`} opacity={0.75}>
        <path d="M-16 0 Q-4 -9 10 0 Q-4 9 -16 0 Z M10 0 L20 -7 L20 7 Z" fill="#a8dcea" />
        <circle cx={-9} cy={-1.5} r={1.5} fill="#06182e" />
      </g>)}
      {Array.from({length: 26}, (_, i) => {
        const life = (t * (0.04 + 0.05 * random(`ob-s${i}`)) + random(`ob-p${i}`)) % 1;
        return <circle key={i} cx={random(`ob-x${i}`) * 1400 - 60 + 10 * Math.sin(t + i)} cy={ground - life * (ground - surface)}
          r={1.5 + 2.6 * random(`ob-r${i}`)} fill="none" stroke="#d6f6ff" strokeWidth={1.2} opacity={0.7 * Math.sin(Math.PI * life)} />;
      })}
    </Layer>
    <Layer cam={cam} depth={0.7}>
      <path d={`M${W0} ${ground + 20} Q-100 ${ground - 30} 120 ${ground} T 420 ${ground + 10} T 860 ${ground - 20} T 1300 ${ground} T ${W1} ${ground - 10} V900 H${W0} Z`} fill="#071a30" />
      {[60, 210, 980, 1140, 1230].map((x, i) => <path key={x} d={`M${x} ${ground + 4} q${-12 + Math.sin(t * 0.8 + i) * 8} -50 0 -100 q${14 + Math.sin(t * 0.8 + i) * 8} -50 0 -90`}
        fill="none" stroke="#0e5a56" strokeWidth={7} strokeLinecap="round" />)}
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="od" strength={1} />
  </>;
}

// ---------------------------------------------------------------- nebula

function Nebula({time, t, cam, children}: SettingProps) {
  const arm = (k: number, turns: number, r0: number, r1: number) => {
    let d = "";
    for (let s = 0; s <= 40; s++) {
      const f = s / 40, a = k + f * turns * Math.PI * 2 + t * 0.05, r = r0 + (r1 - r0) * f;
      d += `${s ? "L" : "M"}${(CX + Math.cos(a) * r * 1.5).toFixed(1)} ${(CY + Math.sin(a) * r * 0.8).toFixed(1)} `;
    }
    return d;
  };
  return <>
    <Layer cam={cam} depth={0}>
      <Gradient id="nb-sky" top={tone("#08031a", time, 0.02)} bottom={tone("#1a0a3a", time, 0.03)} />
      <defs>
        <radialGradient id="nb-a" cx="0.4" cy="0.45" r="0.6"><stop stopColor="#a04cd6" stopOpacity={0.75} /><stop offset="0.5" stopColor="#5a2a9a" stopOpacity={0.45} /><stop offset="1" stopColor="#2a1060" stopOpacity={0} /></radialGradient>
        <radialGradient id="nb-b" cx="0.6" cy="0.55" r="0.55"><stop stopColor="#d46ac0" stopOpacity={0.5} /><stop offset="1" stopColor="#6a2a8a" stopOpacity={0} /></radialGradient>
        <radialGradient id="nb-core"><stop stopColor="#f3d9ff" stopOpacity={0.85} /><stop offset="1" stopColor="#a04cd6" stopOpacity={0} /></radialGradient>
        <filter id="nb-soft" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="22" /></filter>
        <filter id="nb-swirl" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="9" /></filter>
      </defs>
      <g filter="url(#nb-soft)">
        <ellipse cx={560} cy={320} rx={560} ry={300} fill="url(#nb-a)" transform={`rotate(${-12 + Math.sin(t * 0.07) * 3} 560 320)`} />
        <ellipse cx={780} cy={420} rx={420} ry={240} fill="url(#nb-b)" />
      </g>
      <Stars count={110} bottom={720} t={t} colour="#efe3ff" seed="nb" />
    </Layer>
    <Layer cam={cam} depth={0.14}>
      <circle cx={CX} cy={CY} r={150} fill="url(#nb-core)" opacity={0.55 + 0.1 * Math.sin(t * 0.5)} />
      {/* the dark swirls: slow spiral arms that turn, drawn over the glow */}
      <g filter="url(#nb-swirl)" fill="none" strokeLinecap="round">
        {[0, 2.1, 4.2].map((k, i) => <path key={i} d={arm(k, 1.1, 40, 560)} stroke="#10042a" strokeWidth={46 - i * 6} opacity={0.82} />)}
        {[1, 3.2, 5.3].map((k, i) => <path key={i} d={arm(k, 0.9, 80, 640)} stroke="#1c0a40" strokeWidth={26} opacity={0.6} />)}
      </g>
      <Streaks y0={0} y1={700} n={8} colour="#c9a8f0" opacity={0.1} seed="nb-s" t={t} />
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="nb" strength={1.2} />
  </>;
}

// ---------------------------------------------------------------- top-down views

function TopDownOcean({time, t, cam, children}: SettingProps) {
  const milk = tone("#f4f1f6", time, 0.08), edge = tone("#cfc9e6", time, 0.1);
  return <>
    <Layer cam={cam} depth={0}>
      <defs>
        <radialGradient id="tdo" cx="0.5" cy="0.5" r="0.75"><stop stopColor="#ffffff" /><stop offset="0.5" stopColor={milk} /><stop offset="1" stopColor={edge} /></radialGradient>
        <radialGradient id="tdo-vig" cx="0.5" cy="0.5" r="0.7"><stop offset="0.6" stopColor="#1a1440" stopOpacity={0} /><stop offset="1" stopColor="#1a1440" stopOpacity={0.55} /></radialGradient>
      </defs>
      <rect x={W0} y={-300} width={W1 - W0} height={1300} fill="url(#tdo)" />
      <Streaks y0={0} y1={720} n={24} colour="#bdb6dc" opacity={0.3} seed="tdo" t={t} />
    </Layer>
    <Layer cam={cam} depth={0.2}>
      {/* concentric ripples seen from straight above: true circles, spreading outward, a faint fixed set beneath */}
      {Array.from({length: 9}, (_, i) => <circle key={`f${i}`} cx={CX} cy={CY} r={60 + i * 70} fill="none" stroke="#9c98bf" strokeWidth={1.4} opacity={0.32 - i * 0.025} />)}
      {Array.from({length: 5}, (_, i) => {
        const life = ((t * 0.16 + i / 5) % 1);
        return <circle key={i} cx={CX} cy={CY} r={30 + life * 560} fill="none" stroke="#8a84b4" strokeWidth={2.4 - life * 1.6} opacity={0.6 * (1 - life)} />;
      })}
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <rect x={0} y={0} width={1280} height={720} fill="url(#tdo-vig)" pointerEvents="none" />
    <FlatOverlay id="tdo" strength={0.8} />
  </>;
}

function TopDownGround({time, t, cam, children}: SettingProps) {
  const paper = tone("#e8dfc4", time, 0.08), patch = tone("#d6cba8", time, 0.1);
  return <>
    <Layer cam={cam} depth={0}>
      <defs>
        <radialGradient id="tdg" cx="0.5" cy="0.5" r="0.8"><stop stopColor="#f4eed8" /><stop offset="1" stopColor={paper} /></radialGradient>
        <filter id="tdg-soft"><feGaussianBlur stdDeviation="30" /></filter>
        <radialGradient id="tdg-vig" cx="0.5" cy="0.5" r="0.72"><stop offset="0.6" stopColor="#2a1a10" stopOpacity={0} /><stop offset="1" stopColor="#2a1a10" stopOpacity={0.4} /></radialGradient>
      </defs>
      <rect x={W0} y={-300} width={W1 - W0} height={1300} fill="url(#tdg)" />
      <g filter="url(#tdg-soft)">{Array.from({length: 9}, (_, i) =>
        <ellipse key={i} cx={random(`tg-x${i}`) * 1280} cy={random(`tg-y${i}`) * 720} rx={120 + random(`tg-r${i}`) * 140} ry={80 + random(`tg-q${i}`) * 90} fill={patch} opacity={0.55} />)}</g>
    </Layer>
    <Layer cam={cam} depth={0.2}>
      <g fill="none" stroke="#b8ac86" strokeWidth={1.3} opacity={0.5}>
        {[[420, 300, 360], [820, 420, 300], [640, 360, 520]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r + Math.sin(t * 0.2 + i) * 4} />)}
      </g>
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <rect x={0} y={0} width={1280} height={720} fill="url(#tdg-vig)" pointerEvents="none" />
    <FlatOverlay id="tdg" strength={0.9} />
  </>;
}

// ---------------------------------------------------------------- festival shore with a silhouette crowd

function GhatFestival({time, t, cam, children}: SettingProps) {
  const ground = 610, shore = 500;
  const top = tone("#3a2a62", time, 0.1), mid = tone("#d6788a", time, 0.1), low = tone("#ffd9a0", time, 0.08);
  const dark = tone("#2c2046", time, 0.05), haze = tone("#e6b0b8", time, 0.1);
  return <>
    <Layer cam={cam} depth={0}>
      <defs>
        <linearGradient id="gh-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor={top} /><stop offset="0.55" stopColor={mid} /><stop offset="1" stopColor={low} /></linearGradient>
        <radialGradient id="gh-sun"><stop stopColor="#fff2c8" stopOpacity={0.95} /><stop offset="0.4" stopColor="#ffc880" stopOpacity={0.5} /><stop offset="1" stopColor="#ffb070" stopOpacity={0} /></radialGradient>
        <linearGradient id="gh-water" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#b9a4d4" /><stop offset="1" stopColor="#7e68b0" /></linearGradient>
      </defs>
      <rect x={W0} y={-300} width={W1 - W0} height={shore + 300} fill="url(#gh-sky)" />
      <circle cx={640} cy={shore - 30} r={420} fill="url(#gh-sun)" />
      <Streaks y0={40} y1={300} n={7} colour="#fff0d0" opacity={0.2} seed="gh" t={t} />
    </Layer>
    <Layer cam={cam} depth={0.3}>
      <SilhouetteCrowd t={t} base={shore + 6} dark={dark} haze={haze} rows={3} seed="gh-b" />
    </Layer>
    <Layer cam={cam} depth={0.62}>
      <rect x={W0} y={shore} width={W1 - W0} height={ground - shore + 160} fill="url(#gh-water)" />
      <rect x={W0} y={shore} width={W1 - W0} height={2.5} fill="#ffffff" opacity={0.6} />
      {Array.from({length: 18}, (_, i) => {
        const y = shore + 10 + random(`gh-wy${i}`) * 90, w = 50 + 150 * random(`gh-ww${i}`);
        const x = ((random(`gh-wx${i}`) * 1600 + t * (4 + i * 0.6)) % 1700) - 300;
        return <rect key={i} x={x} y={y} width={w} height={1.6} fill="#ffffff" opacity={0.28} />;
      })}
      {Array.from({length: 22}, (_, i) => <FloatingLamp key={i} x={-60 + random(`gh-lx${i}`) * 1400 + Math.sin(t * 0.25 + i) * 10}
        y={shore + 26 + random(`gh-ly${i}`) * 130} s={0.7 + random(`gh-ls${i}`) * 0.8} t={t} i={i} />)}
    </Layer>
    <Layer cam={cam} depth={1}>{children}</Layer>
    <FlatOverlay id="gh" strength={1} />
  </>;
}

export const SHOT_PLACES: Record<string, Setting> = {
  "zodiac-diagram": {ground: 620, eras: ANCIENT, name: "Zodiac Diagram", tags: ["diagram", "zodiac", "planets", "orbit", "sun", "cosmos", "astrology"], Draw: ZodiacDiagram,
    description: "Flat cosmic diagram, no figures: a golden sun at the centre of a zodiac ring with planets orbiting it on a deep indigo night; for the planets, the zodiac, astrology, time, the sun's path and any explanation of how the heavens turn"},
  "eclipse-diagram": {ground: 620, eras: ANCIENT, name: "Eclipse Diagram", tags: ["diagram", "eclipse", "sun", "moon", "shadow", "cosmos"], Draw: EclipseDiagram,
    description: "Flat cosmic diagram, no figures: the sun, the moon sliding across it and the shadow cone on a deep indigo night, with a small eclipse mark; for eclipses, the sun and moon swallowed, day turning to dark"},
  "ocean-depths": {ground: 630, eras: ANCIENT, name: "Underwater Cross-section", tags: ["underwater", "ocean", "sea", "fish", "depths", "water"], Draw: OceanDepths,
    description: "Flat cross-section of the sea: the bright surface line, teal water going dark, fish and light shafts slanting down, a dark seabed; for diving, drowning, sea creatures, sunken realms and anything beneath the waves"},
  nebula: {ground: 620, eras: ANCIENT, name: "Cosmic Nebula", tags: ["nebula", "cosmos", "creation", "void", "universe", "stars"], Draw: Nebula,
    description: "A purple and magenta cosmic nebula with slow dark swirls and stars; for creation, the birth of the universe, the first beginning, time before the world and the vastness of space"},
  "top-down-ocean": {ground: 620, eras: ANCIENT, name: "Ocean from Above", tags: ["top-down", "ocean", "ripples", "milk", "water", "stain"], Draw: TopDownOcean,
    description: "The ocean seen straight down from above: a pale surface with concentric circular ripples spreading out; for ripples, something dropping into water, a stain or poison spreading on the sea, an overhead view"},
  "top-down-ground": {ground: 620, eras: ANCIENT, name: "Ground from Above", tags: ["top-down", "ground", "earth", "paper", "stain"], Draw: TopDownGround,
    description: "Bare ground or parchment seen from directly above with faint circles; for an overhead view, a blot or corruption spreading over land, a map-like cut-away"},
  "ghat-festival": {ground: 610, eras: ANCIENT, name: "Festival Shore at Dusk", traditions: ["Indian"], tags: ["festival", "crowd", "ghat", "river", "lamps", "pilgrims", "kumbh", "dusk"], Draw: GhatFestival,
    description: "A river shore at pink-gold dusk: rows of dark silhouette pilgrims with flags and pointed tents behind, floating oil lamps on the water; for festivals, pilgrimages, the Kumbh, crowds gathering at a river and present-day customs"},
};
