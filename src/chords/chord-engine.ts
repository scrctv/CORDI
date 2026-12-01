import chordino from "@audio/mir-chordino";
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
}

export type AnalysisProgress = (processedBlocks: number, totalBlocks: number) => void;

const CHROMA_BLOCK_SIZE = 16384;
const CHROMA_STEP_SIZE = CHROMA_BLOCK_SIZE / 8;
const INPUT_BLOCK_SIZE = CHROMA_STEP_SIZE * 32;
const MIN_CHORD_DURATION = 0.75;

export function simplifyChordSequence(sequence: ChordSegment[]): ChordSegment[] {
  const simplified = sequence.map((segment) => ({ ...segment }));

  while (simplified.length > 1) {
    const shortIndex = simplified.findIndex(
      (segment) => segment.end - segment.start < MIN_CHORD_DURATION,
    );
    if (shortIndex === -1) break;

    const previous = simplified[shortIndex - 1];
    const current = simplified[shortIndex];
    const next = simplified[shortIndex + 1];
    const mergeIntoPrevious =
      !next ||
      (previous !== undefined &&
        (previous.end - previous.start > next.end - next.start ||
          (previous.end - previous.start === next.end - next.start &&
            previous.confidence >= next.confidence)));

    if (mergeIntoPrevious && previous) {
      const previousDuration = previous.end - previous.start;
      const currentDuration = current.end - current.start;
      previous.confidence =
        (previous.confidence * previousDuration + current.confidence * currentDuration) /
        (previousDuration + currentDuration);
      previous.end = current.end;
      simplified.splice(shortIndex, 1);
    } else if (next) {
      const nextDuration = next.end - next.start;
      const currentDuration = current.end - current.start;
      next.confidence =
        (next.confidence * nextDuration + current.confidence * currentDuration) /
        (nextDuration + currentDuration);
      next.start = current.start;
      simplified.splice(shortIndex, 1);
    }
  }

  return simplified;
}

export async function analyzeAudio(
  audio: AudioSamples,
  onProgress?: AnalysisProgress,
): Promise<ChordSegment[]> {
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
  const writeChroma = chromagram({
    fs: audio.sampleRate,
    blockSize: CHROMA_BLOCK_SIZE,
    stepSize: CHROMA_STEP_SIZE,
  });
  const totalBlocks = Math.ceil(audio.length / INPUT_BLOCK_SIZE);

  for (let blockIndex = 0; blockIndex < totalBlocks; blockIndex += 1) {
    const offset = blockIndex * INPUT_BLOCK_SIZE;
    const blockLength = Math.min(INPUT_BLOCK_SIZE, audio.length - offset);
    const monoBlock = new Float32Array(blockLength);

    for (let sample = 0; sample < blockLength; sample += 1) {
      let mixedSample = 0;
      for (const channel of channels) {
        mixedSample += channel[offset + sample];
      }
      monoBlock[sample] = mixedSample / channels.length;
    }

    writeChroma(monoBlock);
    onProgress?.(blockIndex + 1, totalBlocks);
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

  return simplifyChordSequence(sequence);
}
