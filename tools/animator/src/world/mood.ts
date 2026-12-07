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

// Each mood keeps its colour but stays clean: the multiply tints are mid-tones, not near-black, so every layer keeps
// its own shade and the moon or sun stays visible, and light grain, thin haze and a moderate vignette keep the
// picture from turning into one murky tone. Dread stays the darkest.
export const GRADES: Record<Mood, Grade> = {
  day: {sky: "#e6e2f6", horizon: "#ffdcae", ground: "#f0d6b2", glow: "#ffd98a", glowStrength: 0.22,
    figure: "#ffffff", rim: "#fff1cf", vignette: "#3a2410", vignetteStrength: 0.28, grain: 0.03,
    haze: "#ffe9c8", hazeStrength: 0.1, lights: ["ground-glow"]},
  dawn: {sky: "#6258a0", horizon: "#f0a070", ground: "#8e7a98", glow: "#ffc487", glowStrength: 0.5,
    figure: "#fff0e8", rim: "#ffd7a0", vignette: "#2a1226", vignetteStrength: 0.35, grain: 0.04,
    haze: "#8a5a7a", hazeStrength: 0.08, lights: ["ground-glow", "haze-bands"]},
  dusk: {sky: "#6a4e9a", horizon: "#f09a6a", ground: "#9a7a9e", glow: "#ffa860", glowStrength: 0.55,
    figure: "#fde7e0", rim: "#ffc48a", vignette: "#140a26", vignetteStrength: 0.4, grain: 0.04,
    haze: "#6a3a64", hazeStrength: 0.09, lights: ["ground-glow", "haze-bands"]},
  night: {sky: "#4a58a8", horizon: "#5664b2", ground: "#6a72b8", glow: "#ffb868", glowStrength: 0.62,
    figure: "#d9dcf7", rim: "#ffd29c", vignette: "#02030e", vignetteStrength: 0.55, grain: 0.04,
    haze: "#2a3270", hazeStrength: 0.08, lights: ["cone", "ground-glow", "haze-bands"]},
  cosmic: {sky: "#4a3a92", horizon: "#5a4aa0", ground: "#6a5aa8", glow: "#c7a2ff", glowStrength: 0.55,
    figure: "#e3d9ff", rim: "#d9bfff", vignette: "#04010f", vignetteStrength: 0.55, grain: 0.04,
    haze: "#3a2678", hazeStrength: 0.08, lights: ["cone", "haze-bands"]},
  sacred: {sky: "#4a4a8a", horizon: "#7a5a8a", ground: "#6e5e8a", glow: "#ffd070", glowStrength: 0.7,
    figure: "#fff4e6", rim: "#fff0b8", vignette: "#0c0620", vignetteStrength: 0.45, grain: 0.04,
    haze: "#43306a", hazeStrength: 0.08, lights: ["rays", "cone", "ground-glow"]},
  dread: {sky: "#3e2650", horizon: "#7a3a5e", ground: "#5e4266", glow: "#ff6a4a", glowStrength: 0.5,
    figure: "#fbe9ee", rim: "#ffa27a", vignette: "#050105", vignetteStrength: 0.65, grain: 0.05,
    haze: "#3a1a3a", hazeStrength: 0.1, lights: ["haze-bands", "ground-glow"]},
};

/** The light layers a scene shows: the director's list, else the mood's own. */
export function lightsOf(setting: {mood?: Mood; lights?: readonly LightLayer[]}): readonly LightLayer[] {
  return setting.lights ?? (setting.mood ? GRADES[setting.mood].lights : []);
}
