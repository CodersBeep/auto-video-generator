import React from "react";
import {cloth, mix, type Palette} from "../world/palette";
import {light, outline, shade} from "./finish";
import type {Point} from "./body";

/**
 * Front-view iconography for the Greek gods, drawn flat and symmetric after the cut-out style of the Indian deities
 * (FrontDeity): the Corinthian helmet and its crest, gold laurel, Hera's stephane and peacock fan, Hermes's winged
 * hat and sandals, Athena's aegis with the Gorgon, Apollo's sunburst, Heracles's lion hood. Head pieces use the
 * front head's frame (face about 54 wide, forehead top near y -30); body pieces use the figure's own frame.
 */

const metalOf = (p: Palette, accent: string, flesh: boolean) => (flesh ? accent : cloth(p, "gold"));

/** A pointed leaf, base at the origin and tip at +x. */
function Leaf({length, width, fill, rotate, x, y}: {length: number; width: number; fill: string; rotate: number; x: number; y: number}) {
  return <path d={`M0 0 Q${length * 0.45} ${-width} ${length} 0 Q${length * 0.45} ${width} 0 0Z`}
    transform={`translate(${x} ${y}) rotate(${rotate})`} fill={fill} {...outline(fill, 1)} />;
}

/** A wreath resting on the brow and falling back to the ears: gold laurel, ivy with grapes, or flowers. */
export function FrontWreath({kind, p}: {kind: "gold-laurel" | "ivy-wreath" | "flower-wreath"; p: Palette}) {
  const gold = cloth(p, "gold");
  const leaf = kind === "gold-laurel" ? gold : mix(cloth(p, "green"), "#2c7d4a", 0.5);
  const leaf2 = kind === "gold-laurel" ? light(gold) : light(leaf);
  const count = 8;
  const at = (u: number): Point => ({x: u * 28.5, y: -25.5 + Math.pow(Math.abs(u), 2.3) * 21});
  return <g data-detail={kind}>
    <path d={Array.from({length: 17}, (_, i) => {
      const u = -1 + i / 8, q = at(u);
      return `${i ? "L" : "M"}${q.x} ${q.y}`;
    }).join(" ")} fill="none" stroke={shade(leaf)} strokeWidth={3.4} strokeLinecap="round" />
    {Array.from({length: count * 2 + 1}, (_, i) => {
      const u = -1 + i / count, q = at(u);
      const next = at(Math.min(1, u + 0.05)), prev = at(Math.max(-1, u - 0.05));
      const tangent = Math.atan2(next.y - prev.y, next.x - prev.x) * 180 / Math.PI;
      const dir = u < 0 ? tangent + 180 : tangent;
      const side = u === 0 ? 0 : 1;
      return <g key={i}>
        <Leaf x={q.x} y={q.y} length={11} width={3.9} rotate={dir - 38 * (side || 1)} fill={i % 2 ? leaf : leaf2} />
        <Leaf x={q.x} y={q.y} length={11} width={3.9} rotate={dir + 34 * (side || 1)} fill={i % 2 ? leaf2 : leaf} />
      </g>;
    })}
    {kind === "ivy-wreath" && [-21, -7, 9, 22].map((x, i) => <g key={x}
      transform={`translate(${x} ${at(x / 28.5).y + 4})`}>
      {[[-2.4, 0], [2.4, 0.4], [0, 3.6]].map(([dx, dy], k) => <circle key={k} cx={dx} cy={dy + i % 2} r={2.6}
        fill="#6b2f7a" stroke="#3a1745" strokeWidth={0.8} />)}
    </g>)}
    {kind === "flower-wreath" && [-24, -12, 0, 12, 24].map((x, i) => {
      const q = at(x / 28.5), tint = i % 2 ? cloth(p, "pink") : cloth(p, "white");
      return <g key={x} transform={`translate(${q.x} ${q.y - 1})`}>
        {Array.from({length: 5}, (_, k) => <circle key={k} cx={Math.cos(k * 1.2566) * 3.2} cy={Math.sin(k * 1.2566) * 3.2}
          r={2.5} fill={tint} stroke={shade(tint)} strokeWidth={0.7} />)}
        <circle r={1.7} fill={cloth(p, "yellow")} />
      </g>;
    })}
    {kind === "gold-laurel" && <circle cy={-27.6} r={2.4} fill={p.cloth.red} stroke={shade(gold)} strokeWidth={0.8} />}
  </g>;
}

/** Demeter's crown of wheat: gold ears standing up around the brow. */
export function FrontWheatCrown({p}: {p: Palette}) {
  const ear = cloth(p, "honey"), stem = mix(cloth(p, "gold"), p.shadow, 0.22);
  const stalks = [-26, -18, -9, 0, 9, 18, 26];
  return <g data-detail="wheat-crown">
    <path d="M-28 -12 Q0 -34 28 -12" fill="none" stroke={stem} strokeWidth={3.2} strokeLinecap="round" />
    {stalks.map((x, i) => {
      const lean = x * 0.7, high = 22 - Math.abs(x) * 0.28 + (i % 2) * 3;
      const top = {x: x + lean * 0.6, y: -26 - high};
      return <g key={x}>
        <path d={`M${x} ${-22 + Math.abs(x) * 0.28} Q${x + lean * 0.2} -34 ${top.x} ${top.y}`} stroke={stem} strokeWidth={1.6} fill="none" />
        {[0, 1, 2, 3].map(k => <g key={k} transform={`translate(${top.x - lean * 0.07 * k} ${top.y + k * 4.6}) rotate(${lean * 0.9})`}>
          {[-1, 1].map(s => <ellipse key={s} cx={s * 2.3} cy={0} rx={1.9} ry={3.5} transform={`rotate(${s * 30})`}
            fill={ear} stroke={shade(ear)} strokeWidth={0.7} />)}
        </g>)}
        <ellipse cx={top.x + lean * 0.05} cy={top.y - 3.5} rx={1.7} ry={3.3} fill={ear} stroke={shade(ear)} strokeWidth={0.7} />
      </g>;
    })}
  </g>;
}

/** The Corinthian helm: a domed bronze skull, cheek guards framing the face and a tall horsehair crest. */
export function FrontCorinthian({p, metal, plume}: {p: Palette; metal: string; plume: string}) {
  const dark = mix(metal, p.shadow, 0.4), bright = light(metal);
  const plumeDark = mix(plume, p.shadow, 0.35);
  return <g data-detail="corinthian">
    <path d="M-11 -38 C-17 -56 -9 -74 0 -76 C9 -74 17 -56 11 -38Z" fill={plume} {...outline(plume, 2)} />
    <path d="M-20 -38 C-34 -52 -28 -68 -14 -64 C-8 -76 8 -76 14 -64 C28 -68 34 -52 20 -38 Q0 -46 -20 -38Z"
      fill={plume} {...outline(plume, 2)} />
    {[-14, -8, -3, 3, 8, 14].map(x => <path key={x} d={`M${x} -40 Q${x * 1.5} -56 ${x * 1.25} -68`}
      stroke={x % 2 ? plumeDark : light(plume)} strokeWidth={1.5} fill="none" opacity={0.75} />)}
    <path d="M-31 6 C-36 -8 -34 -26 -26 -34 C-20 -45 20 -45 26 -34 C34 -26 36 -8 31 6 L26 18 Q24 22 20 22
      L21 8 Q25 -4 24 -14 Q0 -24 -24 -14 Q-25 -4 -21 8 L-20 22 Q-24 22 -26 18Z"
      fill={metal} {...outline(metal, 2.2)} />
    <path d="M-24 -14 Q0 -24 24 -14" fill="none" stroke={dark} strokeWidth={3.2} />
    <path d="M-23 -26 Q-14 -40 0 -41 Q-10 -36 -14 -26" fill={bright} opacity={0.5} />
    <path d="M-3 -21 H3 L2.2 -7 H-2.2Z" fill={metal} {...outline(metal, 1.3)} />
    <path d="M-30 -10 Q-34 4 -27 18 M30 -10 Q34 4 27 18" stroke={bright} strokeWidth={1.6} fill="none" opacity={0.8} />
    <path d="M-12 -33 Q0 -37 12 -33" fill="none" stroke={dark} strokeWidth={1.4} strokeDasharray="1.5 3.5" strokeLinecap="round" />
    <circle cx={-26.5} cy={-22} r={2.1} fill={cloth(p, "red")} stroke={dark} strokeWidth={0.8} />
    <circle cx={26.5} cy={-22} r={2.1} fill={cloth(p, "red")} stroke={dark} strokeWidth={0.8} />
  </g>;
}

/** Hera's and Persephone's stephane: a gold band rising to a broad fan, jewelled in the middle. */
export function FrontStephane({p, peacock, gold}: {p: Palette; peacock?: boolean; gold: string}) {
  const dark = mix(gold, p.shadow, 0.4), bright = light(gold);
  return <g data-detail="stephane">
    <path d="M-27 -17 C-32 -30 -27 -40 -19 -43 C-14 -52 -7 -58 0 -61 C7 -58 14 -52 19 -43 C27 -40 32 -30 27 -17 Q0 -25 -27 -17Z"
      fill={gold} {...outline(gold, 2.2)} />
    <path d="M-23 -20 Q0 -27 23 -20" fill="none" stroke={dark} strokeWidth={2.2} />
    {[-17, -9, 0, 9, 17].map(x => <path key={x} d={`M${x * 0.55} -24 Q${x * 0.95} -42 ${x * 0.7} ${-55 + Math.abs(x) * 0.8}`}
      stroke={bright} strokeWidth={1.4} fill="none" opacity={0.85} />)}
    {peacock ? [[-17, -33], [17, -33], [0, -45]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>
        <ellipse rx={4.6} ry={6} fill="#1f7f8f" stroke={dark} strokeWidth={0.9} />
        <ellipse rx={2.6} ry={3.6} fill="#2b4fa0" />
        <circle r={1.3} fill="#e8c44a" />
      </g>)
      : [[-16, -31], [16, -31]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={2.6} fill={cloth(p, "teal")}
        stroke={dark} strokeWidth={0.8} />)}
    <path d="M0 -29 L4.6 -23.5 0 -18 -4.6 -23.5Z" fill={p.cloth.red} stroke={dark} strokeWidth={1} />
  </g>;
}

/** Hermes's petasos: a flat-brimmed travelling hat with a pair of small white wings at the sides. */
export function FrontPetasos({p, accent}: {p: Palette; accent: string}) {
  const wing = p.cloth.white, ink = shade(wing);
  return <g data-detail="petasos">
    {[-1, 1].map(side => <g key={side} transform={`scale(${side} 1)`}>
      {[[-62, 32], [-44, 36], [-26, 38], [-8, 36]].map(([angle, len], i) => <g key={i} transform={`translate(24 -30) rotate(${angle})`}>
        <path d={`M0 0 Q${len * 0.5} -7 ${len} -1 Q${len * 0.5} 6 0 0Z`} fill={wing} stroke={ink} strokeWidth={1.3} strokeLinejoin="round" />
        <path d={`M3 0 H${len - 6}`} stroke={ink} strokeWidth={0.8} opacity={0.5} />
      </g>)}
    </g>)}
    <path d="M-24 -20 Q-25 -38 -12 -41 Q0 -43 12 -41 Q25 -38 24 -20Z" fill={accent} {...outline(accent, 2)} />
    <ellipse cy={-19} rx={38} ry={6} fill={mix(accent, p.shadow, 0.16)} {...outline(accent, 2)} />
    <path d="M-23 -24 Q0 -29 23 -24" stroke={cloth(p, "gold")} strokeWidth={2.4} fill="none" />
    <path d="M-12 -38 Q-5 -42 4 -40" stroke={light(accent)} strokeWidth={1.8} fill="none" />
  </g>;
}

/** Hades's dark crown: an iron band with tall spikes and violet stones. */
export function FrontIronCrown({p}: {p: Palette}) {
  const iron = "#3a3646", dark = "#1c1a24", gem = "#8a58d8";
  const spikes = [-22, -13, -4.5, 4.5, 13, 22];
  return <g data-detail="iron-crown">
    <path d={`M-26 -17 L-26 -29 ${spikes.map((x, i) => `L${x - 4.2} -30 L${x} ${-48 + Math.abs(x) * 0.34 - (i === 2 || i === 3 ? 6 : 0)} L${x + 4.2} -30`).join(" ")} L26 -29 L26 -17 Q0 -23 -26 -17Z`}
      fill={iron} {...outline(iron, 2)} />
    <path d="M-24 -21 Q0 -27 24 -21" fill="none" stroke={light(iron)} strokeWidth={1.6} opacity={0.7} />
    {[-15, 0, 15].map(x => <path key={x} d={`M${x} -30 l3.2 4.2 -3.2 4.2 -3.2 -4.2Z`} fill={gem} stroke={dark} strokeWidth={0.9} />)}
  </g>;
}

/** Artemis's silver crescent, standing on a slim gold diadem. */
export function FrontCrescent({p}: {p: Palette}) {
  const gold = cloth(p, "gold"), dark = mix(gold, p.shadow, 0.4), moon = mix(p.bone, "#ffffff", 0.5);
  return <g data-detail="crescent">
    <path d="M-27 -16 Q0 -26 27 -16" fill="none" stroke={dark} strokeWidth={5.6} />
    <path d="M-27 -17.6 Q0 -27.6 27 -17.6" fill="none" stroke={gold} strokeWidth={3} />
    <defs><mask id="fg-crescent-cut" maskUnits="userSpaceOnUse" x={-30} y={-80} width={60} height={60}>
      <rect x={-30} y={-80} width={60} height={60} fill="#fff" />
      <circle cx={0} cy={-52} r={14.5} fill="#000" />
    </mask></defs>
    <circle cx={0} cy={-44} r={17} fill={moon} mask="url(#fg-crescent-cut)" />
    <path d="M-12.5 -32.5 A17 17 0 0 0 12.5 -32.5" fill="none" stroke={shade(moon)} strokeWidth={1.4} />
    <circle cy={-22} r={2} fill={p.cloth.red} stroke={dark} strokeWidth={0.8} />
  </g>;
}

/** A broad hide cloak of rays behind the head: Apollo's sun. */
export function Sunburst({gold, p, t}: {gold: string; p: Palette; t: number}) {
  const dark = mix(gold, p.shadow, 0.3), pale = light(gold);
  const rays = 18;
  return <g data-detail="sunburst">
    {Array.from({length: rays}, (_, i) => {
      const a = i / rays * Math.PI * 2 + t * 0.05, step = Math.PI / rays * 0.62;
      const long = i % 2 ? 0.62 : 1, r0 = 46, r1 = 46 + 28 * long;
      return <path key={i} d={`M${Math.cos(a - step) * r0} ${Math.sin(a - step) * r0} L${Math.cos(a) * r1} ${Math.sin(a) * r1}
        L${Math.cos(a + step) * r0} ${Math.sin(a + step) * r0}Z`} fill={gold} stroke={dark} strokeWidth={1.2} strokeLinejoin="round" />;
    })}
    <circle r={47} fill={pale} fillOpacity={0.9} {...outline(gold, 2.4)} />
    <circle r={41} fill="none" stroke={gold} strokeWidth={2} strokeDasharray="1 5" strokeLinecap="round" />
  </g>;
}

/** Hera's peacock fan, spread behind her shoulders. `centre` is the base of the fan in the figure's frame. */
export function PeacockFan({centre, p, t}: {centre: Point; p: Palette; t: number}) {
  const blue = "#1f6f94", green = "#2f9a74", deep = "#173f6e", gold = cloth(p, "gold");
  const n = 13;
  return <g data-detail="peacock-fan" transform={`translate(${centre.x} ${centre.y})`}>
    {Array.from({length: n}, (_, i) => {
      const f = i / (n - 1) - 0.5, ang = f * 150 + Math.sin(t * 1.3 + i) * 0.8;
      const len = 126 - Math.abs(f) * 24, tint = i % 2 ? green : blue;
      return <g key={i} transform={`rotate(${ang})`}>
        <path d={`M-3 -26 Q-15 ${-len * 0.55} 0 ${-len} Q15 ${-len * 0.55} 3 -26Z`} fill={tint} {...outline(tint, 1.6)} />
        <path d={`M0 -30 V${-len + 14}`} stroke={light(tint)} strokeWidth={1.5} opacity={0.7} />
        <ellipse cy={-len + 22} rx={9} ry={13} fill={gold} stroke={shade(gold)} strokeWidth={1.2} />
        <ellipse cy={-len + 23} rx={6} ry={9.5} fill={tint === blue ? green : blue} />
        <ellipse cy={-len + 24} rx={3.4} ry={5.4} fill={deep} />
      </g>;
    })}
  </g>;
}

/** Athena's aegis: a bronze scaled cape over the chest, fringed with snakes, the Gorgon's face at its heart. */
export function Aegis({shoulder, chest, p, t}: {shoulder: Point; chest: number; p: Palette; t: number}) {
  const bronze = mix(cloth(p, "steel"), cloth(p, "gold"), 0.35), dark = mix(bronze, p.shadow, 0.42), bright = light(bronze);
  const snake = "#3f8f5a", c = chest;
  const wag = Math.sin(t * 2.4) * 0.8;
  const scallops = [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78];
  return <g data-detail="aegis" transform={`translate(${shoulder.x} ${shoulder.y})`}>
    <path d={`M${-c * 1.04} 8 Q${-c * 0.6} -6 0 -5 Q${c * 0.6} -6 ${c * 1.04} 8 L${c * 0.9} 30 Q${c * 0.55} 50 0 58 Q${-c * 0.55} 50 ${-c * 0.9} 30Z`}
      fill={bronze} {...outline(bronze, 2.2)} />
    {Array.from({length: 4}, (_, row) => scallops.map((u, k) =>
      <path key={`${row}-${k}`} d={`M${u * c * 0.9 - 4.6 + (row % 2) * 2.3} ${12 + row * 8.5} q4.6 6 9.2 0`}
        fill="none" stroke={dark} strokeWidth={1.3} opacity={0.6} />))}
    {Array.from({length: 11}, (_, i) => {
      const u = i / 10, x = -c * 0.88 + u * c * 1.76;
      const y = 28 + (1 - Math.pow(Math.abs(u - 0.5) * 2, 1.9)) * 26 + 2;
      return <path key={i} d={`M${x} ${y} q${3 + wag} 5 0 9 q${-3 - wag} 3 1 7`} fill="none" stroke={snake}
        strokeWidth={3.2} strokeLinecap="round" />;
    })}
    <g transform="translate(0 25)">
      {Array.from({length: 10}, (_, i) => {
        const a = i / 10 * Math.PI * 2;
        return <path key={i} d={`M${Math.cos(a) * 9} ${Math.sin(a) * 9} q${Math.cos(a + 0.7) * 8} ${Math.sin(a + 0.7) * 8} ${Math.cos(a) * 15} ${Math.sin(a) * 15}`}
          stroke={snake} strokeWidth={3} fill="none" strokeLinecap="round" />;
      })}
      <circle r={10} fill="#d7e3b8" {...outline("#d7e3b8", 1.6)} />
      <path d="M-6 -3 L-2 -2 M6 -3 L2 -2" stroke="#2b3135" strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={-4} cy={-1} r={1.6} fill="#2b3135" /><circle cx={4} cy={-1} r={1.6} fill="#2b3135" />
      <path d="M-4.4 4.6 Q0 8 4.4 4.6" fill="#7a2230" stroke="#2b3135" strokeWidth={0.9} />
      <path d="M-2 5 l1 2.4 1 -2.4 M1 5 l1 2.4 1 -2.4" stroke="#fff" strokeWidth={0.9} fill="none" />
    </g>
    <path d={`M${-c * 1.04} 8 Q${-c * 0.6} -6 0 -5 Q${c * 0.6} -6 ${c * 1.04} 8`} fill="none" stroke={bright} strokeWidth={2} opacity={0.8} />
  </g>;
}

/** A himation: the cloth thrown from one shoulder across the chest and pinned with a gold brooch. */
export function Himation({shoulder, hip, chest, waist, fill, trim, gold, p}: {
  shoulder: Point; hip: Point; chest: number; waist: number; fill: string; trim: string; gold: string; p: Palette;
}) {
  const left = {x: hip.x - waist - 2, y: hip.y + 6};
  const top = {x: shoulder.x + chest - 14, y: shoulder.y - 2};
  return <g data-detail="himation">
    <path d={`M${top.x - 3} ${top.y} L${shoulder.x + chest + 4} ${shoulder.y + 10}
      Q${hip.x + 20} ${hip.y - 24} ${left.x - 2} ${left.y + 2} L${left.x + 12} ${hip.y - 19}
      Q${hip.x - 2} ${hip.y - 42} ${top.x - 3} ${top.y}Z`} fill={fill} stroke={trim} strokeWidth={2.6} strokeLinejoin="round" />
    {[0.25, 0.5, 0.75].map(v => <path key={v} d={`M${top.x + 2 + v * 5} ${top.y + 8 + v * 4} Q${hip.x + 10 - v * 8} ${hip.y - 36 + v * 12} ${left.x + 8 + v * 3} ${hip.y - 8 + v * 9}`}
      stroke={shade(fill)} strokeWidth={1.3} fill="none" opacity={0.6} />)}
    <circle cx={shoulder.x + chest - 8} cy={shoulder.y + 6} r={4.2} fill={gold} {...outline(gold, 1)} />
    <circle cx={shoulder.x + chest - 8} cy={shoulder.y + 6} r={1.5} fill={p.cloth.red} />
  </g>;
}

/** Heracles's lion hood, worn on the head with the jaws over the brow, mane framing the face. `behind` is the mane. */
export function LionHood({p, behind}: {p: Palette; behind?: boolean}) {
  const fur = "#d99a3a", dark = "#8a5420", mane = "#b8741f", pale = "#f0c97a";
  if (behind) return <g data-detail="lion-mane">
    <path d="M-23 -26 C-44 -34 -48 -6 -41 14 C-38 30 -30 38 -24 34 L-26 12Z" fill={mane} {...outline(mane, 2)} />
    <path d="M23 -26 C44 -34 48 -6 41 14 C38 30 30 38 24 34 L26 12Z" fill={mane} {...outline(mane, 2)} />
    <path d="M-36 -8 Q-39 10 -31 26 M36 -8 Q39 10 31 26" stroke={light(mane)} strokeWidth={1.8} fill="none" />
  </g>;
  return <g data-detail="lion-hood">
    <path d="M-30 -14 C-40 -34 -30 -54 -14 -58 C-4 -72 4 -72 14 -58 C30 -54 40 -34 30 -14 C28 -26 16 -22 0 -26 C-16 -22 -28 -26 -30 -14Z"
      fill={fur} {...outline(fur, 2.2)} />
    {[-1, 1].map(s => <g key={s}>
      <circle cx={s * 25} cy={-56} r={9} fill={fur} {...outline(fur, 2)} />
      <circle cx={s * 25} cy={-56} r={4.4} fill={dark} />
      <path d={`M${s * 4} -44 Q${s * 12} -50 ${s * 19} -45`} stroke={dark} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <ellipse cx={s * 12} cy={-41} rx={3.4} ry={1.9} fill="#ffe27a" stroke="#2b3135" strokeWidth={0.9} />
      <path d={`M${s * 6} -26 l${s * 2.6} 10 l${-s * 4.4} -3.4Z`} fill="#fff4d6" stroke={dark} strokeWidth={1} strokeLinejoin="round" />
      <path d={`M${s * 30} -28 Q${s * 36} -18 ${s * 30} -8`} stroke={dark} strokeWidth={1.8} fill="none" />
    </g>)}
    <path d="M-9 -34 Q0 -29 9 -34 L5 -24 Q0 -20 -5 -24Z" fill={pale} {...outline(pale, 1.4)} />
    <path d="M-4 -33 H4 L0 -28Z" fill={dark} />
    <path d="M-20 -50 Q0 -62 20 -50" stroke={light(fur)} strokeWidth={2} fill="none" />
  </g>;
}

/** The lion's hide over the shoulders, its forepaws knotted on the chest. */
export function LionHide({shoulder, chest, p}: {shoulder: Point; chest: number; p: Palette}) {
  const fur = "#d99a3a", dark = "#8a5420";
  return <g data-detail="lion-skin" transform={`translate(${shoulder.x} ${shoulder.y})`}>
    {[-1, 1].map(s => <path key={s} d={`M${s * 6} -4 Q${s * chest * 0.8} -10 ${s * (chest + 12)} 8 L${s * (chest + 14)} 26
      L${s * (chest + 8)} 22 L${s * (chest + 6)} 32 L${s * (chest - 2)} 22 L${s * (chest - 6)} 30 Q${s * chest * 0.5} 6 ${s * 6} 5Z`}
      fill={fur} {...outline(fur, 2)} />)}
    {[-1, 1].map(s => <path key={s} d={`M${s * (chest + 6)} 12 l${-s * 3} 8 M${s * (chest + 1)} 14 l${-s * 3} 8`} stroke={dark} strokeWidth={1.5} />)}
    {[-1, 1].map(s => <g key={s} transform={`translate(${s * 7} 14) rotate(${s * 24})`}>
      <ellipse rx={6.4} ry={9} fill={fur} {...outline(fur, 1.8)} />
      {[-3, 0, 3].map(x => <path key={x} d={`M${x} 6 l${x * 0.3} 4.4`} stroke="#fff4d6" strokeWidth={1.7} strokeLinecap="round" />)}
    </g>)}
    <circle cy={12} r={4} fill={dark} />
  </g>;
}

/** A pair of small white wings at the ankles. */
export function WingedAnkle({p, side}: {p: Palette; side: 1 | -1}) {
  const wing = p.cloth.white, ink = shade(wing);
  return <g data-detail="winged-sandal" transform={`scale(${side * 1.5} 1.5)`}>
    <path d="M7 -2 Q18 -6 24 -22 Q20 -15 16 -15 Q21 -10 14 -5 Q13 -8 10 -8 Q14 -3 7 3Z" fill={wing}
      stroke={ink} strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M10 -3 Q17 -8 21 -17" stroke={ink} strokeWidth={0.9} fill="none" opacity={0.7} />
  </g>;
}

/** A quiver seen over the shoulder, with its arrow fletchings, and the strap that crosses the chest. */
export function QuiverTop({p, shoulder, chest}: {p: Palette; shoulder: Point; chest: number}) {
  const leather = mix(cloth(p, "brown"), cloth(p, "bronze"), 0.3);
  return <g data-detail="quiver-top" transform={`translate(${shoulder.x + chest * 0.78} ${shoulder.y - 2}) rotate(16)`}>
    {[-5, 0, 5].map((x, i) => <g key={x}>
      <path d={`M${x} 6 V${-26 - i % 2 * 5}`} stroke={cloth(p, "bronze")} strokeWidth={2} />
      <path d={`M${x - 3.4} ${-26 - i % 2 * 5} l3.4 -6 3.4 6 M${x - 3.4} ${-20 - i % 2 * 5} l3.4 -6 3.4 6`}
        fill={[cloth(p, "red"), p.cloth.white, cloth(p, "red")][i]} stroke={shade(p.cloth.red)} strokeWidth={0.6} />
    </g>)}
    <path d="M-9 4 H9 L7 22 H-7Z" fill={leather} {...outline(leather, 1.6)} />
    <path d="M-9 8 H9" stroke={cloth(p, "gold")} strokeWidth={2.4} />
  </g>;
}

export function QuiverStrap({p, shoulder, hip, chest, waist}: {p: Palette; shoulder: Point; hip: Point; chest: number; waist: number}) {
  const leather = mix(cloth(p, "brown"), cloth(p, "bronze"), 0.3), gold = cloth(p, "gold");
  return <g data-detail="quiver-strap">
    <path d={`M${shoulder.x + chest * 0.72} ${shoulder.y + 1} L${shoulder.x + chest * 0.95} ${shoulder.y + 10}
      L${hip.x - waist * 0.6} ${hip.y - 2} L${hip.x - waist * 0.98} ${hip.y - 10}Z`} fill={leather} {...outline(leather, 1.4)} />
    <rect x={shoulder.x - 4} y={(shoulder.y + hip.y) / 2 - 8} width={8} height={9} rx={1.4} fill={gold} {...outline(gold, 1)}
      transform={`rotate(24 ${shoulder.x} ${(shoulder.y + hip.y) / 2})`} />
  </g>;
}
