import { analyzeAudio, type ChordSegment } from "../chords/chord-engine";

function getRequiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Falta el elemento requerido: ${selector}`);
  }
  return element;
}

const selectButton = getRequiredElement<HTMLButtonElement>("#select-audio");
const analyzeButton = getRequiredElement<HTMLButtonElement>("#analyze-audio");
const fileInput = getRequiredElement<HTMLInputElement>("#audio-file");
const fileName = getRequiredElement<HTMLElement>("#file-name");
const audioPlayer = getRequiredElement<HTMLAudioElement>("#audio-player");
const status = getRequiredElement<HTMLElement>("#audio-status");
const results = getRequiredElement<HTMLElement>("#analysis-results");
const currentChord = getRequiredElement<HTMLElement>("#current-chord");
const currentConfidence = getRequiredElement<HTMLElement>("#current-confidence");
const chordList = getRequiredElement<HTMLOListElement>("#chord-list");

let activeAudioUrl: string | undefined;
let selectedFile: File | undefined;
let chordSequence: ChordSegment[] = [];
let chordRows: HTMLLIElement[] = [];
let activeChordRow = -1;

function formatDuration(seconds: number): string {
  const tenths = Math.floor(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const remainingSeconds = ((tenths % 600) / 10).toFixed(1);

  return `${minutes}:${remainingSeconds.padStart(4, "0")}`;
}

function resetAnalysis(): void {
  chordSequence = [];
  chordRows = [];
  activeChordRow = -1;
  results.hidden = true;
  currentChord.textContent = "—";
  currentConfidence.textContent = "";
  chordList.replaceChildren();
}

function renderChordSequence(sequence: ChordSegment[]): void {
  chordSequence = sequence;
  chordRows = [];
  const fragment = document.createDocumentFragment();

  for (const segment of sequence) {
    const row = document.createElement("li");
    const label = document.createElement("span");
    const timing = document.createElement("span");
    const confidence = document.createElement("span");

    label.className = "chord-label";
    label.textContent = segment.label === "N" ? "Sin acorde" : segment.label;
    timing.textContent = `${formatDuration(segment.start)} – ${formatDuration(segment.end)}`;
    confidence.textContent = `${Math.round(segment.confidence * 100)}%`;
    row.append(label, timing, confidence);
    fragment.append(row);
    chordRows.push(row);
  }

  chordList.replaceChildren(fragment);
  results.hidden = false;
  updateCurrentChord();
}

function updateCurrentChord(): void {
  let low = 0;
  let high = chordSequence.length - 1;
  let match = -1;
  const playbackTime = audioPlayer.currentTime;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const segment = chordSequence[middle];

    if (playbackTime < segment.start) {
      high = middle - 1;
    } else if (playbackTime >= segment.end) {
      low = middle + 1;
    } else {
      match = middle;
      break;
    }
  }

  if (activeChordRow !== -1) {
    chordRows[activeChordRow]?.classList.remove("active");
  }
  activeChordRow = match;

  if (match === -1) {
    currentChord.textContent = "—";
    currentConfidence.textContent = "";
    return;
  }

  const segment = chordSequence[match];
  currentChord.textContent = segment.label === "N" ? "—" : segment.label;
  currentConfidence.textContent =
    segment.label === "N" ? "" : `${Math.round(segment.confidence * 100)}% confianza`;
  chordRows[match].classList.add("active");
}

selectButton.addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  fileInput.value = "";

  if (!file) {
    return;
  }

  audioPlayer.pause();
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
  }

  selectedFile = file;
  resetAnalysis();
  analyzeButton.disabled = true;
  activeAudioUrl = URL.createObjectURL(file);
  fileName.textContent = file.name;
  audioPlayer.src = activeAudioUrl;
  audioPlayer.hidden = false;
  status.textContent = "Cargando audio…";
  audioPlayer.load();
});

audioPlayer.addEventListener("loadedmetadata", () => {
  if (Number.isFinite(audioPlayer.duration)) {
    status.textContent = `Audio listo · ${formatDuration(audioPlayer.duration)}`;
  } else {
    status.textContent = "Audio listo.";
  }
  analyzeButton.disabled = selectedFile === undefined;
});

audioPlayer.addEventListener("error", () => {
  analyzeButton.disabled = true;
  status.textContent =
    "No se pudo reproducir este archivo. Prueba con WAV, MP3 o M4A.";
});

analyzeButton.addEventListener("click", async () => {
  if (!selectedFile) {
    return;
  }

  const file = selectedFile;
  selectButton.disabled = true;
  analyzeButton.disabled = true;
  audioPlayer.pause();
  resetAnalysis();
  currentChord.textContent = "…";
  status.textContent = "Decodificando audio…";

  try {
    const audioBuffer = await (async () => {
      const context = new AudioContext();
      try {
        return await context.decodeAudioData(await file.arrayBuffer());
      } finally {
        await context.close();
      }
    })();

    const sequence = await analyzeAudio(audioBuffer, (processed, total) => {
      status.textContent = `Analizando audio… ${Math.round((processed / total) * 100)}%`;
    });

    renderChordSequence(sequence);
    const chordCount = sequence.filter((segment) => segment.label !== "N").length;
    status.textContent =
      chordCount === 0
        ? "Análisis terminado; no se detectaron acordes claros."
        : `Análisis terminado · ${chordCount} segmentos de acorde.`;
  } catch (error) {
    console.error("No se pudo analizar el archivo de audio.", error);
    const message = error instanceof Error ? error.message : String(error);
    status.textContent = `No se pudo analizar el audio: ${message}`;
    currentChord.textContent = "—";
  } finally {
    selectButton.disabled = false;
    analyzeButton.disabled = selectedFile === undefined;
  }
});

audioPlayer.addEventListener("timeupdate", updateCurrentChord);
audioPlayer.addEventListener("seeked", updateCurrentChord);

window.addEventListener("pagehide", () => {
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
  }
});
