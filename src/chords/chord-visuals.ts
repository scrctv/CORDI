export interface GuitarVoicing {
  frets: number[];
  firstFret: number;
}

export interface ChordVisual {
  notes: string[];
  guitar?: GuitarVoicing;
}

type ChordQuality =
  | "major"
  | "minor"
  | "6"
  | "m6"
  | "7"
  | "maj7"
  | "m7"
  | "m7b5"
  | "dim"
  | "dim7"
  | "aug"
  | "sus2"
  | "sus4";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const ROOTS: Record<string, number> = {
  C: 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  F: 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
};

const INTERVALS: Record<ChordQuality, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  "6": [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  aug: [0, 4, 8],
};

const GUITAR_SHAPES: Partial<Record<ChordQuality, [number, number[]][]>> = {
  major: [
    [4, [0, 2, 2, 1, 0, 0]],
    [9, [-1, 0, 2, 2, 2, 0]],
  ],
  minor: [
    [4, [0, 2, 2, 0, 0, 0]],
    [9, [-1, 0, 2, 2, 1, 0]],
  ],
  "7": [
    [4, [0, 2, 0, 1, 0, 0]],
    [9, [-1, 0, 2, 0, 2, 0]],
  ],
  maj7: [
    [4, [0, 2, 1, 1, 0, 0]],
    [9, [-1, 0, 2, 1, 2, 0]],
  ],
  m7: [
    [4, [0, 2, 0, 0, 0, 0]],
    [9, [-1, 0, 2, 0, 1, 0]],
  ],
  sus2: [
    [4, [0, 2, 4, 4, 0, 0]],
    [9, [-1, 0, 2, 2, 0, 0]],
  ],
  sus4: [
    [4, [0, 2, 2, 2, 0, 0]],
    [9, [-1, 0, 2, 2, 3, 0]],
  ],
};

function getQuality(suffix: string): ChordQuality {
  const normalized = suffix.replace(/:/g, "").toLowerCase();

  if (normalized.includes("maj7") || normalized.includes("ma7")) return "maj7";
  if (normalized.includes("m7b5") || normalized.includes("ø")) return "m7b5";
  if (normalized.includes("dim7") || normalized.includes("°7")) return "dim7";
  if (normalized.startsWith("m7") || normalized.startsWith("min7")) return "m7";
  if (normalized.startsWith("m6") || normalized.startsWith("min6")) return "m6";
  if (normalized.includes("sus2")) return "sus2";
  if (normalized.includes("sus4")) return "sus4";
  if (normalized.includes("dim") || normalized.includes("°")) return "dim";
  if (normalized.includes("aug") || normalized.includes("+")) return "aug";
  if (normalized.includes("6")) return "6";
  if (normalized.includes("7")) return "7";
  if (normalized.startsWith("m") || normalized.startsWith("min") || normalized.startsWith("-")) {
    return "minor";
  }
  return "major";
}

function getGuitarVoicing(root: number, quality: ChordQuality): GuitarVoicing | undefined {
  const shapes = GUITAR_SHAPES[quality];
  if (!shapes) return undefined;

  const candidates = shapes
    .map(([shapeRoot, shapeFrets]) => {
      const offset = (root - shapeRoot + 12) % 12;
      const frets = shapeFrets.map((fret) => (fret < 0 ? fret : fret + offset));
      const highestFret = Math.max(...frets);

      return {
        frets,
        firstFret: Math.max(1, offset),
        offset,
        highestFret,
      };
    })
    .filter(({ highestFret }) => highestFret <= 15)
    .sort((left, right) => left.offset - right.offset);
  const voicing = candidates[0];

  return voicing ? { frets: voicing.frets, firstFret: voicing.firstFret } : undefined;
}

export function getChordVisual(label: string): ChordVisual | undefined {
  const match = /^([A-G])([#b]?)(.*)$/.exec(label.replace(/\s+/g, ""));
  if (!match) return undefined;

  const rootName = `${match[1]}${match[2]}`;
  const root = ROOTS[rootName];
  if (root === undefined) return undefined;

  const quality = getQuality(match[3]);
  const intervals = INTERVALS[quality];

  return {
    notes: intervals.map((interval) => NOTE_NAMES[(root + interval) % NOTE_NAMES.length]),
    guitar: getGuitarVoicing(root, quality),
  };
}
