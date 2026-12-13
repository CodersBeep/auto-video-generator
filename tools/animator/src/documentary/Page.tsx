import React, {useLayoutEffect, useRef, useState} from "react";
import {AbsoluteFill, Freeze, OffthreadVideo, useCurrentFrame} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {LINE_SWEEP, PAGE_CLIP_MAX, pageRows, pageSpokenPosition} from "../spec/page";
import {DEFAULT_PHOTO_SOURCE, type PageSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {imageUrl} from "../world/image-place";
import {EvidenceCredit, EvidencePhoto, Paper} from "./evidence-paper";
import {clipFrame} from "./Photo";

const SERIF = "Georgia, 'Times New Roman', serif";
const PAPER = {book: "#fff6df", article: "#fffdf7", scan: "#e8d9b6"};
const YELLOW = "#FFE500";
const RED = "#D81E1E";
const EDGE = "polygon(0 7%, 11% 2%, 28% 6%, 41% 0, 57% 6%, 72% 3%, 91% 7%, 100% 3%, 99% 94%, 84% 98%, 67% 94%, 52% 100%, 35% 95%, 22% 99%, 9% 94%, 0 98%)";
const clamp = (n: number) => Math.max(0, Math.min(1, n));
type Box = {left: number; top: number; width: number; height: number};

function PageClip({clip, t, fps, blur}: {clip: NonNullable<PageSpec["over_clip"]>; t: number; fps: number; blur: number}) {
  const current = useCurrentFrame();
  const frame = clipFrame(Math.max(0, Math.round(t * fps)), fps, clip.media_seconds);
  const end = Math.min(PAGE_CLIP_MAX, clip.media_seconds);
  if (t >= end) return null;
  return <AbsoluteFill style={{opacity: clamp((end - t) / 0.25), transform: "scale(1.025)",
    filter: `blur(${blur}px) brightness(.47)`}}>
    <Freeze frame={frame} active={current !== frame}>
      <OffthreadVideo src={imageUrl(clip.src)} muted style={{width: "100%", height: "100%", objectFit: "cover"}} />
    </Freeze>
  </AbsoluteFill>;
}

export function PageGraphic({page, theme, t, duration, width, height, fps}: {
  page: PageSpec; theme: Theme; t: number; duration: number; width: number; height: number; fps: number;
}) {
  const rows = React.useMemo(() => pageRows(page), [page]);
  const backdrop = page.over_photo ?? page.over_clip;
  const card = Boolean(backdrop);
  const unit = height / 1080;
  const amount = (page.lines.join("").length - 300) / 400;
  const paperWidth = Math.min(width * ((card ? 0.53 : 0.57) + 0.17 * amount),
    width * (1 - 2 * theme.spacing.safe_x) / 1.12);
  const padding = Math.min(paperWidth * 0.075, 75 * unit);
  const bodyWidth = paperWidth - 2 * padding;
  const textWidth = (index: number) => page.photo && index < 3 ? bodyWidth * 0.72 : bodyWidth;
  const marked = rows.flatMap((row, index) => row.mark ? [index] : []);
  const focus = ((marked[0] ?? 0) + (marked.at(-1) ?? 0) + 1) / 2;
  const top = Math.max(0.11, theme.spacing.safe_y + 0.025) * height;
  const bottom = (1 - Math.max(CAPTION_ZONE + 0.08, theme.spacing.safe_y + 0.04)) * height;
  const center = (top + bottom) / 2;
  const lineHeight = Math.min((card ? 47 : 54) * unit,
    (center - top) / (Math.max(focus, rows.length - focus) + 0.7));
  const bodyHeight = lineHeight * rows.length;
  const bodyTop = center - focus * lineHeight;
  const body = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<(Box | undefined)[]>([]);

  useLayoutEffect(() => {
    if (!body.current) return;
    const element = body.current;
    const context = document.createElement("canvas").getContext("2d");
    let size = lineHeight * 0.79;
    if (context) {
      context.font = `${size}px ${SERIF}`;
      for (const [index, row] of rows.entries()) {
        const measured = context.measureText(row.text.replace(/\s+/gu, " ")).width;
        if (measured) size = Math.min(size, lineHeight * 0.79 * (element.children[index].clientWidth - 2) / measured);
      }
    }
    element.style.fontSize = `${size}px`;
    const base = element.getBoundingClientRect();
    const scale = bodyWidth / base.width;
    const range = document.createRange();
    setBoxes(rows.map((row, index) => {
      const node = element.children[index].firstChild;
      if (!row.mark || !node) return undefined;
      range.setStart(node, row.mark.start);
      range.setEnd(node, row.mark.end);
      const box = range.getBoundingClientRect();
      return {left: (box.left - base.left) * scale, top: (box.top - base.top) * scale,
        width: box.width * scale, height: box.height * scale};
    }));
  }, [rows, bodyWidth, lineHeight]);

  const markBoxes = boxes.filter((box): box is Box => box !== undefined);
  const focusX = markBoxes.length ? (Math.min(...markBoxes.map(box => box.left)) +
    Math.max(...markBoxes.map(box => box.left + box.width))) / 2 : bodyWidth / 2;
  const push = ease("inOut", t / Math.max(0.1, duration));
  const elapsed = t - page.start;
  const spoken = pageSpokenPosition(page, elapsed);
  const credit = {position: "absolute", bottom: `${100 * Math.max(CAPTION_ZONE, theme.spacing.safe_y) + 1.1}%`,
    maxWidth: "46%", font: `600 ${14 * unit}px/1.2 Arial, sans-serif`, color: "#fff",
    textShadow: "0 1px 3px #15120e", fontVariant: "small-caps", overflowWrap: "anywhere"} as const;
  const paper = card ? PAPER.scan : PAPER[page.style];
  return <AbsoluteFill data-page style={{overflow: "hidden", background: "radial-gradient(ellipse, #575048, #211e1a 88%)"}}>
    {page.over_photo && <EvidencePhoto photo={page.over_photo} style={{position: "absolute", width: "100%", height: "100%",
      objectFit: "cover", transform: "scale(1.025)", filter: `blur(${4 * unit}px) brightness(.47)`}} />}
    {page.over_clip && <PageClip clip={page.over_clip} t={t} fps={fps} blur={4 * unit} />}
    <article style={{position: "absolute", width: paperWidth, left: (width - paperWidth) / 2, top: bodyTop - padding,
      height: bodyHeight + 2 * padding, color: "#292119", isolation: "isolate",
      transform: `translateX(${(bodyWidth / 2 - focusX) * push * 0.035}px) scale(${1 + 0.07 * push})`,
      transformOrigin: `${focusX + padding}px ${focus * lineHeight + padding}px`,
      filter: `drop-shadow(0 ${12 * unit}px ${24 * unit}px #110d0b88)`}}>
      {card || page.style === "scan" ? <Paper seed={page.source} colour={paper} />
        : <AbsoluteFill style={{background: page.style === "book"
          ? `linear-gradient(90deg, #ded0ad, ${paper} 5%, ${paper} 96%, #efdfbd)` : paper}} />}
      {page.style === "article" && <div style={{position: "absolute", top: padding * 0.42, left: padding, right: padding,
        borderTop: `${2 * unit}px solid #655b4a`}} />}
      {page.photo && <figure style={{position: "absolute", margin: 0, right: padding, top: padding,
        width: bodyWidth * 0.24, height: lineHeight * 2.75, padding: 4 * unit, boxSizing: "border-box",
        display: "grid", gridTemplateRows: "minmax(0, 1fr) auto", gap: 3 * unit,
        background: "#fffdf3", transform: "rotate(2deg)", boxShadow: "0 2px 5px #35261877"}}>
        <EvidencePhoto photo={page.photo} style={{width: "100%", height: "100%", objectFit: "cover"}} />
        <div style={{position: "absolute", top: -4 * unit, left: "50%", width: 8 * unit, height: 8 * unit,
          borderRadius: "50%", background: "#a02e26", boxShadow: "0 1px 2px #332116"}} />
        <figcaption style={{maxHeight: lineHeight, overflow: "hidden"}}>
          <EvidenceCredit photo={page.photo} size={11 * unit} />
        </figcaption>
      </figure>}
      <div ref={body} style={{position: "absolute", left: padding, top: padding, width: bodyWidth,
        fontFamily: SERIF, lineHeight: `${lineHeight}px`, fontSize: lineHeight * 0.79}}>
        {rows.map((row, index) => <div dir="auto" key={index} style={{width: textWidth(index), whiteSpace: "nowrap",
          textAlignLast: index < rows.length - 1 ? "justify" : "start"}}>{row.text}</div>)}
      </div>
      <div aria-hidden style={{position: "absolute", inset: padding, pointerEvents: "none"}}>
        {rows.map(({mark}, index) => {
          const box = boxes[index];
          if (!mark || !box) return null;
          const progress = clamp(page.word_times
            ? (spoken - mark.phraseStart) / (mark.phraseEnd - mark.phraseStart)
            : elapsed / LINE_SWEEP - marked.indexOf(index));
          if (progress <= 0) return null;
          const yellow = page.mark === "highlight";
          const underline = page.mark === "underline";
          return <div key={index} style={{position: "absolute", left: box.left - unit, width: box.width + 2 * unit,
            top: box.top + box.height * (underline ? 0.92 : yellow ? 0.12 : 0),
            height: box.height * (underline ? 0.10 : yellow ? 0.8 : 1),
            clipPath: `inset(0 ${(1 - progress) * 100}% 0 0)`,
            opacity: yellow ? 0.7 : 1, mixBlendMode: yellow ? "multiply" : "normal"}}>
            <AbsoluteFill style={{background: yellow ? YELLOW : RED, clipPath: yellow ? EDGE : undefined}} />
          </div>;
        })}
      </div>
    </article>
    {backdrop && (!page.over_clip || t < Math.min(PAGE_CLIP_MAX, page.over_clip.media_seconds)) &&
      <div style={{...credit, left: `${100 * theme.spacing.safe_x}%`}}>
        {backdrop.author} · {backdrop.licence} · {backdrop.source ?? DEFAULT_PHOTO_SOURCE}
      </div>}
    <div style={{...credit, right: `${100 * theme.spacing.safe_x}%`, textAlign: "right"}}>COURTESY: {page.source}</div>
  </AbsoluteFill>;
}
