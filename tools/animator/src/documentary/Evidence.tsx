import React from "react";
import {AbsoluteFill, Img} from "remotion";
import {CAPTION_ZONE} from "../engine/Captions";
import {ease} from "../engine/ease";
import {imageUrl} from "../world/image-place";
import {EVIDENCE_REVEAL, EVIDENCE_SWEEP, SEARCH_ROW_IN, SEARCH_STAGGER, searchSuggestions, wikiExcerpt} from "../spec/evidence";
import {DEFAULT_PHOTO_SOURCE, type EpisodeSpec} from "../spec/schema";
import type {Theme} from "../theme/themes";
import {TableCoverGraphic} from "./TableCover";

type Scene = EpisodeSpec["scenes"][number];
type Wiki = NonNullable<Scene["wiki"]>;
type Search = NonNullable<Scene["search"]>;
type Headline = NonNullable<Scene["headline"]>;
type Post = NonNullable<Scene["post"]>;

const serif = "Georgia, 'Times New Roman', serif";
const sans = "Arial, Helvetica, sans-serif";
const ink = "#16273f";
const rule = "1px solid #95b7db";
const copy: React.CSSProperties = {overflowWrap: "anywhere", lineHeight: 1.18};
const meta: React.CSSProperties = {...copy, font: `600 calc(var(--evidence-unit) * 2.55)/1.2 ${sans}`, color: "#394e66"};

function Frame({theme, duration, t, progress = 0, background, children}: {
  theme: Theme; duration: number; t: number; progress?: number; background: string; children: React.ReactNode;
}) {
  const push = 1 + 0.019 * ease("inOut", t / duration) + 0.017 * progress;
  const x = theme.spacing.safe_x * 100;
  const top = theme.spacing.safe_y * 100;
  const bottom = Math.max(theme.spacing.safe_y, CAPTION_ZONE) * 100;
  // Sized for a phone: the card fills the safe area and its body copy is about 40 px tall at 1080p.
  const unit = 1.32 * Math.min(1, (100 - 2 * x) / 86, (100 - top - bottom) / 78);
  const stageStyle = {background, color: ink, fontFamily: sans, containerType: "size", overflow: "hidden",
    "--evidence-unit": `${unit}cqh`} as React.CSSProperties;
  return <AbsoluteFill style={stageStyle}>
    <div style={{position: "absolute", inset: `${top}% ${x}% ${bottom}%`, padding: "1.6cqh 1.55cqw",
      display: "grid", alignItems: "center", transform: `scale(${push})`, transformOrigin: "38% 52%"}}>
      {children}
    </div>
  </AbsoluteFill>;
}

function Marker({text, highlight, progress, color}: {text: string; highlight: string; progress: number; color: string}) {
  const i = text.indexOf(highlight);
  if (i === -1) return <>{text}</>;
  return <>{text.slice(0, i)}<span data-evidence-highlight style={{
    backgroundImage: `linear-gradient(${color}, ${color})`, backgroundSize: `${progress * 100}% 85%`,
    backgroundPosition: "0 75%", backgroundRepeat: "no-repeat", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone",
  }}>{highlight}</span>{text.slice(i + highlight.length)}</>;
}

function PhotoCredit({photo}: {photo: NonNullable<Wiki["photo"]>}) {
  return <div style={{...meta, fontSize: "calc(var(--evidence-unit) * 2.15)"}}>
    {photo.author} · {photo.licence} · {photo.source ?? DEFAULT_PHOTO_SOURCE}
  </div>;
}

export function WikiGraphic({card, t, ...frame}: {card: Wiki; t: number; theme: Theme; duration: number}) {
  const progress = ease("inOut", (t - card.start) / EVIDENCE_SWEEP);
  const excerpt = wikiExcerpt(card.intro, card.highlight, card.photo ? 150 : 210);
  return <Frame {...frame} t={t} progress={progress} background="linear-gradient(122deg, #8fdfee, #d2eeff 60%, #a0b9f9)">
    <article style={{background: "#fffdf3", borderTop: "0.85cqh solid #187791", padding: "3.3cqh 3.1cqw",
      boxShadow: "0 1.6cqh 5cqh #27576a35", display: "grid", gap: "2.45cqh"}}>
      <h1 dir="auto" style={{...copy, font: `700 calc(var(--evidence-unit) * 6.25)/1.05 ${serif}`, margin: 0, borderBottom: rule, paddingBottom: "1.5cqh"}}>
        {card.title}
      </h1>
      <div style={{display: "grid", gridTemplateColumns: card.photo ? "minmax(0, 1fr) 23%" : "minmax(0, 1fr)",
        gap: "2.4cqw", alignItems: "center"}}>
        <p dir="auto" style={{...copy, font: `400 calc(var(--evidence-unit) * ${card.photo ? 3.55 : 4.05})/1.3 ${serif}`, margin: 0}}>
          <Marker text={excerpt} highlight={card.highlight} progress={progress} color="#ffe45a" />
        </p>
        {card.photo && <figure style={{margin: 0, background: "#d9f1f5", padding: "0.8cqh", minWidth: 0}}>
          <Img src={imageUrl(card.photo.src)} alt="" style={{display: "block", width: "100%", height: "16cqh", objectFit: "cover"}} />
        </figure>}
      </div>
      <footer style={{...meta, borderTop: rule, paddingTop: "1.25cqh", display: "grid", gap: "0.45cqh"}}>
        <div>Wikipedia · CC BY-SA 4.0 · {card.title}</div>
        {card.photo && <PhotoCredit photo={card.photo} />}
      </footer>
    </article>
  </Frame>;
}

const segments = new Intl.Segmenter(undefined, {granularity: "grapheme"});

export function typedQuery(card: Pick<Search, "query" | "start">, t: number): string {
  const letters = Array.from(segments.segment(card.query), entry => entry.segment);
  const typing = Math.min(card.start, 1.55);
  if (t >= card.start || !typing) return card.query;
  const progress = Math.max(0, (t - (card.start - typing)) / typing);
  return letters.slice(0, Math.floor(letters.length * progress)).join("");
}

function Magnifier({small = false}: {small?: boolean}) {
  const size = small ? "2.05cqh" : "3.5cqh";
  return <span aria-hidden style={{width: size, height: size, border: "0.31cqh solid currentColor",
    borderRadius: "50%", display: "inline-block", position: "relative", flexShrink: 0, marginRight: "0.65cqh"}}>
    <span style={{position: "absolute", width: "0.9cqh", height: "0.28cqh", background: "currentColor",
      bottom: "-0.35cqh", right: "-0.65cqh", transform: "rotate(45deg)"}} />
  </span>;
}

export function SearchGraphic({card, t, ...frame}: {card: Search; t: number; theme: Theme; duration: number}) {
  const suggestions = searchSuggestions(card);
  const typing = t < card.start;
  return <Frame {...frame} t={t} background="linear-gradient(137deg, #62c8ff, #b0e6ff 56%, #8f9bff)">
    <div style={{width: "100%", maxWidth: "72cqw", justifySelf: "center", display: "grid", gap: "1.5cqh"}}>
      <div style={{display: "flex", alignItems: "center", gap: "1.3cqw", background: "white", borderRadius: "5cqh",
        border: "0.32cqh solid #287bd7", padding: "1.7cqh 1.9cqw", minHeight: "8.7cqh", boxSizing: "border-box",
        boxShadow: "0 1cqh 4cqh #2155a835"}}>
        <Magnifier />
        <div dir="auto" style={{...copy, fontSize: "calc(var(--evidence-unit) * 4.4)", fontWeight: 600, minWidth: 0}}>
          {typedQuery(card, t)}{typing && <span aria-hidden style={{display: "inline-block", width: "0.24cqh",
            height: "3.6cqh", marginInline: "0.17em", verticalAlign: "-0.15em", background: "#125fc9",
            opacity: Math.floor(t * 5) % 2 ? 0.32 : 1}} />}
        </div>
      </div>
      <div style={{overflow: "hidden", background: "#f1f9ff", borderRadius: "2.4cqh",
        opacity: ease("out", (t - card.start) / SEARCH_ROW_IN), boxShadow: "0 1cqh 3.3cqh #2155a82e"}}>
        {suggestions.map((row, i) => {
          const p = ease("out", (t - card.start - i * SEARCH_STAGGER) / SEARCH_ROW_IN);
          return <div key={i} style={{display: "flex", alignItems: "center", gap: "1.2cqw", padding: "0.75cqh 1.9cqw",
            minHeight: "6cqh", boxSizing: "border-box", borderTop: i ? rule : undefined, opacity: p,
            transform: `translateY(${(1 - p) * -1.2}cqh)`, color: "#214c80"}}>
            <Magnifier small />
            <span dir="auto" style={{...copy, fontSize: "calc(var(--evidence-unit) * 3.05)", color: ink, minWidth: 0}}>{row}</span>
          </div>;
        })}
      </div>
    </div>
  </Frame>;
}

export function HeadlineGraphic({card, t, ...frame}: {card: Headline; t: number; theme: Theme; duration: number}) {
  if (card.style === "cover" || card.style === "front") return <TableCoverGraphic card={card} t={t} {...frame} />;
  const print = card.style === "print";
  const progress = ease("inOut", (t - card.start) / (card.highlight ? EVIDENCE_SWEEP : EVIDENCE_REVEAL));
  return <Frame {...frame} t={t} progress={progress}
    background={print ? "radial-gradient(ellipse at 38% 28%, #4a3426, #1d140e 62%, #0b0705)" : "radial-gradient(ellipse at 38% 28%, #1c3a5c, #0b1a2c 62%, #040a12)"}>
    <article style={{background: print ? "#fff7e3" : "#f8fcff", padding: "3.45cqh 3.1cqw", display: "grid",
      gap: "2.1cqh", borderRadius: print ? 0 : "2.8cqh", borderTop: print ? "0.8cqh solid #8d292b" : "0.8cqh solid #166e9a",
      boxShadow: "0 2cqh 6cqh #000b, 0 0 0 0.15cqh #ffffff14"}}>
      <header style={{display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "1cqw",
        borderBottom: print ? "0.6cqh double #985751" : rule, paddingBottom: "1.1cqh"}}>
        <div dir="auto" style={{...copy, font: `700 calc(var(--evidence-unit) * 3.55)/1.1 ${print ? serif : sans}`}}>{card.outlet}</div>
        <div dir="auto" style={{...meta, textAlign: "end"}}>
          {card.date}
          {card.retrospective && <span style={{display: "block", fontSize: "calc(var(--evidence-unit) * 1.45)",
            letterSpacing: "0.08em", marginTop: "0.35cqh"}}>RETROSPECTIVE</span>}
        </div>
      </header>
      <h1 dir="auto" style={{...copy, margin: 0, font: `700 calc(var(--evidence-unit) * ${print ? 6.65 : 6.15})/1.08 ${print ? serif : sans}`,
        opacity: card.highlight ? 1 : progress, transform: card.highlight ? undefined : `translateY(${(1 - progress) * 1.1}cqh)`}}>
        {card.highlight ? <Marker text={card.headline} highlight={card.highlight} progress={progress} color="#ff9c93" /> : card.headline}
      </h1>
      {card.dek && <p dir="auto" style={{...copy, margin: 0, font: `400 calc(var(--evidence-unit) * 3.25)/1.23 ${print ? serif : sans}`,
        color: "#34465f", opacity: card.highlight ? 1 : progress}}>{card.dek}</p>}
    </article>
  </Frame>;
}

const counts = new Intl.NumberFormat("en", {notation: "compact"});

export function PostGraphic({card, t, ...frame}: {card: Post; t: number; theme: Theme; duration: number}) {
  const progress = ease("out", (t - card.start) / EVIDENCE_REVEAL);
  const initials = card.name.split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  return <Frame {...frame} t={t} progress={progress} background="linear-gradient(130deg, #82dbc8, #b6f1d1 60%, #98d8ff)">
    <article style={{background: "#f8fffc", padding: "3.2cqh 3.1cqw", borderRadius: "2.8cqh", display: "grid",
      gap: "2.15cqh", boxShadow: "0 1.6cqh 5cqh #18655538", border: "0.18cqh solid #76bcb1"}}>
      <header style={{display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", alignItems: "center", gap: "1.15cqw"}}>
        <div aria-hidden style={{width: "7.45cqh", aspectRatio: "1", borderRadius: "50%", background: "#145f57",
          color: "white", display: "grid", placeItems: "center", fontSize: "calc(var(--evidence-unit) * 3)", fontWeight: 700, overflow: "hidden"}}>
          {card.portrait ? <Img src={imageUrl(card.portrait.src)} alt=""
            style={{width: "100%", height: "100%", objectFit: "cover"}} /> : initials}
        </div>
        <div>
          <div dir="auto" style={{...copy, fontSize: "calc(var(--evidence-unit) * 3.55)", fontWeight: 700}}>{card.name}</div>
          <div dir="auto" style={meta}>{card.handle && `${card.handle} · `}{card.date}</div>
        </div>
      </header>
      <blockquote dir="auto" style={{...copy, margin: 0, paddingInlineStart: "1.5cqw", borderInlineStart: "0.55cqh solid #18a391",
        font: `400 calc(var(--evidence-unit) * 4.65)/1.21 ${sans}`, opacity: progress, transform: `translateY(${(1 - progress) * 1.1}cqh)`}}>
        {card.text}
      </blockquote>
      {(card.replies !== undefined || card.likes !== undefined || card.portrait) &&
        <footer style={{...meta, borderTop: rule, paddingTop: "1.1cqh", display: "grid", gap: "0.45cqh"}}>
          {(card.replies !== undefined || card.likes !== undefined) && <div style={{display: "flex", gap: "2.4cqw", opacity: progress}}>
            {card.replies !== undefined && <span>{counts.format(card.replies)} {card.replies === 1 ? "reply" : "replies"}</span>}
            {card.likes !== undefined && <span>{counts.format(card.likes)} {card.likes === 1 ? "like" : "likes"}</span>}
          </div>}
          {card.portrait && <PhotoCredit photo={card.portrait} />}
        </footer>}
    </article>
  </Frame>;
}
