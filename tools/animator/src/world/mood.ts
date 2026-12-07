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

export const GRADES: Record<Mood, Grade> = {
  day: {sky: "#f4f1ff", horizon: "#fff6e4", ground: "#ffffff", glow: "#ffe6a8", glowStrength: 0.18,
    figure: "#ffffff", rim: "#fff1cf", vignette: "#3a2410", vignetteStrength: 0.22, grain: 0.07,
    haze: "#fff3d8", hazeStrength: 0.12, lights: []},
  dawn: {sky: "#8d79b8", horizon: "#ffd2a2", ground: "#e3c7d3", glow: "#ffc487", glowStrength: 0.42,
    figure: "#fff0e8", rim: "#ffd7a0", vignette: "#3a1a2e", vignetteStrength: 0.36, grain: 0.1,
    haze: "#ffd9bf", hazeStrength: 0.22, lights: ["ground-glow", "haze-bands"]},
  dusk: {sky: "#463a86", horizon: "#f3a98a", ground: "#b4a3cc", glow: "#ffb070", glowStrength: 0.46,
    figure: "#fde7e0", rim: "#ffc48a", vignette: "#1a1030", vignetteStrength: 0.45, grain: 0.11,
    haze: "#d9a6c4", hazeStrength: 0.24, lights: ["ground-glow", "haze-bands"]},
  night: {sky: "#262d6c", horizon: "#5663b4", ground: "#a2a6da", glow: "#ffbf78", glowStrength: 0.5,
    figure: "#d9dcf7", rim: "#ffd29c", vignette: "#05061a", vignetteStrength: 0.62, grain: 0.14,
    haze: "#6d77c4", hazeStrength: 0.26, lights: ["cone", "ground-glow", "haze-bands"]},
  cosmic: {sky: "#241565", horizon: "#5f36a0", ground: "#8d75c8", glow: "#c7a2ff", glowStrength: 0.5,
    figure: "#e3d9ff", rim: "#d9bfff", vignette: "#08031c", vignetteStrength: 0.62, grain: 0.14,
    haze: "#7a55c0", hazeStrength: 0.3, lights: ["cone", "haze-bands"]},
  sacred: {sky: "#9a5a96", horizon: "#ffe3a6", ground: "#ecc8c4", glow: "#ffe08a", glowStrength: 0.6,
    figure: "#fff4e6", rim: "#fff0b8", vignette: "#3c1630", vignetteStrength: 0.4, grain: 0.1,
    haze: "#ffd6b8", hazeStrength: 0.22, lights: ["rays", "cone", "ground-glow"]},
  dread: {sky: "#3a1a42", horizon: "#9a3a52", ground: "#8f7aa0", glow: "#ff6a4a", glowStrength: 0.4,
    figure: "#fbe9ee", rim: "#ffa27a", vignette: "#0a020a", vignetteStrength: 0.72, grain: 0.16,
    haze: "#7a3a5c", hazeStrength: 0.3, lights: ["haze-bands", "ground-glow"]},
};

/** The light layers a scene shows: the director's list, else the mood's own. */
export function lightsOf(setting: {mood?: Mood; lights?: readonly LightLayer[]}): readonly LightLayer[] {
  return setting.lights ?? (setting.mood ? GRADES[setting.mood].lights : []);
}
