import React from "react";
import {AbsoluteFill} from "remotion";
import {ease} from "../engine/ease";
import {fontStack, px as scaled, type Theme} from "../theme/themes";
import {LogoMark} from "./Series";
import {FittedText} from "./CinematicType";

/** Seconds of end-screen space the compiler leaves after the closing line (tools/stickman/episode_packaging.py). */
export const END_SCREEN = 7.0;

/** Where YouTube's end-screen elements go, as fractions of the frame: a 16:9 video on the left, the subscribe
 *  circle on the right. The picture is kept clear there so the elements sit on calm ground. */
export const END_SLOTS = {video: {x: 0.08, y: 0.31, w: 0.42}, subscribe: {cx: 0.72, cy: 0.5, d: 0.135}} as const;

/** When the closing line gives way to the end-screen space: the voice's end, or 2.5 s in when it is not timed. */
export const endScreenAt = (endAt: number | undefined, duration: number) =>
  endAt ?? Math.max(1.5, Math.min(2.5, duration - END_SCREEN));

/**
 * The ending (wave 3 E2): the closing line over the strongest picture of the video, held still and pushing in, then
 * the picture sinks back (blurred and darker) and leaves clear space for YouTube's end-screen elements: a "watch
 * next" frame on the left and the channel mark on the right, where the video and subscribe elements go.
 */
export function EndScreenGraphic({title, picture, t, duration, endAt, theme, width, height, series}: {title: string;
  picture: React.ReactNode; t: number; duration: number; endAt?: number; theme: Theme; width: number; height: number;
  series?: {name?: string; channel?: string}}) {
  const px = scaled(height);
  const at = endScreenAt(endAt, duration);
  const line = ease("out", t / 0.5) * (1 - ease("out", (t - at) / 0.4));
  const sink = ease("inOut", (t - at) / 0.8);
  const slots = ease("out", (t - at - 0.3) / 0.6);
  const {video, subscribe} = END_SLOTS;
  const gold = theme.palette.accent;
  return <AbsoluteFill data-end-screen style={{background: "#0b0908", overflow: "hidden"}}>
    {picture && <AbsoluteFill style={{transform: `scale(${1.04 + 0.05 * ease("inOut", t / duration)})`,
      filter: `brightness(${0.62 - 0.3 * sink}) blur(${16 * sink}px) saturate(${1 - 0.3 * sink})`}}>{picture}</AbsoluteFill>}
    <AbsoluteFill style={{background: "radial-gradient(ellipse at 50% 55%, transparent 30%, #000000b0 100%)"}} />
    <AbsoluteFill style={{justifyContent: "flex-end", alignItems: "center", paddingBottom: height * 0.16, opacity: line}}>
      <div data-end-line style={{color: "#fff", textShadow: `0 4px ${px(30)}px #000000e0`,
        transform: `translateY(${px(18) * (1 - ease("out", t / 0.5))}px)`}}>
        <FittedText copy={title} font={fontStack(theme, "display")} size={px(84)} width={width * 0.78}
          height={height * 0.3} wrap />
      </div>
    </AbsoluteFill>
    <div style={{position: "absolute", inset: 0, opacity: slots}}>
      <div style={{position: "absolute", left: width * video.x, top: height * video.y - px(64), fontFamily:
        fontStack(theme, "figures"), fontWeight: 700, fontSize: px(40), letterSpacing: "0.18em", color: gold}}>WATCH NEXT</div>
      <div data-end-slot="video" style={{position: "absolute", left: width * video.x, top: height * video.y,
        width: width * video.w, height: width * video.w * 9 / 16, borderRadius: px(14),
        border: `${px(3)}px solid #ffffff38`, background: "#00000040"}} />
      <div data-end-slot="subscribe" style={{position: "absolute", left: width * (subscribe.cx - subscribe.d / 2),
        top: height * subscribe.cy - width * subscribe.d / 2, width: width * subscribe.d, height: width * subscribe.d,
        borderRadius: "50%", border: `${px(3)}px solid ${gold}80`, display: "flex", alignItems: "center",
        justifyContent: "center"}}>
        <LogoMark theme={theme} size={width * subscribe.d * 0.62} draw={slots} glow={false} />
      </div>
      <div style={{position: "absolute", left: width * (subscribe.cx - 0.15), width: width * 0.3,
        top: height * subscribe.cy + width * subscribe.d / 2 + px(26), textAlign: "center",
        fontFamily: fontStack(theme, "display"), fontWeight: 700, fontSize: px(44), color: "#fff"}}>
        {series?.name ? `More ${series.name}` : "Subscribe"}
        {series?.channel && <div style={{marginTop: px(8), fontFamily: fontStack(theme, "text"), fontWeight: 500,
          fontSize: px(30), letterSpacing: "0.06em", color: "#ffffffb0"}}>{series.channel}</div>}
      </div>
    </div>
  </AbsoluteFill>;
}
