/**
 * Named deity looks, after the cut-out puppet style of "The Knowledge Stream": flat, symmetric, front-on figures
 * with bold silhouettes and gold ornaments. A cast entry names one (`"preset": "vishnu"`) and the design fields
 * are filled in when the episode is parsed.
 *
 * `locked` fields are the figure's identity and always win. `defaults` only fill what the cast entry leaves out,
 * so a row of devas can wear different dhoti colours while sharing the same crown and bare chest.
 */
import {GREEK_PRESETS} from "./presets-greek";

export type Preset = {
  description: string;
  locked: Record<string, unknown>;
  defaults?: Record<string, unknown>;
};

const earrings = ["earrings"];

const INDIAN_PRESETS: Record<string, Preset> = {
  vishnu: {
    description: "Vishnu: deep blue skin, tall gold kirita, yellow dhoti, four arms, a golden halo ring behind him",
    locked: {
      stature: 1.2,
      rig: "man", tradition: "indian", skin: "deep-blue", outfit: "robe", colour: "yellow", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: earrings, attachments: ["bare-chest", "prabha"],
    },
  },
  "vishnu-shesha": {
    description: "Vishnu under the many-headed hood of the serpent Shesha, coiled round his feet",
    locked: {
      stature: 1.2,
      rig: "man", tradition: "indian", skin: "deep-blue", outfit: "robe", colour: "yellow", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: earrings, attachments: ["bare-chest", "prabha", "shesha"],
    },
  },
  shiva: {
    description: "Shiva: blue-grey skin, blue throat, matted hair bun with a crescent moon, a serpent round the neck, tiger-skin dhoti, rudraksha",
    locked: {
      stature: 1.18,
      rig: "man", tradition: "indian", skin: "blue-grey", outfit: "robe", colour: "orange", accent: "brown",
      headwear: "jata", hair: "bald", hair_colour: "night", beard: false, extra_arms: 0, aura: true,
      insignia: ["rudraksha", "tiger-skin", "earrings"],
      attachments: ["bare-chest", "blue-throat", "serpent", "tilak"],
    },
  },
  indra: {
    description: "Indra: gold kirita, white and gold armour, holds the vajra",
    locked: {
      stature: 1.16,
      rig: "man", tradition: "indian", skin: "medium", outfit: "armour", colour: "white", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: [],
    },
  },
  lakshmi: {
    description: "Lakshmi: red sari, gold crown and ornaments, a lotus in her hand",
    locked: {
      stature: 1.14,
      rig: "woman", tradition: "indian", skin: "medium", outfit: "sari", colour: "red", accent: "gold",
      headwear: "kirita", hair: "long", hair_colour: "night", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: [],
    },
  },
  sage: {
    description: "A sage such as Durvasa: long white beard, hair bun, saffron cloth, rudraksha beads, a staff or garland",
    locked: {
      stature: 1.12,
      rig: "elder", tradition: "indian", outfit: "robe", colour: "saffron", accent: "white", hair: "bun",
      hair_colour: "white", beard: true, headwear: "none", extra_arms: 0,
      insignia: ["rudraksha"], attachments: ["tilak"],
    },
    defaults: {skin: "tan"},
  },
  deva: {
    description: "A deva, a generic god: tall gold crown, bare chest with a sash, a coloured dhoti (set colour for variety)",
    locked: {
      stature: 1.12,
      rig: "man", tradition: "indian", outfit: "robe", accent: "gold", headwear: "kirita", hair: "short",
      hair_colour: "night", beard: false, extra_arms: 0, insignia: earrings, attachments: ["bare-chest"],
    },
    defaults: {colour: "teal", skin: "medium"},
  },
  asura: {
    description: "An asura, a generic demon: red-brown skin, fangs, gold crown, heavier build, a coloured dhoti",
    locked: {
      stature: 1.1,
      rig: "large", tradition: "indian", skin: "red-brown", outfit: "robe", accent: "gold", headwear: "kirita",
      hair: "short", hair_colour: "night", beard: false, extra_arms: 0, insignia: earrings,
      attachments: ["bare-chest", "fangs"],
    },
    defaults: {colour: "purple"},
  },
  dhanvantari: {
    description: "Dhanvantari, physician of the gods: four arms, a pot of amrita, white dhoti, gold crown",
    locked: {
      stature: 1.16,
      rig: "man", tradition: "indian", skin: "tan", outfit: "robe", colour: "white", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: earrings, attachments: ["bare-chest"],
    },
  },
};

/** Indian deities above; Greek gods and heroes live in presets-greek. */
export const PRESETS: Record<string, Preset> = {...INDIAN_PRESETS, ...GREEK_PRESETS};

export const PRESET_NAMES = Object.keys(PRESETS) as [string, ...string[]];

/** Fill a cast entry's design fields from its preset. Entries without a (known) preset pass through untouched. */
export function expandPreset(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const entry = raw as Record<string, unknown>;
  const preset = typeof entry.preset === "string" ? PRESETS[entry.preset] : undefined;
  return preset ? {...preset.defaults, ...entry, ...preset.locked} : raw;
}
