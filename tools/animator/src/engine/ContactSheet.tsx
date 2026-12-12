/**
 * A page of the contact sheet (stage 7 quality gate): the stills of an episode in a grid, each captioned with its
 * place in the video, the beat it belongs to and what it shows. A still whose text crosses the safe area gets a red
 * frame and the first problem under it. render.ts sheet renders the stills, then one ContactSheet per page.
 */
import React from "react";
import {AbsoluteFill, Img, staticFile} from "remotion";

export const TILE = {width: 480, height: 270};
export const COLUMNS = 5;
export const ROWS = 6;
const GAP = 18;
const CAPTION = 62;
const HEADER = 96;
const INK = "#efe6d6";
const MUTED = "#a99f92";
const FAULT = "#e0473a";

export type SheetTile = {src: string; number: number; clock: string; beat: string; chapter: string; kind: string;
  problems: string[]};
export type SheetProps = {title: string; page: number; pages: number; tiles: SheetTile[]; problems: number};

export function sheetSize(tiles: number): {width: number; height: number} {
  const rows = Math.max(1, Math.ceil(tiles / COLUMNS));
  return {width: GAP + COLUMNS * (TILE.width + GAP), height: HEADER + rows * (TILE.height + CAPTION + GAP) + GAP};
}

const font = "Oswald, 'DejaVu Sans', sans-serif";

export function ContactSheet({title, page, pages, tiles, problems}: SheetProps) {
  return (
    <AbsoluteFill style={{background: "#17141a", fontFamily: font, color: INK}}>
      <div style={{position: "absolute", left: GAP, top: 26, right: GAP, display: "flex", alignItems: "baseline",
        justifyContent: "space-between"}}>
        <div style={{fontSize: 40, letterSpacing: 1}}>{title}</div>
        <div style={{fontSize: 26, color: problems ? FAULT : MUTED}}>
          {problems ? `${problems} still${problems === 1 ? "" : "s"} with text outside the safe area · ` : ""}
          page {page} of {pages}
        </div>
      </div>
      {tiles.map((tile, i) => {
        const left = GAP + (i % COLUMNS) * (TILE.width + GAP);
        const top = HEADER + Math.floor(i / COLUMNS) * (TILE.height + CAPTION + GAP);
        const fault = tile.problems.length > 0;
        return (
          <div key={tile.src} style={{position: "absolute", left, top, width: TILE.width}}>
            <Img src={staticFile(tile.src)} style={{width: TILE.width, height: TILE.height, display: "block",
              outline: fault ? `4px solid ${FAULT}` : "1px solid #3a343d"}} />
            <div style={{display: "flex", justifyContent: "space-between", fontSize: 21, marginTop: 6, whiteSpace: "nowrap"}}>
              <span>{tile.number} · {tile.clock} · {tile.beat}</span>
              <span style={{color: MUTED, overflow: "hidden", textOverflow: "ellipsis", marginLeft: 10}}>{tile.kind}</span>
            </div>
            <div style={{fontSize: 17, color: fault ? FAULT : MUTED, whiteSpace: "nowrap", overflow: "hidden",
              textOverflow: "ellipsis"}}>{fault ? tile.problems[0] : tile.chapter || " "}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
