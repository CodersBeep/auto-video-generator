import React from "react";
import {AbsoluteFill} from "remotion";
import type {DocumentSpec} from "../spec/schema";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {arrive, Backdrop, cardArea, OverPicture, READ_HOLD} from "./kit";
import {WoodTable} from "./TableCover";

/** Seconds the paper takes to slide in and settle. */
export const PAPER_IN = 0.9;
/** Seconds the highlighter takes across its line. */
export const SWEEP = 0.7;
/** Seconds the stamp takes to land. */
export const STAMP_LAND = 0.35;
/** How far the view leans in on the highlighted line. */
const LEAN = 0.1;

/** Paper colours by kind: parchment for a treaty, newsprint for a paper, white for an office's papers. */
const PAPER: Record<DocumentSpec["kind"], {paper: string; edge: string; ink: string}> = {
  treaty: {paper: "#ecdcb4", edge: "#c9b07e", ink: "#2b1f12"},
  book: {paper: "#f1e6cb", edge: "#d6c39b", ink: "#2a2016"},
  newspaper: {paper: "#e8e3d6", edge: "#c2bba8", ink: "#1d1b18"},
  order: {paper: "#f2eee4", edge: "#cfc6b2", ink: "#1f2128"},
  letter: {paper: "#f4efe2", edge: "#d4c9b0", ink: "#262019"},
  report: {paper: "#f2eee4", edge: "#cfc6b2", ink: "#1f2128"},
};

/** When the paper has arrived, the highlight sweeps and the stamp lands, in seconds into the scene. */
export function documentTimes(doc: DocumentSpec) {
  const arrived = doc.start + PAPER_IN;
  const highlight = doc.highlight === undefined ? undefined : doc.highlight_at ?? arrived + 0.6;
  const stamp = !doc.stamp ? undefined
    : doc.stamp_at ?? (highlight !== undefined ? highlight + SWEEP + 0.5 : arrived + 0.8);
  const done = Math.max(arrived, highlight !== undefined ? highlight + SWEEP : 0,
    stamp !== undefined ? stamp + STAMP_LAND : 0) + READ_HOLD;
  return {arrived, highlight, stamp, done};
}

/** The paper's width in pixels at 1080p. */
const paperWidth = (doc: DocumentSpec) => doc.kind === "newspaper" ? 1180 : 1000;
/** Room kept under the lines for a treaty's seal or the stamp, so neither covers the words (pixels at 1080p). */
const footer = (doc: DocumentSpec) => doc.stamp || doc.kind === "treaty" ? 96 : 0;
/** Average glyph width of the text face, as a share of its size. */
const GLYPH = 0.48;

/**
 * The type size for the lines (pixels at 1080p): the largest from 40 down to 24 at which the estimated wrapped lines
 * fit the paper above the captions. Also returns the estimated rows, for the checker.
 */
export function documentLayout(doc: DocumentSpec, theme: Theme) {
  const area = cardArea(theme);
  const columns = doc.kind === "newspaper" ? 2 : 1;
  const inner = paperWidth(doc) - 2 * 72;
  const column = (inner - (columns - 1) * 48) / columns;
  // Title, meta and the paper's padding take this much; the rest is for the lines.
  const furniture = (doc.kind === "newspaper" ? 260 : 210) + footer(doc);
  const room = area.height - 40 - furniture;
  for (let size = 40; size >= 24; size -= 2) {
    const perRow = Math.floor(column / (size * GLYPH));
    const rows = doc.lines.reduce((sum, line) => sum + Math.ceil([...line].length / perRow), 0);
    const height = (rows / columns + 1) * size * 1.38 + (doc.lines.length - 1) * size * 0.5 / columns;
    if (height <= room) return {size, rows, fits: true};
  }
  const perRow = Math.floor(column / (24 * GLYPH));
  return {size: 24, rows: doc.lines.reduce((sum, line) => sum + Math.ceil([...line].length / perRow), 0), fits: false};
}

/**
 * A paper slides up onto the theme's backdrop and settles at a slight angle: its kind sets the paper, the title's
 * style and the furniture (a treaty's border and seal, a newspaper's masthead and columns, a book's running head,
 * an office's reference line and numbered paragraphs). Then the view leans in on the highlighted line, a highlighter
 * sweeps across it and the other lines fade back; the stamp lands last, with a small jolt.
 */
export function DocumentGraphic({document: doc, theme, t, width, height}: {document: DocumentSpec; theme: Theme;
  t: number; width: number; height: number}) {
  const px = scaled(height);
  const tone = PAPER[doc.kind];
  const overPicture = React.useContext(OverPicture);
  const tableId = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const times = documentTimes(doc);
  const {size} = documentLayout(doc, theme);
  const arrived = arrive(t, doc.start, PAPER_IN, "entrance");
  const sweep = times.highlight === undefined ? 0 : arrive(t, times.highlight, SWEEP, "inOut");
  const leaning = times.highlight === undefined ? 0 : arrive(t, times.highlight - 0.2, 1.1, "inOut");
  const landing = times.stamp === undefined ? 0 : Math.min(1, Math.max(0, (t - times.stamp) / STAMP_LAND));
  const jolt = landing > 0 && landing < 1 ? Math.sin(landing * Math.PI) * 4 : 0;
  const area = cardArea(theme, width / (height / 1080));
  const middle = px((area.top + area.bottom) / 2);
  // Where the highlighted line sits, roughly, as a share of the paper's height, for the lean's origin.
  const share = doc.highlight === undefined ? 0.5 : 0.32 + 0.6 * (doc.highlight + 0.5) / doc.lines.length;
  const tilt = -1.6 + 0.8 * arrived;
  const lift = px(260) * (1 - arrived);
  const serif = fontStack(theme, "text");
  const display = fontStack(theme, "display");
  const numbered = doc.kind === "order" || doc.kind === "report";
  const lines = doc.lines.map((line, i) => {
    const marked = i === doc.highlight;
    const dim = doc.highlight === undefined || marked ? 1 : 1 - 0.55 * leaning;
    const marker = `${theme.palette.highlight}88`;
    return <p key={i} style={{margin: `0 0 ${px(size * 0.5)}px`, opacity: dim, textAlign: doc.kind === "book" ? "justify"
      : "left", textIndent: doc.kind === "book" && i > 0 ? px(size * 1.4) : 0, breakInside: "avoid"}}>
      {numbered && <span style={{fontWeight: 700, marginRight: px(14)}}>{i + 1}.</span>}
      <span style={marked ? {backgroundImage: `linear-gradient(${marker}, ${marker})`, backgroundRepeat: "no-repeat",
        backgroundSize: `${sweep * 100}% 78%`, backgroundPosition: "0 70%", padding: `0 ${px(4)}px`} : undefined}>{line}</span>
    </p>;
  });
  const header = (() => {
    switch (doc.kind) {
      case "newspaper": return <>
        <div style={{borderTop: `${px(4)}px solid ${tone.ink}`, borderBottom: `${px(1.5)}px solid ${tone.ink}`,
          padding: `${px(8)}px 0`, display: "flex", justifyContent: "center", fontFamily: display, fontSize: px(24),
          letterSpacing: "0.22em", textTransform: "uppercase", color: tone.ink}}>{doc.meta ?? " "}</div>
        <div style={{margin: `${px(18)}px 0 ${px(22)}px`, fontFamily: fontStack(theme, "figures"), fontWeight: 700,
          fontSize: px(64), lineHeight: 1.02, textTransform: "uppercase", color: tone.ink, textAlign: "center"}}>{doc.title}</div>
      </>;
      case "book": return <>
        <div style={{textAlign: "center", fontFamily: serif, fontVariant: "small-caps", letterSpacing: "0.12em",
          fontSize: px(24), color: tone.ink, opacity: 0.7}}>{doc.meta ?? " "}</div>
        <div style={{margin: `${px(26)}px 0 ${px(26)}px`, textAlign: "center", fontFamily: display, fontWeight: 600,
          fontSize: px(46), color: tone.ink}}>{doc.title}</div>
      </>;
      case "treaty": return <>
        <div style={{textAlign: "center", fontFamily: display, fontWeight: 700, fontSize: px(48), letterSpacing: "0.06em",
          textTransform: "uppercase", lineHeight: 1.1, color: tone.ink}}>{doc.title}</div>
        {doc.meta && <div style={{marginTop: px(10), textAlign: "center", fontFamily: serif, fontStyle: "italic",
          fontSize: px(28), color: tone.ink, opacity: 0.8}}>{doc.meta}</div>}
        <div style={{margin: `${px(20)}px auto ${px(24)}px`, width: px(180), height: px(2), background: tone.ink,
          opacity: 0.5}} />
      </>;
      default: return <>
        {doc.meta && <div style={{textAlign: "right", fontFamily: serif, fontSize: px(26), color: tone.ink,
          opacity: 0.75}}>{doc.meta}</div>}
        <div style={{margin: `${px(18)}px 0 ${px(24)}px`, fontFamily: serif, fontWeight: 700, fontSize: px(42),
          color: tone.ink, textTransform: doc.kind === "letter" ? "none" : "uppercase", letterSpacing: doc.kind === "letter"
            ? 0 : "0.04em", textDecoration: doc.kind === "letter" ? "none" : "underline",
          textUnderlineOffset: px(8)}}>{doc.title}</div>
      </>;
    }
  })();
  return (
    <Backdrop theme={theme} focus="50% 40%">
      {/* The paper lies on a wooden desk under a lamp, unless the card is laid over a picture of the place. */}
      {!overPicture && <AbsoluteFill style={{transform: `scale(${1 + LEAN * 0.5 * leaning})`}}><WoodTable id={`doc-${tableId}`} /></AbsoluteFill>}
      <AbsoluteFill style={{transform: `scale(${1 + LEAN * leaning})`,
        transformOrigin: `${width / 2}px ${px(area.top) + (px(area.bottom) - px(area.top)) * share}px`}}>
        <div style={{position: "absolute", left: "50%", top: middle + lift + jolt, width: px(paperWidth(doc)),
          transform: `translate(-50%, -50%) rotate(${tilt}deg)`, opacity: Math.min(1, arrived * 1.6),
          maxHeight: px(area.height)}}>
          <div style={{position: "relative", padding: `${px(56)}px ${px(72)}px ${px(60 + footer(doc))}px`, color: tone.ink,
            background: `linear-gradient(160deg, ${tone.paper} 0%, ${tone.paper} 70%, ${tone.edge} 140%)`,
            boxShadow: `${px(14)}px ${px(30)}px ${px(50)}px rgba(0,0,0,0.7), inset 0 0 ${px(60)}px ${tone.edge}`,
            borderRadius: px(4), overflow: "hidden"}}>
            {doc.kind === "treaty" && <div style={{position: "absolute", inset: px(18),
              border: `${px(2)}px solid ${tone.ink}`, outline: `${px(1)}px solid ${tone.ink}`, outlineOffset: px(5),
              opacity: 0.45, pointerEvents: "none"}} />}
            {header}
            <div style={{fontFamily: serif, fontSize: px(size), lineHeight: 1.38, color: tone.ink,
              columnCount: doc.kind === "newspaper" ? 2 : 1, columnGap: px(48),
              columnRule: doc.kind === "newspaper" ? `${px(1)}px solid ${tone.edge}` : undefined}}>{lines}</div>
            {doc.kind === "treaty" && <svg width={px(110)} height={px(110)} viewBox="-55 -55 110 110"
              style={{position: "absolute", left: px(46), bottom: px(30)}}>
              <path d="M-14 30L-24 54L-6 46L4 58L8 30Z" fill="#7a1f1b" />
              <circle r={36} fill="#8e2420" />
              <circle r={27} fill="none" stroke="#c44b3f" strokeWidth={3} />
              <path d="M0 -16L4.7 -6.5L15 -4.9L7.5 2.4L9.3 12.9L0 8L-9.3 12.9L-7.5 2.4L-15 -4.9L-4.7 -6.5Z"
                fill="#c44b3f" />
            </svg>}
            {doc.kind === "book" && <div style={{marginTop: px(6), textAlign: "center", fontFamily: serif,
              fontSize: px(22), opacity: 0.55}}>&mdash;&nbsp;&nbsp;&mdash;</div>}
          </div>
          {doc.stamp && landing > 0 && <div style={{position: "absolute", right: px(64), bottom: px(34),
            transform: `rotate(-11deg) scale(${1 + 0.8 * (1 - landing)})`, opacity: Math.min(0.88, landing * 1.4),
            border: `${px(6)}px double ${theme.palette.action}`, padding: `${px(8)}px ${px(22)}px`,
            fontFamily: fontStack(theme, "figures"), fontWeight: 700, fontSize: px(52), letterSpacing: "0.12em",
            textTransform: "uppercase", color: theme.palette.action, mixBlendMode: "multiply",
            whiteSpace: "nowrap"}}>{doc.stamp}</div>}
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}

export const documentDone = (doc: DocumentSpec) => documentTimes(doc).done;
