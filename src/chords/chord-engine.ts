import chord, { smooth, TEMPLATES } from "@audio/mir-chord";
import chroma from "@audio/mir-chroma";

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

export type AnalysisProgress = (processedFrames: number, totalFrames: number) => void;

const FRAME_SIZE = 8192;
const HOP_SIZE = FRAME_SIZE / 2;
const MIN_CONFIDENCE = 0.3;
const HANN_WINDOW = Float32Array.from(
  { length: FRAME_SIZE },
  (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (FRAME_SIZE - 1)),
);
const TEMPLATES_BY_LABEL = new Map(TEMPLATES.map((template) => [template.label, template.vec]));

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
  const totalFrames = Math.ceil(audio.length / HOP_SIZE);
  const frame = new Float32Array(FRAME_SIZE);
  const chromaFrames: Float64Array[] = [];
  const classifications: ReturnType<typeof chord>[] = [];

  for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
    frame.fill(0);
    const offset = frameIndex * HOP_SIZE;
    const availableSamples = Math.min(FRAME_SIZE, audio.length - offset);

    for (let sample = 0; sample < availableSamples; sample += 1) {
      let mixedSample = 0;
      for (const channel of channels) {
        mixedSample += channel[offset + sample];
      }
      frame[sample] = (mixedSample / channels.length) * HANN_WINDOW[sample];
    }

    const chromaFrame = chroma(frame, { fs: audio.sampleRate, method: "pcp" });
    chromaFrames.push(chromaFrame);
    classifications.push(chord(chromaFrame, { minConfidence: MIN_CONFIDENCE }));

    if (frameIndex % 32 === 31 || frameIndex === totalFrames - 1) {
      onProgress?.(frameIndex + 1, totalFrames);
      if (frameIndex < totalFrames - 1) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  const labels = classifications.map((result) => result.label);
  for (let start = 0; start < labels.length; ) {
    while (start < labels.length && labels[start] === "N") {
      start += 1;
    }
    if (start === labels.length) {
      break;
    }

    let end = start + 1;
    while (end < labels.length && labels[end] !== "N") {
      end += 1;
    }

    const smoothed = smooth(chromaFrames.slice(start, end), { selfProb: 0.65 });
    smoothed.forEach((result, index) => {
      labels[start + index] = result.label;
    });
    start = end;
  }

  const segments: ChordSegment[] = [];
  let segmentStart = 0;
  let segmentLabel = labels[0];
  let confidenceSum = 0;
  let segmentFrames = 0;

  const appendSegment = (endFrame: number): void => {
    const end = Math.min((endFrame * HOP_SIZE) / audio.sampleRate, audio.duration);
    segments.push({
      start: (segmentStart * HOP_SIZE) / audio.sampleRate,
      end,
      label: segmentLabel,
      confidence: segmentFrames === 0 ? 0 : confidenceSum / segmentFrames,
    });
  };

  for (let frameIndex = 0; frameIndex < labels.length; frameIndex += 1) {
    const label = labels[frameIndex];
    const template = TEMPLATES_BY_LABEL.get(label);
    const confidence =
      template === undefined ? 0 : cosineSimilarity(chromaFrames[frameIndex], template);

    if (label !== segmentLabel) {
      appendSegment(frameIndex);
      segmentStart = frameIndex;
      segmentLabel = label;
      confidenceSum = 0;
      segmentFrames = 0;
    }

    confidenceSum += confidence;
    segmentFrames += 1;
  }
  appendSegment(labels.length);

  return segments;
}

function cosineSimilarity(chromaFrame: Float64Array, template: Float64Array): number {
  let dotProduct = 0;
  let frameMagnitude = 0;
  let templateMagnitude = 0;

  for (let index = 0; index < chromaFrame.length; index += 1) {
    dotProduct += chromaFrame[index] * template[index];
    frameMagnitude += chromaFrame[index] ** 2;
    templateMagnitude += template[index] ** 2;
  }

  if (frameMagnitude === 0 || templateMagnitude === 0) {
    return 0;
  }
  return dotProduct / Math.sqrt(frameMagnitude * templateMagnitude);
}
