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
    description: "Vishnu: deep blue skin, tall gold kirita, yellow dhoti, four arms fanned out holding the conch, discus, mace and lotus, a petal and sun-disc halo behind his head",
    locked: {
      stature: 1.2,
      rig: "man", tradition: "indian", skin: "deep-blue", outfit: "robe", colour: "yellow", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: earrings, attachments: ["bare-chest", "petal-halo", "serpent-hood"],
    },
  },
  "vishnu-shesha": {
    description: "Vishnu under the many-headed hood of the serpent Shesha, coiled round his feet, with his four arms and petal halo",
    locked: {
      stature: 1.2,
      rig: "man", tradition: "indian", skin: "deep-blue", outfit: "robe", colour: "yellow", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: earrings, attachments: ["bare-chest", "petal-halo", "shesha"],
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

  // The Ramayana and the other Indian gods who were drawn as generic devas. Animal-headed figures name their head,
  // which the front view draws (rigs/FrontAnimal).
  hanuman: {
    description: "Hanuman: a vanara with an orange-red furred monkey face, gold mukut, bare chest, a long tail and a red dhoti (give him the gada, the mace)",
    locked: {
      stature: 1.2,
      rig: "man", tradition: "indian", head: "monkey", skin: "red-brown", outfit: "robe", colour: "red", accent: "gold",
      headwear: "mukut", hair: "short", hair_colour: "brown", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest", "tail"],
    },
  },
  "hanuman-child": {
    description: "Child Hanuman: a small vanara boy with a monkey face, tail and a little gold mukut, in a red cloth",
    locked: {
      stature: 1,
      rig: "child", tradition: "indian", head: "monkey", skin: "red-brown", outfit: "robe", colour: "red", accent: "gold",
      headwear: "mukut", hair: "short", hair_colour: "brown", beard: false, extra_arms: 0,
      insignia: [], attachments: ["bare-chest", "tail"],
    },
  },
  vanara: {
    description: "A vanara, a monkey warrior: furred monkey face, tail, bare chest (set colour for variety, give a weapon)",
    locked: {
      stature: 1.04,
      rig: "man", tradition: "indian", head: "monkey", skin: "red-brown", outfit: "robe", accent: "gold",
      headwear: "none", hair: "short", hair_colour: "brown", beard: false, extra_arms: 0,
      insignia: [], attachments: ["bare-chest", "tail"],
    },
    defaults: {colour: "olive"},
  },
  kesari: {
    description: "Kesari, the vanara chief: a broad monkey face, tail and bare chest, a red-brown dhoti and a simple gold circlet",
    locked: {
      stature: 1.14,
      rig: "large", tradition: "indian", head: "monkey", skin: "red-brown", outfit: "robe", colour: "brown", accent: "gold",
      headwear: "diadem", hair: "short", hair_colour: "brown", beard: false, extra_arms: 0,
      insignia: earrings, attachments: ["bare-chest", "tail"],
    },
  },
  sugriva: {
    description: "Sugriva, king of the vanaras: a monkey face under a gold mukut, tail, bare chest and a green dhoti",
    locked: {
      stature: 1.16,
      rig: "large", tradition: "indian", head: "monkey", skin: "red-brown", outfit: "robe", colour: "green", accent: "gold",
      headwear: "mukut", hair: "short", hair_colour: "brown", beard: false, extra_arms: 0,
      insignia: earrings, attachments: ["bare-chest", "tail"],
    },
  },
  angad: {
    description: "Angad, the young vanara captain: a lean monkey face, tail, gold armlets and a yellow cloth, no crown",
    locked: {
      stature: 1.08,
      rig: "slim", tradition: "indian", head: "monkey", skin: "red-brown", outfit: "robe", colour: "yellow", accent: "gold",
      headwear: "none", hair: "short", hair_colour: "brown", beard: false, extra_arms: 0,
      insignia: earrings, attachments: ["bare-chest", "tail"],
    },
  },
  jambavan: {
    description: "Jambavan, the old bear king: a brown bear face with a grey ruff, gold mukut, broad shoulders and a maroon cloth",
    locked: {
      stature: 1.2,
      rig: "large", tradition: "indian", head: "bear", skin: "brown", outfit: "robe", colour: "#741f36", accent: "gold",
      headwear: "mukut", hair: "short", hair_colour: "grey", beard: true, extra_arms: 0,
      insignia: earrings, attachments: ["bare-chest"],
    },
  },
  ganesha: {
    description: "Ganesha: an elephant face with a trunk, one whole and one broken tusk, big ears, a gold kirita, four arms, a pot belly and a yellow dhoti (give him the modak)",
    locked: {
      stature: 1.18,
      rig: "large", tradition: "indian", head: "elephant", skin: "tan", outfit: "robe", colour: "yellow", accent: "red",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: earrings, attachments: ["bare-chest", "sun-halo"],
    },
  },
  durga: {
    description: "Durga, the warrior goddess: a red sari and gold kirita, eight arms fanned out like a wheel (give her the trident, discus, conch, mace, bow, sword, lotus and noose in the extra hands), a petal halo behind her head",
    locked: {
      stature: 1.16,
      rig: "woman", tradition: "indian", skin: "medium", outfit: "sari", colour: "red", accent: "gold",
      headwear: "kirita", hair: "long", hair_colour: "night", beard: false, extra_arms: 6, aura: true,
      insignia: earrings, attachments: ["petal-halo"],
    },
  },
  kali: {
    description: "Kali, the fierce dark goddess: blue-black skin, fangs, a third eye, a skull garland, four arms, a ring of flames behind her",
    locked: {
      stature: 1.16,
      rig: "woman", tradition: "indian", skin: "blue-black", outfit: "robe", colour: "night", accent: "red",
      headwear: "crown", hair: "long", hair_colour: "night", beard: false, extra_arms: 2, aura: true,
      insignia: ["skull-garland", "earrings"], attachments: ["bare-chest", "fangs", "third-eye", "flame-halo"],
    },
  },
  garuda: {
    description: "Garuda, the eagle king, in his human form: golden-orange skin, a gold kirita, red and gold armour, a huge fan of red and gold feathers behind his shoulders (his bird head is shown by the emblem close-up)",
    locked: {
      stature: 1.2,
      rig: "man", tradition: "indian", skin: "tan", outfit: "armour", colour: "red", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "#b4541c", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["wings", "feather-fan"],
    },
  },
  kartikeya: {
    description: "Kartikeya, the young war god: a youthful face, gold kirita, red dhoti, bare chest (give him the spear, the vel)",
    locked: {
      stature: 1.14,
      rig: "slim", tradition: "indian", skin: "medium", outfit: "robe", colour: "red", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest"],
    },
  },
  rama: {
    description: "Rama: blue skin, a gold kirita, bare chest, a saffron dhoti and a calm face (give him the bow)",
    locked: {
      stature: 1.18,
      rig: "man", tradition: "indian", skin: "blue", outfit: "robe", colour: "saffron", accent: "gold",
      headwear: "kirita", hair: "long", hair_colour: "night", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest"],
    },
  },
  sita: {
    description: "Sita: a yellow sari with a red border, long dark hair in a braid, gold earrings and a small red bindi (a lotus fits her)",
    locked: {
      stature: 1.12,
      rig: "woman", tradition: "indian", skin: "medium", outfit: "sari", colour: "yellow", accent: "red",
      headwear: "none", hair: "long", hair_colour: "night", beard: false, extra_arms: 0,
      insignia: earrings, attachments: [],
    },
  },
  ravana: {
    description: "Ravana, the ten-headed demon king: dark skin, fangs, ten crowned heads fanned out behind the main face, black armour trimmed in gold (give him the sword)",
    locked: {
      stature: 1.28,
      rig: "large", tradition: "indian", skin: "dark", outfit: "armour", colour: "#2f2540", accent: "gold",
      headwear: "crown", hair: "long", hair_colour: "night", beard: true, extra_arms: 0, heads: 10,
      insignia: earrings, attachments: ["fangs"],
    },
  },
  brahma: {
    description: "Brahma, the creator: four faces (three show, fanned behind the main one), a long white beard, gold kirita, white dhoti, four arms (give him the Vedas or a lotus)",
    locked: {
      stature: 1.2,
      rig: "elder", tradition: "indian", skin: "tan", outfit: "robe", colour: "white", accent: "gold",
      headwear: "kirita", hair: "bald", hair_colour: "white", beard: true, extra_arms: 2, heads: 4, aura: true,
      insignia: earrings, attachments: ["bare-chest", "petal-halo"],
    },
  },
  vayu: {
    description: "Vayu, god of the wind: pale sky skin and robes, a long wind sash streaming from his shoulders, a silver-white crown",
    locked: {
      stature: 1.16,
      rig: "slim", tradition: "indian", skin: "light", outfit: "robe", colour: "#bfe3f2", accent: "white",
      headwear: "crown", hair: "long", hair_colour: "grey", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest", "wind-sash"],
    },
  },
  agni: {
    description: "Agni, god of fire: red skin, a ginger beard, a tall gold kirita, a flame-orange dhoti and two faces, and a ring of flames behind him",
    locked: {
      stature: 1.18,
      rig: "man", tradition: "indian", skin: "red", outfit: "robe", colour: "#ff6a1f", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "#b4541c", beard: true, extra_arms: 0, heads: 2, aura: true,
      insignia: ["flame-crown", "earrings"], attachments: ["bare-chest", "flame-halo"],
    },
  },
  varuna: {
    description: "Varuna, lord of the waters: sea-green skin, a white flowing beard, a teal dhoti and a crown with a pearl, a loop of rope (the pasha) fits him",
    locked: {
      stature: 1.18,
      rig: "man", tradition: "indian", skin: "blue-green", outfit: "robe", colour: "teal", accent: "gold",
      headwear: "crown", hair: "long", hair_colour: "white", beard: true, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest"],
    },
  },
  yama: {
    description: "Yama, lord of death: very dark skin, a heavy build, a dark red robe, a black crown and a stern moustache (give him the mace or the pasha)",
    locked: {
      stature: 1.24,
      rig: "large", tradition: "indian", skin: "dark", outfit: "robe", colour: "#741f36", accent: "gold",
      headwear: "crown", hair: "long", hair_colour: "night", beard: true, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest"],
    },
  },
  surya: {
    description: "Surya, the sun god: a golden-orange glow, a rayed sunburst behind the head, a gold kirita, saffron dhoti and bare chest (a lotus fits him)",
    locked: {
      stature: 1.18,
      rig: "man", tradition: "indian", skin: "tan", outfit: "robe", colour: "orange", accent: "gold",
      headwear: "kirita", hair: "short", hair_colour: "night", beard: false, extra_arms: 0, aura: true,
      insignia: earrings, attachments: ["bare-chest", "sunburst"],
    },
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

/** Norse looks: the same flat front-on cut-out manner, in steel, fur, braided beards and cloaks (never a horned helm). */
const norse = {tradition: "norse"} as const;
const NORSE_PRESETS: Record<string, Preset> = {
  odin: {
    description: "Odin the Allfather: one eye under a patch, long grey beard, broad slouch hat, deep blue cloak, two ravens on his shoulders (give him a spear, Gungnir)",
    locked: {
      ...norse, stature: 1.16, rig: "elder", skin: "light", outfit: "coat", colour: "grey", accent: "night",
      headwear: "hat", hair: "long", hair_colour: "grey", beard: true, extra_arms: 0, insignia: [],
      attachments: ["eye-patch", "ravens"],
    },
  },
  thor: {
    description: "Thor: broad and red-bearded with long ginger hair, iron gauntlets and the belt of strength (give him the hammer Mjolnir)",
    locked: {
      ...norse, stature: 1.22, rig: "large", skin: "medium", outfit: "tunic", colour: "red", accent: "brown",
      headwear: "none", hair: "long", hair_colour: "ginger", beard: true, extra_arms: 0,
      insignia: ["megingjord"], attachments: ["gauntlets"],
    },
  },
  loki: {
    description: "Loki: lean and sly, slicked black hair, a thin goatee, half-lidded eyes and a smirk, in green and black with a snake-shaped brooch",
    locked: {
      ...norse, stature: 1.1, rig: "slim", skin: "light", outfit: "tunic", colour: "green", accent: "black",
      headwear: "diadem", hair: "long", hair_colour: "night", beard: false, extra_arms: 0,
      insignia: ["loki-brooch"], attachments: ["sly"],
    },
  },
  freyja: {
    description: "Freyja: golden hair, the Brisingamen necklace and a cloak of falcon feathers",
    locked: {
      ...norse, stature: 1.14, rig: "woman", skin: "light", outfit: "dress", colour: "teal", accent: "gold",
      headwear: "none", hair: "long", hair_colour: "blonde", beard: false, extra_arms: 0,
      insignia: ["brisingamen"], attachments: ["falcon-cloak"],
    },
  },
  frigg: {
    description: "Frigg, queen of Asgard: a white veil under a gold circlet, blue robe, a ring of household keys at her belt (a spindle fits her)",
    locked: {
      ...norse, stature: 1.14, rig: "woman", skin: "light", outfit: "robe", colour: "blue", accent: "white",
      headwear: "headscarf", hair: "bun", hair_colour: "blonde", beard: false, extra_arms: 0,
      insignia: [], attachments: ["keys"],
    },
  },
  tyr: {
    description: "Tyr, one-handed god of war: a round steel helm, mail shirt, dark cloak, his right hand lost to Fenrir (give him a sword)",
    locked: {
      ...norse, stature: 1.16, rig: "man", skin: "light", outfit: "armour", colour: "night", accent: "steel",
      headwear: "helmet", hair: "long", hair_colour: "brown", beard: true, extra_arms: 0,
      insignia: ["one-hand"], attachments: [],
    },
  },
  heimdall: {
    description: "Heimdall, the watchman of the gods: white and gold armour and a gold-trimmed helm, a golden beard (give him the horn Gjallarhorn)",
    locked: {
      ...norse, stature: 1.18, rig: "man", skin: "light", outfit: "armour", colour: "white", accent: "gold",
      headwear: "helmet", hair: "long", hair_colour: "blonde", beard: true, extra_arms: 0,
      insignia: [], attachments: [],
    },
  },
  baldr: {
    description: "Baldr the radiant: pale gold hair and a gold wreath, white robe, a ring of light behind him",
    locked: {
      ...norse, stature: 1.14, rig: "slim", skin: "light", outfit: "robe", colour: "white", accent: "gold",
      headwear: "laurel", hair: "long", hair_colour: "blonde", beard: false, extra_arms: 0, aura: true,
      insignia: ["sun-disc"], attachments: ["prabha"],
    },
  },
  hel: {
    description: "Hel, queen of the dead: the left half of her face and robe pale, the right half dark and cracked, a dark crown",
    locked: {
      ...norse, stature: 1.14, rig: "woman", skin: "ash", outfit: "robe", colour: "#6c7882", accent: "steel",
      headwear: "crown", hair: "long", hair_colour: "night", beard: false, extra_arms: 0,
      insignia: [], attachments: ["split-face"],
    },
  },
  viking: {
    description: "A Viking warrior or einherjar: round steel helm, mail shirt, braided beard (give a round shield and a spear; set colour for variety)",
    locked: {
      ...norse, stature: 1.08, rig: "man", outfit: "armour", accent: "steel", headwear: "helmet", hair: "long",
      hair_colour: "brown", beard: true, extra_arms: 0, insignia: [], attachments: [],
    },
    defaults: {skin: "light", colour: "red"},
  },
  jotunn: {
    description: "A jotunn, a frost giant: huge, rime-pale blue skin, ice crown, icicle beard and a frosted fur mantle",
    locked: {
      ...norse, stature: 1.4, rig: "large", skin: "frost", outfit: "tunic", colour: "#526675", accent: "grey",
      headwear: "none", hair: "long", hair_colour: "white", beard: true, extra_arms: 0, insignia: [],
      attachments: ["frost"],
    },
  },
  valkyrie: {
    description: "A valkyrie: winged steel helm, mail shirt, long fair braid and a white cloak (give a spear and a round shield)",
    locked: {
      ...norse, stature: 1.12, rig: "woman", skin: "light", outfit: "armour", colour: "white", accent: "steel",
      headwear: "winged-helmet", hair: "long", hair_colour: "blonde", beard: false, extra_arms: 0,
      insignia: [], attachments: [], costume: ["cloak"],
    },
  },
  "dwarf-smith": {
    description: "A dwarf smith: short and broad, leather cap, a long braided beard and a soot-stained apron (give a hammer or tongs)",
    locked: {
      ...norse, stature: 0.84, rig: "large", skin: "tan", outfit: "tunic", colour: "brown", accent: "bronze",
      headwear: "cap", hair: "bald", hair_colour: "ginger", beard: true, extra_arms: 0, insignia: [],
      attachments: ["apron"],
    },
  },
};

Object.assign(PRESETS, NORSE_PRESETS);

export const PRESET_NAMES = Object.keys(PRESETS) as [string, ...string[]];

/** Fill a cast entry's design fields from its preset. Entries without a (known) preset pass through untouched. */
export function expandPreset(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const entry = raw as Record<string, unknown>;
  const preset = typeof entry.preset === "string" ? PRESETS[entry.preset] : undefined;
  return preset ? {...preset.defaults, ...entry, ...preset.locked} : raw;
}
