import React from "react";
import {mix} from "./palette";
import type {PropShape} from "./props";

const PERIODS = ["ancient", "medieval", "modern"];

const horseShape = (form: "saddle-horse" | "horse-form" | "deer", white = false): PropShape => ({
  carriesRiders: form === "saddle-horse",
  height: 144, eras: PERIODS, parts: {top: {x: 0, y: -144}, stride: {x: 0, y: -55}},
  description: form === "saddle-horse" ? "Saddled horse. Seat a rider with on and pose sit; move the horse to carry the rider. Open stride to cycle the legs during travel and close it at the stop."
    : form === "deer" ? "An antlered deer" : white ? "A gleaming white horse (Uchchaihshravas, the divine horse of the churning); frame it alone with an object shot" : "An unsaddled horse",
  Draw: ({p, open, t}) => {
    const coat = white ? "#f1eee6" : mix(p.clay, p.shadow, form === "deer" ? 0.25 : 0.43);
    const dark = white ? mix(coat, "#8f93ad", 0.45) : mix(coat, p.night, 0.52);
    const stride = Math.sin(t * 13) * open("stride");
    return <g>
      {form !== "deer" && <path d="M-101 -114 Q-153 -113 -149 -31 Q-144 -38 -128 -57 Q-119 -106 -95 -94 Z" fill={dark} />}
      {[-2, 2, -1, 1].map((phase, i) => {
        const x = i % 2 ? 61 : -74;
        const foot = x + stride * phase * 23;
        const y = -Math.max(0, stride * phase * 16);
        return <g key={phase} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={`M${x} -87 L${x + stride * phase * 17} -41 L${foot} ${y}`}
            stroke={i < 2 ? dark : coat} strokeWidth={i % 2 ? 14 : 18} />
          <path d={`M${foot - 4} ${y} h11`} stroke={p.night} strokeWidth={8} />
        </g>;
      })}
      <path d="M-111 -106 Q-99 -148 -54 -143 Q2 -133 42 -145 L69 -183 89 -183 93 -205 105 -186
        124 -174 145 -165 140 -147 115 -143 92 -153 85 -115 61 -87 Q-23 -54 -89 -74 Z" fill={coat} />
      {form === "deer" && <path d="M89 -183 76 -217 77 -239 M76 -218 62 -230 M88 -188 99 -224 112 -235 M96 -216 90 -234" fill="none" stroke={dark} strokeWidth={5} />}
      {form !== "deer" && <path d="M58 -150 Q64 -193 102 -188 L99 -177 Q81 -173 75 -137 L61 -113 Z" fill={dark} />}
      {form === "saddle-horse" && <path d="M109 -176 Q118 -154 139 -153 M122 -172 L126 -146 M126 -148 Q92 -120 63 -133"
        stroke={p.night} strokeWidth={4} fill="none" />}
      <circle cx={117} cy={-169} r={3} fill={p.bone} />
      {form === "saddle-horse" && <>
      <path d="M-46 -143 Q-17 -136 18 -143 L36 -99 Q2 -88 -43 -101 Z" fill={p.cloth.blue} />
      <path d="M-40 -144 Q-8 -155 27 -145 L25 -137 H-43 Z" fill={dark} />
      <path d="M-15 -142 L-12 -104 H3 V-111" stroke={p.honey} strokeWidth={3} fill="none" />
      </>}
    </g>;
  },
});

const lockedDoor: PropShape = {
  height: 223, eras: PERIODS, parts: {door: {x: 49, y: -105}, lock: {x: 49, y: -105}},
  description: "Arched door with an iron keyhole. Use reach toward lock with a held iron-key; open door to swing the leaf. The action controls the door.",
  Draw: ({p, open}) => {
    const swing = open("door");
    const timber = mix(p.clay, p.shadow, 0.5);
    const arch = "M-72 0 V-146 Q0 -240 72 -146 V0 Z";
    return <g>
      <path d={`M-148 0 V-218 H148 V0 Z ${arch}`} fill={p.stone} fillRule="evenodd" />
      <path d={arch} stroke={p.stone} strokeWidth={19} fill={p.night} />
      <g transform={`translate(${-67 * swing} 0) scale(${1 - 0.87 * swing} 1)`}>
        <path d={arch} fill={timber} stroke={p.shadow} strokeWidth={4} />
        {[-48, -24, 0, 24, 48].map(x => <path key={x}
          d={`M${x} ${-186 + Math.abs(x) * 0.5} V-4`} stroke={p.shadow} strokeWidth={3} />)}
        <path d="M-65 -48 H65 M-65 -139 H65" stroke={p.night} strokeWidth={7} />
        <rect x={37} y={-119} width={25} height={30} rx={5} fill={p.honey} />
        <path d="M49 -112 a4 4 0 1 0 0 8 l-2 7 h5 l-2 -7 a4 4 0 0 0 -1 -8 Z" fill={p.night} />
      </g>
    </g>;
  },
};

const ironKey: PropShape = {
  height: 15, eras: PERIODS, parts: {tip: {x: 19, y: -8}},
  description: "Hand-sized wrought iron key with a round bow and two teeth, for a locked door.",
  Draw: ({p}) => <g fill="none" stroke={mix(p.stone, p.night, 0.34)} strokeWidth={4} strokeLinecap="round">
    <ellipse cx={-12} cy={-8} rx={7} ry={6} /><path d="M-5 -8 H19 v6 M12 -8 v5" />
  </g>,
};

const rope: PropShape = {
  height: 31, eras: PERIODS, parts: {taut: {x: 0, y: -16}},
  description: "Coiled hemp rope. Open taut to extend it to the right, close taut to coil it. Place at a ledge or beside a character.",
  Draw: ({p, open}) => {
    const length = open("taut");
    const hemp = mix(p.honey, p.clay, 0.3);
    return <g fill="none" strokeLinecap="round">
      <path d="M-32 -11 C-54 -30 39 -44 43 -19 C46 5 -45 3 -36 -17 C-30 -32 35 -35 32 -16
        C28 -4 -29 -3 -23 -17 C-16 -25 20 -25 17 -14" stroke={hemp} strokeWidth={5} opacity={1 - length * 0.85} />
      <path d={`M17 -14 Q${25 + length * 85} ${8 + length * 8} ${27 + length * 181} ${-6 - length * 10}`}
        stroke={hemp} strokeWidth={5} />
    </g>;
  },
};

const breakableVase: PropShape = {
  height: 90, eras: PERIODS, parts: {break: {x: 0, y: -43}},
  description: "Painted ceramic vase. Open break in a short action to crack it and scatter fragments. Leave the break part open in later shots.",
  Draw: ({p, open}) => {
    const broken = open("break");
    const glaze = mix(p.jade, p.deep, 0.27);
    const ends = [-65, -34, 0, 28, 63];
    return <g>
      <g opacity={1 - broken}>
        <path d="M-18 0 Q-63 -33 -30 -62 L-16 -73 L-21 -90 H21 L16 -73 30 -62 Q63 -33 18 0 Z"
          fill={glaze} stroke={p.deep} strokeWidth={3} />
        <path d="M-39 -46 Q0 -35 39 -46 M-38 -24 Q0 -12 38 -24" fill="none" stroke={p.bone} strokeWidth={5} />
        {broken > 0 && <path d="M-7 -88 L9 -61 -6 -39 10 -20 5 -3" fill="none" stroke={p.night} strokeWidth={3} />}
      </g>
      {broken > 0 && ends.map((x, i) => <path key={x}
        transform={`translate(${x * broken} ${-(1 - broken) * (30 + i * 6)}) rotate(${x * broken * 1.7})`}
        d="M-14 1 L-9 -24 9 -13 16 1 Z" fill={glaze} stroke={p.deep} strokeWidth={2} opacity={Math.min(1, broken * 2)} />)}
    </g>;
  },
};

export const ADVENTURE_PROPS: Record<string, PropShape> = {
  "saddle-horse": horseShape("saddle-horse"), "horse-form": horseShape("horse-form"), "white-horse": horseShape("horse-form", true), deer: horseShape("deer"), "locked-door": lockedDoor, "iron-key": ironKey, "hemp-rope": rope, "breakable-vase": breakableVase,
};
