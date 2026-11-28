# Crónicas de los Tres Reinos · ROADMAP

La versión de referencia de la migración está en `c485ea7`. El proyecto original de Pocket Code permanece identificado en el README. Las fases 2 a 6 se describen aquí como trabajo futuro. La actualización actual conserva las reglas, el contenido y las partidas guardadas del port.

| Fase | Estado | Resultado y criterio de cierre |
|---|---|---|
| 1. Renovación gráfica y técnica | Implementada | Identidad visual de metal grabado, HUD de recursos y combate, iluminación por capas, sombras de contacto, niebla, partículas y paralaje. Joystick, cámara suave, transiciones, animación de sprites, un solo Darius en exploración y portal activable por proximidad. Navegador, guardado y PWA forman parte de las pruebas de regresión. |
| 2. Exploración | Preparada | Partir de la nueva entidad única del explorador y su controlador de pies. Definir datos de conexiones y puntos de interés. Construir una región piloto con rutas alternas, enemigo visible, NPC, objetivo, recurso y zona secreta. Validar el minimapa y la navegación antes de replicarlo. |
| 3. Combate | Pendiente | Ampliar turnos a grupos de enemigos conservando la identidad de los tres héroes. Diseñar habilidades diferenciadas, críticos, elementos, estados y combos. Verificar ataques anunciados y fases de jefes. |
| 4. Progresión y equipo | Pendiente | Nueve especializaciones con diez talentos por especialización, 90 en total al inicio. Diseñar dependencias, herramienta de balance y compatibilidad de guardados. Añadir comparación, equipar, venta, fabricación, conjuntos y reliquias con efectos explicados. |
| 5. Mazmorras roguelike | Pendiente | Generar recorridos con encuentros, élites, comerciantes, descansos, eventos y jefes. Construir una sala de tesoro real. Al abrir el cofre, revelar mediante un carrusel animado el oro, reliquia, material o pieza de equipo ya adjudicados. Distinguir rarezas por color e icono, permitir saltar la animación y confirmar que tocar dos veces o recargar nunca duplica el premio. Validar sinergias y progresión permanente. |
| 6. Eldoria | Pendiente | Convertir el menú en una ciudad transitable con edificios que cambien al mejorar, habitantes, contratos y eventos. Conservar los puntos de entrada a los servicios existentes durante la transición. |

## Auditoría de la fase 1

- Los fondos de Pocket Code incluían texto, placas y arte en una misma imagen. Se conservó la pintura HD y se separaron encabezados, cifras legibles y controles interactivos donde condicionaban la experiencia. El mismo estilo enmarca los controles existentes y conserva los textos y estados de sus ilustraciones.
- Un mensaje tardío de Pocket Code reactivaba el clon de Darius. Se eliminó ese actor auxiliar de las seis regiones en tiempo de ejecución. El mismo sprite controla la marcha y el cruce.
- El portal exigía una franja estrecha sobre el suelo. La nueva interacción usa los pies dentro de una elipse común para el portal, su botón y el atajo E. El bloqueo de movimiento solo comienza al iniciar el cruce y se mantiene hasta la batalla.
- Las cifras de combate heredaban posiciones de la imagen fija. La cantidad de pociones pasó a una reserva propia, alineada bajo la acción. Se revisan las cajas de los rótulos durante el barrido de escenas.
- Los sprites son ilustraciones HD con animación por poses, interpolación, deformación leve y efectos superpuestos. El proyecto dispone de fuentes y texturas locales, caché PWA, partículas acotadas y respeto de la preferencia de movimiento reducido. La PWA abre sin conexión la pantalla de inicio y reutiliza recursos ya visitados.

## Punto de partida de la fase 2

`explorer.mjs` reúne la interacción, la animación de desplazamiento y el joystick. `runtime.mjs` define la proyección y la colisión de pies. `skin.mjs` separa el HUD, la cámara y las capas ambientales. `game-data.json` conserva los identificadores de las escenas y sus scripts. La siguiente fase puede definir mapas conectados como datos independientes y reutilizar los anclajes, sin reintroducir actores duplicados ni cambiar las claves de guardado.

## Validación reproducible

- `node --test tests/runtime.test.mjs`
- `python tests/browser.py --mejoras --screens capturas --report pruebas.json`
- Las capturas y el informe distinguen las acciones ejecutadas en Chromium de los escenarios con estado preparado y del perfil táctil emulado.
