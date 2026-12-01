export {};

const status = document.querySelector<HTMLElement>("#startup-status");

if (status) {
  status.textContent = "Aplicación iniciada correctamente.";
}
