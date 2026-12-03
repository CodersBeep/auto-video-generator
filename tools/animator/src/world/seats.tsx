import React from "react";
import {mix} from "./palette";
import type {PropShape} from "./props";

type Seat = "throne" | "bench" | "stool" | "cushion" | "bed" | "rock" | "log" | "kline";
type Style = "indian" | "greek" | "norse" | "plain";

const dimensions: Record<Seat, [number, number]> = {
  throne: [96, 57], bench: [106, 55], stool: [68, 53], cushion: [76, 8],
  bed: [300, 48], rock: [82, 48], log: [104, 48], kline: [180, 56],
};

function furniture(kind: Seat, style: Style): PropShape {
  const [width, height] = dimensions[kind];
  const edge = width / 2;
  const description = {
    throne: {indian: "simhasana", greek: "carved Greek throne", norse: "Norse high seat", plain: "royal throne"},
    bed: {indian: "woven charpai", greek: "Greek bed", norse: "Norse plank bed", plain: "bed"},
    stool: {indian: "low carved stool", greek: "curved klismos chair", norse: "wooden stool", plain: "stool"},
  };
  return {
    width, height, parts: {seat: {x: kind === "bed" ? 120 : 0, y: -height}},
    description: kind === "throne" || kind === "bed" || kind === "stool" ? description[kind][style]
      : kind === "kline" ? "Greek dining kline" : kind,
    Draw: ({p}) => {
      const wood = mix(p.clay, p.shadow, 0.42);
      const trim = style === "indian" ? p.honey : style === "greek" ? p.bone : p.clay;
      if (kind === "rock") return <path d="M-43 0 L-41 -29 -24 -48 23 -48 41 -31 46 0Z" fill={p.stone}/>;
      if (kind === "log") return <g>
        <rect x={-edge} y={-height} width={width} height={height} rx={15} fill={wood}/>
        <ellipse cx={edge - 14} cy={-24} rx={14} ry={23} fill={p.clay}/>
        <ellipse cx={edge - 14} cy={-24} rx={7} ry={14} fill={wood}/>
      </g>;
      if (kind === "cushion") return <g>
        <rect x={-edge} y={-height} width={width} height={height + 3} rx={5} fill={p.cloth.red}/>
        <path d={`M${-edge + 6} -2 H${edge - 6}`} stroke={trim} strokeWidth={2}/>
      </g>;
      return <g>
        {(kind === "throne" || (kind === "stool" && style === "greek")) &&
          <path d={kind === "throne"
            ? `M${-edge} ${-height} V-132 Q0 ${style === "indian" ? -189 : -153} ${edge} -132 V${-height}Z`
            : `M${-edge} -4 Q${-edge + 19} -56 ${-edge + 5} -106 Q0 -116 ${edge} -100 L${edge} -90 Q0 -104 ${-edge + 15} -94 Q${-edge + 26} -56 ${-edge + 10} -4Z`}
            fill={kind === "throne" ? trim : wood}/>}
        {kind === "throne" && <rect x={-edge + 10} y={-130} width={width - 20} height={72} rx={12}
          fill={style === "norse" ? wood : p.cloth.red}/>}
        {[-edge + 9, edge - 9].map(x => <path key={x}
          d={`M${x} ${-height + 7} Q${x * 0.86} -18 ${x * 1.05} -3`}
          fill="none" stroke={wood} strokeWidth={style === "indian" ? 13 : 9} strokeLinecap="round"/>)}
        <rect x={-edge} y={-height} width={width} height={12} rx={4} fill={kind === "throne" ? p.cloth.red : trim}/>
        {kind === "bed" && <g>
          <rect x={-edge + 7} y={-height + 2} width={width - 14} height={13} rx={4}
            fill={style === "indian" ? mix(p.honey, p.bone, 0.5) : p.cloth.blue}/>
          {style === "indian" && <path d={`M${-edge + 12} -42 H${edge - 12} M${-edge + 12} -37 H${edge - 12}`}
            stroke={wood} strokeDasharray="4 3" fill="none"/>}
          <rect x={-edge + 18} y={-height - 9} width={59} height={10} rx={5} fill={p.bone}/>
        </g>}
        {kind === "kline" && <path d={`M${-edge} -55 V-82 Q${-edge + 26} -88 ${-edge + 36} -58Z`} fill={trim}/>}
      </g>;
    },
  };
}

const styles: Style[] = ["indian", "greek", "norse", "plain"];
const seats: Seat[] = ["throne", "bench", "stool", "cushion", "bed"];
export const SEAT_PROPS: Record<string, PropShape> = {
  ...Object.fromEntries(styles.flatMap(style => seats.map(seat => [`${style}-${seat}`, furniture(seat, style)]))),
  "rest-rock": furniture("rock", "plain"),
  "rest-log": furniture("log", "plain"),
  "greek-kline": furniture("kline", "greek"),
  "feast-table": {
    height: 91, width: 1050, parts: {},
    description: "long feast table with platters and cups",
    Draw: ({p}) => <g>
      {[-510, 510].map(x => <rect key={x} x={x} y={-83} width={13} height={83} fill={p.clay}/>)}
      <rect x={-525} y={-91} width={1050} height={16} rx={4} fill={mix(p.clay, p.shadow, 0.28)}/>
      {[-400, -260, -120, 20, 160, 300, 440].map(x => <g key={x}>
        <ellipse cx={x} cy={-92} rx={23} ry={5} fill={p.honey}/>
        <ellipse cx={x} cy={-96} rx={13} ry={6} fill={p.cloth.orange}/>
        <path d={`M${x + 40} -108 h12 l-2 17 h-8Z`} fill={p.bone}/>
      </g>)}
    </g>,
  },
};
