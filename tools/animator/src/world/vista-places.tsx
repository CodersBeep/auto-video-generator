import type {Band, Landmark, VistaSpec} from "./vista";

/**
 * The library's outdoor places in the cinematic style (approved 2026-12-08): each is a sky, two or three silhouette
 * bands, one or two landmarks that say where we are, and open ground. Bands are written for a horizon at y 470 and
 * shifted to each place's own ground when drawn. A `description` here replaces the catalogue's, so the director is
 * never told about props the new drawing no longer has.
 */
export type PlaceVista = Omit<VistaSpec, "id" | "ground" | "horizon"> & {horizon?: number; description?: string};

const B = (depth: number, near: number, base: number, height: number, peaks: number, more: Partial<Band> = {}): Band =>
  ({depth, near, base, height, peaks, ...more});
const M = (kind: Landmark["kind"], x: number, size: number, more: Partial<Landmark> = {}): Landmark => ({kind, x, size, ...more});

// Common horizons.
const hills = (marks: Landmark[] = [], near: Landmark[] = []): Band[] => [
  B(0.12, 0.12, 470, 80, 4), B(0.3, 0.4, 500, 46, 8, {marks}), ...(near.length ? [B(0.55, 0.72, 560, 24, 6, {marks: near})] : [])];
const ranges = (snow = false, marks: Landmark[] = []): Band[] => [
  B(0.12, 0.12, 480, 170, 5, {sharp: true, snow}), B(0.3, 0.42, 510, 90, 7, {sharp: true, snow, marks}), B(0.55, 0.7, 560, 30, 6)];
const dunes = (marks: Landmark[] = []): Band[] => [B(0.12, 0.1, 480, 40, 3), B(0.3, 0.35, 510, 36, 4, {marks}), B(0.55, 0.6, 560, 22, 3)];
const heaven = (marks: Landmark[]): Band[] => [B(0.2, 0.15, 480, 0, 1, {clouds: true}), B(0.32, 0.25, 500, 10, 3, {marks}), B(0.5, 0.2, 545, 0, 1, {clouds: true})];

export const PLACE_VISTAS: Record<string, PlaceVista> = {
  // --- Indian -------------------------------------------------------------------------------------------------------
  "hindu-temple": {sunX: 1000, motes: "dust", groundKind: "stone", bands: [B(0.12, 0.12, 470, 70, 4),
    B(0.4, 0.62, 560, 10, 4, {marks: [M("shikhara", 420, 230), M("torana", 760, 110), M("flag", 900, 90)]})],
    description: "Hindu temple courtyard: a tall shikhara tower and a carved gateway against a big sky, a flag on its pole"},
  lanka: {sunX: 780, motes: "dust", groundKind: "sand", water: {bottom: 560}, bands: [B(0.12, 0.1, 470, 40, 3),
    B(0.25, 0.3, 470, 14, 5, {marks: [M("dome-city", 640, 90, {gold: true}), M("fort", 330, 50, {gold: true})]})],
    near: [M("palm", -40, 260), M("palm", 1320, 220, {flip: true})],
    description: "a palm-lined shore facing golden Lanka, Ravana's island city of domes and walls across the sea; for the Ramayana"},
  svarga: {sunX: 640, motes: "dust", groundKind: "cloud",
    bands: heaven([M("dome-city", 640, 110, {gold: true}), M("torana", 300, 120, {gold: true}), M("torana", 980, 120, {gold: true})]),
    description: "Svarga, heaven of the Hindu gods (Indra's heaven): golden gates and temple spires on a floor of cloud"},
  "svarga-flat": {sunX: 900, motes: "dust", groundKind: "cloud",
    bands: heaven([M("dome-city", 420, 80, {gold: true}), M("shikhara", 860, 120, {gold: true})])},
  stepwell: {sunX: 980, groundKind: "stone", bands: [B(0.12, 0.12, 470, 60, 4),
    B(0.45, 0.55, 560, 4, 3, {marks: [M("stepwell", 640, 120, {lit: true})]})],
    description: "Open-air Indian stepwell: descending sandstone terraces to a still pool behind the actors, under a wide sky"},
  "snowy-mountain-path": {sunX: 980, motes: "snow", groundKind: "snow", bands: ranges(true, [M("pine", 180, 60), M("pine", 1120, 70)])},
  "chariot-battlefield": {sunX: 1000, motes: "dust", groundKind: "sand", bands: [B(0.12, 0.1, 480, 60, 4, {sharp: true}),
    B(0.3, 0.45, 520, 10, 5, {marks: [M("army", 260, 70), M("army", 1010, 70, {flip: true}), M("flag", 520, 90), M("flag", 760, 90)]})],
    near: [M("wheel", 120, 90), M("wheel", 1180, 70)]},
  "forest-dark": {sky: "night", sunX: 1000, motes: "fireflies", groundKind: "grass", bands: [B(0.15, 0.3, 480, 60, 8),
    B(0.35, 0.6, 520, 20, 6, {marks: [M("pine", 120, 160), M("pine", 260, 200), M("pine", 1020, 190), M("pine", 1160, 150)]})],
    near: [M("trunk", -20, 100), M("trunk", 1300, 100)]},
  "asura-camp": {sky: "infernal", sunX: 950, motes: "embers", groundKind: "ash", bands: [B(0.12, 0.6, 480, 220, 3, {sharp: true}),
    B(0.35, 0.8, 530, 10, 4, {marks: [M("tent", 160, 80), M("tent", 300, 64), M("flag", 380, 100), M("tent", 860, 70), M("tent", 1060, 86), M("flag", 1150, 110)]})]},
  "ghat-festival": {sunX: 820, motes: "fireflies", water: {bottom: 560}, groundKind: "stone",
    bands: [B(0.12, 0.12, 470, 40, 4), B(0.28, 0.45, 470, 14, 6, {marks: [M("shikhara", 300, 90), M("shikhara", 1060, 70)]})],
    near: [M("crowd", 260, 70), M("crowd", 1040, 70, {flip: true})]},
  "milk-ocean": {sunX: 640, motes: "dust", groundKind: "cloud", water: {bottom: 590},
    bands: [B(0.15, 0.1, 470, 0, 1)], groundTone: "#f6f1e6"},
  "mount-meru": {sunX: 1040, motes: "snow", groundKind: "snow", peak: {x: 620, height: 400, width: 380},
    bands: [B(0.2, 0.2, 490, 120, 6, {sharp: true, snow: true}), B(0.45, 0.5, 545, 60, 7, {sharp: true})]},

  // --- Greek --------------------------------------------------------------------------------------------------------
  "ancient-courtyard": {sunX: 1050, motes: "dust", groundKind: "stone", bands: [B(0.12, 0.1, 470, 60, 4),
    B(0.4, 0.35, 560, 4, 3, {marks: [M("greek-temple", 560, 150, {lit: true}), M("column", 120, 160, {lit: true}), M("column", 1150, 150, {lit: true})]})]},
  olympus: {sunX: 980, motes: "dust", groundKind: "stone",
    bands: [B(0.18, 0.15, 480, 0, 1, {clouds: true}), B(0.4, 0.3, 560, 6, 3, {marks: [M("colonnade", 640, 140, {lit: true})]})]},
  "olympus-flat": {sunX: 980, motes: "dust", groundKind: "stone",
    bands: [B(0.18, 0.15, 480, 0, 1, {clouds: true}), B(0.4, 0.3, 560, 6, 3, {marks: [M("greek-temple", 640, 150, {lit: true})]})]},
  "greek-grove": {sunX: 980, motes: "dust", groundKind: "grass", bands: hills(
    [M("cypress", 160, 120), M("cypress", 200, 90), M("broadleaf", 1060, 110), M("cypress", 1180, 130)],
    [M("cypress", 60, 200), M("greek-temple", 760, 50, {lit: true}), M("cypress", 1240, 220)])},
  "aegean-sea-flat": {sunX: 900, groundKind: "sand", water: {bottom: 570}, bands: [B(0.12, 0.1, 470, 20, 3),
    B(0.25, 0.3, 470, 50, 5, {marks: [M("greek-temple", 300, 40, {lit: true}), M("ship", 1000, 50)]})]},
  "ruined-amphitheater": {sunX: 1000, motes: "dust", groundKind: "stone", bands: [B(0.12, 0.1, 470, 70, 4),
    B(0.4, 0.45, 560, 4, 3, {marks: [M("amphitheater", 640, 140, {lit: true})]})]},
  "underworld-flat": {sky: "infernal", sunX: 640, motes: "embers", water: {bottom: 560}, groundKind: "ash",
    bands: [B(0.15, 0.25, 470, 140, 6, {sharp: true}), B(0.35, 0.55, 470, 50, 9, {sharp: true, marks: [M("gate", 900, 70)]})]},

  // --- Norse --------------------------------------------------------------------------------------------------------
  asgard: {sunX: 1060, motes: "dust", rainbow: true, groundKind: "stone",
    bands: [B(0.15, 0.15, 480, 0, 1, {clouds: true}), B(0.32, 0.35, 520, 30, 3, {marks: [M("longhouse", 700, 130, {gold: true}), M("stave", 980, 100, {gold: true}), M("stave", 420, 80, {gold: true})]})]},
  "asgard-flat": {sunX: 1060, motes: "dust", rainbow: true, groundKind: "stone",
    bands: [B(0.15, 0.15, 480, 0, 1, {clouds: true}), B(0.35, 0.3, 540, 10, 3, {marks: [M("longhouse", 700, 120, {gold: true})]})]},
  jotunheim: {sky: "night", sunX: 1000, motes: "snow", groundKind: "ice", bands: [B(0.12, 0.2, 480, 200, 4, {sharp: true, snow: true}),
    B(0.32, 0.45, 520, 20, 4, {marks: [M("ice", 250, 120), M("fort", 900, 70)]}), B(0.55, 0.7, 560, 10, 3, {marks: [M("ice", 1150, 90)]})]},
  "jotunheim-flat": {sky: "night", sunX: 1000, motes: "snow", groundKind: "ice", bands: [B(0.12, 0.2, 480, 200, 4, {sharp: true, snow: true}),
    B(0.35, 0.45, 520, 20, 4, {marks: [M("ice", 300, 140), M("ice", 980, 110)]})]},
  "world-tree-grove": {sunX: 1000, motes: "fireflies", groundKind: "grass", bands: [B(0.12, 0.12, 470, 70, 4),
    B(0.35, 0.65, 560, 8, 4, {marks: [M("world-tree", 640, 66)]})]},
  "yggdrasil-flat": {sky: "night", sunX: 1100, motes: "fireflies", groundKind: "grass", bands: [B(0.12, 0.12, 470, 70, 4),
    B(0.35, 0.65, 560, 8, 4, {marks: [M("world-tree", 640, 66)]})]},
  "fjord-shore": {sunX: 640, groundKind: "stone", water: {bottom: 560}, bands: [B(0.12, 0.15, 470, 260, 3, {sharp: true, snow: true}),
    B(0.25, 0.5, 470, 60, 4, {marks: [M("waterfall", 220, 80), M("longhouse", 1000, 40), M("ship", 800, 40)]})],
    near: [M("pine", 40, 160), M("pine", 1240, 180)]},
  "fjord-flat": {sunX: 640, groundKind: "stone", water: {bottom: 560}, bands: [B(0.12, 0.25, 470, 280, 3, {sharp: true}),
    B(0.25, 0.55, 470, 60, 4, {marks: [M("pine", 200, 70), M("pine", 1080, 80)]})]},
  "norse-pine-forest": {sunX: 980, motes: "snow", groundKind: "snow", bands: [B(0.12, 0.15, 480, 110, 5, {sharp: true, snow: true}),
    B(0.32, 0.45, 520, 20, 6, {marks: [M("pine", 120, 130), M("pine", 220, 100), M("pine", 1060, 120), M("pine", 1180, 150)]}),
    B(0.55, 0.72, 560, 10, 4, {marks: [M("pine", 40, 220), M("pine", 1250, 240)]})]},

  // --- Landscapes any story can use ----------------------------------------------------------------------------------
  forest: {sunX: 980, motes: "fireflies", groundKind: "grass", bands: [B(0.15, 0.25, 480, 60, 8),
    B(0.35, 0.55, 520, 20, 6, {marks: [M("broadleaf", 140, 160), M("broadleaf", 300, 130), M("broadleaf", 1000, 150), M("broadleaf", 1160, 170)]})],
    near: [M("trunk", -10, 100), M("trunk", 1290, 100)], description: "forest clearing between tall trunks, open sky above"},
  desert: {sunX: 980, motes: "dust", groundKind: "sand", bands: dunes([M("pyramid", 420, 110), M("palm", 980, 90), M("palm", 1020, 70)])},
  mountains: {sunX: 960, motes: "snow", groundKind: "grass", bands: ranges(true, [M("pine", 200, 60), M("pine", 1100, 70)])},
  village: {sunX: 980, motes: "dust", groundKind: "earth", bands: hills([M("broadleaf", 1000, 90)],
    [M("hut", 280, 110), M("hut", 430, 80), M("hut", 900, 90), M("broadleaf", 1150, 120)]),
    description: "village of thatched huts among low hills and trees"},
  "sea-cliff": {sunX: 900, groundKind: "grass", water: {bottom: 560}, edge: 1000, bands: [B(0.12, 0.1, 470, 20, 3), B(0.28, 0.45, 470, 40, 4, {marks: [M("stack", 1000, 120)]})]},
  "cliff-over-sea": {sunX: 900, groundKind: "grass", water: {bottom: 560}, edge: 1040, bands: [B(0.12, 0.1, 470, 20, 3), B(0.28, 0.45, 470, 40, 4, {marks: [M("stack", 320, 90), M("stack", 1060, 130)]})]},
  "cedar-grove": {sunX: 1000, motes: "dust", groundKind: "grass", bands: [B(0.15, 0.25, 480, 70, 8),
    B(0.35, 0.55, 520, 20, 6, {marks: [M("pine", 200, 220), M("pine", 340, 180), M("pine", 960, 200), M("pine", 1110, 230)]})],
    near: [M("trunk", 20, 100), M("trunk", 1260, 100)]},
  "desert-oasis": {sunX: 960, motes: "dust", groundKind: "sand", water: {bottom: 540},
    bands: [B(0.12, 0.1, 470, 40, 3), B(0.28, 0.4, 470, 20, 4, {marks: [M("palm", 340, 120), M("palm", 400, 90), M("palm", 900, 110), M("palm", 960, 140, {flip: true})]})]},
  "salt-flats": {sunX: 980, groundKind: "salt", bands: [B(0.12, 0.15, 470, 70, 4, {sharp: true}), B(0.3, 0.3, 470, 4, 3)]},
  "volcanic-basin": {sky: "infernal", sunX: 1050, motes: "embers", groundKind: "ash", bands: [B(0.12, 0.3, 480, 80, 4, {sharp: true}),
    B(0.3, 0.6, 520, 20, 4, {marks: [M("volcano", 620, 110)]})]},
  "waterfall-gorge": {sunX: 980, motes: "dust", groundKind: "stone", water: {bottom: 560}, bands: [B(0.15, 0.3, 470, 300, 3, {sharp: true}),
    B(0.3, 0.55, 470, 30, 4, {marks: [M("waterfall", 640, 85), M("pine", 200, 110), M("pine", 1100, 120)]})]},
  "reed-marsh": {sunX: 860, motes: "fireflies", groundKind: "grass", water: {bottom: 560}, bands: [B(0.12, 0.12, 470, 30, 4),
    B(0.28, 0.4, 470, 10, 6, {marks: [M("reeds", 200, 60), M("reeds", 520, 50), M("reeds", 1000, 70)]})],
    near: [M("reeds", 40, 160), M("reeds", 1220, 180)]},
  "glacier-mouth": {sunX: 980, motes: "snow", groundKind: "snow", bands: [B(0.12, 0.2, 480, 160, 4, {sharp: true, snow: true}),
    B(0.35, 0.45, 530, 30, 4, {marks: [M("ice", 640, 140, {lit: true})]})]},
  "sandstone-pass": {sunX: 640, motes: "dust", groundKind: "sand", bands: [B(0.15, 0.4, 480, 320, 2, {sharp: true}), B(0.4, 0.7, 540, 60, 3)],
    near: [M("crag", -60, 180), M("crag", 1340, 200, {flip: true})]},
  "walled-harbor": {sunX: 900, groundKind: "stone", water: {bottom: 560}, bands: [B(0.12, 0.1, 470, 40, 4),
    B(0.25, 0.45, 470, 10, 4, {marks: [M("fort", 260, 70), M("ship", 700, 80), M("ship", 960, 60)]})]},
  "canal-city": {sunX: 900, groundKind: "stone", water: {bottom: 560}, bands: [B(0.15, 0.4, 470, 10, 3, {marks: [M("gables", 640, 100)]}),
    B(0.3, 0.6, 470, 4, 2, {marks: [M("bridge", 640, 80)]})]},
  "terraced-fields": {sunX: 980, motes: "dust", groundKind: "grass", bands: [B(0.12, 0.15, 470, 130, 4),
    B(0.3, 0.35, 500, 70, 5, {snow: true}), B(0.5, 0.55, 545, 40, 5, {marks: [M("hut", 900, 70)]})]},
  caravanserai: {sunX: 1000, motes: "dust", groundKind: "sand", bands: [B(0.12, 0.1, 470, 40, 3),
    B(0.4, 0.5, 560, 4, 3, {marks: [M("gateway", 640, 140, {lit: true})]})]},
  "cliff-monastery": {sunX: 1000, motes: "snow", groundKind: "stone", bands: [B(0.12, 0.15, 480, 180, 4, {sharp: true, snow: true}),
    B(0.3, 0.45, 510, 30, 4, {marks: [M("monastery", 820, 110, {lit: true})]})]},
  "desert-fortress": {sunX: 1000, motes: "dust", groundKind: "sand", bands: [B(0.12, 0.1, 480, 40, 3),
    B(0.3, 0.45, 510, 10, 4, {marks: [M("fort", 640, 110)]})]},
  "hill-road": {sunX: 980, motes: "dust", groundKind: "earth", bands: hills([M("broadleaf", 260, 80), M("broadleaf", 1080, 90)])},
  "desert-road": {sunX: 980, motes: "dust", groundKind: "sand", bands: dunes([M("crag", 1000, 60)])},
  "snowfield-road": {sunX: 980, motes: "snow", groundKind: "snow", bands: ranges(true)},
  "rocky-coast": {sunX: 900, groundKind: "stone", water: {bottom: 560}, bands: [B(0.12, 0.1, 470, 40, 3), B(0.28, 0.45, 470, 30, 4, {marks: [M("stack", 980, 90)]})],
    near: [M("rock", 60, 160), M("rock", 1200, 200)]},
  "rocky-mountain": {sunX: 980, motes: "dust", groundKind: "stone", bands: [B(0.12, 0.25, 480, 280, 3, {sharp: true}),
    B(0.35, 0.55, 530, 120, 4, {sharp: true}), B(0.6, 0.75, 570, 30, 5, {sharp: true})]},
  "mountain-summit": {sunX: 980, motes: "dust", groundKind: "stone", bands: [B(0.12, 0.15, 520, 40, 5, {sharp: true, snow: true}),
    B(0.25, 0.1, 540, 0, 1, {clouds: true})], near: [M("crag", -40, 120), M("crag", 1320, 140, {flip: true})]},
  sky: {sunX: 980, groundKind: "cloud", horizon: 640, bands: [B(0.15, 0.1, 620, 0, 1, {clouds: true})]},
  "sky-clouds": {sky: "night", sunX: 980, groundKind: "cloud", bands: [B(0.15, 0.1, 500, 0, 1, {clouds: true})]},
  "sea-from-above": {sunX: 900, groundKind: "water", horizon: 560, bands: [B(0.1, 0.1, 560, 10, 3)]},
  sea: {sunX: 900, groundKind: "water", horizon: 430, bands: [B(0.12, 0.1, 430, 20, 3, {marks: [M("stack", 200, 50)]})]},
  "sea-crossing": {sunX: 900, groundKind: "water", horizon: 470, bands: [B(0.12, 0.15, 470, 24, 4)]},
};
