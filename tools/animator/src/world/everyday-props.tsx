import React from "react";
import {Flame} from "./library";
import {type Palette, mix} from "./palette";
import type {PropShape} from "./props";

const ALL_ERAS = ["ancient", "medieval", "modern", "future"];
const wood = (p: Palette) => mix(p.cloth.brown, p.shadow, 0.23);
const metal = (p: Palette) => mix(p.stone, p.cloth.steel, 0.6);
const dark = (p: Palette, colour: string) => mix(colour, p.shadow, 0.42);

function prop(width: number, height: number, description: string, Draw: PropShape["Draw"],
              options: Partial<PropShape> = {}): PropShape {
  return {width, height, description, Draw, parts: {}, eras: ALL_ERAS, ...options};
}

function caseProp(toolbox: boolean): PropShape {
  return prop(108, 75, toolbox ? "latching toolbox with a carry handle and an openable lid"
    : "rectangular travel suitcase with a carry handle and an openable lid", ({p, open}) => {
    const body = toolbox ? p.cloth.red : wood(p);
    const trim = toolbox ? metal(p) : p.honey;
    const lift = open("lid");
    return <g>
      <rect x={-51} y={-54} width={102} height={53} rx={7} fill={body} />
      <rect x={-45} y={-52} width={90} height={14} rx={4} fill={p.shadow} opacity={lift} />
      <g transform={`translate(0 ${-13 * lift}) rotate(${-26 * lift} -48 -52)`}>
        <rect x={-51} y={-56} width={102} height={20} rx={6} fill={dark(p, body)} />
        <path d="M-14 -55 v-7 q0 -6 6 -6 h16 q6 0 6 6 v7"
          fill="none" stroke={trim} strokeWidth={4} />
      </g>
      <rect x={-34} y={-41} width={10} height={14} rx={2} fill={trim} />
      <rect x={24} y={-41} width={10} height={14} rx={2} fill={trim} />
      <path d="M-43 -15 H43" stroke={dark(p, body)} strokeWidth={3} />
    </g>;
  }, {eras: toolbox ? ["medieval", "modern", "future"] : ["modern", "future"],
      parts: {handle: {x: 0, y: -66}, lid: {x: 0, y: -53}}});
}

export const EVERYDAY_PROPS: Record<string, PropShape> = {
  bucket: prop(81, 80, "tapered bucket with a swing handle, wooden staves or sheet metal by era", ({p, era}) => {
    const body = era === "ancient" || era === "medieval" ? wood(p) : metal(p);
    return <g>
      <path d="M-36 -46 C-35 -84 35 -84 36 -46" fill="none" stroke={dark(p, body)} strokeWidth={5} />
      <path d="M-38 -49 H38 L28 -5 Q0 5 -28 -5Z" fill={body} />
      <path d="M-29 -26 Q0 -16 29 -26" fill="none" stroke={dark(p, body)} strokeWidth={5} />
      <ellipse cy={-49} rx={38} ry={9} fill={dark(p, body)} />
      <ellipse cy={-50} rx={32} ry={5} fill={p.shadow} />
    </g>;
  }, {parts: {handle: {x: 0, y: -75}, mouth: {x: 35, y: -49}}}),

  lantern: prop(67, 130, "portable caged lantern with a carry handle and a flickering flame", ({p, t}) => {
    const frame = dark(p, metal(p));
    return <g>
      <circle cy={-108} r={15} fill="none" stroke={frame} strokeWidth={6} />
      <path d="M-33 -78 L-20 -99 H20 L33 -78 L28 -14 H-28Z" fill={p.honey} opacity={0.35} />
      <Flame x={0} y={-20} size={0.53} t={t} p={p} />
      <path d="M-33 -78 L-20 -99 H20 L33 -78 H-33 L-28 -14 H28 L33 -78 M0 -78 V-14"
        fill="none" stroke={frame} strokeWidth={6} strokeLinejoin="round" />
      <rect x={-33} y={-15} width={66} height={13} rx={4} fill={frame} />
    </g>;
  }, {parts: {handle: {x: 0, y: -123}}}),

  teapot: prop(114, 69, "round teapot with a handle, lid and pouring spout", ({p}) => <g>
    <path d="M-24 -47 Q-66 -59 -50 -22 Q-44 -11 -25 -13"
      fill="none" stroke={dark(p, p.clay)} strokeWidth={6} />
    <path d="M24 -25 Q44 -29 55 -55 L45 -55 Q33 -40 21 -42Z" fill={dark(p, p.clay)} />
    <ellipse cy={-27} rx={33} ry={26} fill={p.clay} />
    <path d="M-29 -22 Q0 -12 29 -22" fill="none" stroke={p.bone} strokeWidth={3} />
    <ellipse cy={-53} rx={25} ry={6} fill={dark(p, p.clay)} />
    <circle cy={-60} r={5} fill={p.honey} />
  </g>, {parts: {handle: {x: -48, y: -35}, mouth: {x: 53, y: -55}}, pourAngle: 60}),

  "cooking-pot": prop(111, 74, "covered cooking pot with two side handles and a removable lid", ({p, open}) => {
    const body = metal(p);
    const lift = open("lid");
    return <g>
      <path d="M-40 -40 q-24 -10 -11 13 l11 2 M40 -40 q24 -10 11 13 l-11 2"
        fill="none" stroke={dark(p, body)} strokeWidth={5} />
      <path d="M-43 -50 H43 L37 -8 Q0 5 -37 -8Z" fill={body} />
      <ellipse cy={-49} rx={43} ry={9} fill={p.shadow} />
      <g transform={`translate(0 ${-27 * lift}) rotate(${-16 * lift} 0 -51)`}>
        <path d="M-45 -51 Q-18 -69 0 -66 Q18 -69 45 -51 Q0 -36 -45 -51Z" fill={dark(p, body)} />
        <rect x={-9} y={-72} width={18} height={7} rx={3} fill={wood(p)} />
      </g>
    </g>;
  }, {parts: {lid: {x: 0, y: -68}, mouth: {x: 38, y: -49}}}),

  "hand-mirror": prop(61, 108, "oval handheld mirror with a framed reflective face", ({p}) => <g>
    <rect x={-7} y={-47} width={14} height={45} rx={6} fill={wood(p)} />
    <ellipse cy={-75} rx={30} ry={33} fill={p.honey} />
    <ellipse cy={-75} rx={24} ry={27} fill={mix(p.mist, p.cloth.white, 0.52)} />
    <path d="M-15 -66 L7 -92 M-9 -63 L12 -84" stroke={p.cloth.white} strokeWidth={3} strokeLinecap="round" />
  </g>, {parts: {face: {x: 0, y: -75}, handle: {x: 0, y: -23}}}),

  suitcase: caseProp(false),
  toolbox: caseProp(true),

  umbrella: prop(194, 141, "open umbrella or parasol with a curved handle", ({p}) => <g>
    <path d="M0 -126 V-18 Q0 2 17 -2 Q25 -4 25 -16"
      fill="none" stroke={wood(p)} strokeWidth={6} strokeLinecap="round" />
    <path d="M-96 -79 Q-72 -135 0 -139 Q72 -135 96 -79 Q73 -91 48 -79
      Q24 -91 0 -79 Q-24 -91 -48 -79 Q-73 -91 -96 -79Z" fill={p.cloth.teal} />
    <path d="M-48 -81 Q-41 -128 0 -138 Q42 -128 48 -81 Q24 -91 0 -79 Q-24 -91 -48 -81Z"
      fill={dark(p, p.cloth.teal)} />
  </g>, {parts: {handle: {x: 0, y: -21}, canopy: {x: 0, y: -131}}}),

  camera: prop(102, 74, "handheld still camera with a lens, viewfinder and shutter button", ({p}) => <g>
    <rect x={-50} y={-60} width={100} height={59} rx={8} fill={dark(p, metal(p))} />
    <path d="M-15 -60 L-7 -72 H14 L22 -60" fill={metal(p)} />
    <rect x={-36} y={-52} width={18} height={11} rx={2} fill={p.mist} />
    <circle cx={7} cy={-30} r={23} fill={p.ink} />
    <circle cx={7} cy={-30} r={15} fill={p.night} stroke={metal(p)} strokeWidth={3} />
    <path d="M0 -33 Q4 -41 13 -36" fill="none" stroke={p.mist} strokeWidth={3} strokeLinecap="round" />
    <rect x={31} y={-65} width={10} height={5} rx={2} fill={p.honey} />
  </g>, {eras: ["modern", "future"], parts: {lens: {x: 7, y: -30}, shutter: {x: 36, y: -65}}}),

  "watering-can": prop(126, 85, "watering can with a loop handle and a perforated spout", ({p}) => {
    const body = mix(p.stone, p.jade, 0.57);
    return <g>
      <path d="M-27 -58 Q-69 -82 -54 -34 Q-48 -25 -27 -30"
        fill="none" stroke={dark(p, body)} strokeWidth={6} />
      <path d="M16 -24 L59 -63 L51 -71 11 -46Z" fill={dark(p, body)} />
      <ellipse cx={58} cy={-68} rx={7} ry={11} transform="rotate(-43 58 -68)" fill={metal(p)} />
      <path d="M-34 -59 Q-5 -67 27 -59 L28 -6 Q-3 4 -34 -7Z" fill={body} />
      <ellipse cx={-4} cy={-59} rx={27} ry={6} fill={dark(p, body)} />
    </g>;
  }, {eras: ["medieval", "modern", "future"],
      parts: {handle: {x: -51, y: -51}, mouth: {x: 62, y: -70}}, pourAngle: 55}),

  "fishing-rod": prop(143, 164, "slender fishing rod with a hanging line, float and hook", ({p, t}) => {
    const sway = Math.sin(t * 2.2) * 4;
    return <g>
      <path d="M-64 -5 Q-19 -126 63 -159" fill="none" stroke={wood(p)} strokeWidth={5} strokeLinecap="round" />
      <path d="M-64 -5 L-49 -41" fill="none" stroke={p.ink} strokeWidth={8} strokeLinecap="round" />
      <path d={`M63 -159 Q${64 + sway} -116 ${59 + sway} -64 q0 7 6 7`}
        fill="none" stroke={p.bone} strokeWidth={1.5} />
      <ellipse cx={60 + sway} cy={-85} rx={3} ry={7} fill={p.cloth.red} />
    </g>;
  }, {parts: {handle: {x: -55, y: -26}, tip: {x: 63, y: -159}}}),

  "hay-bale": prop(166, 87, "rectangular straw bale bound with two lengths of twine", ({p}) => <g>
    <path d="M-82 -71 L-57 -85 H62 L82 -68 V-6 L-59 -2 -82 -13Z" fill={p.honey} />
    <path d="M-82 -71 L-59 -61 H82 V-6 L-59 -2 -82 -13Z" fill={mix(p.honey, wood(p), 0.36)} />
    <path d="M-74 -61 l22 6 m-18 11 l29 4 m-27 13 l29 4 m-18 -28 l34 -5 m-24 22 l45 -3
      m18 -18 l36 -1 m-34 37 l52 -4 m-52 -13 l37 -2" stroke={p.honey} strokeWidth={3} fill="none" />
    <path d="M-39 -83 L-46 -64 V-4 M42 -83 L37 -64 V-4" stroke={wood(p)} strokeWidth={4} fill="none" />
  </g>, {parts: {top: {x: 0, y: -77}}}),

  "market-stall": prop(312, 243, "market vendor's counter with posts and a striped canopy", ({p}) => <g>
    <path d="M-127 -222 V-3 M127 -222 V-3" stroke={wood(p)} strokeWidth={11} />
    <path d="M-137 -223 H137 L156 -173 H-156Z" fill={p.cloth.red} />
    <path d="M-91 -223 H-44 L-51 -173 H-105Z M-20 -223 H22 L24 -173 H-25Z
      M46 -223 H91 L105 -173 H52Z" fill={p.bone} />
    <path d="M-156 -173 H156 V-159 Q130 -148 104 -159 Q78 -148 52 -159
      Q26 -148 0 -159 Q-26 -148 -52 -159 Q-78 -148 -104 -159 Q-130 -148 -156 -159Z"
      fill={dark(p, p.cloth.red)} />
    <rect x={-144} y={-100} width={288} height={14} rx={3} fill={p.honey} />
    <path d="M-135 -86 H135 V-3 H-135Z" fill={wood(p)} />
    <path d="M-112 -72 H112 V-16 H-112Z" fill="none" stroke={p.honey} strokeWidth={3} opacity={0.6} />
  </g>, {parts: {top: {x: 0, y: -100}, canopy: {x: 0, y: -223}}}),
};
