# cordi

Aplicación de escritorio para reconocer acordes y mostrarlos sincronizados con una canción.

## Requisitos

- Node.js `26.14.0` (usar la misma versión en macOS y Windows).
- npm, incluido con Node.js.

## Empezar

```sh
npm ci
npm start
```

`npm start` compila TypeScript y abre la aplicación Electron.

## Comandos

- `npm run build`: compila el proceso principal y la interfaz.
- `npm start`: compila e inicia la aplicación.
- `npm run package`: compila y genera un paquete para el sistema operativo actual.

## Estado

Este es el esqueleto inicial de Electron + TypeScript. La carga y reproducción de audio, el reconocimiento de acordes y su sincronización están pendientes. El motor de análisis se añadirá detrás de una interfaz independiente para poder evaluarlo y sustituirlo.

La guía inicial está en `guia_inicial_app_reconocimiento_acordes.pdf`.
