import React from "react";
import {mix} from "./palette";
import type {Palette} from "./palette";
import type {PropShape} from "./props";

/**
 * Emblem close-ups: a symmetric, frame-filling portrait of a monster or a god in the flat cut-out style of the
 * reference video: a mask-like face with glowing eyes and fangs inside a fan of flames or feathers. They are props
 * so the director can put one in any shot ("a close-up of the demon's face", the eclipse swallowing the sun, the
 * wolf that will eat the world) and frame it as an object or detail shot; none of them belongs to one myth.
 *
 * Every emblem is drawn about x = 0, standing on y = 0, 760 wide and 560 high, the face centred near y = -270.
 * Open "jaw" (an open action on `<id>.jaw`) to open the mouth.
 */

type Crown = "feathers" | "flames" | "heads" | "mane" | "horns" | "skulls";
type Face = "demon" | "bird" | "wolf";
type Look = {
  face: Face; crown: Crown; skin: string; hi: string; eye: string; glow: string;
  rim: string; crownA: string; crownB: string; crownC: string; tongue?: boolean; orb?: boolean; thirdEye?: boolean;
  tusks?: boolean; brow?: string; description: string;
};

const LOOKS: Record<string, Look> = {
  "emblem-eclipse-demon": {
    face: "demon", crown: "feathers", skin: "#2a3f86", hi: "#4a63ae", eye: "#fff6c2", glow: "#ffe47a", rim: "#0f1636",
    crownA: "#f0801c", crownB: "#ffb82e", crownC: "#d4561a", orb: true, brow: "#16204f",
    description: "an eclipse-demon's face filling the frame: blue mask, glowing white eyes, rows of fangs, a fan of orange feathers behind, a glowing sun held in its jaws (Rahu-type; open jaw to widen the mouth)",
  },
  "emblem-demon-king": {
    face: "demon", crown: "heads", skin: "#5a2a2e", hi: "#8a4a48", eye: "#ffd36a", glow: "#ffb02e", rim: "#1d0b10",
    crownA: "#d6a22a", crownB: "#f2c94c", crownC: "#8a2a2a", tusks: true, brow: "#1d0b10",
    description: "a many-headed demon king's face filling the frame: dark red mask, tusks, glowing amber eyes, a gold crown and a fan of his other heads behind (Ravana-type; open jaw to roar)",
  },
  "emblem-dark-goddess": {
    face: "demon", crown: "flames", skin: "#1f2c63", hi: "#3b4f96", eye: "#fff3c8", glow: "#ff8a3a", rim: "#0a0f2b",
    crownA: "#e0301e", crownB: "#ff8a1f", crownC: "#ffd24a", tongue: true, thirdEye: true, brow: "#0a0f2b",
    description: "a fierce dark goddess's face filling the frame: blue-black skin, wide eyes and a third eye, a long red tongue, fangs, a ring of flames behind (Kali-type; open jaw to stick out the tongue)",
  },
  "emblem-demon": {
    face: "demon", crown: "horns", skin: "#4b2b5e", hi: "#7a4f8e", eye: "#fff08a", glow: "#ffd34a", rim: "#150b1e",
    crownA: "#2a1637", crownB: "#5d3a73", crownC: "#9a6ab0", tusks: true, brow: "#150b1e",
    description: "a generic monster's face filling the frame: purple mask, curled horns, glowing yellow eyes, fangs and tusks (open jaw to roar)",
  },
  "emblem-bird-lord": {
    face: "bird", crown: "feathers", skin: "#2f8f6a", hi: "#69c79a", eye: "#fff3b0", glow: "#ffe27a", rim: "#0d3a2b",
    crownA: "#e8541c", crownB: "#ffb82e", crownC: "#c92a1a",
    description: "a great bird-god's head and shoulders filling the frame: green face, a hooked golden beak, ringed eyes, a huge fan of red, orange and gold feathers behind (Garuda-type)",
  },
  "emblem-wolf": {
    face: "wolf", crown: "mane", skin: "#4a4f5c", hi: "#8a90a0", eye: "#ffd23a", glow: "#ffb81e", rim: "#12141b",
    crownA: "#2c303b", crownB: "#4a4f5c", crownC: "#737a8a",
    description: "a monstrous wolf's face seen straight on, filling the frame: grey fur ruff, pricked ears, burning yellow eyes, a snarling muzzle full of fangs, a snapped chain at its throat (Fenrir-type; open jaw to snarl)",
  },
};

function Fan({look, kind, t}: {look: Look; kind: Crown; t: number}) {
  const cy = -285;
  if (kind === "feathers") {
    const layer = (n: number, span: number, len: number, w: number, fill: string, id: string) => Array.from({length: n}, (_, i) => {
      const a = (i / (n - 1) - 0.5) * span + Math.sin(t * 1.6 + i) * 0.8;
      return <g key={`${id}${i}`} transform={`translate(0 ${cy}) rotate(${a})`}>
        <path d={`M0 -120 C${w} -180 ${w * 1.15} ${-len * 0.8} 0 ${-len} C${-w * 1.15} ${-len * 0.8} ${-w} -180 0 -120Z`}
          fill={fill} stroke={look.rim} strokeWidth={2} strokeLinejoin="round" />
        <path d={`M0 -140 V${-len * 0.88}`} stroke={mix(fill, "#ffffff", 0.35)} strokeWidth={2.4} opacity={0.7} />
      </g>;
    });
    return <g data-detail="feather-fan">
      {layer(17, 250, 360, 24, look.crownC, "a")}
      {layer(15, 236, 320, 22, look.crownA, "b")}
      {layer(13, 214, 270, 20, look.crownB, "c")}
    </g>;
  }
  if (kind === "flames") {
    const n = 22;
    const layer = (len: number, fill: string, narrow: number, shift: number) => Array.from({length: n}, (_, i) => {
      const a = ((i + shift) / n) * 360, w = 46 * narrow, L = len * (0.82 + 0.18 * Math.sin(t * 4 + i * 2.1)), curl = (i % 2 ? 1 : -1) * w * 0.9;
      return <path key={`${fill}${i}`} transform={`translate(0 ${cy}) rotate(${a}) translate(0 -190)`} fill={fill}
        d={`M${-w} 0 C${-w * 1.3} ${-L * 0.4} ${curl * 0.2 - w * 0.2} ${-L * 0.62} ${curl} ${-L} C${curl * 0.4 + w * 0.5} ${-L * 0.6} ${w * 1.3} ${-L * 0.32} ${w} 0Z`} />;
    });
    return <g data-detail="flame-ring">
      <circle cx={0} cy={cy} r={230} fill={look.crownA} opacity={0.35} />
      {layer(230, look.crownA, 1, 0)}{layer(170, look.crownB, 0.85, 0.5)}{layer(110, look.crownC, 0.65, 0)}
    </g>;
  }
  if (kind === "heads") {
    const n = 9;
    return <g data-detail="head-fan">
      <circle cx={0} cy={cy} r={260} fill={look.crownC} opacity={0.4} />
      {Array.from({length: n}, (_, i) => {
        const a = (i / (n - 1) - 0.5) * 200, up = Math.cos(a * Math.PI / 180);
        const r = 255;
        return <g key={i} transform={`translate(${Math.sin(a * Math.PI / 180) * r} ${cy - up * r + 30}) rotate(${a}) scale(${0.62 + 0.18 * up})`}>
          <path d="M-52 -40 L-34 -90 L-16 -52 L0 -100 L16 -52 L34 -90 L52 -40Z" fill={look.crownB} stroke={look.rim} strokeWidth={3} />
          <ellipse rx={56} ry={66} fill={look.skin} stroke={look.rim} strokeWidth={3} />
          <path d="M-36 -8 Q-20 -22 -6 -4 M36 -8 Q20 -22 6 -4" stroke={look.eye} strokeWidth={9} strokeLinecap="round" fill="none" />
          <path d="M-26 30 Q0 20 26 30 L16 42 L8 32 L0 44 L-8 32 L-16 42Z" fill="#f4ead0" />
        </g>;
      })}
    </g>;
  }
  if (kind === "mane") {
    const n = 28;
    return <g data-detail="ruff">
      {[[1, 0, look.crownA], [0.85, 0.5, look.crownB], [0.66, 0, look.crownC]].map(([s, sh, fill]) =>
        <g key={String(s)}>{Array.from({length: n}, (_, i) => {
          const a = ((i + Number(sh)) / n) * 360, L = 150 * Number(s) * (0.85 + 0.15 * Math.sin(i * 1.9 + t * 1.2));
          return <path key={i} transform={`translate(0 ${cy + 20}) rotate(${a}) translate(0 -160)`} fill={String(fill)} stroke={look.rim} strokeWidth={2}
            d={`M-26 0 C-30 ${-L * 0.5} -6 ${-L * 0.85} 6 ${-L} C14 ${-L * 0.6} 28 ${-L * 0.4} 26 0Z`} />;
        })}</g>)}
    </g>;
  }
  if (kind === "horns") {
    return <g data-detail="horns">
      {[-1, 1].map(s => <g key={s} transform={`scale(${s} 1)`}>
        <path d="M70 -380 C150 -430 230 -520 200 -640 C260 -540 250 -430 160 -360Z" fill={look.crownB} stroke={look.rim} strokeWidth={3} />
        <path d="M110 -400 C170 -440 215 -500 205 -580" stroke={look.crownC} strokeWidth={6} fill="none" opacity={0.7} />
        <path d="M150 -300 C240 -330 300 -380 310 -470 C330 -370 270 -280 170 -250Z" fill={look.crownA} stroke={look.rim} strokeWidth={3} />
      </g>)}
    </g>;
  }
  return <g data-detail="skull-wreath">
    {Array.from({length: 9}, (_, i) => {
      const a = (i / 8 - 0.5) * 220;
      return <g key={i} transform={`translate(0 ${cy}) rotate(${a}) translate(0 -280)`}>
        <ellipse rx={26} ry={30} fill="#efe6cf" stroke={look.rim} strokeWidth={3} />
        <circle cx={-9} cy={-3} r={6} fill={look.rim} /><circle cx={9} cy={-3} r={6} fill={look.rim} />
        <path d="M-8 14 H8" stroke={look.rim} strokeWidth={3} />
      </g>;
    })}
  </g>;
}

function Eye({x, y, look, flip, round, id}: {x: number; y: number; look: Look; flip: 1 | -1; round?: boolean; id: string}) {
  return <g transform={`translate(${x} ${y}) scale(${flip} 1)`}>
    <ellipse rx={round ? 58 : 78} ry={round ? 58 : 50} fill={`url(#${id.replace(/-eye$/, "")}-halo)`} />
    {round
      ? <g><circle r={32} fill={look.eye} stroke={look.rim} strokeWidth={4} /><circle r={19} fill={look.glow} /><circle r={9} fill={look.rim} />
        <circle r={39} fill="none" stroke="#d4a02a" strokeWidth={5} /></g>
      : <g><path d="M-6 6 Q26 -34 66 -14 Q30 22 -6 6Z" fill={`url(#${id})`} stroke={look.rim} strokeWidth={4} strokeLinejoin="round" />
        <ellipse cx={30} cy={-4} rx={5} ry={13} fill={look.rim} opacity={0.8} transform="rotate(-24 30 -4)" /></g>}
  </g>;
}

function Teeth({x0, x1, y, down, count, size, curve}: {x0: number; x1: number; y: number; down: boolean; count: number; size: number; curve: number}) {
  return <g>{Array.from({length: count}, (_, i) => {
    const u = i / (count - 1), x = x0 + (x1 - x0) * u, half = ((x1 - x0) / (count - 1)) * 0.5, mid = 1 - Math.abs(u - 0.5) * 2, edge = Math.abs(u - 0.5) * 2;
    const tooth = size * (0.55 + 0.9 * edge ** 2.2 * (i % 2 ? 0.85 : 1));
    const yy = y + curve * (1 - (2 * u - 1) ** 2) * (down ? 1 : -1) * 0 + mid * 0;
    return <path key={i} d={`M${x - half} ${yy} L${x} ${yy + (down ? tooth : -tooth)} L${x + half} ${yy}Z`} fill="#f6efd8" stroke="#8a7a62" strokeWidth={1.5} strokeLinejoin="round" />;
  })}</g>;
}

function DemonFace({look, gape, t, id}: {look: Look; gape: number; t: number; id: string}) {
  const g = gape * (look.orb ? 125 : 78);
  const brows = look.brow ?? look.rim;
  return <g data-detail="demon-mask">
    <path d={`M0 -440 C124 -440 168 -370 166 -290 C164 -210 132 ${-140 + g * 0.5} 80 ${-98 + g * 0.8} Q0 ${-62 + g} -80 ${-98 + g * 0.8} C-132 ${-140 + g * 0.5} -164 -210 -166 -290 C-168 -370 -124 -440 0 -440Z`}
      fill={`url(#${id}-skin)`} stroke={look.rim} strokeWidth={5} strokeLinejoin="round" />
    <path d="M-120 -400 Q-150 -300 -112 -180 M120 -400 Q150 -300 112 -180" stroke={look.hi} strokeWidth={10} fill="none" opacity={0.35} strokeLinecap="round" />
    {[-1, 1].map(s => <g key={s}>
      <circle cx={s * 176} cy={-250} r={26} fill="#d9a62a" stroke={look.rim} strokeWidth={4} />
      <circle cx={s * 176} cy={-250} r={12} fill="#c9382a" />
      <path d={`M${s * 14} -314 L${s * 100} ${-366 - 6 * Math.sin(t * 2)}`} stroke={brows} strokeWidth={18} strokeLinecap="round" />
      <path d={`M${s * 16} -306 L${s * 96} -350`} stroke={look.hi} strokeWidth={4} strokeLinecap="round" opacity={0.5} />
    </g>)}
    <Eye x={22} y={-296} look={look} flip={1} id={`${id}-eye`} />
    <Eye x={-22} y={-296} look={look} flip={-1} id={`${id}-eye`} />
    {look.thirdEye && <path d="M0 -388 Q-18 -352 0 -330 Q18 -352 0 -388Z" fill={look.eye} stroke={look.rim} strokeWidth={3} />}
    <path d="M0 -300 L-14 -238 Q0 -224 14 -238Z" fill={mix(look.skin, look.rim, 0.25)} stroke={look.rim} strokeWidth={3} strokeLinejoin="round" />
    {[-1, 1].map(s => <ellipse key={s} cx={s * 11} cy={-232} rx={6} ry={4} fill={look.rim} />)}
    {/* The mouth: a wide dark gape with a row of fangs above and a row below. */}
    <clipPath id={`${id}-mouth`}><path d={`M-104 -178 Q0 -146 104 -178 L88 ${-128 + g * 0.6} Q0 ${-70 + g * 0.9} -88 ${-128 + g * 0.6}Z`} /></clipPath>
    <path d={`M-104 -178 Q0 -146 104 -178 L88 ${-128 + g * 0.6} Q0 ${-70 + g * 0.9} -88 ${-128 + g * 0.6}Z`} fill="#4a0d1a" stroke={look.rim} strokeWidth={4} strokeLinejoin="round" />
    {look.orb && <g clipPath={`url(#${id}-mouth)`}>
      <circle cx={0} cy={-110 + g * 0.3} r={90} fill={look.glow} opacity={0.35} />
      <circle cx={0} cy={-110 + g * 0.3} r={68} fill={`url(#${id}-orb)`} /></g>}
    {look.tongue && <path d={`M-22 ${-150} Q-26 ${-80 + g} 0 ${-50 + g} Q26 ${-80 + g} 22 ${-150}Z`} fill="#d62b3a" stroke={look.rim} strokeWidth={3.5} strokeLinejoin="round" />}
    <g transform="translate(0 -163)"><Teeth x0={-88} x1={88} y={0} down count={11} size={46} curve={0} /></g>
    <g transform={`translate(0 ${-112 + g * 0.55})`}><Teeth x0={-76} x1={76} y={0} down={false} count={9} size={38} curve={0} /></g>
    {look.tusks && [-1, 1].map(s => <path key={s} d={`M${s * 74} ${-120 + g * 0.5} Q${s * 110} ${-150 + g * 0.2} ${s * 100} ${-230}`} stroke="#f6efd8" strokeWidth={14} strokeLinecap="round" fill="none" />)}
    
  </g>;
}

function BirdFace({look, id, t}: {look: Look; id: string; t: number}) {
  return <g data-detail="bird-mask">
    {/* Shoulders and a collar of gold, so it reads as head and shoulders. */}
    <path d="M-190 0 Q-196 -90 -100 -128 L100 -128 Q196 -90 190 0Z" fill={look.skin} stroke={look.rim} strokeWidth={5} />
    <path d="M-120 -128 Q0 -60 120 -128 L100 -110 Q0 -50 -100 -110Z" fill="#e0b030" stroke={look.rim} strokeWidth={4} />
    {[-70, -35, 0, 35, 70].map(x => <circle key={x} cx={x} cy={-96 + Math.abs(x) * 0.2 + 10} r={7} fill="#c9382a" stroke={look.rim} strokeWidth={2} />)}
    <path d="M0 -430 C110 -430 140 -360 136 -290 C130 -220 100 -150 0 -134 C-100 -150 -130 -220 -136 -290 C-140 -360 -110 -430 0 -430Z"
      fill={`url(#${id}-skin)`} stroke={look.rim} strokeWidth={5} />
    <path d="M-90 -380 Q-120 -300 -90 -210 M90 -380 Q120 -300 90 -210" stroke={look.hi} strokeWidth={9} fill="none" opacity={0.4} strokeLinecap="round" />
    <path d="M-60 -420 L-30 -480 L0 -440 L30 -480 L60 -420Z" fill="#e0b030" stroke={look.rim} strokeWidth={4} />
    {[-1, 1].map(s => <path key={s} d={`M${s * 16} -334 L${s * 120} ${-360 - 4 * Math.sin(t * 2)}`} stroke={look.rim} strokeWidth={14} strokeLinecap="round" />)}
    <Eye x={36} y={-304} look={look} flip={1} id={`${id}-eye`} />
    <Eye x={-36} y={-304} look={look} flip={-1} id={`${id}-eye`} />
    {/* The hooked beak: a broad golden ridge down the middle that curls over the lower beak. */}
    <path d="M-30 -340 Q-52 -250 -20 -196 Q0 -150 24 -176 Q32 -196 20 -206 Q40 -250 30 -340 Q0 -356 -30 -340Z" fill="#f0bd2e" stroke={look.rim} strokeWidth={5} strokeLinejoin="round" />
    <path d="M0 -330 V-200" stroke="#fff0a8" strokeWidth={6} opacity={0.6} />
    <path d="M-16 -200 Q0 -140 22 -178 Q10 -150 0 -146 Q-12 -150 -22 -178Z" fill="#d88a1c" stroke={look.rim} strokeWidth={4} strokeLinejoin="round" />
    {[-1, 1].map(s => <circle key={s} cx={s * 9} cy={-300} r={4} fill={look.rim} />)}
  </g>;
}

function WolfFace({look, gape, id, t}: {look: Look; gape: number; id: string; t: number}) {
  const g = gape * 95;
  const fur = look.skin, dark = mix(fur, look.rim, 0.45);
  return <g data-detail="wolf-mask">
    {[-1, 1].map(s => <g key={s}>
      <path d={`M${s * 70} -400 L${s * 130} -520 L${s * 190} -390 Q${s * 170} -330 ${s * 120} -330Z`} fill={fur} stroke={look.rim} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M${s * 100} -400 L${s * 130} -480 L${s * 160} -400Z`} fill={dark} />
    </g>)}
    <path d="M0 -430 C130 -430 190 -350 184 -270 C178 -200 130 -150 80 -130 L-80 -130 C-130 -150 -178 -200 -184 -270 C-190 -350 -130 -430 0 -430Z"
      fill={`url(#${id}-skin)`} stroke={look.rim} strokeWidth={5} strokeLinejoin="round" />
    {[-1, 1].map(s => <path key={s} d={`M${s * 40} -430 Q${s * 60} -390 ${s * 30} -340 M${s * 100} -410 Q${s * 130} -360 ${s * 96} -320`} stroke={dark} strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.7} />)}
    {/* The muzzle: a pale wedge down the middle ending in a black nose, with the snarl under it. */}
    <path d="M-54 -330 Q-86 -240 -70 -170 Q0 -130 70 -170 Q86 -240 54 -330 Q0 -352 -54 -330Z" fill={look.hi} stroke={look.rim} strokeWidth={4} strokeLinejoin="round" />
    <path d="M-30 -258 Q0 -272 30 -258 Q24 -232 0 -224 Q-24 -232 -30 -258Z" fill={look.rim} />
    <path d="M-14 -262 Q0 -268 14 -262" stroke={look.hi} strokeWidth={4} fill="none" opacity={0.6} />
    <path d="M0 -224 V-180" stroke={look.rim} strokeWidth={5} />
    {[-1, 1].map(s => <path key={s} d={`M${s * 28} -246 Q${s * 70} -226 ${s * 66} -186 M${s * 40} -276 Q${s * 80} -250 ${s * 80} -204`} stroke={mix(look.hi, look.rim, 0.45)} strokeWidth={5} fill="none" strokeLinecap="round" />)}
    <Eye x={50} y={-308} look={look} flip={1} id={`${id}-eye`} />
    <Eye x={-50} y={-308} look={look} flip={-1} id={`${id}-eye`} />
    {[-1, 1].map(s => <path key={s} d={`M${s * 22} -326 L${s * 120} ${-352 - 5 * Math.sin(t * 2.4)}`} stroke={look.rim} strokeWidth={16} strokeLinecap="round" />)}
    <path d={`M-96 -150 Q-104 ${-96 + g * 0.8} -50 ${-70 + g} Q0 ${-52 + g} 50 ${-70 + g} Q104 ${-96 + g * 0.8} 96 -150Z`} fill={`url(#${id}-skin)`} stroke={look.rim} strokeWidth={5} strokeLinejoin="round" />
    <path d={`M-84 -176 Q0 -146 84 -176 L70 ${-130 + g * 0.6} Q0 ${-76 + g} -70 ${-130 + g * 0.6}Z`} fill="#4a0d1a" stroke={look.rim} strokeWidth={4} strokeLinejoin="round" />
    <path d={`M-18 -150 Q-20 ${-90 + g} 0 ${-70 + g} Q20 ${-90 + g} 18 -150Z`} fill="#c24a5a" />
    <g transform="translate(0 -172)"><Teeth x0={-70} x1={70} y={0} down count={9} size={52} curve={0} /></g>
    <g transform={`translate(0 ${-120 + g * 0.5})`}><Teeth x0={-60} x1={60} y={0} down={false} count={7} size={44} curve={0} /></g>
    {/* The broken chain that held him, hanging from the throat. */}
    {[-1, 1].flatMap(s => [0, 1, 2].map(i => <ellipse key={`${s}${i}`} cx={s * (50 + i * 34)} cy={-44 + i * 6} rx={20} ry={11} fill="none" stroke="#9aa3b4" strokeWidth={7}
      transform={`rotate(${i % 2 ? 80 : 12} ${s * (50 + i * 34)} ${-44 + i * 6})`} />))}
  </g>;
}

function Emblem({name, look, t, open}: {name: string; look: Look; t: number; open: (part: string) => number}) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, "") + name.length;
  const gape = Math.min(1, Math.max(open("jaw"), look.face === "bird" ? 0 : (look.orb ? 0.7 : 0.3) + 0.08 * Math.sin(t * 2.2)));
  const pulse = 0.82 + 0.18 * Math.sin(t * 2.6);
  return <g>
    <defs>
      <radialGradient id={`${id}-eye`} cx="55%" cy="45%" r="70%">
        <stop offset="0" stopColor="#ffffff" /><stop offset="0.55" stopColor={look.eye} /><stop offset="1" stopColor={look.glow} />
      </radialGradient>
      <linearGradient id={`${id}-skin`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={look.hi} /><stop offset="0.45" stopColor={look.skin} /><stop offset="1" stopColor={mix(look.skin, look.rim, 0.45)} />
      </linearGradient>
      <radialGradient id={`${id}-halo`}>
        <stop offset="0" stopColor={look.glow} stopOpacity="0.7" /><stop offset="1" stopColor={look.glow} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-night`}>
        <stop offset="0" stopColor={mix(look.rim, look.glow, 0.12)} stopOpacity="0.95" /><stop offset="0.6" stopColor={look.rim} stopOpacity="0.9" /><stop offset="1" stopColor={look.rim} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-orb`} cx="50%" cy="35%" r="70%">
        <stop offset="0" stopColor="#fffbe0" /><stop offset="0.5" stopColor="#ffd84a" /><stop offset="1" stopColor="#ff9a1e" />
      </radialGradient>
    </defs>
    <ellipse cx={0} cy={-270} rx={1500} ry={1100} fill={`url(#${id}-night)`} />
    <ellipse cx={0} cy={-270} rx={430 * pulse} ry={360 * pulse} fill={`url(#${id}-halo)`} opacity={0.45} />
    <Fan look={look} kind={look.crown} t={t} />
    <g transform={`translate(0 -270) scale(${look.face === "bird" ? 1.12 : 1.3}) translate(0 270)`}>
      {look.face === "demon" && <DemonFace look={look} gape={gape} t={t} id={id} />}
      {look.face === "bird" && <BirdFace look={look} id={id} t={t} />}
      {look.face === "wolf" && <WolfFace look={look} gape={gape} id={id} t={t} />}
    </g>
  </g>;
}

export const EMBLEM_PROPS: Record<string, PropShape> = Object.fromEntries(Object.entries(LOOKS).map(([name, look]) => [name, {
  height: 560, width: 760, description: look.description, eras: ["ancient", "medieval", "modern", "future"],
  parts: {jaw: {x: 0, y: -120}},
  Draw: ({t, open}: {p: Palette; t: number; open: (part: string) => number}) => <Emblem name={name} look={look} t={t} open={open} />,
} as PropShape]));
