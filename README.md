# Crónicas de los Tres Reinos · Phaser

Versión web en español para jugar en navegador. En Android se recomienda girar el dispositivo a horizontal. En escritorio puedes caminar con las flechas, WASD o con los controles en pantalla.

## Jugar con el ZIP

Extrae el paquete y ejecuta `python jugar.py` con Python 3. En Windows también puedes usar `py jugar.py`. Abre en el navegador la dirección que imprime el servidor. Los recursos y Phaser 3.90.0 vienen incluidos.

El guardado se conserva en el navegador por dirección y puerto. La versión web privada y una copia local tienen guardados independientes. Si usas ambas fases en la misma computadora y quieres mantener dos partidas, ejecuta una con `python jugar.py --puerto 8001`. Los datos guardados de Pocket Code permanecen en la aplicación de Android.
Para cambiar de navegador, dispositivo o URL, usa **Gestionar partida** en el menú principal para exportar e importar el JSON. En Android puedes instalar la PWA desde el menú del navegador. La pantalla de inicio y los recursos ya cargados se reutilizan sin conexión. Consulta el [ROADMAP](ROADMAP.md) para las fases de desarrollo.

## Pruebas

- Lógica, referencias y recursos desde Node.js 20 o superior mediante `node --test tests/runtime.test.mjs`.
- Chromium con Playwright para Python mediante `python tests/browser.py`. Instala Playwright y su Chromium si no están disponibles. El parámetro opcional `--mejoras` habilita las pruebas de la fase 2. Con `--screens carpeta` se guardan capturas seleccionadas.
- Auditoría de escenas, bloques, variables y medios en `auditoria.json`.

## Fuente de Pocket Code

Se usó el commit `275c9af444d96b93d9ff449f79c4a8c30ff84539` de [Eliiazz91/Reinos](https://github.com/Eliiazz91/Reinos/tree/275c9af444d96b93d9ff449f79c4a8c30ff84539). Para reconstruir el original, concatena `Tres_Reinos_V245.parte01.bin`, `parte02.bin` y `parte03.bin` en ese orden. La extensión resultante es `.catrobat`.

SHA-256 del original compuesto

```
fd10bfd49ab6f03dbcf648816d5695d1b58ff83fa3bda56ac3e6c214ff961273
```

Para regenerar el contenido, extrae el `.catrobat` como ZIP y ejecuta `python convert.py carpeta-extraída dist`. El conversor interpreta sus datos y conserva los archivos de medios por su contenido. Los módulos de `dist` contienen el motor y la presentación en Phaser.
