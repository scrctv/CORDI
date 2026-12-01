import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeAudio } from "../dist/chords/chord-engine-test.mjs";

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
  const sequence = await analyzeAudio(createAudioBuffer(synthesizeTriads()));

  assert.ok(
    sequence.some((segment) => segment.label === "C" && segment.start < 0.1 && segment.end > 0.5),
  );
  assert.ok(
    sequence.some((segment) => segment.label === "Am" && segment.start > 0.8 && segment.end === 2),
  );
});

test("el silencio se representa como un segmento sin acorde", async () => {
  const sequence = await analyzeAudio(createAudioBuffer(new Float32Array(8192)));

  assert.equal(sequence.length, 1);
  assert.equal(sequence[0].label, "N");
  assert.equal(sequence[0].confidence, 0);
});
