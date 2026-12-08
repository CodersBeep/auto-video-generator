/**
 * Mood grades: the colour and light of a whole scene, chosen by the director from the line and the story moment.
 * Most of the reference is dark indigo, purple or near-black with warm light glowing from inside the picture, so
 * a mood is more than a time of day: it sets how the sky, the ground and the figures are tinted, where the
 * glow sits and how strong the vignette and paper grain are. Nothing here names a story; every myth uses the same set.
 */
export const MOODS = ["day", "dawn", "dusk", "night", "cosmic", "sacred", "dread"] as const;
export type Mood = typeof MOODS[number];

/** Light layers the director can switch on for a scene. */
export const LIGHTS = ["cone", "rays", "ground-glow", "haze-bands"] as const;
export type LightLayer = typeof LIGHTS[number];

export type Grade = {
  /** Multiplied over the picture from the top of the frame down: sky, horizon, ground. */
  sky: string; horizon: string; ground: string;
  /** How strongly the tint is laid on (0 none .. 1 full multiply). */
  tint: number;
  /** Saturation lift over the whole finished frame (1 = none). */
  vibrance: number;
  /** The warm (or cold) light that seems to come from inside the scene. */
  glow: string; glowStrength: number;
  /** How the figures are lit: a multiply tint that keeps them brighter than the set, and the rim colour. */
  figure: string; rim: string;
  vignette: string; vignetteStrength: number; grain: number;
  /** Mist colour for the haze bands between depth layers. */
  haze: string; hazeStrength: number;
  /** Light layers that go with the mood when the director names none. */
  lights: LightLayer[];
};

// Each mood keeps the art's own colour: the multiply tints are light, saturated colours laid on at `tint`
// strength, so walls, cloth and sky keep their shade and the picture stays bright. The reference channels
// (Sanatan Lore, Knowledge Stream) are high-key even at night: night is royal blue with gold lamp light, never
// grey-purple or black. `vibrance` is a saturation lift over the whole frame. Dread stays the darkest.
export const GRADES: Record<Mood, Grade> = {
  day: {sky: "#fff7ec", horizon: "#fff0d6", ground: "#fff3e2", tint: 0.5, glow: "#ffd98a", glowStrength: 0.22,
    figure: "#ffffff", rim: "#fff1cf", vignette: "#3a2410", vignetteStrength: 0.16, grain: 0.025,
    haze: "#fff0d8", hazeStrength: 0.07, vibrance: 1.22, lights: ["ground-glow"]},
  dawn: {sky: "#c4b2f4", horizon: "#ffc49a", ground: "#f4d2c4", tint: 0.7, glow: "#ffc487", glowStrength: 0.45,
    figure: "#fff0e8", rim: "#ffd7a0", vignette: "#3a1a3a", vignetteStrength: 0.22, grain: 0.03,
    haze: "#f0b0a8", hazeStrength: 0.07, vibrance: 1.25, lights: ["ground-glow", "haze-bands"]},
  dusk: {sky: "#b48ee8", horizon: "#ffae78", ground: "#e8b4bc", tint: 0.72, glow: "#ffa860", glowStrength: 0.5,
    figure: "#fde7e0", rim: "#ffc48a", vignette: "#2a1240", vignetteStrength: 0.26, grain: 0.03,
    haze: "#c07098", hazeStrength: 0.07, vibrance: 1.25, lights: ["ground-glow", "haze-bands"]},
  night: {sky: "#5a72f0", horizon: "#7a8af4", ground: "#8e9cf2", tint: 0.85, glow: "#ffc070", glowStrength: 0.62,
    figure: "#e4e6fb", rim: "#ffd29c", vignette: "#060a30", vignetteStrength: 0.32, grain: 0.03,
    haze: "#3a4ab8", hazeStrength: 0.07, vibrance: 1.3, lights: ["cone", "ground-glow", "haze-bands"]},
  cosmic: {sky: "#8a64f2", horizon: "#9a7cf4", ground: "#a88ef0", tint: 0.82, glow: "#d4b0ff", glowStrength: 0.55,
    figure: "#ece4ff", rim: "#d9bfff", vignette: "#10063a", vignetteStrength: 0.32, grain: 0.03,
    haze: "#5a3ab8", hazeStrength: 0.07, vibrance: 1.3, lights: ["cone", "haze-bands"]},
  sacred: {sky: "#ffe2b4", horizon: "#ffd294", ground: "#fadcc2", tint: 0.62, glow: "#ffd070", glowStrength: 0.6,
    figure: "#fff6ea", rim: "#fff0b8", vignette: "#3a1e08", vignetteStrength: 0.2, grain: 0.03,
    haze: "#ffd8a0", hazeStrength: 0.07, vibrance: 1.25, lights: ["rays", "cone", "ground-glow"]},
  dread: {sky: "#8a5cba", horizon: "#e07488", ground: "#a874a8", tint: 0.85, glow: "#ff6a4a", glowStrength: 0.5,
    figure: "#fbe9ee", rim: "#ffa27a", vignette: "#14041a", vignetteStrength: 0.42, grain: 0.04,
    haze: "#5a2a5a", hazeStrength: 0.08, vibrance: 1.18, lights: ["haze-bands", "ground-glow"]},
};

/** The light layers a scene shows: the director's list, else the mood's own. */
export function lightsOf(setting: {mood?: Mood; lights?: readonly LightLayer[]}): readonly LightLayer[] {
  return setting.lights ?? (setting.mood ? GRADES[setting.mood].lights : []);
}
