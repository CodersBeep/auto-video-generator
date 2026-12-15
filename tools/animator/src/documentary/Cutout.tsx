import React, {useId, useLayoutEffect, useRef} from "react";
import {ease} from "../engine/ease";
import {EVIDENCE_IN} from "../spec/board-spec";
import type {CutoutSpec, EpisodeSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {Icon} from "../world/icon";
import {palette} from "../world/palette";
import {evidenceArea, evidenceFrame, evidenceSlots, EvidenceStage} from "./evidence-layout";
import {EvidenceCredit, EvidencePhoto, INK, Paper, Polaroid, tornPoints} from "./evidence-paper";
import {CourtesyCredit} from "./Photo";

const colours = {
  red: {field: "#df493e", shade: "#c33533", glow: "#ffb884", grid: "#742021", bar: "#fbd249"},
  green: {field: "#56bc78", shade: "#239a65", glow: "#d1f9a5", grid: "#176047", bar: "#ff643d"},
  blue: {field: "#4895ec", shade: "#3379d6", glow: "#bbedff", grid: "#254993", bar: "#ffdf45"},
  yellow: {field: "#f8ca49", shade: "#e9aa23", glow: "#fff1a9", grid: "#aa6924", bar: "#ee5762"},
};
const tilts = [-3, 2, -2, 3, -3, 2];
const stickerSize = 136;

function CutoutTitle({label}: {label: string}) {
  const title = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!title.current || !text.current) return;
    text.current.style.fontSize = "82px";
    const naturalWidth = text.current.offsetWidth;
    if (naturalWidth > title.current.clientWidth) {
      text.current.style.fontSize = `${82 * title.current.clientWidth / naturalWidth}px`;
    }
  }, [label]);
  return <div ref={title} style={{textAlign: "center", color: "#251c1b",
    font: "900 82px/1.04 'Arial Black', Arial, sans-serif", whiteSpace: "nowrap",
    textShadow: "0 2px #fff6d884", letterSpacing: "-.025em"}}>
    <span ref={text}>{label}</span>
  </div>;
}

function SubjectPhoto({cutout, bar}: {
  cutout: Extract<CutoutSpec, {layout: "subject"}>; bar: string;
}) {
  const mask = useId();
  const {photo, eyes} = cutout;
  const points = tornPoints(photo.title, 1.4).map(([x, y]) => `${x / 100},${y / 100}`).join(" ");
  return <div style={{position: "relative", padding: 10, transform: "rotate(-3deg)",
    filter: "drop-shadow(8px 14px 0 #44251757) drop-shadow(6px 16px 14px #35201555)"}}>
    <Paper seed={photo.title} colour="#fff7df" />
    <svg width="0" height="0" aria-hidden style={{position: "absolute"}}>
      <defs><clipPath id={mask} clipPathUnits="objectBoundingBox"><polygon points={points} /></clipPath></defs>
    </svg>
    <div style={{position: "relative", clipPath: `url(#${mask})`}}>
      <EvidencePhoto photo={photo} style={{maxWidth: "calc(100cqw - 190px)", maxHeight: "calc(100cqh - 67px)",
        width: "auto", height: "auto"}} />
      {cutout.eye_bar && eyes && <div data-eye-bar style={{position: "absolute", left: `${eyes.x * 100}%`,
        top: `${eyes.y * 100}%`, width: `${eyes.w * 100}%`, height: "8%", background: bar,
        transform: "translateY(-50%)", boxShadow: "0 4px 6px #17111744"}} />}
    </div>
  </div>;
}

/** The object row's slots (docs/plan-effects-and-script.md step 2): things side by side, evenly across the area and
 *  level in its middle, each as wide as the room allows up to 420 pixels, slightly tilted in turn. */
export function rowSlots(count: number, area: {left: number; right: number; top: number; bottom: number}) {
  const gap = 34;
  const width = Math.min(420, (area.right - area.left - gap * (count - 1)) / count, (area.bottom - area.top) / 1.3);
  const height = width * 1.22;
  const used = width * count + gap * (count - 1);
  const left = area.left + (area.right - area.left - used) / 2;
  const y = (area.top + area.bottom) / 2;
  return Array.from({length: count}, (_, i) => ({x: left + width / 2 + i * (width + gap), y, width, height,
    angle: [-2, 2, -1, 3, -2][i]}));
}

export function CutoutGraphic({cutout, episode, theme, t, width, height}: {
  cutout: CutoutSpec; episode: EpisodeSpec; theme: Theme; t: number; width: number; height: number;
}) {
  const c = colours[cutout.colour];
  const safe = evidenceArea(theme);
  const area = {left: safe.left + 12, right: safe.right - 12,
    top: safe.top + (cutout.label ? 116 : 14), bottom: safe.bottom - 12};
  const contentWidth = area.right - area.left;
  const slots = cutout.layout === "wall" ? evidenceSlots(tilts.slice(0, cutout.items.length),
    {...area, top: area.top + 12, bottom: area.bottom - 18}, 548, 565, 22)
    : cutout.layout === "row" ? rowSlots(cutout.items.length, {...area, top: area.top + 12, bottom: area.bottom - 18}) : [];
  return <EvidenceStage width={width} height={height}
    style={{background: `radial-gradient(ellipse at 50% 44%, ${c.glow}, ${c.field} 59%, ${c.shade} 100%)`}}>
    <div aria-hidden style={{position: "absolute", inset: 0, opacity: .30,
      backgroundImage: `linear-gradient(to right, ${c.grid} 2px, transparent 2px), linear-gradient(to bottom, ${c.grid} 2px, transparent 2px)`,
      backgroundSize: "72px 72px", backgroundPosition: "center center"}} />
    {cutout.label && <div style={{position: "absolute", top: safe.top + 14, left: area.left, width: contentWidth}}>
      <CutoutTitle label={cutout.label} />
    </div>}
    {cutout.layout === "subject" ? <div style={{position: "absolute", left: area.left, width: contentWidth,
      top: area.top, height: area.bottom - area.top, display: "grid", gridTemplateRows: "minmax(0, 1fr) auto"}}>
      <div style={{display: "grid", placeItems: "center", containerType: "size"}}>
        <div style={{position: "relative"}}>
          <SubjectPhoto cutout={cutout} bar={c.bar} />
          {cutout.icons.map(({icon, start}, i) => {
            const p = ease("linear", (t - start) / EVIDENCE_IN);
            if (p <= 0 || !episode.icons[icon]) return null;
            const side = i % 2;
            const row = Math.floor(i / 2);
            const rows = Math.ceil((cutout.icons.length - side) / 2);
            const offset = (row - (rows - 1) / 2) * 158;
            const overshoot = 1 + 3.3 * (p - 1) ** 3 + 2.3 * (p - 1) ** 2;
            return <div key={i} style={{position: "absolute", left: side ? "100%" : 0,
              top: `calc(50% + ${offset}px)`, width: stickerSize, height: stickerSize, boxSizing: "border-box",
              display: "grid", placeItems: "center", background: "#fff", border: "6px solid #382322",
              borderRadius: "50%", boxShadow: "4px 9px 11px #40201b70", opacity: ease("out", p * 3),
              transform: `translate(-50%, -50%) rotate(${side ? 8 : -8}deg) scale(${.5 + .5 * overshoot})`}}>
              <svg aria-hidden viewBox="-60 -124 120 128" width="86%" height="86%">
                <Icon svg={episode.icons[icon]} p={palette(episode.palette)} size={108} t={t - start} />
              </svg>
            </div>;
          })}
        </div>
      </div>
      {cutout.photo.licence !== "courtesy" && <div style={{textAlign: "center", color: INK}}>
        <div style={{display: "inline-block", maxWidth: "100%", verticalAlign: "top", padding: "8px 18px",
          background: "#fff5dd", boxShadow: "3px 5px #472c2140", boxSizing: "border-box"}}>
          <EvidenceCredit photo={cutout.photo} size={24} />
        </div>
      </div>}
    </div> : cutout.items.map((item, i) => {
      const slot = slots[i];
      const p = ease("out", (t - item.start) / EVIDENCE_IN);
      if (p <= 0) return null;
      // A row pops each thing in with a small overshoot as it is named; a wall lays its photos down.
      const linear = Math.min(1, Math.max(0, (t - item.start) / EVIDENCE_IN));
      const scale = cutout.layout === "row" ? .55 + .45 * (1 + 3.3 * (linear - 1) ** 3 + 2.3 * (linear - 1) ** 2) : .9 + .1 * p;
      return <div key={i} data-cutout-item={cutout.layout} style={{position: "absolute", left: slot.x - slot.width / 2, top: slot.y - slot.height / 2,
        width: slot.width, height: slot.height, opacity: cutout.layout === "row" ? ease("out", linear * 3) : p,
        transform: `translateY(${(1 - p) * 14}px) rotate(${slot.angle}deg) scale(${scale})`,
        filter: "drop-shadow(0 0 31px #fff5d6b0) drop-shadow(7px 13px 5px #472a2360)"}}>
        <Polaroid seed={`wall/${i}/${item.photo.title}`} photo={item.photo} tone={item.tone} caption={item.caption} />
      </div>;
    })}
    {cutout.layout === "subject" && <CourtesyCredit photo={cutout.photo}
      right={`${100 * safe.left / evidenceFrame.width}%`} bottom={`${100 - 100 * safe.bottom / evidenceFrame.height + 1.8}%`} />}
  </EvidenceStage>;
}
