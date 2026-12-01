export {};

const selectButton = document.querySelector<HTMLButtonElement>("#select-audio");
const fileInput = document.querySelector<HTMLInputElement>("#audio-file");
const fileName = document.querySelector<HTMLElement>("#file-name");
const audioPlayer = document.querySelector<HTMLAudioElement>("#audio-player");
const status = document.querySelector<HTMLElement>("#audio-status");

if (!selectButton || !fileInput || !fileName || !audioPlayer || !status) {
  throw new Error("Faltan elementos necesarios del reproductor de audio.");
}

let activeAudioUrl: string | undefined;

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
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
});

audioPlayer.addEventListener("error", () => {
  audioPlayer.hidden = true;
  status.textContent =
    "No se pudo reproducir este archivo. Prueba con WAV, MP3 o M4A.";
});

window.addEventListener("pagehide", () => {
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
  }
});
