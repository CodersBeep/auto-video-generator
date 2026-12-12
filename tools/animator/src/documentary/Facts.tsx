import React from "react";
import type {EpisodeSpec, FactsSpec} from "../spec/schema";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {Icon} from "../world/icon";
import {palette} from "../world/palette";
import {SourceTag, arrive, Backdrop, cardArea, DATA_IN, Heading, withAlpha} from "./kit";

export function FactsGraphic({facts, episode, theme, t, width, height}: {facts: FactsSpec; episode: EpisodeSpec;
  theme: Theme; t: number; width: number; height: number}) {
  const px = scaled(height);
  const c = theme.palette;
  const area = cardArea(theme, width / (height / 1080), true);
  const row = Math.min(210, area.height / facts.items.length);
  const first = area.top + (area.height - row * facts.items.length) / 2;  // the list sits in the middle of the card
  const font = fontStack(theme, "text");
  return <Backdrop theme={theme}>
    <Heading text={facts.heading} theme={theme} t={t} height={height}
      size={Math.min(54, area.width / (facts.heading.length * 1.12))} />
    {facts.items.map((item, index) => {
      const shown = arrive(t, item.start, DATA_IN);
      if (shown <= 0) return null;
      const icon = item.icon && episode.icons[item.icon];
      return <div key={index} style={{position: "absolute", left: px(area.left), top: px(first + row * index),
        width: px(area.width), height: px(row), display: "flex", alignItems: "center", gap: px(28),
        borderTop: `1px solid ${withAlpha(c.accent, 0.32)}`, opacity: shown,
        transform: `translateX(${px(24 * (1 - shown))}px)`}}>
        <div style={{width: px(84), height: px(84), flex: "0 0 auto", display: "grid", placeItems: "center",
          border: `1px solid ${c.accent}`, borderRadius: "50%", color: c.accent, fontFamily: font,
          fontSize: px(40), fontWeight: 700, lineHeight: 1}}>
          {icon ? <svg viewBox="-60 -124 120 128" width={px(56)} height={px(58)}>
            <Icon svg={icon} p={palette(episode.palette)} size={108} t={t} />
          </svg> : index + 1}
        </div>
        <div style={{color: c.ink, fontFamily: font, fontSize: px(Math.min(60, row * 0.36)),
          fontWeight: 600, lineHeight: 1.13, overflowWrap: "anywhere", paddingRight: px(28)}}>{item.text}</div>
      </div>;
    })}
    <SourceTag text={facts.source_tag} theme={theme} height={height} />
  </Backdrop>;
}
