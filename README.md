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
- `npm test`: prueba la detección con señales sintéticas.

## Estado

La aplicación permite seleccionar y reproducir archivos de audio locales en formato WAV, MP3 o M4A, según el soporte del decodificador integrado. El análisis usa Chordino con cromas NNLS de graves y agudos, y estima el tempo y los inicios de compás suponiendo una métrica de 4/4. La interfaz presenta los acordes en una línea temporal horizontal, marca los pulsos y sincroniza el bloque activo con la reproducción. También muestra posiciones sugeridas para guitarra y las notas del acorde en un teclado de piano, con opciones para mostrar ambos instrumentos, uno o ninguno. La barra de progreso permite marcar puntos con doble clic y repetir desde el inicio hasta un punto, o entre dos puntos seleccionados. Los bloques de cuatro compases con progresiones repetidas comparten una etiqueta de sección; no se clasifican automáticamente como intro, estrofa o estribillo. Si no se detecta una cuadrícula rítmica fiable, la secuencia se muestra sin dividirla en compases. Estas estimaciones y la precisión de los acordes todavía deben evaluarse con canciones de referencia.

Chordino y su extractor NNLS tienen licencia GPL-2.0-or-later. Revisar y cumplir sus obligaciones y definir la licencia del proyecto antes de distribuir la aplicación.

La guía inicial está en `guia_inicial_app_reconocimiento_acordes.pdf`.
