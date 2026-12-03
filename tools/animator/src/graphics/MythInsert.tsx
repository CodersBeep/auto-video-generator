import React, {useId} from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import {ease} from "../engine/ease";
import {Scene as SceneSpec, type EpisodeSpec, type InsertSpec} from "../spec/schema";
import {Person} from "../rigs/Person";
import {evaluate, faceOf} from "../engine/timeline";
import {cloth, palette, type Palette} from "../world/palette";
import {propShape} from "../world/props";

type Cast = EpisodeSpec["cast"];
type Point = [number, number];

const ink = "#432c21";
const gold = "#f5cf84";
const font = "Georgia, 'Times New Roman', serif";
const name = (cast: Cast, id: string) => cast[id]?.name ?? id.replace(/(^|-)([a-z])/g, (_, space, char) => (space && " ") + char.toUpperCase());

function Portrait({cast, id, p, radius}: {cast: Cast; id?: string; p: Palette; radius: number}) {
  const look = id ? cast[id] : undefined;
  const clip = useId();
  const actor = look && id ? evaluate(SceneSpec.parse({
    id: "portrait", narration: "", duration: 1, setting: {id: "plain"},
    actors: [{id, at: "center", facing: "right"}],
  }), 620, 0, {cast, effects: false, velocity: false}).actors[0] : undefined;
  const face = actor && faceOf(actor);
  const zoom = actor ? radius / (Math.max(actor.body.headRx, actor.body.headRy) * 1.85) : 1;
  return <g>
    <defs><clipPath id={clip}><circle r={radius} /></clipPath></defs>
    <circle r={radius} fill={look ? cloth(p, look.colour) : "#573629"} />
    {actor && look && face
      ? <g clipPath={`url(#${clip})`}><g transform={`scale(${zoom}) translate(${-face.x - 4} ${-face.y + 6})`}>
        <Person look={look} state={{...actor, turn: 0.4}} p={p} t={0} />
      </g></g>
      : <path d="M0 -9 L7 0 L0 9 L-7 0 Z" fill={gold} />}
    <circle r={radius} fill="none" stroke={gold} strokeWidth={3} />
  </g>;
}

function WorldTree() {
  return <g fill="none" strokeLinecap="round">
    <path d="M630 490 Q699 362 628 219 Q624 153 650 90
      M642 261 Q539 232 466 115 Q414 105 355 122
      M641 240 Q734 182 797 128 Q845 96 908 125
      M649 342 Q511 299 379 291 M664 328 Q777 285 962 281
      M630 490 Q531 526 393 553 M630 490 Q702 534 931 545 M634 480 Q635 532 651 562"
      stroke="#b38d64" strokeWidth={15} opacity={0.67} />
    <path d="M638 281 Q599 209 537 175 M710 203 Q779 202 847 188
      M536 501 Q478 481 418 485 M734 512 Q782 485 850 491 M604 165 Q562 133 521 133"
      stroke="#b38d64" strokeWidth={6} opacity={0.67} />
    <text x={640} y={76} textAnchor="middle" fill={ink} fontFamily={font} fontSize={30}>Yggdrasil</text>
  </g>;
}

const mapPoint = (x: number, y: number): Point => [130 + x * 1020, 56 + y * 540];

function Journey({insert, cast, p, progress}: {insert: Extract<InsertSpec, {type: "journey"}>; cast: Cast; p: Palette;
  progress: number}) {
  const [a, b] = insert.places.map(place => mapPoint(place.x, place.y));
  const control: Point = [(a[0] + b[0]) / 2 + 32, (a[1] + b[1]) / 2 - 80];
  const circuit = insert.places[1].label === "World circuit";
  const at = (t: number, axis: 0 | 1) => circuit
    ? axis === 0 ? 640 - 244 * Math.cos(2 * Math.PI * t) : 315 - 110 * Math.sin(2 * Math.PI * t)
    : (1 - t) ** 2 * a[axis] + 2 * (1 - t) * t * control[axis] + t ** 2 * b[axis];
  const curve = circuit ? "M396 315a244 110 0 1 1 488 0a244 110 0 1 1 -488 0"
    : `M${a.join(" ")} Q${control.join(" ")} ${b.join(" ")}`;
  const clip = useId();
  return <g>
    <defs><clipPath id={clip}><rect x={60} y={35} width={1160} height={570} rx={12} /></clipPath></defs>
    <g clipPath={`url(#${clip})`}>
      {insert.land && <>
        <rect x={60} y={35} width={1160} height={570} fill="#9aaea0" />
        {insert.land.map((ring, i) => <polygon key={i} points={ring.map(([x, y]) => mapPoint(x, y).join(",")).join(" ")}
          fill="#e3c596" />)}
      </>}
      {insert.world === "indian-cosmic" && <g>
        <path d="M80 370 Q640 237 1200 370 Q640 485 80 370Z" fill="#a9ad88" />
        <path d="M90 488 Q610 612 1190 488 Q645 575 90 488Z" fill="#b48e6a" />
        <path d="M185 364 L369 224 L458 157 L534 220 L695 367Z" fill="#9e816d" />
        <path d="M369 224 L458 157 L534 220 L487 211 L466 227 L443 207 L416 226 Z" fill="#fff0d5" />
        <path d="M331 122 Q585 59 954 121 M659 348 Q923 295 1110 362 M261 468 Q616 543 1002 467"
          fill="none" stroke="#896443" strokeWidth={2} strokeDasharray="3 10" />
      </g>}
      {circuit && <g fill="none" stroke="#8a694f" opacity={0.45}>
        <circle cx={640} cy={315} r={202} fill="#b6bda1" strokeWidth={3} />
        <ellipse cx={640} cy={315} rx={94} ry={202} />
        <ellipse cx={640} cy={315} rx={202} ry={78} />
        <path d="M439 315H841 M640 113V517" />
      </g>}
      {insert.world === "norse" && <>
        <ellipse cx={640} cy={308} rx={510} ry={245} fill="none" stroke="#99734e" strokeDasharray="3 10" />
        <ellipse cx={640} cy={308} rx={390} ry={193} fill="none" stroke="#99734e" strokeDasharray="3 10" />
        <WorldTree />
        {insert.realms?.filter(realm => !insert.places.some(place => place.label === realm.label)).map(realm => {
          const [x, y] = mapPoint(realm.x, realm.y);
          return <g key={realm.label} opacity={0.72}>
            <circle cx={x} cy={y} r={5} fill={ink} />
            <text x={x} y={y + 28} fill={ink} fontSize={20} textAnchor="middle" fontFamily={font}>{realm.label}</text>
          </g>;
        })}
      </>}
    </g>
    <g transform="translate(1128 543)" fill={ink} opacity={0.7}>
      <circle r={24} fill="none" stroke={ink} />
      <path d="M0 -27 L6 -5 L26 0 L6 5 L0 27 L-6 5 L-26 0 L-6 -5 Z" />
    </g>
    <path d={curve} fill="none" stroke="#755a42" strokeOpacity={0.4} strokeWidth={3} />
    {Array.from({length: 32}, (_, i) => (i + 1) / 33).filter(t => t < progress).map(t => (
      <circle key={t} cx={at(t, 0)} cy={at(t, 1)} r={3.7} fill="#853b31" />
    ))}
    {insert.places.map(({label}, i) => {
      const [x, y] = circuit ? (i ? [884, 315] : [396, 315]) : i ? b : a;
      const preferred = (a[0] <= b[0]) === (i === 0) ? -1 : 1;
      const side = x < 295 ? 1 : x > 985 ? -1 : preferred;
      const available = side < 0 ? x - 70 : 1210 - x;
      return <g key={i}>
        <circle cx={x} cy={y} r={10} fill="#853b31" stroke="#fff0c8" strokeWidth={3} />
        <text x={x + side * 29} y={y + 10} textAnchor={side < 0 ? "end" : "start"} fill={ink}
          stroke="#f3d9ae" strokeWidth={6} paintOrder="stroke" strokeLinejoin="round"
          fontFamily={font} fontSize={Math.min(32, available / (0.62 * label.length))} fontWeight={700}>{label}</text>
      </g>;
    })}
    <g transform={`translate(${at(progress, 0)} ${at(progress, 1)})`}>
      <Portrait cast={cast} id={insert.traveler} p={p} radius={19} />
    </g>
  </g>;
}

function Relationship({insert, cast, p}: {insert: Extract<InsertSpec, {type: "relationship"}>; cast: Cast; p: Palette}) {
  const n = insert.people.length;
  const cols = insert.group || n === 2 ? n : Math.ceil(n / 2);
  const step = Math.min(325, 1000 / Math.max(1, cols - 1));
  const points = new Map(insert.people.map((person, i) => {
    const row = Math.floor(i / cols);
    const width = Math.min(cols, n - row * cols);
    return [person, [640 + (i % cols - (width - 1) / 2) * step, n === cols ? 293 : 150 + row * 286] as Point];
  }));
  const parentEdge = (label: string) => /^(mother|father) of$/.test(label);
  const familyTree = n === 4 && insert.edges.filter(edge => parentEdge(edge.label)).length === 4;
  return <g fontFamily={font} textAnchor="middle" fill={ink}>
    {insert.group && <>
      <path d={`M${points.get(insert.people[0])![0]} 298 H${points.get(insert.people[n - 1])![0]}`}
        fill="none" stroke="#94714f" strokeWidth={3} />
      <text x={640} y={155} fontSize={42}>{insert.group}</text>
    </>}
    {familyTree && <>
      <path d="M477.5 245V318H802.5V245 M477.5 318V389 M802.5 318V389" fill="none" stroke="#94714f" strokeWidth={3} />
      {insert.people.slice(0, 2).map(person => <text key={person} x={points.get(person)![0]} y={280}
        fontSize={24} stroke="#efd6af" strokeWidth={8} paintOrder="stroke">
        {insert.edges.find(edge => edge.from === person && /^(mother|father) of$/.test(edge.label))?.label}
      </text>)}
    </>}
    {insert.edges.filter(edge => !familyTree || !parentEdge(edge.label)).map((edge, i) => {
      const [x1, y1] = points.get(edge.from)!;
      const [x2, y2] = points.get(edge.to)!;
      return <g key={i}>
        <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke="#94714f" strokeWidth={3} />
        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 8} fontSize={24} stroke="#efd6af" strokeWidth={10}
          paintOrder="stroke">{edge.label}</text>
      </g>;
    })}
    {insert.people.map(person => {
      const [x, y] = points.get(person)!;
      const label = name(cast, person);
      return <g key={person} transform={`translate(${x} ${y})`}>
        <Portrait cast={cast} id={person} p={p} radius={48} />
        <text y={86} fontSize={Math.min(34, 345 / label.length)} fontWeight={700}>{label}</text>
      </g>;
    })}
  </g>;
}

function ObjectView({insert, p, t}: {insert: Extract<InsertSpec, {type: "object"}>; p: Palette; t: number}) {
  const glow = useId();
  const shape = insert.kind === "boon" ? undefined : propShape(insert.kind);
  const size = shape ? Math.min(4.5, 270 / shape.height, 490 / (shape.width ?? shape.height)) : 1;
  return <g>
    <defs>
      <radialGradient id={glow}><stop stopColor="#ffde8c" stopOpacity={0.83} />
        <stop offset="1" stopColor="#ffde8c" stopOpacity={0} /></radialGradient>
    </defs>
    <circle cx={640} cy={307} r={263 + 8 * Math.sin(t * 2)} fill={`url(#${glow})`} />
    <g transform={`translate(640 ${shape ? 307 + shape.height * size / 2 : 305}) scale(${size})`}>
      {shape ? <shape.Draw p={p} t={t} era="ancient" open={() => 0} /> :
        <path d="M0 -110 Q19 -24 108 0 Q19 24 0 110 Q-19 24 -108 0 Q-19 -24 0 -110Z"
          fill="#fee4a9" stroke="#b7773d" strokeWidth={4} />}
    </g>
    <text x={640} y={536} textAnchor="middle" fontFamily={font} fill={ink} fontSize={45}>{insert.label}</text>
  </g>;
}

export function MythInsert({insert, episode, introRow}: {insert: InsertSpec; episode: EpisodeSpec; introRow?: number}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return <MythInsertFrame insert={insert} episode={episode} introRow={introRow} frame={frame} fps={fps} />;
}

export function MythInsertFrame({insert, episode, introRow, frame, fps}: {
  insert: InsertSpec; episode: EpisodeSpec; introRow?: number; frame: number; fps: number;
}) {
  const t = frame / fps;
  const fade = Math.min(0.4, insert.duration / 4);
  const opacity = ease("inOut", Math.min(t, Math.max(0, insert.duration - t - 1 / fps)) / fade);
  const p = palette(episode.palette);
  if (insert.type === "intro") {
    const width = Math.max(258, Math.min(620, Math.max(insert.role.length * 12, insert.name.length * 20) + 65));
    return <AbsoluteFill style={{opacity}}>
      <svg viewBox="0 0 1280 720" width="100%" height="100%">
        <g transform={introRow === undefined ? "translate(68 476)" : `translate(${introRow < 3 ? 1212 - width : 68} ${440 - (introRow % 3) * 117})`} fontFamily={font}>
          <rect width={width} height={111} rx={6} fill="#211a22" fillOpacity={0.94} />
          <path d="M18 17 V94 M18 47 L25 55 L18 63 L11 55 Z" stroke={gold} strokeWidth={2} fill={gold} />
          <text x={41} y={48} fontSize={Math.min(37, (width - 65) / (0.63 * insert.name.length))} fill={gold}>{insert.name}</text>
          <text x={41} y={82} fontSize={Math.min(23, (width - 65) / (0.61 * insert.role.length))} fill="#f7e6d0">{insert.role}</text>
        </g>
      </svg>
    </AbsoluteFill>;
  }

  return <AbsoluteFill style={{opacity, background: "radial-gradient(ellipse at 48% 42%, #fff1ca, #e6c59a 62%, #aa7e59)"}}>
    <svg viewBox="0 0 1280 720" width="100%" height="100%">
      <rect x={30} y={25} width={1220} height={635} rx={15} fill="none" stroke="#765131" strokeWidth={2} opacity={0.52} />
      {insert.type === "journey" && <Journey insert={insert} cast={episode.cast} p={p}
        progress={ease("inOut", (t - fade) / (insert.duration - 2 * fade))} />}
      {insert.type === "relationship" && <Relationship insert={insert} cast={episode.cast} p={p} />}
      {insert.type === "object" && <ObjectView insert={insert} p={p} t={t} />}
    </svg>
  </AbsoluteFill>;
}
