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

La aplicación permite seleccionar y reproducir archivos de audio locales en formato WAV, MP3 o M4A, según el soporte del decodificador integrado. El prototipo calcula cromas y clasifica acordes mayores y menores, mostrando una secuencia sincronizada con la reproducción. La precisión todavía debe evaluarse con canciones de referencia; el motor está aislado para poder sustituirlo.

La guía inicial está en `guia_inicial_app_reconocimiento_acordes.pdf`.
