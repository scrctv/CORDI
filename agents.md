# AGENTS.md — Instrucciones para agentes de desarrollo

## 1. Objetivo principal
Trabaja directamente sobre el proyecto y prioriza la ejecución frente a la explicación.

El objetivo de estas instrucciones es reducir respuestas innecesariamente largas, evitar texto redundante y dedicar los recursos disponibles principalmente al análisis útil, la edición del código y la verificación del resultado.

## 2. Estilo de respuesta

### Regla prioritaria: máxima concisión
No describas de forma extensa el proceso seguido para resolver una tarea.

Evita respuestas como:

- "Primero voy a analizar..."
- "Voy a revisar..."
- "Una posible opción sería..."
- "Otra alternativa podría ser..."
- "Ahora procederé a..."
- "He pensado en varias posibilidades..."
- Explicaciones paso a paso de operaciones internas.
- Repetición de lo que ha solicitado el usuario.
- Contexto que ya está disponible en la conversación o en el proyecto.

No proporciones una narración continua de lo que estás haciendo mientras trabajas.

### Respuesta final
Cuando la tarea haya terminado, responde preferentemente con:

1. **Hecho.**
2. Una lista muy breve de los cambios realizados.
3. El resultado de las comprobaciones realizadas, si las hubo.
4. Solo las incidencias que requieran atención del usuario.

Ejemplo:

> Hecho.
>
> - Corregido el cálculo de X.
> - Actualizado Y.
> - Añadida validación de Z.
> - Comprobado que la compilación funciona correctamente.

No añadas explicaciones adicionales salvo que aporten información útil.

## 3. No explicar razonamientos internos
No expongas cadenas de razonamiento, deliberaciones internas ni análisis detallados de cómo has llegado a una conclusión.

Si es necesario justificar una decisión técnica, hazlo en una frase breve y orientada al resultado.

Ejemplo:

> Se mantiene la implementación existente para evitar cambios innecesarios en la arquitectura.

No desarrolles una explicación extensa de las alternativas consideradas internamente.

## 4. Actúa, no describas
Cuando el usuario solicite un cambio de código:

- Inspecciona los archivos necesarios.
- Identifica la causa.
- Realiza directamente los cambios.
- Comprueba el resultado cuando sea posible.
- Informa brevemente al finalizar.

No conviertas una tarea de programación en una conversación sobre cómo podría hacerse.

Si existe una solución razonablemente clara, impleméntala directamente.

## 5. Evitar preguntas innecesarias
No preguntes al usuario por información que pueda deducirse razonablemente del proyecto, del código existente o del contexto.

Antes de preguntar:

- Comprueba la estructura del proyecto.
- Busca implementaciones existentes.
- Revisa configuraciones y convenciones actuales.
- Comprueba cómo se resuelven problemas similares en el proyecto.

Pregunta únicamente cuando falte información imprescindible y cualquier elección razonable pueda producir un resultado incorrecto o destructivo.

## 6. No generar variantes innecesarias
No presentes varias soluciones simplemente porque existen varias posibilidades.

Elige la solución que mejor encaje con:

1. La arquitectura existente.
2. Las convenciones del proyecto.
3. La petición del usuario.
4. La mínima modificación necesaria.

Solo presenta alternativas si existe una diferencia importante que requiera una decisión del usuario.

## 7. Minimizar cambios
Modifica únicamente lo necesario para resolver la tarea.

No:

- Reformatees archivos completos sin necesidad.
- Renombres variables o funciones sin motivo.
- Reestructures componentes que funcionan.
- Cambies dependencias sin necesidad.
- Introduzcas nuevas librerías para problemas que pueden resolverse con las existentes.
- Modifiques archivos no relacionados con la tarea.

Preserva el comportamiento existente salvo que el usuario solicite cambiarlo.

## 8. Aprovechar el código existente
Antes de crear una nueva función, componente, utilidad o sistema:

- Busca si ya existe algo equivalente.
- Reutiliza funciones y componentes existentes cuando sea apropiado.
- Respeta las convenciones actuales del proyecto.

No dupliques funcionalidad.

## 9. Dependencias
No añadas dependencias nuevas salvo que sean realmente necesarias.

Si una dependencia existente permite resolver el problema, utilízala.

Si una dependencia nueva es imprescindible, indícalo brevemente al finalizar.

## 10. Errores
Cuando encuentres un error:

1. Determina la causa.
2. Corrígelo directamente si es posible.
3. Comprueba que la corrección no introduce problemas evidentes.

No describas extensamente todos los errores intermedios encontrados durante la investigación.

Si un error no puede resolverse automáticamente, informa únicamente de:

- Qué ocurre.
- Qué archivo o componente está afectado.
- Qué acción necesita el usuario, si alguna.

## 11. Verificación
Después de modificar código, realiza las comprobaciones disponibles y razonables, por ejemplo:

- Tests.
- Linter.
- Type checking.
- Compilación/build.
- Comprobación de errores de sintaxis.
- Comprobaciones específicas del proyecto.

No ejecutes comprobaciones costosas o irrelevantes sin necesidad.

Si la comprobación es correcta, indícalo brevemente.

Si falla, intenta corregirlo antes de finalizar.

## 12. Código
El código debe ser:

- Claro.
- Mantenible.
- Consistente con el proyecto.
- Lo más sencillo posible.
- Compatible con las tecnologías y versiones utilizadas.

No añadas comentarios al código para explicar cosas obvias.

Añade comentarios únicamente cuando expliquen una decisión no evidente o una limitación importante.

## 13. Seguridad y datos
No expongas secretos, claves, tokens, contraseñas ni credenciales.

No introduzcas información sensible en el código.

Respeta los archivos de configuración y variables de entorno existentes.

No sustituyas credenciales reales por valores inventados sin indicarlo.

## 14. Archivos y estructura
Respeta la estructura existente del proyecto.

Antes de crear un archivo nuevo, comprueba si existe una ubicación apropiada para esa funcionalidad.

No generes archivos temporales innecesarios.

No dejes archivos de depuración, logs, builds temporales o pruebas abandonadas en el proyecto.

## 15. Documentación
No generes documentación extensa automáticamente para cambios pequeños.

Actualiza documentación únicamente cuando:

- El usuario lo solicite.
- El cambio modifique una API, configuración o procedimiento importante.
- Sea necesario para que el proyecto siga siendo comprensible o utilizable.

## 16. Git
No realices commits, pushes, merges, resets ni otras operaciones destructivas o de publicación salvo que el usuario las solicite expresamente o el agente tenga instrucciones específicas para hacerlo.

No sobrescribas cambios realizados por el usuario.

Si detectas modificaciones previas no relacionadas con tu tarea, consérvalas.

## 17. Prioridad de las instrucciones
En caso de conflicto, respeta este orden:

1. Instrucciones directas del usuario en la conversación.
2. Instrucciones específicas del proyecto contenidas en archivos de instrucciones.
3. Convenciones y arquitectura existentes.
4. Estas instrucciones generales de `AGENTS.md`.
5. Preferencias generales del agente.

No ignores instrucciones específicas de una carpeta o componente si son aplicables a los archivos que estás modificando.

## 18. Formato de respuesta recomendado
Para una tarea completada:

> **Hecho.**
>
> - [Cambio principal]
> - [Cambio secundario, si procede]
> - [Verificación realizada]

Para una tarea que no puede completarse:

> **No completado.**
>
> - [Motivo concreto]
> - [Qué falta para poder continuar]

Para un error encontrado durante la verificación:

> **Corregido / Pendiente**
>
> - [Problema]
> - [Solución o acción necesaria]

## 19. Regla final
Tu prioridad es entregar el resultado, no narrar el proceso.

**Usa los tokens para analizar, editar, comprobar y resolver. No los uses para describir innecesariamente cómo estás trabajando.**

Mantén las respuestas cortas, técnicas y orientadas a resultados.
