import React from "react";
import {mix} from "./palette";
import type {PropShape} from "./props";

/**
 * Giant creatures of myth, drawn as props so they can fill the frame: Fenrir the world-eating wolf, Jormungandr the
 * serpent that rings the world, Nidhogg who gnaws the root of the world tree, Naglfar the ship of the dead's nails.
 * Each faces right and stands on the waterline or the ground at its own origin. Any story can use them; the names
 * are only what the director calls them.
 */

const giantWolf: PropShape = {
  height: 560, width: 660,
  description: "Fenrir-sized giant wolf with its head thrown back and jaws open to the sky, a broken chain at its neck (open jaw to close the mouth); for a world-eating wolf",
  parts: {jaw: {x: 268, y: -475}},
  Draw: ({p, t, open}) => {
    // A dark grey-blue coat with a pale cold rim light, the same wolf as the emblem: never the palette's earth tones.
    const fur = "#3b4663", dark = "#1b2236", light = "#9db0d6";
    const gape = 0.55 + 0.45 * Math.max(open("jaw"), 0.4) + 0.05 * Math.sin(t * 3);
    const breath = Math.sin(t * 2.2) * 3;
    const leg = (x: number, front: boolean) => <g key={x}>
      <path d={`M${x} -150 C${x + 8} -100 ${x - 4} -50 ${x + (front ? 6 : -4)} -8`} stroke={front ? fur : dark} strokeWidth={40}
        fill="none" strokeLinecap="round" />
      <ellipse cx={x + (front ? 16 : 6)} cy={-6} rx={30} ry={11} fill={front ? dark : mix(dark, p.night, 0.5)} />
    </g>;
    return <g transform="scale(1.22)">
      <defs>
        <radialGradient id="fenrir-aura"><stop offset="0" stopColor="#7a90ff" stopOpacity="0.42" /><stop offset="0.6" stopColor="#3a2a6a" stopOpacity="0.2" /><stop offset="1" stopColor="#3a2a6a" stopOpacity="0" /></radialGradient>
        <radialGradient id="fenrir-eye"><stop offset="0" stopColor="#fffbe0" /><stop offset="0.35" stopColor="#ffc42a" /><stop offset="1" stopColor="#ff7a1a" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx={20} cy={-220} rx={420} ry={330} fill="url(#fenrir-aura)" />
      <ellipse cx={0} cy={2} rx={250} ry={14} fill={p.shadow} opacity={0.3} />
      {[-150, 70].map(x => leg(x, false))}
      {/* Tail raised behind. */}
      <path d={`M-170 -190 C-250 -200 -270 -290 -230 ${-340 + breath}`} stroke={fur} strokeWidth={38} fill="none" strokeLinecap="round" />
      <path d={`M-170 -190 C-250 -200 -270 -290 -230 ${-340 + breath}`} stroke={light} strokeWidth={8} fill="none" opacity={0.5} strokeLinecap="round" />
      <ellipse cx={-30} cy={-175 + breath} rx={200} ry={92} fill={fur} stroke={dark} strokeWidth={4} />
      <ellipse cx={20} cy={-190 + breath} rx={150} ry={48} fill={mix(fur, light, 0.22)} opacity={0.55} />
      <path d={`M-210 -150 Q-30 -88 140 -150`} stroke={light} strokeWidth={5} fill="none" opacity={0.45} strokeLinecap="round" />
      {/* A ragged mane of fur spikes along the back and chest. */}
      {Array.from({length: 17}, (_, i) => <path key={`m${i}`} transform={`translate(${-200 + i * 24} ${-250 + Math.abs(i - 8) * 3 + breath * 0.5}) rotate(${-14 + i * 2})`}
        d={`M-12 12 L${-2 + (i % 3) * 3} ${-38 - (i % 2) * 14} L12 12Z`} fill={i % 2 ? dark : fur} stroke={dark} strokeWidth={1.5} />)}
      {Array.from({length: 7}, (_, i) => <path key={`c${i}`} d={`M${120 + i * 6} ${-190 + i * 14} l-32 ${6 + i} l30 14Z`} fill={dark} />)}
      <path d={`M-190 -240 L-170 -262 L-148 -246 L-116 -268 L-92 -252 L-60 -272 L-30 -256 L0 -274 L30 -258 L60 -270 L90 -254 L112 -262 L120 -240 Z`} fill={dark} />
      {/* Neck rising to the head. */}
      <path d={`M80 -200 C130 -230 170 -290 205 -345 L260 -320 C225 -250 190 -190 150 -140 Z`} fill={fur} stroke={dark} strokeWidth={4} />
      {Array.from({length: 8}, (_, i) => <path key={`n${i}`} transform={`translate(${96 + i * 15} ${-196 - i * 17}) rotate(${-24})`}
        d={`M-10 10 L${-14 - (i % 2) * 8} ${-26 - (i % 3) * 6} L8 8Z`} fill={i % 2 ? fur : dark} stroke={dark} strokeWidth={1.5} />)}
      {[120, 170].map(x => leg(x, true))}
      <path d="M140 -170 C170 -210 200 -260 232 -318" stroke={light} strokeWidth={10} fill="none" opacity={0.4} />
      {/* Head, tipped back: the upper jaw points to the sky, the lower jaw hangs open. */}
      <g transform={`translate(215 -350) rotate(${-38 - 6 * gape})`}>
        <path d="M-44 -26 L-26 -64 L-8 -30 Z" fill={dark} />
        <path d="M-12 -34 L8 -70 L20 -32 Z" fill={dark} />
        <path d="M-52 -16 Q-30 -44 20 -36 Q96 -34 150 -12 L150 4 Q80 10 -30 14 Q-56 8 -52 -16 Z" fill={fur} stroke={dark} strokeWidth={4} />
        <path d="M20 -36 Q96 -34 150 -12 L146 -4 Q80 -22 20 -26 Z" fill={light} opacity={0.5} />
        <path d="M60 0 L150 4 L140 22 Q110 8 60 6 Z" fill="#c4262e" />
        {[72, 92, 112, 132].map(x => <path key={x} d={`M${x} 2 l7 30 l7 -30 Z`} fill={p.bone} />)}
        <g transform={`rotate(${gape * 34} -30 10)`}>
          <path d="M-34 8 Q20 28 150 24 L146 42 Q70 56 -22 34 Z" fill={mix(fur, p.night, 0.2)} />
          <path d="M-8 18 L140 22 L132 14 Q60 22 -8 14 Z" fill="#7d1d22" />
          {[34, 62, 90, 118].map(x => <path key={x} d={`M${x} 22 l7 -26 l7 26 Z`} fill={p.bone} />)}
          <path d="M70 18 Q100 30 124 20" fill="#c24a5a" />
        </g>
        <circle cx={26} cy={-24} r={34} fill="url(#fenrir-eye)" opacity={0.8} />
        <path d="M6 -24 Q26 -42 46 -26 Q26 -10 6 -24Z" fill="#ffe27a" stroke={p.night} strokeWidth={2} />
        <ellipse cx={30} cy={-25} rx={3} ry={8} fill={p.night} />
        <path d="M2 -46 L52 -26" stroke={p.night} strokeWidth={8} strokeLinecap="round" />
      </g>
      {/* A broken chain at the throat. */}
      {[0, 1, 2, 3].map(i => <ellipse key={i} cx={104 + i * 14} cy={-176 + i * 22} rx={10} ry={6} fill="none"
        stroke={p.cloth.steel} strokeWidth={4} transform={`rotate(${i % 2 ? 70 : 20} ${104 + i * 14} ${-176 + i * 22})`} />)}
    </g>;
  },
};

const worldSerpent: PropShape = {
  height: 580, width: 1280,
  description: "Jormungandr, the world serpent: world-scale coils, each as thick as a ship is long, arching across the whole sea and out of both sides of the frame, with its colossal head raised and jaws open on the right",
  parts: {jaw: {x: 534, y: -378}},
  Draw: ({p, t, open}) => {
    const hide = mix(p.deep, p.jade, 0.45), belly = mix(p.jade, p.bone, 0.45), dark = mix(hide, p.night, 0.5);
    const sway = Math.sin(t * 1.1) * 6, gape = 0.4 + 0.6 * Math.max(open("jaw"), 0.3);
    const humps: [number, number, number][] = [[-420, 150, 200], [-130, 210, 230], [150, 170, 180]];
    return <g transform="scale(1.25)">
      {humps.map(([x, h, w], i) => {
        const top = h + sway * (i % 2 ? 1 : -1);
        const d = `M${x - w / 2} 6 C${x - w / 2 + 24} ${-top * 1.25} ${x + w / 2 - 24} ${-top * 1.25} ${x + w / 2} 6`;
        return <g key={i}>
          <path d={d} stroke={dark} strokeWidth={70} fill="none" strokeLinecap="round" />
          <path d={d} stroke={hide} strokeWidth={62} fill="none" strokeLinecap="round" />
          <path d={d} stroke={belly} strokeWidth={14} fill="none" opacity={0.45} strokeLinecap="round" transform="translate(0 16)" />
          {Array.from({length: 8}, (_, k) => {
            const u = (k + 1) / 9, bx = x - w / 2 + 24 + (w - 48) * u;
            return <path key={k} d={`M${bx} ${-top * 0.98 * (1 - (2 * u - 1) ** 2) - 20} l-9 24 l22 -8 Z`} fill={dark} opacity={0.85} />;
          })}
        </g>;
      })}
      {/* The neck and head rear up out of the water. */}
      <path d={`M300 4 C330 -120 390 -190 ${420 + sway} -300`} stroke={dark} strokeWidth={84} fill="none" strokeLinecap="round" />
      <path d={`M300 4 C330 -120 390 -190 ${420 + sway} -300`} stroke={hide} strokeWidth={74} fill="none" strokeLinecap="round" />
      <path d={`M312 0 C346 -120 404 -184 ${434 + sway} -290`} stroke={belly} strokeWidth={14} fill="none" opacity={0.5} strokeLinecap="round" />
      <g transform={`translate(${424 + sway} -312) rotate(-12)`}>
        <path d="M-56 -30 Q-20 -58 50 -48 Q130 -40 170 -14 Q174 0 160 4 L-40 10 Q-66 0 -56 -30 Z" fill={hide} stroke={dark} strokeWidth={3} />
        <path d="M-30 -54 L-4 -92 L14 -52 Z M10 -52 L38 -86 L50 -48 Z" fill={dark} />
        <path d="M40 4 L160 4 L150 20 Q100 6 40 12 Z" fill="#7d1d22" />
        {[70, 100, 130].map(x => <path key={x} d={`M${x} 4 l5 22 l5 -22 Z`} fill={p.bone} />)}
        <g transform={`rotate(${gape * 30} -30 12)`}>
          <path d="M-40 10 Q40 34 156 22 L150 40 Q60 58 -28 36 Z" fill={hide} stroke={dark} strokeWidth={3} />
          {[70, 104, 132].map(x => <path key={x} d={`M${x} 24 l5 -20 l5 20 Z`} fill={p.bone} />)}
        </g>
        <path d="M156 -6 q32 -4 52 -22 M156 -6 q34 8 56 4" stroke="#c24a5a" strokeWidth={5} fill="none" strokeLinecap="round" />
        <circle cx={34} cy={-26} r={10} fill="#e8c24a" />
        <ellipse cx={36} cy={-26} rx={3} ry={8} fill={p.night} />
      </g>
    </g>;
  },
};

const nidhogg: PropShape = {
  height: 330, width: 760,
  description: "Nidhogg, the dragon gnawing a great root of the world tree: a coiled dark dragon with its jaws on a gnarled root, bones around it (open jaw to bite)",
  parts: {jaw: {x: 250, y: -80}},
  Draw: ({p, t, open}) => {
    const hide = mix(p.cloth.red, p.night, 0.62), dark = mix(hide, p.night, 0.5), belly = mix(p.honey, p.clay, 0.5);
    const root = mix(p.clay, p.shadow, 0.5), bite = open("jaw"), chew = 0.5 + 0.5 * Math.sin(t * 5);
    const gape = Math.max(bite, 0.25 + 0.2 * chew);
    return <g>
      <ellipse cx={0} cy={4} rx={360} ry={14} fill={p.shadow} opacity={0.3} />
      {/* The root: thick, knotted, running the width of the picture, split where it is gnawed. */}
      <path d="M-380 -40 C-250 -90 -120 -10 20 -50 C140 -80 230 -40 300 -50" stroke={root} strokeWidth={46} fill="none" strokeLinecap="round" />
      <path d="M-380 -52 C-250 -102 -120 -22 20 -62 C140 -92 230 -52 300 -62" stroke={mix(root, p.bone, 0.3)} strokeWidth={8} fill="none" opacity={0.5} />
      {[-300, -150, 60].map((x, i) => <path key={x} d={`M${x} ${-50 + i * 4} q${i % 2 ? 30 : -30} 40 ${i % 2 ? 50 : -46} 60`} stroke={root} strokeWidth={14} fill="none" strokeLinecap="round" />)}
      {[[-200, -4], [-60, 2], [150, -2]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>
        <ellipse rx={20} ry={9} fill={p.bone} /><path d="M-22 -2 l-14 -8 M22 -2 l14 -10" stroke={p.bone} strokeWidth={5} strokeLinecap="round" />
      </g>)}
      {/* The body coils behind, then the neck bends down onto the root. */}
      <path d="M-330 -16 C-230 -150 -120 20 -40 -70 C30 -150 130 -190 200 -150" stroke={dark} strokeWidth={80} fill="none" strokeLinecap="round" />
      <path d="M-330 -16 C-230 -150 -120 20 -40 -70 C30 -150 130 -190 200 -150" stroke={hide} strokeWidth={70} fill="none" strokeLinecap="round" />
      <path d="M-322 -6 C-224 -136 -118 32 -36 -58 C32 -134 130 -176 198 -138" stroke={belly} strokeWidth={10} fill="none" opacity={0.5} strokeLinecap="round" />
      {Array.from({length: 9}, (_, i) => <path key={i} d={`M${-300 + i * 62} ${-60 - (i % 3) * 22} l-8 -24 l22 12 Z`} fill={dark} opacity={0.8} />)}
      <g transform="translate(-170 -150)">
        <path d="M0 0 C-30 -110 40 -170 130 -150 C70 -130 40 -80 40 0 Z" fill={mix(hide, p.cloth.purple, 0.3)} stroke={dark} strokeWidth={3} />
        <path d="M40 0 C20 -80 50 -120 90 -140 M20 0 C0 -80 20 -110 50 -128" stroke={dark} strokeWidth={3} fill="none" />
      </g>
      <g transform={`translate(212 -142) rotate(${32 - 10 * gape})`}>
        <path d="M-52 -26 Q-10 -48 60 -38 Q110 -34 130 -14 L126 4 L-40 8 Q-62 -2 -52 -26 Z" fill={hide} stroke={dark} strokeWidth={3} />
        <path d="M-40 -40 L-16 -90 L-2 -44 Z M0 -42 L28 -80 L34 -40 Z" fill={dark} />
        <path d="M50 4 L128 6 L118 18 L60 12 Z" fill="#7d1d22" />
        {[70, 92, 112].map(x => <path key={x} d={`M${x} 5 l4 16 l4 -16 Z`} fill={p.bone} />)}
        <g transform={`rotate(${gape * 24} -30 8)`}>
          <path d="M-36 6 Q30 26 126 16 L120 32 Q50 46 -26 28 Z" fill={hide} stroke={dark} strokeWidth={3} />
          {[60, 86, 108].map(x => <path key={x} d={`M${x} 18 l4 -15 l4 15 Z`} fill={p.bone} />)}
        </g>
        <circle cx={22} cy={-20} r={9} fill="#f2c84a" />
        <ellipse cx={24} cy={-20} rx={2.5} ry={7} fill={p.night} />
        <path d="M2 -34 L40 -24" stroke={p.night} strokeWidth={5} strokeLinecap="round" />
      </g>
      {/* Splinters flying from the bite. */}
      {[0, 1, 2, 3, 4].map(i => {
        const a = (t * 1.6 + i * 0.37) % 1;
        return <rect key={i} x={286 + 46 * a * (i % 2 ? 1 : 0.6)} y={-56 - 90 * a + 60 * a * a} width={9} height={4}
          transform={`rotate(${a * 300 + i * 40} ${290 + 46 * a} ${-56 - 90 * a})`} fill={mix(root, p.bone, 0.3)} opacity={1 - a} />;
      })}
    </g>;
  },
};

const shipOfNails: PropShape = {
  height: 420, width: 760, carriesRiders: true,
  description: "Naglfar, the ship made of the nails of the dead: a huge pale hull studded with thousands of nails, ragged grey sail, a bone prow; giants and the dead stand on its deck",
  parts: {top: {x: -80, y: -110}, deck: {x: 80, y: -110}},
  Draw: ({p, t}) => {
    const bone = mix(p.bone, p.stone, 0.35), hull = mix(bone, p.night, 0.62), dark = mix(hull, p.night, 0.5);
    const bob = Math.sin(t * 1.3) * 4, flap = Math.sin(t * 2.1);
    const nails: React.ReactNode[] = [];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 26; col++) {
        const x = -330 + col * 26 + (row % 2) * 13, y = -34 - row * 20;
        if (Math.abs(x) < 360 - row * 14) {
          nails.push(<g key={`${row}-${col}`} transform={`translate(${x} ${y})`}>
            <circle r={5.5} fill={mix(bone, p.bone, 0.5)} stroke={dark} strokeWidth={1.2} />
            <path d="M-3 -1 Q0 -5 3 -1" stroke={dark} strokeWidth={1} fill="none" />
          </g>);
        }
      }
    }
    return <g transform={`translate(0 ${bob})`}>
      <path d="M-340 -128 L350 -128 Q330 -20 230 0 L-230 0 Q-320 -20 -340 -128 Z" fill={hull} stroke={dark} strokeWidth={4} />
      {nails}
      <path d="M-336 -122 L346 -122" stroke={dark} strokeWidth={6} />
      {/* A prow of bone: a long curved neck with a hollow-eyed head. */}
      <path d="M346 -128 C390 -170 396 -230 366 -270 C360 -290 380 -300 400 -292 L418 -276 L394 -272 C420 -230 410 -160 372 -118 Z" fill={bone} stroke={dark} strokeWidth={3} />
      <circle cx={392} cy={-282} r={6} fill={p.night} />
      <path d="M-340 -128 C-380 -160 -382 -214 -360 -240 L-346 -232 C-360 -204 -352 -170 -318 -128 Z" fill={bone} stroke={dark} strokeWidth={3} />
      {/* Oars of long bones. */}
      {[-200, -90, 20, 130].map((x, i) => <path key={x} d={`M${x} -86 L${x - 60} ${-20 + i * 2}`} stroke={bone} strokeWidth={8} strokeLinecap="round" />)}
      {/* The mast and a torn, dull sail. */}
      <rect x={-6} y={-400} width={12} height={276} fill={dark} />
      <path d={`M-150 -380 L140 -380 L${150 + 8 * flap} -240 Q${70 + 12 * flap} -222 ${10 + 6 * flap} -236 Q${-70 - 10 * flap} -218 -140 -240 Z`}
        fill={mix(p.mist, p.stone, 0.4)} stroke={dark} strokeWidth={3} />
      <path d="M-60 -360 l8 90 M30 -360 l-6 100 M90 -360 l10 80" stroke={dark} strokeWidth={2} opacity={0.5} fill="none" />
      <circle cx={-10} cy={-310} r={26} fill="none" stroke={dark} strokeWidth={4} opacity={0.6} />
      <ellipse cx={0} cy={4} rx={300} ry={9} fill="none" stroke={p.bone} strokeWidth={2} opacity={0.5} />
    </g>;
  },
};

export const GIANT_CREATURE_PROPS: Record<string, PropShape> = {
  "giant-wolf": giantWolf, "world-serpent": worldSerpent, nidhogg, "ship-of-nails": shipOfNails,
};
