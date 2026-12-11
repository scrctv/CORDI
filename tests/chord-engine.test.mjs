import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeAudio,
  detectRhythm,
  simplifyChordSequence,
  splitChordSequenceAtMeasures,
} from "../dist/chords/chord-engine-test.mjs";
import { getChordVisual } from "../dist/chords/chord-visuals-test.mjs";

const sampleRate = 44100;

function createAudioBuffer(samples) {
  return {
    sampleRate,
    length: samples.length,
    duration: samples.length / sampleRate,
    numberOfChannels: 1,
    getChannelData: () => samples,
  };
}

function synthesizeTriads() {
  const samples = new Float32Array(sampleRate * 2);
  const cMajor = [261.63, 329.63, 392];
  const aMinor = [220, 261.63, 329.63];

  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    const notes = time < 1 ? cMajor : aMinor;
    samples[index] =
      notes.reduce((sum, frequency) => sum + Math.sin(2 * Math.PI * frequency * time), 0) /
      notes.length;
  }

  return samples;
}

test("detecta acordes mayores y menores y conserva su transición temporal", async () => {
  const { segments: sequence } = await analyzeAudio(createAudioBuffer(synthesizeTriads()));

  assert.ok(
    sequence.some((segment) => segment.label === "C" && segment.start < 0.1 && segment.end > 0.5),
  );
  assert.ok(
    sequence.some((segment) => segment.label === "Am" && segment.start > 0.8 && segment.end === 2),
  );
});

test("el silencio se representa como un segmento sin acorde", async () => {
  const { segments: sequence } = await analyzeAudio(createAudioBuffer(new Float32Array(8192)));

  assert.equal(sequence.length, 1);
  assert.equal(sequence[0].label, "N");
  assert.equal(sequence[0].confidence, 0);
});

test("detecta tempo y compases 4/4 en una señal rítmica", () => {
  const duration = 11;
  const samples = new Float32Array(sampleRate * duration);

  for (let beat = 0; beat < duration * 2; beat += 1) {
    const offset = Math.round((beat * sampleRate) / 2);
    for (let index = 0; index < sampleRate * 0.04; index += 1) {
      const time = index / sampleRate;
      const bass = beat % 4 === 0 ? Math.sin(2 * Math.PI * 82 * time) * 0.9 : 0;
      samples[offset + index] =
        Math.sin(2 * Math.PI * 1500 * time) * Math.exp(-time * 45) * 0.35 +
        bass * Math.exp(-time * 18);
    }
  }

  const rhythm = detectRhythm(samples, sampleRate);

  assert.ok(rhythm);
  assert.equal(Math.round(rhythm.bpm), 120);
  assert.equal(rhythm.meter, 4);
  assert.ok(rhythm.barBoundaries.length >= 4);
  assert.ok(Math.abs(rhythm.barBoundaries[0]) < 0.001);
  const barDuration = (60 / rhythm.bpm) * rhythm.meter;
  for (let index = 1; index < rhythm.barBoundaries.length; index += 1) {
    assert.ok(
      Math.abs(rhythm.barBoundaries[index] - rhythm.barBoundaries[index - 1] - barDuration) < 0.1,
    );
  }

  const bars = splitChordSequenceAtMeasures(
    [{ start: 0, end: duration, label: "N", confidence: 0 }],
    rhythm.barBoundaries,
    barDuration,
  );
  assert.deepEqual(
    [...new Set(bars.map((segment) => segment.measure).filter(Number.isInteger))],
    [1, 2, 3, 4, 5],
  );
  assert.equal(bars.at(-1).measure, undefined);
});

test("divide un acorde sostenido en segmentos separados por compás", () => {
  const sequence = splitChordSequenceAtMeasures(
    [{ start: 0, end: 8, label: "E", confidence: 0.9 }],
    [0, 2, 4, 6],
    2,
  );

  assert.deepEqual(
    sequence.map(({ start, end, label, measure }) => ({ start, end, label, measure })),
    [
      { start: 0, end: 2, label: "E", measure: 1 },
      { start: 2, end: 4, label: "E", measure: 2 },
      { start: 4, end: 6, label: "E", measure: 3 },
      { start: 6, end: 8, label: "E", measure: 4 },
    ],
  );
});

test("mantiene medios compases juntos y no numera fragmentos incompletos", () => {
  const sequence = splitChordSequenceAtMeasures(
    [
      { start: 0, end: 0.5, label: "N", confidence: 0 },
      { start: 0.5, end: 1.5, label: "C", confidence: 0.9 },
      { start: 1.5, end: 2.5, label: "G", confidence: 0.9 },
      { start: 2.5, end: 3.5, label: "Am", confidence: 0.9 },
      { start: 3.5, end: 4.5, label: "N", confidence: 0 },
      { start: 4.5, end: 5, label: "Em", confidence: 0.9 },
    ],
    [0.5, 2.5, 4.5],
    2,
  );

  assert.deepEqual(
    sequence.map(({ start, end, label, measure }) => ({ start, end, label, measure })),
    [
      { start: 0, end: 0.5, label: "N", measure: undefined },
      { start: 0.5, end: 1.5, label: "C", measure: 1 },
      { start: 1.5, end: 2.5, label: "G", measure: 1 },
      { start: 2.5, end: 3.5, label: "Am", measure: 2 },
      { start: 3.5, end: 4.5, label: "N", measure: 2 },
      { start: 4.5, end: 5, label: "Em", measure: undefined },
    ],
  );
});

test("elimina transiciones breves sin fusionar compases ni acordes de dos tiempos", () => {
  const sequence = simplifyChordSequence([
    { start: 0, end: 0.96, label: "C", confidence: 0.9, measure: 1 },
    { start: 0.96, end: 1.04, label: "Fmaj7", confidence: 0.99, measure: 1 },
    { start: 1.04, end: 2, label: "C", confidence: 0.9, measure: 1 },
    { start: 2, end: 2.08, label: "G7", confidence: 0.99, measure: 2 },
    { start: 2.08, end: 3.08, label: "Am", confidence: 0.85, measure: 2 },
    { start: 3.08, end: 4, label: "G", confidence: 0.85, measure: 2 },
  ]);

  assert.deepEqual(
    sequence.map(({ start, end, label, measure }) => ({ start, end, label, measure })),
    [
      { start: 0, end: 2, label: "C", measure: 1 },
      { start: 2, end: 3.08, label: "Am", measure: 2 },
      { start: 3.08, end: 4, label: "G", measure: 2 },
    ],
  );
});

test("genera notas y una digitación para acordes comunes", () => {
  const cMajorSeventh = getChordVisual("Cmaj7");
  const fSixth = getChordVisual("F6");
  const bDiminished = getChordVisual("Bdim");

  assert.deepEqual(cMajorSeventh.notes, ["C", "E", "G", "B"]);
  assert.ok(cMajorSeventh.guitar);
  assert.deepEqual(fSixth.notes, ["F", "A", "C", "D"]);
  assert.deepEqual(bDiminished.notes, ["B", "D", "F"]);
  assert.equal(bDiminished.guitar, undefined);
  assert.equal(getChordVisual("N"), undefined);
});
