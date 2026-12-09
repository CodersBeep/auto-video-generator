/**
 * How a hand holds a weapon or a long tool, so the thing moves with the arm instead of standing upright beside it.
 *
 * Each wielded kind says where along its drawing the hand closes (`at`, a share of its height up from its base),
 * which way its business end points in the drawing (`tip`), and how it rests: a blade or a club, held with the arm
 * hanging, points up and forward (`rest` -150); a spear or a staff stands upright (`rest` -180). Raised or extended,
 * the weapon continues the line of the forearm, so a swing sweeps it through the arc and a thrust points it at the
 * target. Angles are in the actor's own frame: 0 is the way it faces, 90 is straight down.
 */
import type {Point} from "./layout";

/**
 * `rest`: the direction the weapon settles to in a lowered hand. `from` and `span`: the forearm angle where it starts
 * settling (above it the weapon simply continues the forearm) and how many degrees lower it has fully settled.
 */
export type Wield = {at: number; tip: "up" | "down"; rest: number; from: number; span: number};

// A blade or club in a lowered hand points up and forward, ready; raised or extended it continues the arm.
const BLADE: Omit<Wield, "at" | "tip"> = {rest: -60, from: 20, span: 70};
// A pole stands upright in any hand below the head; strikes and throws aim it themselves (wieldTransform's `aim`).
const POLE: Omit<Wield, "at" | "tip"> = {rest: -90, from: -75, span: 45};

export const WIELD: Record<string, Wield> = {
  sword: {at: 0.91, tip: "down", ...BLADE},
  mace: {at: 0.1, tip: "up", ...BLADE},
  hammer: {at: 0.18, tip: "up", ...BLADE},
  "forge-hammer": {at: 0.2, tip: "up", ...BLADE},
  club: {at: 0.14, tip: "up", ...BLADE},
  parashu: {at: 0.2, tip: "up", ...BLADE},
  spear: {at: 0.42, tip: "up", ...POLE},
  trident: {at: 0.38, tip: "up", ...POLE},
  trishul: {at: 0.38, tip: "up", ...POLE},
  bident: {at: 0.38, tip: "up", ...POLE},
  staff: {at: 0.45, tip: "up", ...POLE},
  thyrsus: {at: 0.4, tip: "up", ...POLE},
  torch: {at: 0.22, tip: "up", ...POLE},
};

/** Long pointed things fly point first; everything else tumbles when thrown. */
export const POINTED = new Set(["spear", "trident", "trishul", "bident", "arrow", "sword", "staff", "thyrsus"]);

const DEG = Math.PI / 180;

/** The weapon's direction in the actor's frame, from the forearm's direction in the same frame (degrees). */
export function weaponAngle(forearm: number, wield: Pick<Wield, "rest" | "from" | "span">): number {
  // 0 while the forearm is raised past `from`, 1 once it is `span` degrees lower.
  const f = normalise(forearm);
  const settled = Math.min(1, Math.max(0, (f - wield.from) / wield.span));
  // Turn the short way round; a half turn (hanging straight down to upright) goes through the front.
  const delta = normalise(wield.rest - f);
  return normalise(f + (delta === 180 ? -180 : delta) * settled);
}

/**
 * Where a wielded prop's base goes and how far it tilts, given the hand and elbow on stage. The prop is drawn
 * standing on its base and rotates about it (Scene.tsx propTransform), so the base is set back from the hand by
 * the grip's distance along the weapon.
 */
export function wieldTransform(wield: Wield, hand: Point, elbow: Point, facing: 1 | -1, height: number,
                               aim?: {to: "follow" | number; amount: number}): {x: number; base: number; tilt: number} {
  // The forearm in the actor's frame: mirrored for an actor facing left.
  const forearm = Math.atan2(hand.y - elbow.y, (hand.x - elbow.x) * facing) / DEG;
  // A blow follows the arm exactly; a throw holds the weapon on the line to the target (an angle in the actor's frame).
  const resting = weaponAngle(forearm, wield);
  const target = aim ? (aim.to === "follow" ? forearm : aim.to) : resting;
  const local = resting + normalise(target - resting) * Math.min(1, Math.max(0, aim?.amount ?? 0));
  const screen = facing === 1 ? local : 180 - local;
  // The drawing points up (-90) or down (90) before it is tilted.
  const tilt = normalise(screen - (wield.tip === "up" ? -90 : 90));
  const grip = -wield.at * height; // the hand's point in the drawing, on its vertical axis
  const radians = tilt * DEG;
  return {x: hand.x + grip * Math.sin(radians), base: hand.y - grip * Math.cos(radians), tilt};
}

/** Tilt for a pointed prop in flight so it points along its path (dx, dy per unit time). */
export function flightTilt(kind: string, dx: number, dy: number, drawnTip: "up" | "down" = WIELD[kind]?.tip ?? "up"): number {
  // The arrow is drawn lying along +x; the rest stand on their base.
  const heading = Math.atan2(dy, dx) / DEG;
  if (kind === "arrow") return heading;
  return normalise(heading - (drawnTip === "up" ? -90 : 90));
}

function normalise(angle: number): number {
  let a = angle % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

/** Where on stage the hand closes on a wielded prop: its grip point, after the tilt. */
export function gripPoint(wield: Wield, prop: {x: number; base: number; tilt: number}, height: number): Point {
  const grip = -wield.at * height, radians = prop.tilt * DEG;
  return {x: prop.x - grip * Math.sin(radians), y: prop.base + grip * Math.cos(radians)};
}
