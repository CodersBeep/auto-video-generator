import React from "react";
import {AbsoluteFill} from "remotion";
import type {SceneSpec} from "../spec/schema";

type SceneTime = SceneSpec["setting"]["time"];

const GOLDEN = {tint: "linear-gradient(155deg, #ffc38e, #d695b5)", strength: 0.24};
const GRADES: Record<SceneTime, {tint: string; strength: number; desaturation?: number; shadowLift?: number}> = {
  day: {tint: "#ffe2bc", strength: 0.08},
  dawn: GOLDEN,
  dusk: GOLDEN,
  night: {tint: "#92b6eb", strength: 0.23, desaturation: 0.24, shadowLift: 0.09},
};

export function gradeForTime(time: SceneTime) {
  return GRADES[time];
}

export function Finish({time}: {time: SceneTime}) {
  const grade = gradeForTime(time);
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      {grade.desaturation && <AbsoluteFill style={{backgroundColor: "#808080", mixBlendMode: "saturation",
        opacity: grade.desaturation}} />}
      <AbsoluteFill style={{background: grade.tint, mixBlendMode: "soft-light", opacity: grade.strength}} />
      {grade.shadowLift && <AbsoluteFill style={{backgroundColor: "#536c91", opacity: grade.shadowLift}} />}
      <AbsoluteFill style={{background: "linear-gradient(180deg, rgba(0,0,0,0.03), transparent 24%, transparent 78%, rgba(0,0,0,0.06))"}} />
    </AbsoluteFill>
  );
}
