/**
 * The darker host rooms (docs/plan-video-quality-wave3.md, A4): studios lit by warm practical lamps so a cut from
 * dark, warm archive footage to the host does not jump to a bright pastel room. Drawn in HostDesk's 1200 x 675 view,
 * behind the presenter; the desk and mic stay HostDesk's own.
 */
import React from "react";
import type {HOST_ROOMS} from "../spec/schema";

export type HostRoom = typeof HOST_ROOMS[number];
export type DarkRoom = Exclude<HostRoom, "bookshelf">;

/** Per room: the desk's wood, its lit edge, and the rim light on the presenter. */
export const ROOM_TONES: Record<DarkRoom, {wood: [string, string, string]; edge: string; rim: string}> = {
  "studio-night": {wood: ["#5a3b2b", "#47301f", "#2a1b12"], edge: "#b98559", rim: "#ffbd7a"},
  "studio-walnut": {wood: ["#6b4430", "#563522", "#331f14"], edge: "#d09a62", rim: "#ffc27e"},
  "studio-ink": {wood: ["#3d2b22", "#2f2119", "#1a120d"], edge: "#a77a55", rim: "#ffb36b"},
};

/** A warm practical lamp: its pool of light on the wall, the stem and a glowing shade. */
function PracticalLamp({id, x, y, scale = 1, shade = "#e9a95b"}: {id: string; x: number; y: number; scale?: number; shade?: string}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cy={-150} rx={250} ry={220} fill={`url(#${id}-pool)`} />
    <path d="M0 150 V-110" stroke="#2a1d16" strokeWidth={8} />
    <path d="M2 146 V-110" stroke="#a8784c" strokeWidth={2} opacity={0.7} />
    <path d="M-52 -108 L-34 -176 H34 L52 -108 Q0 -98 -52 -108Z" fill={shade} />
    <path d="M-52 -108 Q0 -98 52 -108" stroke="#fff1c4" strokeWidth={3} fill="none" />
    <ellipse cy={-104} rx={40} ry={7} fill="#fff3cf" opacity={0.85} />
  </g>;
}

/** A wall sconce: a small brass cup throwing light up and down the wall. */
function Sconce({id, x, y}: {id: string; x: number; y: number}) {
  return <g transform={`translate(${x} ${y})`}>
    <ellipse cy={-40} rx={70} ry={150} fill={`url(#${id}-pool)`} opacity={0.75} />
    <path d="M-14 0 H14 L8 18 H-8Z" fill="#b98a4f" />
    <ellipse cy={0} rx={14} ry={4} fill="#ffe7b3" />
  </g>;
}

/** An old map print in a thin gold frame: sea, two coastlines and a few rivers, faded sepia. */
function MapPrint({x, y, w, h}: {x: number; y: number; w: number; h: number}) {
  return <g transform={`translate(${x} ${y})`}>
    <rect x={-8} y={-8} width={w + 16} height={h + 16} fill="#2b1d12" />
    <rect x={-6} y={-6} width={w + 12} height={h + 12} fill="none" stroke="#b58a4f" strokeWidth={3} />
    <rect width={w} height={h} fill="#c9ad80" />
    <path d={`M0 ${h * 0.62} Q${w * 0.18} ${h * 0.5} ${w * 0.3} ${h * 0.58} T${w * 0.55} ${h * 0.44} Q${w * 0.7} ${h * 0.34} ${w * 0.78} ${h * 0.6} Q${w * 0.86} ${h * 0.8} ${w} ${h * 0.72} V${h} H0Z`}
      fill="#a78a5f" opacity={0.75} />
    <path d={`M${w * 0.22} 0 Q${w * 0.3} ${h * 0.2} ${w * 0.26} ${h * 0.36} M${w * 0.6} ${h * 0.1} Q${w * 0.52} ${h * 0.3} ${w * 0.62} ${h * 0.42}`}
      stroke="#7d6646" strokeWidth={1.6} fill="none" opacity={0.7} />
    {[0.25, 0.5, 0.75].map(f => <path key={f} d={`M${w * f} 0 V${h} M0 ${h * f} H${w}`} stroke="#8a7350"
      strokeWidth={0.7} opacity={0.35} />)}
    <circle cx={w * 0.45} cy={h * 0.4} r={3} fill="#8c2f22" />
    <rect width={w} height={h} fill="#3a2410" opacity={0.22} />
  </g>;
}

/** A sepia archive photograph in a black frame: a crowd under a sky, soft and grainy. */
function ArchivePrint({x, y, w, h}: {x: number; y: number; w: number; h: number}) {
  return <g transform={`translate(${x} ${y})`}>
    <rect x={-10} y={-10} width={w + 20} height={h + 20} fill="#120c08" />
    <rect x={-3} y={-3} width={w + 6} height={h + 6} fill="#e8d7b8" />
    <rect width={w} height={h} fill="#8f7454" />
    <rect width={w} height={h * 0.45} fill="#b49a73" />
    {Array.from({length: 14}, (_, i) => <ellipse key={i} cx={(i + 0.5) * w / 14} cy={h * (0.62 + (i % 3) * 0.04)}
      rx={w / 30} ry={h / 9} fill="#4a3727" opacity={0.75} />)}
    <rect width={w} height={h} fill="#2a1a0c" opacity={0.18} />
  </g>;
}

/** A dim world map, lit from behind: continents as soft blue-grey shapes on near-black glass. */
function BacklitWorld({x, y, w, h}: {x: number; y: number; w: number; h: number}) {
  const land = [
    "M0.06 0.30 Q0.12 0.18 0.24 0.22 Q0.30 0.30 0.26 0.42 Q0.20 0.48 0.22 0.58 Q0.18 0.66 0.14 0.52 Q0.08 0.44 0.06 0.30Z",
    "M0.22 0.60 Q0.28 0.62 0.30 0.74 Q0.27 0.90 0.24 0.86 Q0.21 0.74 0.22 0.60Z",
    "M0.44 0.24 Q0.52 0.18 0.56 0.26 Q0.52 0.34 0.47 0.33Z",
    "M0.45 0.38 Q0.55 0.36 0.57 0.50 Q0.54 0.70 0.50 0.72 Q0.46 0.58 0.45 0.38Z",
    "M0.56 0.22 Q0.72 0.14 0.88 0.24 Q0.90 0.36 0.80 0.40 Q0.72 0.50 0.66 0.44 Q0.60 0.36 0.56 0.22Z",
    "M0.80 0.62 Q0.88 0.60 0.90 0.70 Q0.84 0.74 0.80 0.62Z",
  ];
  return <g transform={`translate(${x} ${y}) scale(${w} ${h})`}>
    <rect width={1} height={1} fill="#101820" />
    {land.map(d => <path key={d} d={d} fill="#5f7d93" opacity={0.55} />)}
    {[0.2, 0.4, 0.6, 0.8].map(f => <path key={f} d={`M${f} 0 V1 M0 ${f} H1`} stroke="#7fa0b8" strokeWidth={0.0015}
      opacity={0.3} />)}
    <circle cx={0.66} cy={0.38} r={0.006} fill="#ffb15e" />
  </g>;
}

/** The room behind the presenter, filling the view at any of HostDesk's zooms. */
export function DarkRoomBack({id, room}: {id: string; room: DarkRoom}) {
  const walls = {
    "studio-night": ["#2b3a52", "#18233a", "#0b111c"],
    "studio-walnut": ["#5b3a26", "#3a2416", "#1c110a"],
    "studio-ink": ["#1f2630", "#12161c", "#07090c"],
  }[room];
  return <g>
    <defs>
      <radialGradient id={`${id}-dwall`} cx=".5" cy=".42" r=".8">
        <stop stopColor={walls[0]} /><stop offset=".55" stopColor={walls[1]} /><stop offset="1" stopColor={walls[2]} />
      </radialGradient>
      <radialGradient id={`${id}-pool`}>
        <stop stopColor="#ffc06e" stopOpacity=".55" /><stop offset=".45" stopColor="#ff9f4a" stopOpacity=".18" />
        <stop offset="1" stopColor="#ff9f4a" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect x={-400} y={-300} width={2000} height={1300} fill={`url(#${id}-dwall)`} />
    {room === "studio-night" && <g style={{filter: "blur(1.6px)"}}>
      {[-60, 150, 360, 840, 1050, 1260].map(x => <rect key={x} x={x} y={-200} width={4} height={1000} fill="#0a0f18" opacity={0.6} />)}
      <MapPrint x={830} y={110} w={250} h={170} />
      <Sconce id={id} x={1150} y={160} />
      <Sconce id={id} x={60} y={160} />
      <PracticalLamp id={id} x={250} y={430} scale={0.9} />
    </g>}
    {room === "studio-walnut" && <g style={{filter: "blur(1.6px)"}}>
      {Array.from({length: 16}, (_, i) => -300 + i * 110).map(x => <g key={x}>
        <rect x={x} y={-200} width={108} height={1000} fill="#4a2e1d" opacity={(x / 110) % 2 ? 0.25 : 0.1} />
        <rect x={x + 106} y={-200} width={3} height={1000} fill="#1a0f08" opacity={0.7} />
      </g>)}
      <rect x={-300} y={470} width={1800} height={10} fill="#1a0f08" opacity={0.6} />
      <ArchivePrint x={840} y={100} w={230} h={160} />
      <PracticalLamp id={id} x={250} y={430} scale={0.9} shade="#c98d3e" />
      <Sconce id={id} x={1150} y={170} />
    </g>}
    {room === "studio-ink" && <g style={{filter: "blur(1.2px)"}}>
      <BacklitWorld x={700} y={70} w={460} h={300} />
      <rect x={690} y={60} width={480} height={320} fill="none" stroke="#2c3642" strokeWidth={6} />
      <PracticalLamp id={id} x={240} y={430} scale={0.9} />
    </g>}
  </g>;
}

/** The finish over a dark room: a soft vignette and a warm grade, as the archive clips get. */
export function DarkRoomFinish() {
  return <>
    <div style={{position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "soft-light", opacity: 0.35,
      background: "linear-gradient(150deg, #ffcf94, transparent 70%)"}} />
    <div style={{position: "absolute", inset: 0, pointerEvents: "none",
      background: "radial-gradient(ellipse at 50% 46%, transparent 42%, #0b070466 78%, #070403b3 100%)"}} />
  </>;
}
