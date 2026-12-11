import {
  analyzeAudio,
  type ChordSegment,
  type RhythmEstimate,
} from "../chords/chord-engine";
import { getChordVisual } from "../chords/chord-visuals";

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
const playbackTimeline = getRequiredElement<HTMLElement>("#playback-timeline");
const playbackTrack = getRequiredElement<HTMLElement>("#playback-track");
const playbackProgressFill = getRequiredElement<HTMLElement>("#playback-progress-fill");
const loopMarkers = getRequiredElement<HTMLElement>("#loop-markers");
const loopStatus = getRequiredElement<HTMLElement>("#loop-status");
const status = getRequiredElement<HTMLElement>("#audio-status");
const results = getRequiredElement<HTMLElement>("#analysis-results");
const timelineWindow = getRequiredElement<HTMLElement>("#timeline-window");
const chordTimeline = getRequiredElement<HTMLOListElement>("#chord-timeline");
const rhythmSummary = getRequiredElement<HTMLElement>("#rhythm-summary");
const sectionNote = getRequiredElement<HTMLElement>("#section-note");
const diagramOptions = getRequiredElement<HTMLFieldSetElement>("#diagram-options");
const chordDiagramGrid = getRequiredElement<HTMLElement>("#chord-diagram-grid");

interface LoopPoint {
  id: number;
  time: number;
  selected: boolean;
}

let activeAudioUrl: string | undefined;
let selectedFile: File | undefined;
let chordSequence: ChordSegment[] = [];
let rhythmEstimate: RhythmEstimate | undefined;
let chordRows: HTMLButtonElement[] = [];
let chordDiagramCards: HTMLElement[] = [];
let activeChordRow = -1;
let activeMeasure: number | undefined;
let timelineScrollAnimationFrame: number | undefined;
let loopPoints: LoopPoint[] = [];
let nextLoopPointId = 1;
let playbackFrame: number | undefined;

const NOTE_PITCHES = new Map([
  ["C", 0],
  ["C#", 1],
  ["D", 2],
  ["D#", 3],
  ["E", 4],
  ["F", 5],
  ["F#", 6],
  ["G", 7],
  ["G#", 8],
  ["A", 9],
  ["A#", 10],
  ["B", 11],
]);
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MIN_LOOP_DURATION = 0.1;
const LOOP_MARKER_HIT_RADIUS = 12;

function formatDuration(seconds: number): string {
  const tenths = Math.floor(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const remainingSeconds = ((tenths % 600) / 10).toFixed(1);

  return `${minutes}:${remainingSeconds.padStart(4, "0")}`;
}

function getSelectedLoopPoints(): LoopPoint[] {
  return loopPoints
    .filter((point) => point.selected)
    .sort((left, right) => left.time - right.time);
}

function getActiveLoopRange(): { start: number; end: number } | undefined {
  const selectedPoints = getSelectedLoopPoints();
  if (selectedPoints.length === 0) return undefined;

  const start = selectedPoints.length === 1 ? 0 : selectedPoints[0].time;
  const end =
    selectedPoints.length === 1
      ? selectedPoints[0].time
      : selectedPoints[1].time;
  return end - start >= MIN_LOOP_DURATION ? { start, end } : undefined;
}

function updateLoopStatus(): void {
  const selectedPoints = getSelectedLoopPoints();
  if (loopPoints.length === 0) {
    loopStatus.textContent =
      "Doble clic para marcar puntos. Con uno, el bucle empieza al inicio.";
  } else if (selectedPoints.length === 0) {
    loopStatus.textContent =
      "Selecciona con un clic hasta dos puntos; doble clic elimina una marca.";
  } else if (selectedPoints.length === 1) {
    loopStatus.textContent =
      `Bucle: 0:00.0 – ${formatDuration(selectedPoints[0].time)}. ` +
      "Selecciona otra marca para definir ambos extremos.";
  } else if (selectedPoints[1].time - selectedPoints[0].time < MIN_LOOP_DURATION) {
    loopStatus.textContent = "Los puntos de bucle deben estar separados al menos 0,1 s.";
  } else {
    loopStatus.textContent =
      `Bucle: ${formatDuration(selectedPoints[0].time)} – ` +
      `${formatDuration(selectedPoints[1].time)}. Clic para seleccionar; doble clic para quitar.`;
  }
}

function renderLoopPoints(): void {
  const duration = audioPlayer.duration;
  const fragment = document.createDocumentFragment();
  loopPoints.sort((left, right) => left.time - right.time);

  loopPoints.forEach((point, index) => {
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "loop-marker";
    marker.classList.toggle("selected", point.selected);
    marker.style.left = `${(point.time / duration) * 100}%`;
    marker.textContent = `${index + 1}`;
    marker.setAttribute(
      "aria-label",
      `Punto de bucle ${index + 1}, ${formatDuration(point.time)}. ` +
        `${point.selected ? "Seleccionado." : "No seleccionado."} ` +
        "Clic para seleccionar; doble clic para eliminar.",
    );
    marker.addEventListener("click", (event) => {
      if (event.detail > 1) return;
      toggleLoopPointSelection(point.id);
    });
    marker.addEventListener("dblclick", (event) => {
      event.preventDefault();
      event.stopPropagation();
      removeLoopPoint(point.id);
    });
    fragment.append(marker);
  });

  loopMarkers.replaceChildren(fragment);
  updateLoopStatus();
}

function toggleLoopPointSelection(id: number): void {
  const point = loopPoints.find((candidate) => candidate.id === id);
  if (!point) return;

  if (point.selected) {
    point.selected = false;
  } else {
    const selectedPoints = getSelectedLoopPoints();
    if (selectedPoints.length >= 2) {
      loopStatus.textContent = "Desmarca un punto antes de seleccionar otro.";
      return;
    }
    if (
      selectedPoints.length === 1 &&
      Math.abs(selectedPoints[0].time - point.time) < MIN_LOOP_DURATION
    ) {
      loopStatus.textContent = "Los puntos de bucle deben estar separados al menos 0,1 s.";
      return;
    }
    point.selected = true;
  }

  renderLoopPoints();
}

function removeLoopPoint(id: number): void {
  loopPoints = loopPoints.filter((point) => point.id !== id);
  renderLoopPoints();
}

function getPlaybackTimeAt(clientX: number): number | undefined {
  const bounds = playbackTrack.getBoundingClientRect();
  const duration = audioPlayer.duration;
  if (bounds.width <= 0 || !Number.isFinite(duration) || duration <= 0) {
    return undefined;
  }

  const progress = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
  return progress * duration;
}

function addLoopPointAt(clientX: number): void {
  const time = getPlaybackTimeAt(clientX);
  if (time === undefined) return;

  const bounds = playbackTrack.getBoundingClientRect();
  const offset = clientX - bounds.left;
  const nearestPoint = loopPoints
    .map((point) => ({
      point,
      distance: Math.abs((point.time / audioPlayer.duration) * bounds.width - offset),
    }))
    .sort((left, right) => left.distance - right.distance)[0];
  if (nearestPoint && nearestPoint.distance <= LOOP_MARKER_HIT_RADIUS) {
    removeLoopPoint(nearestPoint.point.id);
    return;
  }

  const selectedPoints = getSelectedLoopPoints();
  if (
    (selectedPoints.length === 0 && time < MIN_LOOP_DURATION) ||
    (selectedPoints.length === 1 &&
      Math.abs(selectedPoints[0].time - time) < MIN_LOOP_DURATION)
  ) {
    loopStatus.textContent = "Los puntos de bucle deben estar separados al menos 0,1 s.";
    return;
  }

  loopPoints.push({
    id: nextLoopPointId,
    time,
    selected: selectedPoints.length < 2,
  });
  nextLoopPointId += 1;
  renderLoopPoints();
}

function updatePlaybackProgress(): void {
  const duration = audioPlayer.duration;
  const progress =
    Number.isFinite(duration) && duration > 0
      ? Math.max(0, Math.min(1, audioPlayer.currentTime / duration))
      : 0;
  playbackProgressFill.style.transform = `scaleX(${progress})`;
}

function enforceActiveLoop(): void {
  const loopRange = getActiveLoopRange();
  if (loopRange && audioPlayer.currentTime >= loopRange.end) {
    audioPlayer.currentTime = loopRange.start;
  }
}

function updatePlaybackFrame(): void {
  enforceActiveLoop();
  updatePlaybackProgress();
  if (!audioPlayer.paused && !audioPlayer.ended) {
    playbackFrame = requestAnimationFrame(updatePlaybackFrame);
  } else {
    playbackFrame = undefined;
  }
}

function startPlaybackFrame(): void {
  if (playbackFrame === undefined) {
    playbackFrame = requestAnimationFrame(updatePlaybackFrame);
  }
}

function stopPlaybackFrame(): void {
  if (playbackFrame !== undefined) {
    cancelAnimationFrame(playbackFrame);
    playbackFrame = undefined;
  }
  updatePlaybackProgress();
}

function resetLoopPoints(): void {
  loopPoints = [];
  nextLoopPointId = 1;
  loopMarkers.replaceChildren();
  playbackProgressFill.style.transform = "scaleX(0)";
  playbackTimeline.hidden = true;
  updateLoopStatus();
}

function getRhythmSummary(rhythm?: RhythmEstimate): string {
  if (!rhythm) return " No se detectó una cuadrícula de compás fiable.";

  const beatConfidence = Math.round(rhythm.beatConfidence * 100);
  const downbeatConfidence = Math.round(rhythm.downbeatConfidence * 100);
  return (
    ` Tempo estimado: ${Math.round(rhythm.bpm)} BPM · ${rhythm.meter}/4 ` +
    `(confianza pulso ${beatConfidence}%, compás ${downbeatConfidence}%).`
  );
}

function isPitchHighlighted(notes: string[], pitch: number): boolean {
  return notes.some((note) => NOTE_PITCHES.get(note) === pitch);
}

function resetAnalysis(): void {
  if (timelineScrollAnimationFrame !== undefined) {
    cancelAnimationFrame(timelineScrollAnimationFrame);
    timelineScrollAnimationFrame = undefined;
  }
  chordSequence = [];
  chordRows = [];
  chordDiagramCards = [];
  rhythmEstimate = undefined;
  activeChordRow = -1;
  activeMeasure = undefined;
  results.hidden = true;
  rhythmSummary.textContent = "";
  sectionNote.textContent = "";
  chordTimeline.replaceChildren();
  timelineWindow.scrollLeft = 0;
  chordDiagramGrid.replaceChildren();
}

function getSectionLabel(index: number): string {
  let remainder = index;
  let label = "";
  do {
    label = String.fromCharCode(65 + (remainder % 26)) + label;
    remainder = Math.floor(remainder / 26) - 1;
  } while (remainder >= 0);

  return `Parte ${label}`;
}

function getSectionStarts(sequence: ChordSegment[]): Map<number, string> {
  const chordsByMeasure = new Map<number, string[]>();
  for (const segment of sequence) {
    if (segment.measure === undefined) continue;

    const chords = chordsByMeasure.get(segment.measure) ?? [];
    if (chords.at(-1) !== segment.label) chords.push(segment.label);
    chordsByMeasure.set(segment.measure, chords);
  }

  const lastMeasure = Math.max(0, ...chordsByMeasure.keys());
  const repeatedSections = new Map<string, string>();
  const sectionStarts = new Map<number, string>();
  for (let measure = 1; measure <= lastMeasure; measure += 4) {
    const signature = Array.from({ length: 4 }, (_, offset) =>
      (chordsByMeasure.get(measure + offset) ?? ["N"]).join(","),
    ).join("|");
    let label = repeatedSections.get(signature);
    if (!label) {
      label = getSectionLabel(repeatedSections.size);
      repeatedSections.set(signature, label);
    }
    sectionStarts.set(measure, label);
  }

  return sectionStarts;
}

function getSegmentWidth(segment: ChordSegment): string {
  const beatDuration = rhythmEstimate?.bpm ? 60 / rhythmEstimate.bpm : undefined;
  const width = beatDuration
    ? ((segment.end - segment.start) / beatDuration) * 58
    : 190;
  return `${Math.max(116, Math.min(280, width))}px`;
}

function addBeatMarkers(container: HTMLElement, segment: ChordSegment): void {
  const rhythm = rhythmEstimate;
  if (!rhythm) return;

  const duration = segment.end - segment.start;
  rhythm.beats.forEach((beat, index) => {
    if (beat < segment.start - 0.001 || beat >= segment.end - 0.001) return;

    const marker = document.createElement("span");
    const beatNumber = document.createElement("strong");
    marker.className = "beat-marker";
    marker.style.left = `${Math.max(0, ((beat - segment.start) / duration) * 100)}%`;
    beatNumber.textContent = `${((index - rhythm.downbeatPhase + rhythm.meter) % rhythm.meter) + 1}`;
    marker.append(beatNumber);
    container.append(marker);
  });
}

function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tagName: K,
): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NAMESPACE, tagName);
}

function createPianoDiagram(notes: string[]): SVGSVGElement {
  const svg = createSvgElement("svg");
  svg.setAttribute("viewBox", "0 0 168 76");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Teclas destacadas: ${notes.join(", ")}`);

  const whitePitches = [0, 2, 4, 5, 7, 9, 11];
  whitePitches.forEach((pitch, index) => {
    const key = createSvgElement("rect");
    key.setAttribute("x", `${index * 24}`);
    key.setAttribute("y", "6");
    key.setAttribute("width", "24");
    key.setAttribute("height", "68");
    key.setAttribute(
      "class",
      `piano-white-key${isPitchHighlighted(notes, pitch) ? " highlighted" : ""}`,
    );
    svg.append(key);
  });

  const blackKeys = [
    { pitch: 1, x: 17 },
    { pitch: 3, x: 41 },
    { pitch: 6, x: 89 },
    { pitch: 8, x: 113 },
    { pitch: 10, x: 137 },
  ];
  blackKeys.forEach(({ pitch, x }) => {
    const key = createSvgElement("rect");
    key.setAttribute("x", `${x}`);
    key.setAttribute("y", "6");
    key.setAttribute("width", "14");
    key.setAttribute("height", "44");
    key.setAttribute("rx", "2");
    key.setAttribute(
      "class",
      `piano-black-key${isPitchHighlighted(notes, pitch) ? " highlighted" : ""}`,
    );
    svg.append(key);
  });

  return svg;
}

function createGuitarDiagram(frets: number[], firstFret: number): SVGSVGElement {
  const svg = createSvgElement("svg");
  svg.setAttribute("viewBox", "0 0 200 142");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Posición de guitarra desde el traste ${firstFret}`);

  for (let string = 0; string < 6; string += 1) {
    const y = 18 + string * 21;
    const line = createSvgElement("line");
    line.setAttribute("x1", "35");
    line.setAttribute("x2", "175");
    line.setAttribute("y1", `${y}`);
    line.setAttribute("y2", `${y}`);
    line.setAttribute("class", "guitar-string");
    svg.append(line);
  }

  for (let fret = 0; fret <= 5; fret += 1) {
    const x = 35 + fret * 28;
    const line = createSvgElement("line");
    line.setAttribute("x1", `${x}`);
    line.setAttribute("x2", `${x}`);
    line.setAttribute("y1", "18");
    line.setAttribute("y2", "123");
    line.setAttribute("class", "guitar-fret");
    svg.append(line);
  }

  if (firstFret > 1) {
    const position = createSvgElement("text");
    position.setAttribute("x", "5");
    position.setAttribute("y", "13");
    position.setAttribute("class", "guitar-position");
    position.textContent = `${firstFret}º`;
    svg.append(position);
  }

  frets.forEach((fret, string) => {
    const y = 22 + string * 21;
    if (fret < 0 || fret === 0) {
      const marker = createSvgElement("text");
      marker.setAttribute("x", "18");
      marker.setAttribute("y", `${y + 3}`);
      marker.setAttribute("class", fret < 0 ? "guitar-muted" : "guitar-open");
      marker.textContent = fret < 0 ? "×" : "○";
      svg.append(marker);
      return;
    }

    const relativeFret = fret - firstFret;
    const dot = createSvgElement("circle");
    dot.setAttribute("cx", `${35 + (relativeFret + 0.5) * 28}`);
    dot.setAttribute("cy", `${y}`);
    dot.setAttribute("r", "7");
    dot.setAttribute("class", "guitar-dot");
    svg.append(dot);
  });

  return svg;
}

function createChordDiagramCard(label: string): HTMLElement | undefined {
  const visual = getChordVisual(label);
  if (!visual) return undefined;

  const card = document.createElement("article");
  const heading = document.createElement("h4");
  const notes = document.createElement("p");
  const instruments = document.createElement("div");
  const guitar = document.createElement("div");
  const piano = document.createElement("div");
  const guitarTitle = document.createElement("h5");
  const pianoTitle = document.createElement("h5");

  card.className = "chord-diagram-card";
  card.dataset.chordLabel = label;
  heading.textContent = label;
  notes.className = "chord-notes";
  notes.textContent = `Notas: ${visual.notes.join(" · ")}`;
  instruments.className = "diagram-instruments";
  guitar.className = "instrument-diagram";
  guitar.dataset.instrument = "guitar";
  piano.className = "instrument-diagram";
  piano.dataset.instrument = "piano";
  guitarTitle.textContent = "Guitarra";
  pianoTitle.textContent = "Piano";
  guitar.append(guitarTitle);
  if (visual.guitar) {
    guitar.append(createGuitarDiagram(visual.guitar.frets, visual.guitar.firstFret));
  } else {
    const unavailable = document.createElement("p");
    unavailable.className = "diagram-unavailable";
    unavailable.textContent = "Sin digitación sugerida";
    guitar.append(unavailable);
  }
  piano.append(pianoTitle, createPianoDiagram(visual.notes));
  instruments.append(guitar, piano);
  card.append(heading, notes, instruments);

  return card;
}

function renderChordDiagrams(sequence: ChordSegment[]): void {
  chordDiagramCards = [];
  const uniqueLabels = [...new Set(sequence.map((segment) => segment.label))].filter(
    (label) => label !== "N",
  );
  const fragment = document.createDocumentFragment();

  for (const label of uniqueLabels) {
    const card = createChordDiagramCard(label);
    if (!card) continue;
    chordDiagramCards.push(card);
    fragment.append(card);
  }

  chordDiagramGrid.replaceChildren(fragment);
}

function renderChordSequence(sequence: ChordSegment[], rhythm?: RhythmEstimate): void {
  chordSequence = sequence;
  rhythmEstimate = rhythm;
  chordRows = [];
  const sectionStarts = getSectionStarts(sequence);
  const renderedSections = new Set<number>();
  const fragment = document.createDocumentFragment();

  sequence.forEach((segment, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const section = document.createElement("span");
    const measure = document.createElement("span");
    const chord = document.createElement("strong");
    const duration = document.createElement("span");
    const beatGrid = document.createElement("span");
    const progress = document.createElement("span");

    item.className = "timeline-item";
    item.style.setProperty("--segment-width", getSegmentWidth(segment));
    button.className = "timeline-segment";
    button.type = "button";
    const chordName = segment.label === "N" ? "Sin acorde" : segment.label;
    const timeRange = `${formatDuration(segment.start)} a ${formatDuration(segment.end)}`;
    button.setAttribute("aria-label", `${chordName}, ${timeRange}`);
    button.addEventListener("click", () => {
      audioPlayer.currentTime = segment.start;
      updateCurrentChord();
    });

    section.className = "timeline-section";
    if (
      segment.measure !== undefined &&
      sectionStarts.has(segment.measure) &&
      !renderedSections.has(segment.measure)
    ) {
      section.textContent = sectionStarts.get(segment.measure) ?? "";
      renderedSections.add(segment.measure);
    } else {
      section.textContent = "";
    }
    measure.className = "timeline-measure";
    measure.textContent =
      segment.measure === undefined
        ? rhythm
          ? "Fragmento"
          : "Compás —"
        : `Compás ${segment.measure}`;
    chord.className = "timeline-chord";
    chord.textContent = segment.label === "N" ? "—" : segment.label;
    duration.className = "timeline-duration";
    duration.textContent = `${formatDuration(segment.start)} – ${formatDuration(segment.end)}`;
    beatGrid.className = "beat-grid";
    beatGrid.setAttribute("aria-hidden", "true");
    addBeatMarkers(beatGrid, segment);
    progress.className = "timeline-progress";
    progress.dataset.progressIndex = `${index}`;
    button.append(section, measure, chord, duration, beatGrid, progress);
    item.append(button);
    fragment.append(item);
    chordRows.push(button);
  });

  const leadingSpace = document.createElement("li");
  const trailingSpace = document.createElement("li");
  leadingSpace.className = "timeline-edge-spacer";
  trailingSpace.className = "timeline-edge-spacer";
  leadingSpace.setAttribute("aria-hidden", "true");
  trailingSpace.setAttribute("aria-hidden", "true");
  fragment.prepend(leadingSpace);
  fragment.append(trailingSpace);
  chordTimeline.replaceChildren(fragment);
  renderChordDiagrams(sequence);

  rhythmSummary.textContent = rhythm
    ? `Tempo estimado ${Math.round(rhythm.bpm)} BPM · ${rhythm.meter}/4`
    : "Pulso y compás no detectados";
  sectionNote.textContent = rhythm
    ? "Agrupación en bloques de 4 compases; las letras iguales indican patrones armónicos repetidos."
    : "Sin una cuadrícula rítmica fiable no se muestran compases ni pulsos.";

  results.hidden = false;
  updateTimelineEdgeSpaces();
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

  const previousMatch = activeChordRow;
  if (previousMatch !== -1) {
    chordRows[previousMatch]?.classList.remove("active");
  }
  const measure = match === -1 ? undefined : chordSequence[match].measure;
  const measureChanged =
    activeMeasure !== undefined && measure !== undefined && measure !== activeMeasure;
  activeMeasure = measure;
  activeChordRow = match;

  chordRows.forEach((row, index) => {
    const progress = row.querySelector<HTMLElement>(".timeline-progress");
    const segment = chordSequence[index];
    if (!progress || index !== match || segment.end <= segment.start) {
      if (progress) progress.style.width = "0%";
      return;
    }

    const elapsed = Math.min(Math.max(playbackTime - segment.start, 0), segment.end - segment.start);
    progress.style.width = `${(elapsed / (segment.end - segment.start)) * 100}%`;
  });

  chordDiagramCards.forEach((card) => {
    card.classList.toggle(
      "active",
      match !== -1 && card.dataset.chordLabel === chordSequence[match].label,
    );
  });

  if (match !== -1) {
    const row = chordRows[match];
    row.classList.add("active");
    if (measureChanged) {
      row.classList.remove("measure-change");
      void row.offsetWidth;
      row.classList.add("measure-change");
    }
    if (match !== previousMatch) scrollToActiveChord(row);
  }
}

function updateTimelineEdgeSpaces(): void {
  const spacers = chordTimeline.querySelectorAll<HTMLElement>(".timeline-edge-spacer");
  if (spacers.length !== 2) return;

  const firstWidth = chordRows[0]?.getBoundingClientRect().width ?? 0;
  const lastWidth = chordRows.at(-1)?.getBoundingClientRect().width ?? 0;
  spacers[0].style.flexBasis = `${Math.max(0, (timelineWindow.clientWidth - firstWidth) / 2)}px`;
  spacers[1].style.flexBasis = `${Math.max(0, (timelineWindow.clientWidth - lastWidth) / 2)}px`;
}

function scrollToActiveChord(row: HTMLElement, animate = true): void {
  const containerBounds = timelineWindow.getBoundingClientRect();
  const rowBounds = row.getBoundingClientRect();
  const rowCenter = rowBounds.left - containerBounds.left + timelineWindow.scrollLeft + rowBounds.width / 2;
  const targetScroll = rowCenter - timelineWindow.clientWidth / 2;
  const maxScroll = timelineWindow.scrollWidth - timelineWindow.clientWidth;
  const target = Math.max(0, Math.min(targetScroll, maxScroll));
  if (timelineScrollAnimationFrame !== undefined) {
    cancelAnimationFrame(timelineScrollAnimationFrame);
    timelineScrollAnimationFrame = undefined;
  }
  if (!animate) {
    timelineWindow.scrollLeft = target;
    return;
  }

  const start = timelineWindow.scrollLeft;
  const distance = target - start;
  if (Math.abs(distance) < 1) return;

  const duration = Math.min(650, Math.max(360, Math.abs(distance)));
  const startedAt = performance.now();
  const animateFrame = (now: number): void => {
    const progress = Math.min((now - startedAt) / duration, 1);
    const easedProgress = 1 - (1 - progress) ** 3;
    timelineWindow.scrollLeft = start + distance * easedProgress;

    if (progress < 1) {
      timelineScrollAnimationFrame = requestAnimationFrame(animateFrame);
    } else {
      timelineScrollAnimationFrame = undefined;
    }
  };
  timelineScrollAnimationFrame = requestAnimationFrame(animateFrame);
}

window.addEventListener("resize", () => {
  if (results.hidden) return;
  updateTimelineEdgeSpaces();
  const activeRow = chordRows[activeChordRow];
  if (activeRow) scrollToActiveChord(activeRow, false);
});

diagramOptions.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.name !== "diagram-view") return;
  chordDiagramGrid.dataset.instrumentView = target.value;
});

playbackTrack.addEventListener("click", (event) => {
  const target = event.target;
  if (
    event.detail > 1 ||
    (target instanceof Element && target.closest(".loop-marker"))
  ) {
    return;
  }

  const time = getPlaybackTimeAt(event.clientX);
  if (time !== undefined) audioPlayer.currentTime = time;
});

playbackTrack.addEventListener("dblclick", (event) => {
  event.preventDefault();
  addLoopPointAt(event.clientX);
});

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
  resetLoopPoints();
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
  if (Number.isFinite(audioPlayer.duration) && audioPlayer.duration > 0) {
    status.textContent = `Audio listo · ${formatDuration(audioPlayer.duration)}`;
    playbackTimeline.hidden = false;
  } else {
    status.textContent = "Audio listo.";
    playbackTimeline.hidden = true;
  }
  updatePlaybackProgress();
  analyzeButton.disabled = selectedFile === undefined;
});

audioPlayer.addEventListener("error", () => {
  analyzeButton.disabled = true;
  playbackTimeline.hidden = true;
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

    const analysis = await analyzeAudio(audioBuffer, (stage, processed, total) => {
      status.textContent =
        stage === "chords"
          ? `Analizando acordes… ${Math.round((processed / total) * 100)}%`
          : "Estimando tempo y compases…";
    });

    renderChordSequence(analysis.segments, analysis.rhythm);
    const chordCount = analysis.segments.filter((segment) => segment.label !== "N").length;
    const rhythmStatus = getRhythmSummary(analysis.rhythm);
    status.textContent =
      chordCount === 0
        ? `Análisis terminado; no se detectaron acordes claros.${rhythmStatus}`
        : `Análisis terminado · ${chordCount} segmentos de acorde.${rhythmStatus}`;
  } catch (error) {
    console.error("No se pudo analizar el archivo de audio.", error);
    const message = error instanceof Error ? error.message : String(error);
    status.textContent = `No se pudo analizar el audio: ${message}`;
  } finally {
    selectButton.disabled = false;
    analyzeButton.disabled = selectedFile === undefined;
  }
});

audioPlayer.addEventListener("timeupdate", () => {
  enforceActiveLoop();
  updatePlaybackProgress();
  updateCurrentChord();
});
audioPlayer.addEventListener("seeked", () => {
  enforceActiveLoop();
  updatePlaybackProgress();
  updateCurrentChord();
});
audioPlayer.addEventListener("play", startPlaybackFrame);
audioPlayer.addEventListener("pause", stopPlaybackFrame);
audioPlayer.addEventListener("ended", () => {
  const loopRange = getActiveLoopRange();
  if (!loopRange) return;

  audioPlayer.currentTime = loopRange.start;
  void audioPlayer.play().catch((error: unknown) => {
    console.error("No se pudo reanudar la reproducción del bucle.", error);
    loopStatus.textContent = "No se pudo reanudar la reproducción del bucle.";
  });
});

window.addEventListener("pagehide", () => {
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
  }
});
