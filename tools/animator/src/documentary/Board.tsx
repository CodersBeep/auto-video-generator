import React, {useId, useLayoutEffect, useRef} from "react";
import {ease, lerp} from "../engine/ease";
import type {BoardSpec} from "../spec/schema";
import {EVIDENCE_IN} from "../spec/board-spec";
import type {Theme} from "../theme/themes";
import {INK, Paper, Polaroid, seedFor} from "./evidence-paper";
import {evidenceArea, evidenceFrame, evidenceSlots, EvidenceStage} from "./evidence-layout";

const {width: W, height: H} = evidenceFrame;
const RED = "#a3151b";
type Area = ReturnType<typeof evidenceArea>;
type Slot = ReturnType<typeof evidenceSlots>[number];
const wide = {x: 0, y: 0, zoom: 1};

function boardSlots(items: BoardSpec["items"], safe: Area) {
  const angles = items.map(({id}) => {
    const seed = seedFor(id);
    return (2 + seed % 5) * ((seed >>> 8) % 2 ? 1 : -1);
  });
  const cluster = items.length <= 3;
  const slots = evidenceSlots(angles, {left: safe.left + 27, right: safe.right - 27,
    top: safe.top + 27, bottom: safe.bottom - 43}, items.length === 1 ? 850 : 722,
    cluster ? (items.length === 3 ? 550 : 644) : 405, 24);
  return slots.map((slot, i) => {
    const seed = seedFor(items[i].id);
    const stagger = items.length === 3 ? (i === 1 ? 81 : -78) : items.length === 2 ? (i ? 35 : -35) : 0;
    return {...slot, x: slot.x + (seed % 15 - 7), y: slot.y + stagger + ((seed >>> 16) % 17 - 8)};
  });
}

function focus(slots: Slot[], i: number, safe: Area, desiredZoom: number) {
  const bounds = slots.slice(0, i + 1).map(({x, y, width, height, angle}) => {
    const radians = Math.abs(angle) * Math.PI / 180;
    const dx = (width * Math.cos(radians) + height * Math.sin(radians)) / 2;
    const dy = (height * Math.cos(radians) + width * Math.sin(radians)) / 2;
    return {left: x - dx, right: x + dx, top: y - dy, bottom: y + dy + 15};
  });
  const left = Math.min(...bounds.map(box => box.left)) - W / 2;
  const right = Math.max(...bounds.map(box => box.right)) - W / 2;
  const top = Math.min(...bounds.map(box => box.top)) - H / 2;
  const bottom = Math.max(...bounds.map(box => box.bottom)) - H / 2;
  const zoom = Math.min(desiredZoom, (safe.right - safe.left) / (right - left),
    (safe.bottom - safe.top) / (bottom - top));
  const item = slots[i];
  const x = Math.max(safe.left - W / 2 - left * zoom,
    Math.min(safe.right - W / 2 - right * zoom, (W / 2 - item.x) * zoom));
  const y = Math.max(safe.top - H / 2 - top * zoom,
    Math.min(safe.bottom - H / 2 - bottom * zoom, (H / 2 - item.y) * zoom));
  return {x, y, zoom};
}

function move(from: typeof wide, to: typeof wide, p: number) {
  return {x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p), zoom: lerp(from.zoom, to.zoom, p)};
}

function boardCamera(slots: Slot[], items: BoardSpec["items"], safe: Area, t: number, duration: number) {
  let shot = wide;
  items.forEach(({start}, i) => {
    // Make room for the incoming paper before it becomes visible, then push in as it lands.
    const lead = .32;
    if (t < start - lead) return;
    const approach = focus(slots, i, safe, 1.12);
    const target = focus(slots, i, safe, 1.32);
    shot = t < start ? move(shot, approach, ease("inOut", (t - start + lead) / lead))
      : move(approach, target, ease("inOut", (t - start) / .36));
  });
  const pullBack = Math.max(items[items.length - 1].start + EVIDENCE_IN, duration - 1.65);
  const end = Math.max(pullBack + .35, duration - .45);
  return move(shot, wide, ease("inOut", (t - pullBack) / (end - pullBack)));
}

function Cork() {
  const pattern = useId();
  return <svg width={W} height={H} aria-hidden style={{position: "absolute", inset: 0, overflow: "visible"}}>
    <defs>
      <pattern id={pattern} width="170" height="150" patternUnits="userSpaceOnUse">
        {tornSpecks.map(({x, y, r, colour}, i) =>
          <ellipse key={i} cx={x} cy={y} rx={r} ry={r * .47} fill={colour} transform={`rotate(${i * 27} ${x} ${y})`} />)}
      </pattern>
    </defs>
    <rect x={-W} y={-H} width={3 * W} height={3 * H} fill={`url(#${pattern})`} opacity=".35" />
  </svg>;
}

const tornSpecks = Array.from({length: 180}, (_, i) => ({
  x: 170 * ((i * 0.61803398875) % 1), y: 150 * ((i * 0.41421356237) % 1),
  r: .5 + (i % 9) * .34, colour: i % 3 ? "#602d19" : "#ffdda0",
}));

function Film() {
  return <>{[0, W - 72].map(x => <div key={x} aria-hidden style={{position: "absolute", left: x, top: 0, bottom: 0,
    width: 72, background: "#362318", borderInline: "6px solid #6c462f", display: "grid", justifyItems: "center",
    alignItems: "center", gridTemplateRows: "repeat(16, 1fr)"}}>
    {Array.from({length: 16}, (_, i) => <div key={i} style={{width: 30, height: 36, borderRadius: 5,
      background: "#e6ad67", boxShadow: "inset 2px 3px 5px #8f502c"}} />)}
  </div>)}</>;
}

function RedCircle({progress, word = false}: {progress: number; word?: boolean}) {
  return <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden
    style={{position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none"}}>
    <path d={word
      ? "M 66,-3 C 94,-3 108,20 106,55 C 104,92 80,107 48,106 C 16,105 -7,88 -7,51 C -7,10 22,-10 76,-2"
      : "M 59,-1 C 86,-2 104,17 103,48 C 105,81 86,102 53,103 C 22,104 -4,84 -3,52 C -4,18 22,-5 61,-1 C 65,-1 69,0 72,1"}
      fill="none" stroke={RED} strokeWidth={word ? 4 : 5} vectorEffect="non-scaling-stroke" strokeLinecap="round"
      pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progress} opacity={progress > 0 ? .93 : 0} />
  </svg>;
}

function markedCopy(text: string, highlight?: string, circled?: string, progress = 0) {
  const h = highlight ? text.indexOf(highlight) : -1;
  const c = circled ? text.indexOf(circled) : -1;
  const endH = h < 0 ? -1 : h + highlight!.length;
  const endC = c < 0 ? -1 : c + circled!.length;
  const copy = (start: number, end: number) => {
    const from = Math.max(start, h);
    const to = Math.min(end, endH);
    if (from >= to) return text.slice(start, end);
    return <>{text.slice(start, from)}<span style={{background: "#ad2021", color: "#fff7e5"}}>
      {text.slice(from, to)}
    </span>{text.slice(to, end)}</>;
  };
  if (c < 0) return copy(0, text.length);
  return <>{copy(0, c)}<span style={{display: "inline-block", position: "relative", maxWidth: "100%"}}>
    {copy(c, endC)}<RedCircle word progress={progress} />
  </span>{copy(endC, text.length)}</>;
}

function Pin() {
  return <div aria-hidden style={{position: "absolute", left: "50%", top: 3, width: 20, height: 20,
    transform: "translateX(-50%)", borderRadius: "50%", background: "radial-gradient(circle at 37% 29%, #ff9b75, #c22624 47%, #7b1519)",
    boxShadow: "3px 5px 4px #37140ab0"}} />;
}

function Tape() {
  return <>{[-14, 14].map((angle, i) => <div key={angle} aria-hidden style={{position: "absolute", top: 10,
    ...(i ? {right: -7} : {left: -7}), width: 89, height: 28,
    transform: `rotate(${angle}deg)`, clipPath: "polygon(0 0,100% 4%,95% 22%,100% 49%,95% 68%,99% 100%,0 95%,5% 72%,0 47%,5% 22%)",
    background: "repeating-linear-gradient(92deg,#e8c793cb 0px,#edce96df 2px,#e0bd84cc 4px)"}} />)}</>;
}

function BoardPaper({item, circled, progress, width}: {
  item: Exclude<BoardSpec["items"][number], {kind: "photo"}>; circled?: string; progress: number; width: number;
}) {
  const clipping = item.kind === "clipping";
  const fontSize = Math.min(clipping ? 58 : 48, (width - 60) / (clipping ? 7.5 : 8.5));
  const copyArea = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = copyArea.current;
    const text = copy.current;
    if (!area || !text) return;
    let size = fontSize;
    text.style.fontSize = `${size}px`;
    while (text.offsetHeight > area.clientHeight && size > 34) {
      size -= 1;
      text.style.fontSize = `${size}px`;
    }
  }, [fontSize, item.text, item.source, circled]);
  return <>
    <Paper seed={item.id} colour={clipping ? "#fff5df" : "#fff0bf"} />
    <div style={{position: "absolute", inset: "31px 30px 23px", display: "flex", flexDirection: "column", color: INK}}>
      {clipping && <div style={{font: "bold 22px/1 Arial, sans-serif", letterSpacing: 5,
        borderBottom: "3px double #785842", paddingBottom: 9}}>BULLETIN</div>}
      <div ref={copyArea} style={{flex: 1, minHeight: 0, display: "flex", alignItems: "center"}}>
        <div ref={copy} style={{width: "100%", fontSize, fontWeight: "bold", lineHeight: clipping ? 1.05 : 1.16,
          fontFamily: clipping ? "Georgia, serif" : "'Courier New', monospace",
          overflowWrap: "anywhere"}}>{markedCopy(item.text, clipping ? item.highlight : undefined, circled, progress)}</div>
      </div>
      {item.source && <div style={{font: "600 19px/1.1 Arial, sans-serif", overflowWrap: "anywhere"}}>
        {new URL(item.source).hostname}
      </div>}
    </div>
  </>;
}

export function BoardGraphic({board, theme, t, duration, width, height}: {
  board: BoardSpec; theme: Theme; t: number; duration: number; width: number; height: number;
}) {
  const safe = evidenceArea(theme);
  const slots = boardSlots(board.items, safe);
  const {x, y, zoom} = boardCamera(slots, board.items, safe, t, duration);
  const pins = new Map(board.items.map((item, i) => {
    const {x, y, width, height, angle: tilt, row} = slots[i];
    const angle = tilt * Math.PI / 180;
    const dy = 13 - height / 2;
    const dx = item.kind === "photo" && item.fastener === "tape" ? 37 - width / 2 : 0;
    return [item.id, {x: x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: y + dx * Math.sin(angle) + dy * Math.cos(angle), start: item.start, row}];
  }));
  return <EvidenceStage width={width} height={height}
    style={{background: "radial-gradient(ellipse at 52% 41%, #f5ca83, #cc9050 65%, #8d512e 100%)"}}>
    <div style={{position: "absolute", inset: 0, transform: `translate(${x}px,${y}px) scale(${zoom})`}}>
      <Cork />
      <svg width={W} height={H} aria-hidden style={{position: "absolute", inset: 0}}>
        {board.strings.map(([a, b]) => {
          const from = pins.get(a)!;
          const to = pins.get(b)!;
          const start = Math.max(from.start, to.start);
          const p = ease("inOut", (t - start) / EVIDENCE_IN);
          const bow = from.row === to.row ? -112 : 35;
          return <path key={`${a}/${b}`} d={`M${from.x},${from.y} Q${(from.x + to.x) / 2},${(from.y + to.y) / 2 + bow} ${to.x},${to.y}`}
            pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} opacity={p > 0 ? 1 : 0}
            fill="none" stroke={RED} strokeWidth={5} style={{filter: "drop-shadow(1px 3px 2px #582613aa)"}} />;
        })}
      </svg>
      {board.items.map((item, i) => {
        const slot = slots[i];
        const p = ease("out", (t - item.start) / .36);
        if (p <= 0) return null;
        const circle = ease("linear", (t - item.start - .1) / .5);
        const word = board.circles.find(mark => typeof mark !== "string" && mark.id === item.id);
        const circled = typeof word === "object" ? word.word : undefined;
        return <div key={item.id} data-evidence={item.id} style={{position: "absolute", left: slot.x - slot.width / 2, top: slot.y - slot.height / 2,
          width: slot.width, height: slot.height, opacity: p,
          transform: `translateY(${(1 - p) * 15}px) rotate(${slot.angle}deg)`,
          filter: "drop-shadow(5px 10px 5px #50250f77)"}}>
          {item.kind === "photo"
            ? <Polaroid seed={item.id} photo={item.photo} tone={item.tone} caption={item.caption}>
              {item.caption && markedCopy(item.caption, undefined, circled, circle)}
            </Polaroid>
            : <BoardPaper item={item} width={slot.width} circled={circled} progress={circle} />}
          {item.kind === "photo" && item.fastener === "tape" ? <Tape /> : <Pin />}
          {board.circles.includes(item.id) && <RedCircle progress={circle} />}
        </div>;
      })}
    </div>
    {board.film && <Film />}
  </EvidenceStage>;
}
