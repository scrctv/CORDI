import chordino from "@audio/mir-chordino";
import detectBeats from "@audio/beat-detect";
import detectDownbeats from "@audio/mir-downbeat";
import chromagram from "@audio/mir-nnls-chroma";

export interface AudioSamples {
  sampleRate: number;
  length: number;
  duration: number;
  numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
}

export interface ChordSegment {
  start: number;
  end: number;
  label: string;
  confidence: number;
  measure?: number;
}

export interface RhythmEstimate {
  bpm: number;
  meter: number;
  beatConfidence: number;
  downbeatConfidence: number;
  downbeatPhase: number;
  beats: number[];
  barBoundaries: number[];
}

export interface AudioAnalysis {
  segments: ChordSegment[];
  rhythm?: RhythmEstimate;
}

export type AnalysisProgress = (
  stage: "chords" | "rhythm",
  processedBlocks: number,
  totalBlocks: number,
) => void;

const CHROMA_BLOCK_SIZE = 16384;
const CHROMA_STEP_SIZE = CHROMA_BLOCK_SIZE / 8;
const INPUT_BLOCK_SIZE = CHROMA_STEP_SIZE * 32;
const MIN_CHORD_DURATION = 0.75;
const TIME_EPSILON = 0.001;
const METER = 4;

export function detectRhythm(
  samples: Float32Array,
  sampleRate: number,
): RhythmEstimate | undefined {
  const beatGrid = detectBeats(samples, { fs: sampleRate });
  if (beatGrid.bpm <= 0 || beatGrid.beats.length < METER) {
    return undefined;
  }

  const downbeatGrid = detectDownbeats(samples, {
    beats: Array.from(beatGrid.beats),
    fs: sampleRate,
    meter: METER,
  });
  if (downbeatGrid.downbeats.length === 0) {
    return undefined;
  }

  const duration = samples.length / sampleRate;
  const finalBoundaryMargin = (60 / beatGrid.bpm) * 0.25;

  return {
    bpm: beatGrid.bpm,
    meter: METER,
    beatConfidence: beatGrid.confidence,
    downbeatConfidence: downbeatGrid.confidence,
    downbeatPhase: downbeatGrid.phase,
    beats: Array.from(beatGrid.beats).filter(
      (time) => time >= 0 && time < duration,
    ),
    barBoundaries: downbeatGrid.downbeats.filter(
      (time) => time >= 0 && time < duration - finalBoundaryMargin,
    ),
  };
}

export function splitChordSequenceAtMeasures(
  sequence: ChordSegment[],
  barBoundaries: number[],
  barDuration: number,
): ChordSegment[] {
  if (!Number.isFinite(barDuration) || barDuration <= 0) {
    throw new Error("La duración del compás debe ser mayor que cero.");
  }

  const sequenceEnd = sequence.reduce(
    (end, segment) => Math.max(end, segment.end),
    0,
  );
  const sortedBoundaries = [...new Set(barBoundaries)]
    .filter((boundary) => Number.isFinite(boundary) && boundary >= 0 && boundary < sequenceEnd)
    .sort((left, right) => left - right);
  const barTolerance = barDuration / (METER * 4);
  const completeMeasures = new Map<number, number>();

  sortedBoundaries.forEach((start, index) => {
    const end = sortedBoundaries[index + 1] ?? sequenceEnd;
    if (Math.abs(end - start - barDuration) <= barTolerance) {
      completeMeasures.set(start, index + 1);
    }
  });

  const getMeasure = (time: number): number | undefined => {
    let measureStart: number | undefined;
    for (const boundary of sortedBoundaries) {
      if (boundary > time + TIME_EPSILON) break;
      measureStart = boundary;
    }
    return measureStart === undefined
      ? undefined
      : completeMeasures.get(measureStart);
  };

  const splitSequence: ChordSegment[] = [];

  for (const segment of sequence) {
    let start = segment.start;

    for (const boundary of sortedBoundaries) {
      if (boundary <= start + TIME_EPSILON) continue;
      if (boundary >= segment.end - TIME_EPSILON) break;

      splitSequence.push({
        ...segment,
        start,
        end: boundary,
        measure: getMeasure(start),
      });
      start = boundary;
    }

    splitSequence.push({
      ...segment,
      start,
      end: segment.end,
      measure: getMeasure(start),
    });
  }

  return splitSequence;
}

export function simplifyChordSequence(sequence: ChordSegment[]): ChordSegment[] {
  const simplified = sequence.map((segment) => ({ ...segment }));

  while (simplified.length > 1) {
    const shortIndex = simplified.findIndex(
      (segment, index) =>
        segment.end - segment.start < MIN_CHORD_DURATION &&
        ((index > 0 && simplified[index - 1].measure === segment.measure) ||
          (index < simplified.length - 1 &&
            simplified[index + 1].measure === segment.measure)),
    );
    if (shortIndex === -1) break;

    const previous = simplified[shortIndex - 1];
    const current = simplified[shortIndex];
    const next = simplified[shortIndex + 1];
    const canMergeIntoPrevious =
      previous !== undefined && previous.measure === current.measure;
    const canMergeIntoNext = next !== undefined && next.measure === current.measure;
    const mergeIntoPrevious =
      canMergeIntoPrevious &&
      (!canMergeIntoNext ||
        (next !== undefined &&
          (previous.end - previous.start > next.end - next.start ||
            (previous.end - previous.start === next.end - next.start &&
              previous.confidence >= next.confidence))));

    if (mergeIntoPrevious && previous) {
      const previousDuration = previous.end - previous.start;
      const currentDuration = current.end - current.start;
      previous.confidence =
        (previous.confidence * previousDuration + current.confidence * currentDuration) /
        (previousDuration + currentDuration);
      previous.end = current.end;
      simplified.splice(shortIndex, 1);
    } else if (canMergeIntoNext && next) {
      const nextDuration = next.end - next.start;
      const currentDuration = current.end - current.start;
      next.confidence =
        (next.confidence * nextDuration + current.confidence * currentDuration) /
        (nextDuration + currentDuration);
      next.start = current.start;
      simplified.splice(shortIndex, 1);
    }
  }

  for (let index = 1; index < simplified.length; index += 1) {
    const previous = simplified[index - 1];
    const current = simplified[index];
    if (
      previous.label !== current.label ||
      previous.measure !== current.measure ||
      Math.abs(previous.end - current.start) > TIME_EPSILON
    ) {
      continue;
    }

    const previousDuration = previous.end - previous.start;
    const currentDuration = current.end - current.start;
    previous.confidence =
      (previous.confidence * previousDuration + current.confidence * currentDuration) /
      (previousDuration + currentDuration);
    previous.end = current.end;
    simplified.splice(index, 1);
    index -= 1;
  }

  return simplified;
}

export async function analyzeAudio(
  audio: AudioSamples,
  onProgress?: AnalysisProgress,
): Promise<AudioAnalysis> {
  if (
    audio.length <= 0 ||
    audio.numberOfChannels <= 0 ||
    !Number.isFinite(audio.sampleRate) ||
    audio.sampleRate <= 0 ||
    !Number.isFinite(audio.duration) ||
    audio.duration <= 0
  ) {
    throw new Error("El audio no contiene muestras válidas.");
  }

  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) =>
    audio.getChannelData(index),
  );
  const monoSamples =
    channels.length === 1 ? channels[0] : new Float32Array(audio.length);
  const writeChroma = chromagram({
    fs: audio.sampleRate,
    blockSize: CHROMA_BLOCK_SIZE,
    stepSize: CHROMA_STEP_SIZE,
  });
  const totalBlocks = Math.ceil(audio.length / INPUT_BLOCK_SIZE);

  for (let blockIndex = 0; blockIndex < totalBlocks; blockIndex += 1) {
    const offset = blockIndex * INPUT_BLOCK_SIZE;
    const blockLength = Math.min(INPUT_BLOCK_SIZE, audio.length - offset);

    if (channels.length > 1) {
      for (let sample = 0; sample < blockLength; sample += 1) {
        let mixedSample = 0;
        for (const channel of channels) {
          mixedSample += channel[offset + sample];
        }
        monoSamples[offset + sample] = mixedSample / channels.length;
      }
    }

    writeChroma(monoSamples.subarray(offset, offset + blockLength));
    onProgress?.("chords", blockIndex + 1, totalBlocks);
    if (blockIndex < totalBlocks - 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  const features = writeChroma();
  if (!features) {
    throw new Error("No se pudo extraer el cromagrama del audio.");
  }

  const sequence = chordino(features, { end: audio.duration })
    .map((segment) => {
      const start = Math.max(0, segment.time);
      const end = Math.min(audio.duration, segment.time + segment.duration);
      return {
        start,
        end,
        label: segment.label,
        confidence: segment.confidence,
      };
    })
    .filter((segment) => segment.end > segment.start);

  const simplifiedSequence = simplifyChordSequence(sequence);
  onProgress?.("rhythm", 0, 1);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const rhythm = detectRhythm(monoSamples, audio.sampleRate);
  onProgress?.("rhythm", 1, 1);

  return {
    segments: rhythm
      ? simplifyChordSequence(
          splitChordSequenceAtMeasures(
            simplifiedSequence,
            rhythm.barBoundaries,
            (METER * 60) / rhythm.bpm,
          ),
        )
      : simplifiedSequence,
    rhythm,
  };
}
