import React from "react";
import {random} from "remotion";
import {Glow} from "./lighting";

/**
 * Landmark silhouettes for cinematic places (vista.tsx), each drawn standing on (0, 0) at unit size 100 and filled by
 * the caller with the colour of its depth band. `glow` is lamp- or fire-light in doors and windows; `rim` is the light
 * source's colour, for a lit face or falling water.
 */

export type Mark = "shikhara" | "hut" | "banyan" | "palm" | "tent" | "palace" | "gate" | "pine" | "flag" | "column"
  | "greek-temple" | "colonnade" | "longhouse" | "stave" | "cypress" | "pyramid" | "ship" | "fort" | "dome-city"
  | "monastery" | "stack" | "trunk" | "world-tree" | "volcano" | "waterfall" | "crowd" | "army" | "ice" | "stepwell"
  | "amphitheater" | "bridge" | "crag" | "gateway" | "gables" | "wheel" | "reeds" | "broadleaf" | "torana" | "rock";

export function MarkShape({kind, t, glow, rim}: {kind: Mark; t: number; glow: string; rim: string}) {
  switch (kind) {
    case "shikhara": return <>
      <path d="M-30 0 L-30 -40 L30 -40 L30 0 Z M-22 -40 C-24 -90 -12 -130 0 -150 C12 -130 24 -90 22 -40 Z" />
      <ellipse cx={0} cy={-152} rx={9} ry={4} /><rect x={-1.2} y={-180} width={2.4} height={28} />
      <path d={`M1 -180 Q${12 + 3 * Math.sin(t * 3)} ${-176} 20 ${-172 + 2 * Math.sin(t * 3 + 1)} L1 -168 Z`} />
      <rect x={-46} y={-22} width={18} height={22} /><rect x={28} y={-22} width={18} height={22} />
      <path d="M-50 -22 Q-37 -44 -24 -22 Z M24 -22 Q37 -44 50 -22 Z" />
    </>;
    case "hut": return <>
      <path d="M-62 0 L-56 -46 L56 -46 L62 0 Z" />
      <path d="M-80 -40 Q-40 -110 0 -116 Q40 -110 80 -40 Q40 -52 0 -50 Q-40 -52 -80 -40 Z" />
      <path d="M-14 0 L-14 -30 Q0 -40 14 -30 L14 0 Z" fill={glow} />
      <Glow id="vista-hut-door" x={0} y={-12} r={60} colour={glow} opacity={0.35} />
    </>;
    case "banyan": {
      // A spreading banyan: thick trunk, two big limbs, a wide flat-bottomed crown of many small lobes, hanging roots.
      const lobes = Array.from({length: 22}, (_, i) => {
        const f = i / 21, x = -200 + f * 400;
        const y = -150 - Math.sin(f * Math.PI) * 70 + (i % 3) * 8;
        return <circle key={i} cx={x} cy={y + Math.sin(t * 0.6 + i) * 1.2} r={26 + (i * 7) % 18} />;
      });
      return <>
        <path d="M-22 0 C-16 -50 -18 -90 -30 -120 L-110 -150 L-104 -160 L-18 -134 L0 -150 L20 -134 L110 -168 L116 -158 L30 -120 C18 -90 16 -50 22 0 Z" />
        <path d="M-210 -150 Q-200 -170 -150 -175 L150 -185 Q205 -175 212 -150 Q100 -140 0 -138 Q-100 -140 -210 -150 Z" />
        {lobes}
        {[-180, -150, -128, -80, 70, 96, 140, 172].map((x, i) =>
          <rect key={x} x={x} y={-146} width={2} height={146 - (i % 3) * 18} opacity={0.9} />)}
      </>;
    }
    case "palm": return <>
      <path d="M-4 0 Q2 -80 12 -150 L18 -150 Q10 -80 5 0 Z" />
      {[-150, -110, -60, -20, 20, 60].map((a, i) => {
        const r = (a + 3 * Math.sin(t + i)) * Math.PI / 180;
        const x = 15 + Math.cos(r) * 70, y = -150 + Math.sin(r) * 40 + 18;
        return <path key={a} d={`M15 -150 Q${15 + Math.cos(r) * 40} ${-170 + Math.sin(r) * 20} ${x} ${y} Q${15 + Math.cos(r) * 35} ${-158 + Math.sin(r) * 12} 15 -146 Z`} />;
      })}
    </>;
    case "tent": return <>
      <path d="M-50 0 L0 -64 L50 0 Z" /><rect x={-1.5} y={-110} width={3} height={50} />
      <path d={`M1.5 -110 Q${14 + 4 * Math.sin(t * 4)} ${-106} ${30} ${-104 + 3 * Math.sin(t * 4 + 1)} Q${16} ${-98} 1.5 -94 Z`} />
    </>;
    case "palace": return <>
      <rect x={-160} y={-70} width={320} height={70} />
      <rect x={-70} y={-110} width={140} height={40} />
      <path d="M-56 -110 Q-56 -180 0 -196 Q56 -180 56 -110 Z" /><rect x={-1.5} y={-222} width={3} height={28} />
      {[-130, -95, 95, 130].map((x) => <g key={x}>
        <rect x={x - 14} y={-100} width={28} height={30} />
        <path d={`M${x - 18} -100 Q${x} -128 ${x + 18} -100 Z`} />
      </g>)}
      {[-170, 170].map((x) => <g key={x}><rect x={x - 7} y={-150} width={14} height={150} />
        <path d={`M${x - 10} -150 Q${x} -172 ${x + 10} -150 Z`} /></g>)}
      {[-120, -60, 60, 120].map((x) => <path key={x} d={`M${x - 9} -12 L${x - 9} -40 Q${x} -54 ${x + 9} -40 L${x + 9} -12 Z`}
        fill={glow} opacity={0.75} />)}
    </>;
    case "gate": return <>
      {/* Yama's gate: a fortress wall with two stepped towers and a tall pointed arch full of fire-light. */}
      <path d="M-230 0 L-230 -150 L-210 -150 L-210 -162 L-190 -162 L-190 -150 L190 -150 L190 -162 L210 -162 L210 -150 L230 -150 L230 0 Z" />
      {[-150, 150].map((x) => <path key={x} d={`M${x - 46} 0 L${x - 46} -250 L${x - 36} -250 L${x - 36} -290 L${x - 20} -290 L${x} -340 L${x + 20} -290 L${x + 36} -290 L${x + 36} -250 L${x + 46} -250 L${x + 46} 0 Z`} />)}
      <path d="M-70 0 L-70 -150 Q-70 -230 0 -272 Q70 -230 70 -150 L70 0 Z" fill={glow} opacity={0.5 + 0.08 * Math.sin(t * 1.4)} />
      <path d="M-44 0 L-44 -140 Q-44 -196 0 -222 Q44 -196 44 -140 L44 0 Z" fill={glow} opacity={0.35} />
      {[-150, 150].map((x, i) => <g key={x}>
        <path d={`M${x - 8} -262 Q${x - 10 + 4 * Math.sin(t * 7 + i)} ${-292} ${x} ${-306 - 6 * Math.sin(t * 5 + i)} Q${x + 10} ${-290} ${x + 8} -262 Z`} fill="#ffb05a" />
        <Glow id={`vista-gate-fire${i}`} x={x} y={-280} r={70} colour="#ff7a3a" opacity={0.55} />
      </g>)}
    </>;
    case "pine": return <path d="M-4 0 L-4 -20 L-34 -20 L-6 -70 L-26 -70 L0 -130 L26 -70 L6 -70 L34 -20 L4 -20 L4 0 Z" />;
    case "flag": return <>
      <rect x={-1.5} y={-120} width={3} height={120} />
      <path d={`M1.5 -120 Q${22 + 5 * Math.sin(t * 3.5)} ${-114} ${44} ${-112 + 4 * Math.sin(t * 3.5 + 1)} Q${22} ${-100} 1.5 -96 Z`} />
    </>;
    case "column": return <>
      <rect x={-16} y={-12} width={32} height={12} /><rect x={-9} y={-170} width={18} height={158} />
      <rect x={-17} y={-182} width={34} height={12} />
    </>;
    case "greek-temple": return <>
      <rect x={-150} y={-20} width={300} height={20} /><rect x={-140} y={-32} width={280} height={12} />
      {[-120, -72, -24, 24, 72, 120].map((x) => <rect key={x} x={x - 8} y={-172} width={16} height={140} />)}
      <rect x={-150} y={-194} width={300} height={22} /><path d="M-156 -194 L0 -240 L156 -194 Z" />
      {[-96, -48, 0, 48, 96].map((x) => <rect key={x} x={x - 16} y={-160} width={32} height={128} fill={glow} opacity={0.14} />)}
    </>;
    case "colonnade": return <>
      <rect x={-320} y={-16} width={640} height={16} />
      {Array.from({length: 9}, (_, i) => <rect key={i} x={-300 + i * 75 - 9} y={-190} width={18} height={174} />)}
      <rect x={-320} y={-212} width={640} height={22} /><rect x={-300} y={-222} width={600} height={10} />
    </>;
    case "longhouse": return <>
      <path d="M-170 0 L-170 -46 Q0 -62 170 -46 L170 0 Z" />
      <path d="M-196 -40 Q0 -126 196 -40 Q0 -70 -196 -40 Z" />
      <path d="M-178 -50 L-206 -108 Q-214 -118 -200 -120 L-196 -112 L-168 -60 Z M178 -50 L206 -108 Q214 -118 200 -120 L196 -112 L168 -60 Z" />
      <path d="M-14 0 L-14 -34 L14 -34 L14 0 Z" fill={glow} opacity={0.8} />
    </>;
    case "stave": return <>
      <rect x={-50} y={-50} width={100} height={50} /><path d="M-70 -40 L0 -96 L70 -40 Z" />
      <rect x={-30} y={-110} width={60} height={30} /><path d="M-46 -100 L0 -150 L46 -100 Z" />
      <rect x={-14} y={-170} width={28} height={30} /><path d="M-24 -160 L0 -214 L24 -160 Z" />
    </>;
    case "cypress": return <path d={`M-5 0 L-5 -12 Q-26 -70 ${-2 + Math.sin(t * 0.8)} -190 Q26 -70 5 -12 L5 0 Z`} />;
    case "pyramid": return <>
      <path d="M-170 0 L0 -160 L170 0 Z" /><path d="M0 -160 L170 0 L40 0 Z" fill={rim} opacity={0.14} />
    </>;
    case "ship": return <>
      <path d={`M-100 ${-14 + 2 * Math.sin(t)} Q0 ${12 + 2 * Math.sin(t)} 100 ${-14 + 2 * Math.sin(t)} L82 -36 L-86 -36 Z`} />
      <rect x={-3} y={-170} width={6} height={136} /><path d="M-50 -156 Q0 -146 50 -156 L46 -60 Q0 -52 -46 -60 Z" />
      <path d="M-86 -36 Q-110 -60 -104 -76 L-94 -44 Z" />
    </>;
    case "fort": return <>
      <path d="M-220 0 L-220 -90 L220 -90 L220 0 Z" />
      {Array.from({length: 15}, (_, i) => <rect key={i} x={-216 + i * 30} y={-104} width={16} height={16} />)}
      {[-230, 230].map((x) => <g key={x}><rect x={x - 34} y={-150} width={68} height={150} />
        {[0, 1, 2].map((k) => <rect key={k} x={x - 34 + k * 26} y={-166} width={16} height={18} />)}</g>)}
      <path d="M-34 0 L-34 -54 Q0 -92 34 -54 L34 0 Z" fill={glow} opacity={0.55} />
    </>;
    case "dome-city": return <>
      <rect x={-240} y={-60} width={480} height={60} />
      {[[-180, 40, 90], [-90, 56, 120], [0, 78, 170], [95, 52, 120], [185, 38, 86]].map(([x, r, h]) => <g key={x}>
        <rect x={x - r * 0.8} y={-h + r * 0.4} width={r * 1.6} height={h - r * 0.4} />
        <path d={`M${x - r} ${-h + r * 0.4} Q${x - r} ${-h - r * 0.9} ${x} ${-h - r * 1.25} Q${x + r} ${-h - r * 0.9} ${x + r} ${-h + r * 0.4} Z`} />
        <rect x={x - 2} y={-h - r * 1.25 - 26} width={4} height={28} />
      </g>)}
      {[-226, -140, 140, 226].map((x) => <rect key={x} x={x - 6} y={-170} width={12} height={170} />)}
      {Array.from({length: 18}, (_, i) => <rect key={i} x={-220 + i * 25} y={-40} width={8} height={14} fill={glow} opacity={0.8} />)}
    </>;
    case "monastery": return <>
      <path d="M-160 0 L-130 -70 L-60 -110 L40 -100 L140 -60 L170 0 Z" />
      <rect x={-90} y={-170} width={110} height={70} /><rect x={-50} y={-220} width={70} height={52} />
      <rect x={30} y={-140} width={80} height={50} /><path d="M-60 -220 L-15 -244 L30 -220 Z" />
      {[-70, -40, -10, 50, 80].map((x, i) => <rect key={x} x={x} y={i < 3 ? -150 : -124} width={12} height={16} fill={glow} opacity={0.6} />)}
    </>;
    case "stack": return <path d="M-46 0 L-36 -110 L-14 -160 L18 -150 L34 -80 L50 0 Z" />;
    case "rock": return <path d="M-60 0 Q-58 -40 -30 -52 Q0 -66 30 -50 Q58 -36 62 0 Z" />;
    case "trunk": return <>
      <path d="M-26 0 L-18 -760 L18 -760 L26 0 Z" />
      <path d="M-18 -380 Q-60 -420 -110 -430 L-108 -420 Q-62 -408 -18 -360 Z" />
    </>;
    case "broadleaf": return <>
      <path d="M-8 0 L-6 -70 L6 -70 L8 0 Z" />
      {[[-40, -100, 46], [0, -130, 56], [40, -100, 46], [0, -84, 40]].map(([x, y, r], i) =>
        <circle key={i} cx={x} cy={y + Math.sin(t * 0.7 + i)} r={r} />)}
    </>;
    case "world-tree": {
      const lobes = Array.from({length: 30}, (_, i) => {
        const f = i / 29, x = -420 + f * 840;
        return <g key={i}>
          <circle cx={x} cy={-470 - Math.sin(f * Math.PI) * 120 + (i % 4) * 14 + Math.sin(t * 0.5 + i)} r={44 + (i * 11) % 30} />
          {i % 2 === 0 && <circle cx={x * 0.92} cy={-410 - Math.sin(f * Math.PI) * 60} r={36 + (i * 7) % 20} />}
        </g>;
      });
      return <>
        <path d="M-120 0 Q-60 -40 -56 -120 L-50 -420 L-220 -500 L-210 -516 L-40 -450 L0 -520 L40 -450 L230 -520 L236 -504 L50 -420 L56 -120 Q60 -40 120 0 Z" />
        <path d="M-56 -30 Q-160 -20 -260 0 L-250 6 Q-150 -2 -60 -4 Z M56 -30 Q160 -20 260 0 L250 6 Q150 -2 60 -4 Z" />
        <path d="M-430 -450 Q-300 -560 0 -580 Q300 -560 430 -450 Q200 -430 0 -436 Q-200 -430 -430 -450 Z" />
        {lobes}
        {Array.from({length: 40}, (_, i) => <circle key={`l${i}`} cx={-380 + random(`wt-x${i}`) * 760}
          cy={-560 + random(`wt-y${i}`) * 140} r={3} fill={glow} opacity={0.35 + 0.35 * Math.sin(t * 2 + i)} />)}
      </>;
    }
    case "volcano": return <>
      <path d="M-280 0 L-70 -230 L70 -230 L280 0 Z" />
      <ellipse cx={0} cy={-230} rx={70} ry={12} fill={glow} />
      <path d="M-10 -228 Q-40 -150 -90 -60 Q-110 -20 -120 0 L-106 0 Q-90 -40 -70 -70 Q-28 -150 4 -228 Z" fill={glow} opacity={0.85} />
      <Glow id="vista-volcano" x={0} y={-236} r={180} colour={glow} opacity={0.5} />
      {[0, 1, 2, 3, 4].map((i) => {
        const k = ((t * 0.12 + i / 5) % 1);
        return <circle key={i} cx={-10 + k * 120} cy={-250 - k * 240} r={30 + k * 70} opacity={0.5 * (1 - k)} />;
      })}
    </>;
    case "waterfall": return <>
      <path d="M-120 0 L-110 -300 L-30 -320 L-30 0 Z M30 0 L30 -320 L110 -300 L120 0 Z" />
      <rect x={-30} y={-318} width={60} height={318} fill={rim} opacity={0.75} />
      {Array.from({length: 8}, (_, i) => <rect key={i} x={-26 + i * 7} y={((t * 160 + i * 47) % 300) - 318} width={2.5} height={60}
        fill="#ffffff" opacity={0.6} />)}
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={-40 + i * 27} cy={-6} r={26 + 4 * Math.sin(t * 2 + i)} fill="#ffffff" opacity={0.4} />)}
    </>;
    case "crowd": case "army": {
      const n = kind === "army" ? 26 : 18;
      return <>{Array.from({length: n}, (_, i) => {
        const x = -260 + i * (520 / (n - 1)) + (random(`cr-${i}`) - 0.5) * 10;
        const h = 44 + random(`crh-${i}`) * 12;
        const bob = Math.sin(t * 2 + i) * 1.2;
        return <g key={i}>
          <circle cx={x} cy={-h - 8 + bob} r={7} />
          <path d={`M${x - 9} 0 L${x - 7} ${-h + bob} L${x + 7} ${-h + bob} L${x + 9} 0 Z`} />
          {kind === "army" && i % 2 === 0 && <rect x={x + 9} y={-h - 40} width={2} height={h + 40} />}
          {i % 6 === 2 && <path d={`M${x + 1} ${-h - 70} L${x + 1} ${-h} M${x + 1} ${-h - 70} L${x + 26 + 3 * Math.sin(t * 3 + i)} ${-h - 62} L${x + 1} ${-h - 52} Z`}
            stroke="currentColor" />}
        </g>;
      })}</>;
    }
    case "ice": return <>
      <path d="M-200 0 L-170 -120 L-140 -40 L-100 -220 L-60 -60 L-20 -170 L20 -50 L70 -260 L110 -70 L150 -150 L200 0 Z" />
      <path d="M-100 -220 L-80 -120 L-112 -150 Z M70 -260 L90 -150 L58 -180 Z" fill={rim} opacity={0.4} />
    </>;
    case "stepwell": return <>
      {/* Seen from its rim: terraces stepping down on both sides to the pool, a pavilion over the far stair. */}
      {[0, 1, 2, 3, 4].map((k) => <g key={k}>
        <path d={`M${-280 + k * 34} ${-200 + k * 38} L${-280 + k * 34 + 90} ${-200 + k * 38} L${-280 + k * 34 + 90} ${-162 + k * 38} L${-280 + k * 34} ${-162 + k * 38} Z`} />
        <path d={`M${280 - k * 34} ${-200 + k * 38} L${280 - k * 34 - 90} ${-200 + k * 38} L${280 - k * 34 - 90} ${-162 + k * 38} L${280 - k * 34} ${-162 + k * 38} Z`} />
        <rect x={-280 + k * 34} y={-200 + k * 38} width={560 - k * 68} height={5} fill={rim} opacity={0.35} />
      </g>)}
      <rect x={-280} y={-210} width={560} height={12} />
      <rect x={-130} y={-20} width={260} height={20} fill={rim} opacity={0.5} />
      <rect x={-50} y={-280} width={100} height={70} /><path d="M-62 -280 Q0 -320 62 -280 Z" />
      <path d="M-30 -210 L-30 -250 Q0 -270 30 -250 L30 -210 Z" fill={glow} opacity={0.3} />
    </>;
    case "amphitheater": return <>
      {[0, 1, 2, 3].map((k) => <path key={k} d={`M${-300 + k * 30} ${-k * 26} Q0 ${-70 - k * 26} ${300 - k * 30} ${-k * 26} L${300 - k * 30} ${-k * 26 - 20} Q0 ${-90 - k * 26} ${-300 + k * 30} ${-k * 26 - 20} Z`} />)}
      {[-230, -150, -70, 10, 90].map((x, i) => <path key={x} d={`M${x} -110 L${x} ${-200 + (i % 2) * 30} L${x + 60} ${-200 + (i % 2) * 30} L${x + 60} -110 L${x + 46} -110 Q${x + 30} -160 ${x + 14} -110 Z`} />)}
    </>;
    case "bridge": return <path d="M-220 0 L-220 -70 L220 -70 L220 0 L140 0 Q0 -60 -140 0 Z" />;
    case "crag": return <path d="M-220 0 L-170 -200 L-80 -270 L20 -250 L130 -200 L220 0 Z" />;
    case "gateway": return <>
      <rect x={-90} y={-230} width={180} height={230} />
      <path d="M-44 0 L-44 -130 Q0 -200 44 -130 L44 0 Z" fill={glow} opacity={0.55} />
      {[-1, 1].map((side) => <g key={side}>
        <rect x={side > 0 ? 90 : -250} y={-110} width={160} height={110} />
        {[0, 1, 2].map((k) => <path key={k} d={`M${(side > 0 ? 104 : -236) + k * 50} 0 L${(side > 0 ? 104 : -236) + k * 50} -60 Q${(side > 0 ? 122 : -218) + k * 50} -86 ${(side > 0 ? 140 : -200) + k * 50} -60 L${(side > 0 ? 140 : -200) + k * 50} 0 Z`}
          fill={glow} opacity={0.25} />)}
      </g>)}
    </>;
    case "gables": return <>{[-200, -120, -40, 40, 120, 200].map((x, i) => {
      const h = 140 + (i % 3) * 30;
      return <g key={x}>
        <path d={`M${x - 38} 0 L${x - 38} ${-h} L${x - 26} ${-h} L${x - 26} ${-h - 14} L${x - 12} ${-h - 14} L${x - 12} ${-h - 28} L${x + 12} ${-h - 28} L${x + 12} ${-h - 14} L${x + 26} ${-h - 14} L${x + 26} ${-h} L${x + 38} ${-h} L${x + 38} 0 Z`} />
        {[0, 1].map((k) => <rect key={k} x={x - 16 + k * 22} y={-h + 30} width={10} height={16} fill={glow} opacity={0.6} />)}
      </g>;
    })}</>;
    case "wheel": return <g>
      <circle cx={0} cy={-50} r={50} fill="none" stroke="currentColor" strokeWidth={8} />
      {[0, 30, 60, 90, 120, 150].map((a) => <rect key={a} x={-2.5} y={-98} width={5} height={96}
        transform={`rotate(${a} 0 -50)`} />)}
    </g>;
    case "reeds": return <>{Array.from({length: 9}, (_, i) => {
      const x = -60 + i * 15, h = 120 + (i * 37) % 80, sway = 6 * Math.sin(t * 1.4 + i);
      return <path key={i} d={`M${x - 2} 0 Q${x + sway / 2} ${-h / 2} ${x + sway} ${-h} L${x + sway + 3} ${-h} Q${x + 2 + sway / 2} ${-h / 2} ${x + 3} 0 Z`} />;
    })}</>;
    case "torana": return <>
      {/* A temple mandapa: a stepped plinth, four pillars, a deep eave and a stepped roof under a pot finial. */}
      <rect x={-120} y={-16} width={240} height={16} /><rect x={-108} y={-28} width={216} height={12} />
      {[-90, -32, 32, 90].map((x) => <rect key={x} x={x - 8} y={-130} width={16} height={102} />)}
      <path d="M-130 -130 L130 -130 L118 -148 L-118 -148 Z" />
      {[0, 1, 2].map((k) => <rect key={k} x={-96 + k * 22} y={-170 - k * 20} width={192 - k * 44} height={22} />)}
      <path d="M-34 -210 Q0 -250 34 -210 Z" /><ellipse cx={0} cy={-252} rx={9} ry={11} />
      {[-61, 0, 61].map((x) => <rect key={x} x={x - 18} y={-118} width={36} height={90} fill={glow} opacity={0.22} />)}
    </>;
  }
}

