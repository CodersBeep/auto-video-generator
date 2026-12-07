import type {Preset} from "./presets";

/**
 * Greek god, hero and citizen looks in the same flat, front-on cut-out style as the Indian deities. Each is drawn
 * by rigs/FrontGreek: Corinthian helmet, gold laurel, stephane, petasos, aegis, lion hood and the rest. The god's
 * signature item (thunderbolt, trident, lyre ...) is a prop, chosen by the cast step (stickman/gods.py).
 *
 * No `aura`: the Indian halo rig adds an earring and a forehead mark. Scene cues still give a Greek god a glow.
 */
const greek = {tradition: "greek", extra_arms: 0, insignia: [] as string[]};

export const GREEK_PRESETS: Record<string, Preset> = {
  zeus: {
    description: "Zeus: long white beard and hair, gold laurel crown, white chiton with a blue himation, holds the thunderbolt",
    locked: {
      ...greek, stature: 1.22, rig: "elder", skin: "light", outfit: "robe", colour: "white", accent: "#2f5fa8",
      headwear: "gold-laurel", hair: "short", hair_colour: "white", beard: true, attachments: ["himation"],
    },
  },
  hera: {
    description: "Hera: queen of Olympus in a purple peplos, tall gold stephane with peacock eyes and a peacock fan behind her, sceptre",
    locked: {
      ...greek, stature: 1.16, rig: "woman", skin: "light", outfit: "robe", colour: "#6b3f9a", accent: "#1f8a8f",
      headwear: "stephane", hair: "long", hair_colour: "night", beard: false, attachments: ["himation", "peacock-fan"],
    },
  },
  athena: {
    description: "Athena: gold Corinthian helmet with a red crest, bronze aegis with the Gorgon's face over a white chiton, spear and round shield",
    locked: {
      ...greek, stature: 1.16, rig: "woman", skin: "light", outfit: "robe", colour: "white", accent: "gold",
      headwear: "corinthian", hair: "long", hair_colour: "brown", beard: false, attachments: ["aegis"],
    },
  },
  poseidon: {
    description: "Poseidon: sea-green beard and hair, gold crown, bare chest, a sea-blue himation over a sea-green robe, trident",
    locked: {
      ...greek, stature: 1.2, rig: "large", skin: "medium", outfit: "robe", colour: "#2f8f86", accent: "#1f5f9f",
      headwear: "crown", hair: "long", hair_colour: "#2a8f8a", beard: true, attachments: ["bare-chest", "himation"],
    },
  },
  hades: {
    description: "Hades: pale, black beard and hair, a black iron crown with violet stones, a black robe with a purple himation, bident",
    locked: {
      ...greek, stature: 1.2, rig: "man", skin: "light", outfit: "robe", colour: "#26222f", accent: "#6a3fa0",
      headwear: "iron-crown", hair: "long", hair_colour: "night", beard: true, attachments: ["himation"],
    },
  },
  apollo: {
    description: "Apollo: golden curls under a gold laurel, a blazing sun disc behind his head, white and gold chiton, golden lyre",
    locked: {
      ...greek, stature: 1.16, rig: "slim", skin: "light", outfit: "robe", colour: "#fff3d0", accent: "gold",
      headwear: "gold-laurel", hair: "curly", hair_colour: "blonde", beard: false, attachments: ["sunburst", "himation"],
    },
  },
  artemis: {
    description: "Artemis: silver crescent diadem, a green hunting tunic, a quiver over her shoulder and a bow",
    locked: {
      ...greek, stature: 1.12, rig: "woman", skin: "light", outfit: "tunic", colour: "#4f9a6a", accent: "#f4ead6",
      headwear: "crescent", hair: "ponytail", hair_colour: "brown", beard: false, insignia: ["quiver"], attachments: [],
    },
  },
  hermes: {
    description: "Hermes: a winged petasos, winged sandals, a short golden chiton, the caduceus",
    locked: {
      ...greek, stature: 1.1, rig: "slim", skin: "medium", outfit: "tunic", colour: "#e0a23a", accent: "#8a5a2f",
      headwear: "petasos", hair: "curly", hair_colour: "brown", beard: false, insignia: ["winged-sandals"], attachments: [],
    },
  },
  aphrodite: {
    description: "Aphrodite: long golden hair with a wreath of flowers, a rose-pink robe, a scallop shell",
    locked: {
      ...greek, stature: 1.14, rig: "woman", skin: "light", outfit: "robe", colour: "#f2c7d2", accent: "#d86a8a",
      headwear: "flower-wreath", hair: "long", hair_colour: "blonde", beard: false, attachments: ["himation"],
    },
  },
  ares: {
    description: "Ares: steel Corinthian helmet with a dark crimson crest, blood-dark armour, a black beard, spear and shield",
    locked: {
      ...greek, stature: 1.2, rig: "large", skin: "medium", outfit: "armour", colour: "#4a1620", accent: "steel",
      headwear: "corinthian", hair: "short", hair_colour: "night", beard: true, attachments: [],
    },
  },
  demeter: {
    description: "Demeter: a crown of wheat, a wheat-gold robe with an olive himation, a sheaf of wheat",
    locked: {
      ...greek, stature: 1.14, rig: "woman", skin: "medium", outfit: "robe", colour: "#d8a93b", accent: "#6f8f3a",
      headwear: "wheat-crown", hair: "long", hair_colour: "brown", beard: false, attachments: ["himation"],
    },
  },
  dionysus: {
    description: "Dionysus: dark curls under an ivy and grape wreath, a bare chest, a purple robe, thyrsus and grapes",
    locked: {
      ...greek, stature: 1.12, rig: "man", skin: "medium", outfit: "robe", colour: "#6b3a8a", accent: "#3f8a4a",
      headwear: "ivy-wreath", hair: "curly", hair_colour: "night", beard: false, attachments: ["bare-chest", "himation"],
    },
  },
  persephone: {
    description: "Persephone: a wreath of spring flowers, a deep violet robe with a pomegranate-red himation, a pomegranate",
    locked: {
      ...greek, stature: 1.1, rig: "woman", skin: "light", outfit: "robe", colour: "#5a3f8a", accent: "#c8405a",
      headwear: "flower-wreath", hair: "long", hair_colour: "night", beard: false, attachments: ["himation"],
    },
  },
  prometheus: {
    description: "Prometheus, the Titan who brought fire: huge, bare-chested, curly beard, a brown robe with a red himation, a torch",
    locked: {
      ...greek, stature: 1.32, rig: "large", skin: "tan", outfit: "robe", colour: "#8a5a38", accent: "#c0452a",
      headwear: "none", hair: "curly", hair_colour: "brown", beard: true, attachments: ["bare-chest", "himation"],
    },
  },
  heracles: {
    description: "Heracles: a lion-skin hood and hide knotted at the chest, short tunic, thick curly beard, the club",
    locked: {
      ...greek, stature: 1.2, rig: "large", skin: "tan", outfit: "tunic", colour: "#e7d3a0", accent: "brown",
      headwear: "none", hair: "curly", hair_colour: "brown", beard: true, insignia: ["lion-skin"], attachments: [],
    },
  },
  hero: {
    description: "A Greek hero or hoplite: crested bronze Corinthian helmet, bronze breastplate, a red tunic, a round shield",
    locked: {
      ...greek, stature: 1.08, rig: "man", outfit: "armour", accent: "bronze",
      headwear: "corinthian", hair: "short", hair_colour: "night", beard: false, attachments: [],
    },
    defaults: {skin: "medium", colour: "#a8402f"},
  },
  titan: {
    description: "A Titan: colossal, bare-chested, a long grey beard and hair, a rough brown cloth",
    locked: {
      ...greek, stature: 1.45, rig: "large", skin: "tan", outfit: "robe", colour: "#6a5a4a", accent: "#8a7a5a",
      headwear: "none", hair: "long", hair_colour: "grey", beard: true, attachments: ["bare-chest", "himation"],
    },
  },
  nymph: {
    description: "A nymph: long hair with a wreath of flowers, a pale green chiton",
    locked: {
      ...greek, stature: 1, rig: "woman", outfit: "robe", colour: "#a7d8c0", accent: "#5a9a7a",
      headwear: "flower-wreath", hair: "long", beard: false, attachments: [],
    },
    defaults: {skin: "light", hair_colour: "brown"},
  },
  citizen: {
    description: "A mortal Greek citizen: a plain chiton and no ornament (set rig, colour and hair for variety)",
    locked: {...greek, outfit: "tunic", headwear: "none", attachments: []},
    defaults: {rig: "man", colour: "cream", accent: "brown", skin: "tan", hair: "short", hair_colour: "night", beard: false},
  },
};
