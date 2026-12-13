import React, {useLayoutEffect, useRef, useState} from "react";
import {AbsoluteFill, Freeze, OffthreadVideo, useCurrentFrame} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {LINE_SWEEP, PAGE_CLIP_MAX, pageDisplayText, pageRows, pageSpokenPosition, pageWordSpacing} from "../spec/page";
import {DEFAULT_PHOTO_SOURCE, type PageSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {imageUrl} from "../world/image-place";
import {EvidenceCredit, EvidencePhoto, Paper} from "./evidence-paper";
import {clipFrame, CourtesyCredit} from "./Photo";

const SERIF = "Georgia, 'Times New Roman', serif";
const PAPER = {book: "#f6ead0", article: "#f4efe2", scan: "#e8d9b6"};
const PAPER_PUSH = 0.07;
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
  const paperWidth = width * (card ? 0.70 : 1.08);
  const bodyWidth = width * Math.min(0.64, (1 - 2 * theme.spacing.safe_x - 0.014) / (1 + PAPER_PUSH));
  const insetWidth = bodyWidth * 0.265;
  const padding = (paperWidth - bodyWidth) / 2;
  const textWidth = (index: number) => page.photo && index < 3 ? bodyWidth * 0.71 : bodyWidth;
  const marked = rows.flatMap((row, index) => row.mark ? [index] : []);
  const focus = ((marked[0] ?? 0) + (marked.at(-1) ?? 0) + 1) / 2;
  const top = Math.max(card ? 0.15 : 0.10, theme.spacing.safe_y + 0.035) * height;
  const bottom = (1 - Math.max(CAPTION_ZONE + 0.055, theme.spacing.safe_y + 0.04)) * height;
  const lineHeight = Math.min(0.072 * height, (bottom - top) / rows.length);
  const bodyHeight = lineHeight * rows.length;
  const bodyTop = Math.max(top, Math.min(bottom - bodyHeight, height * 0.46 - focus * lineHeight));
  const fontSize = Math.min(height * 0.060, lineHeight * 0.90);
  const paperTop = card ? bodyTop - padding : -height * 0.1;
  const textTop = bodyTop - paperTop;
  const body = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<(Box | undefined)[]>([]);

  useLayoutEffect(() => {
    if (!body.current) return;
    const element = body.current;
    const lines = Array.from(element.children) as HTMLElement[];
    const context = document.createElement("canvas").getContext("2d");
    let size = fontSize;
    if (context) {
      context.font = `${size}px ${SERIF}`;
      for (const line of lines) {
        const measured = context.measureText((line.textContent ?? "").replace(/\s+/gu, " ")).width;
        if (measured) size = Math.min(size, fontSize * (line.clientWidth - 2) / measured);
      }
    }
    element.style.fontSize = `${size}px`;
    if (context && page.style === "book") {
      context.font = `${size}px ${SERIF}`;
      for (const line of lines.slice(0, -1)) {
        const text = (line.textContent ?? "").replace(/\s+/gu, " ");
        const spacing = pageWordSpacing(text, line.clientWidth - 2, context.measureText(text).width, size);
        line.style.wordSpacing = `${spacing}px`;
      }
    } else {
      for (const line of lines) line.style.wordSpacing = "normal";
    }
    const base = element.getBoundingClientRect();
    const scale = bodyWidth / base.width;
    const range = document.createRange();
    setBoxes(rows.map((row, index) => {
      const node = lines[index].firstChild;
      if (!row.mark || !node) return undefined;
      range.setStart(node, row.mark.start);
      range.setEnd(node, row.mark.end);
      const box = range.getBoundingClientRect();
      return {left: (box.left - base.left) * scale, top: (box.top - base.top) * scale,
        width: box.width * scale, height: box.height * scale};
    }));
  }, [page.style, rows, bodyWidth, lineHeight, fontSize]);

  const push = ease("inOut", t / Math.max(0.1, duration));
  const elapsed = t - page.start;
  const spoken = pageSpokenPosition(page, elapsed);
  const creditBottom = `${100 * Math.max(CAPTION_ZONE, theme.spacing.safe_y) + 1.8}%`;
  const creditRight = `${100 * theme.spacing.safe_x}%`;
  const paper = card ? PAPER.scan : PAPER[page.style];
  return <AbsoluteFill data-page style={{overflow: "hidden", containerType: "size", background: "radial-gradient(ellipse, #575048, #211e1a 88%)"}}>
    {page.over_photo && <EvidencePhoto photo={page.over_photo} style={{position: "absolute", width: "100%", height: "100%",
      objectFit: "cover", transform: "scale(1.025)", filter: `blur(${4 * unit}px) brightness(.47)`}} />}
    {page.over_clip && <PageClip clip={page.over_clip} t={t} fps={fps} blur={4 * unit} />}
    <article style={{position: "absolute", width: paperWidth, left: (width - paperWidth) / 2, top: paperTop,
      height: card ? bodyHeight + 2 * padding : height * 1.2, color: "#292119", isolation: "isolate",
      transform: `scale(${1 + PAPER_PUSH * push})`,
      transformOrigin: `50% ${textTop + bodyHeight / 2}px`,
      filter: card ? `drop-shadow(0 ${12 * unit}px ${24 * unit}px #110d0b88)` : undefined}}>
      {card || page.style === "scan" ? <Paper seed={page.source} colour={paper} />
        : <><Paper seed={page.source} colour={paper} />
          {page.style === "book" && <AbsoluteFill style={{background: "linear-gradient(90deg, #b9a77f66, transparent 6%, transparent 95%, #cdb98f55)",
            mixBlendMode: "multiply"}} />}</>}
      {page.style === "article" && <div style={{position: "absolute", top: Math.max(height * 0.105, textTop - padding * 0.45), left: padding, right: padding,
        borderTop: `${2 * unit}px solid #655b4a`}} />}
      {page.photo && <figure style={{position: "absolute", margin: 0, right: padding, top: textTop,
        width: insetWidth, height: lineHeight * 2.85, padding: 4 * unit, boxSizing: "border-box",
        display: "grid", gridTemplateRows: "minmax(0, 1fr) auto", gap: 3 * unit,
        background: "#fffdf3", transform: "rotate(2deg)", boxShadow: "0 2px 5px #35261877"}}>
        <EvidencePhoto photo={page.photo} style={{width: "100%", height: "100%", objectFit: "cover"}} />
        <div style={{position: "absolute", top: -4 * unit, left: "50%", width: 8 * unit, height: 8 * unit,
          borderRadius: "50%", background: "#a02e26", boxShadow: "0 1px 2px #332116"}} />
        <figcaption style={{maxHeight: lineHeight, overflow: "hidden"}}>
          <EvidenceCredit photo={page.photo} size={11 * unit} />
        </figcaption>
      </figure>}
      <div ref={body} style={{position: "absolute", left: padding, top: textTop, width: bodyWidth,
        fontFamily: SERIF, lineHeight: `${lineHeight}px`, fontSize}}>
        {rows.map((_, index) => <div dir="auto" key={index} style={{width: textWidth(index), whiteSpace: "nowrap",
          textAlign: "left", wordSpacing: "normal"}}>{pageDisplayText(page, index)}</div>)}
      </div>
      <div aria-hidden style={{position: "absolute", left: padding, top: textTop, pointerEvents: "none"}}>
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
    {/* A full-frame page is lit like a page under a desk lamp: warm in the middle, falling off to dark at the edges. */}
    {!card && <AbsoluteFill style={{pointerEvents: "none", background:
      "radial-gradient(ellipse 75% 70% at 50% 46%, #fff3d000 45%, #3a240f66 82%, #140b04c4 100%)"}} />}
    {backdrop && (!page.over_clip || t < Math.min(PAGE_CLIP_MAX, page.over_clip.media_seconds)) &&
      <div style={{position: "absolute", bottom: creditBottom, left: creditRight, maxWidth: "46%",
        font: "600 1.3cqh/1.2 Arial, sans-serif", color: "#fff", textShadow: "0 1px 3px #15120e",
        overflowWrap: "anywhere"}}>
        {backdrop.author} · {backdrop.licence} · {backdrop.source ?? DEFAULT_PHOTO_SOURCE}
      </div>}
    <CourtesyCredit source={page.source} right={creditRight} bottom={creditBottom} />
  </AbsoluteFill>;
}
