# Myria · Mundo principal · Spec y tickets

Klarihel, 23 de diciembre de 2026. Base: `ninidev20/myria` en `cc65624` (PR 60) y el traspaso de Arais «Myria · Contexto completo para Klarihel».

Marcas: **[Ricardo]** es decisión suya. **[Propuesta]** es mía o de Arais y él puede cambiarla.

## 1. Meta

> Una expedición vence al guardián, consigue la pieza que falta y repara el puente. Mañana entra otra persona que no estaba, lo cruza y lee quién lo reparó.

## Cómo va

| Ticket | Estado |
|---|---|
| T1 Probador con navegador real | Hecho: `bun run probar` |
| T2 Mundo con varios jugadores | Hecho: `paquetes/nucleo/src/aventura/` |
| T3 Guardado de `aventura` | Hecho: `aventura/guardado.ts` y el archivo `.myria` |
| T4 Pueblo y camino | Hecho: `aventura/mapa.ts` y `/aventura`, desde Mis mundos |
| T5 Recurso, comerciante y solar | Hecho |
| T6 Guardián y puente | Hecho: `aventura/pelea.ts`, sin magia |
| T7 Placa y libro | Hecho |
| **Parada 1** | **Sigue aquí: Ricardo juega 20 minutos a solas** |
| T8 a T14 | Pendientes |

Los números que se ajustan jugando (precios, vida, avisos, cuánto tarda un cristal en volver) están todos en `paquetes/nucleo/src/aventura/valores.ts`.

Antes de dar un ticket por bueno: pruebas, `bun run check`, `bun run build` **leyendo su salida**, `bun run probar`, y mirar las capturas de `capturas/probador/`. `probar` usa lo último que compiló bien: si el build falla, prueba la versión vieja sin avisar.

- **[Ricardo]** El foco es la experiencia principal: un servidor global donde la gente hace historia, y la misma experiencia como mundo propio, a solas o con amigos.
- **[Ricardo]** Los minijuegos y el Castillo cooperativo esperan.
- **[Propuesta]** Primera entrega: un pueblo, un recurso, un comerciante, un solar, un guardián y el puente.

## 2. Reglas que ya están decididas

- Sin registro obligatorio, para todas las edades.
- Mundo global en modo aventura. Se construye libremente solo en la parcela propia, comprada con moneda del juego.
- Sin niveles ni clases. Se progresa con equipo, conocimiento y entrenamiento. La magia es opcional.
- Primera persona como referencia. Quien prefiera tercera persona conserva el cambio con V **[Propuesta]**: a Aisbel le costó la primera persona.
- La historia canónica es la del servidor oficial. Un mundo propio tiene su propia historia.
- En público, solo frases fijas y emojis (ADR 0007). Texto libre solo entre amigos por enlace.
- En partidas con amigos, el navegador del anfitrión guarda el mundo; si se va, termina la sesión (ADR 0011).
- Lo jugable carga al instante y lo pesado llega después.

## 3. Lo que encontré en el código

| Hallazgo | Consecuencia |
|---|---|
| `Partida` une el terreno con **un solo** `jugador`. | Separar el estado del mundo del cuerpo de cada jugador. |
| `Mesa` crea el estado de nuevo en cada ronda (`abrirRonda`). | No sirve tal cual para un mundo que continúa. |
| `Reglas` ya separa validar, aplicar y mostrar, sin red ni pantalla. | Es el molde correcto: conservar el patrón y quitar las rondas. |
| La vista de la mesa viaja completa y cada mensaje tiene un tope de 64 KB. | El mundo necesita una foto inicial por partes y después solo cambios. |
| El anti-repetición usa un número por jugador que vive en memoria y se borra en cada ronda. | Un pago o premio necesita un identificador que sobreviva al reinicio. |
| `desdeArchivo` solo copia los campos que conoce. | Sin ampliar el formato, exportar perdería saldo, parcela e historia. |
| `Partida` ya acepta `permiso` por celda. | Sirve para limitar la construcción a la parcela. |
| La señalización ya usa un Durable Object. | Es un antecedente, no una decisión para el servidor global. |

## 4. Diseño propuesto

### Un núcleo, tres autoridades

| Modo | Quién decide | Dónde se guarda |
|---|---|---|
| Solo | El navegador propio | IndexedDB |
| Amigos | El navegador del anfitrión | IndexedDB del anfitrión |
| Global | El servidor | Almacenamiento duradero del servidor |

El cliente envía **intenciones** («recoger», «comprar solar 1»). La autoridad valida y emite **hechos**. Nadie manda su saldo ni declara su victoria.

### Estado del mundo `aventura` (con versión propia)

- **Mundo:** solares y dueños, recursos agotados, la pieza y el puente.
- **Personaje:** clave de jugador, apodo, punto de regreso, bolsa, saldo.
- **Hechos:** identificador, tipo, lugar, fecha, participantes. Solo se agregan.
- **Crónicas:** texto con autor, separado de los hechos.

La posición en vivo no se guarda en cada cuadro. El apodo no identifica a nadie: la propiedad va con la clave de jugador (ADR 0008).

### Reglas que no se pueden romper

1. Repetir una intención no cobra, paga ni registra dos veces.
2. Cobro y propiedad se guardan juntos, o no se guarda ninguno.
3. Puente reparado y crédito se guardan juntos.
4. Dos compradores del mismo solar: gana uno y al otro no se le descuenta.
5. Editar una crónica nunca cambia un hecho.
6. Un mundo privado no puede escribir en el global.
7. Los mundos guardados de hoy abren igual que antes.

### Crónicas y todas las edades

**[Propuesta]** En el global, el servidor escribe el hecho con una plantilla fija. El texto libre se queda en mundos propios y de amigos hasta que haya moderación. Los apodos también son texto público: en el global se usan solo los que pasen un filtro o uno generado.

## 5. Valores para la primera prueba

Todo esto es **[Propuesta]**, vive en un archivo de datos y se ajusta jugando.

- Plantilla nueva `aventura-v1`, con piezas de Isla Umbral y arte que ya existe.
- Un recurso con puntos de recolección visibles fuera del pueblo. Recoger no rompe terreno.
- Un comerciante con precio fijo. Un solar de 12 × 12.
- El puente, según la lámina de Arais (abajo): roto separa el pueblo de la zona nueva; reparado queda abierto para todos. El rombo dorado del centro es la pieza que suelta el guardián.
- Una expedición corta en el lado del pueblo: un grupo pequeño y un enemigo fuerte con aviso legible.
- El combate extrae de `castillo.ts` tiempos, alcance y reacción, sin arrastrar su escenario ni su cámara.
- Al caer, se vuelve al pueblo sin perder nada. El castigo real está por decidir.
- El global empieza con un tope bajo de jugadores por zona, medido antes de subirlo.

![El puente roto y reparado, con el pueblo a la izquierda y el camino nuevo a la derecha](puente-roto-y-reparado.webp)

La lámina es referencia de aspecto (Arais, 23 de diciembre de 2026), no un recurso del juego.

## 6. Etapas y tickets

Los montos reparten los $360 y son topes orientativos, no cotizaciones.

### Etapa 0 · Darle ojos a Claude Code · $40

- **T1. Probador con navegador real.** Partir de `pruebas/isla-umbral.mjs`. Dos navegadores, capturas, consola, FPS y tiempo hasta moverse. Usar la GPU cuando exista.
  *Listo cuando:* entrega un informe con capturas de la isla actual y falla si hay un error de consola.

### Etapa 1 · Cimientos · $60

- **T2. Mundo con varios jugadores en el núcleo.** Estado, intenciones y hechos, sin pantalla ni red.
  *Listo cuando:* dos jugadores simulados actúan sobre un mundo, y la isla y los minijuegos pasan sus pruebas.
- **T3. Guardado de `aventura`.** Estado con versión en IndexedDB y en `.myria`, guardado de forma atómica.
  *Listo cuando:* exportar e importar conserva todo, y archivos v0 y v1 anteriores abren igual.

### Etapa 2 · La aventura a solas · $80

- **T4. Pueblo y camino.** Crear el mundo desde Mis mundos, caminar, volver al pueblo y guardar.
- **T5. Recurso, comerciante y solar.** Recoger, vender, comprar y construir solo dentro.
  *Listo cuando:* construir fuera se rechaza con una razón visible y una compra repetida no cobra dos veces.
- **T6. Expedición.** Vencer al guardián, llevar la pieza y reparar el puente. Se puede terminar sin magia.
- **T7. Huella y crónica.** Placa con fecha y participantes, y libro aparte.

**Parada 1. Ricardo juega 20 minutos a solas.**

### Etapa 3 · Con amigos · $50

- **T8. Mundo persistente por enlace.** Foto inicial por partes y después cambios. El anfitrión valida.
  *Listo cuando:* dos navegadores completan la expedición, cierran, vuelven a invitar y todo sigue ahí.
- **T9. Cortes y trampas.** Reconexión, salida del anfitrión y mensajes falsos. `MundoAventura.mover` hoy limita la velocidad, pero no revisa paredes.

**Parada 2. Ricardo y Aisbel juegan 20 minutos juntos, desde redes distintas.**

### Etapa 4 · Global de prueba · $80

- **T10. ADR del servidor.** Comparar Durable Objects con SQLite y un proceso en Oracle Always Free: guardado, reinicio, zonas y costo medido. Mi preferencia inicial es Durable Objects, porque el proyecto ya los usa.
- **T11. Servidor en local.** Mismo núcleo, identidad con clave y firma de un reto, límite de mensajes y guardado duradero.
  *Listo cuando:* A repara el puente, A y B se desconectan, el proceso se reinicia, y C cruza y lee la placa.
- **T12. Prueba de carga y costo.** 10, 50 y 100 jugadores simulados. Reportar lo observado.

**Parada 3. Publicarlo necesita el sí de Ricardo**, con el costo a la vista.

### Etapa 5 · Cierre · $20

- **T13. Verificación.** PC modesta, Firefox en Linux, S21 FE y 320, 360 y 390 px.
- **T14. Revisión de código y traspaso.** Actualizar `CONTEXT.md`, los ADR y la nota de RS Brain.

**Reserva: $30.**

## 7. Después: eventos del reino y del mundo

**[Ricardo]** Eventos que puedan crear la gente, el rey o alguien más: carreras, vencer una mazmorra u otros. Cualquiera se apunta, también quien juega solo, y ve a la multitud lanzarse. Le interesa que queden grabados en la tierra de Myria.

**[Propuesta]** Se arman con plantillas de tipo, lugar, hora y premio, que paga quien organiza. Los minijuegos del catálogo pueden ser eventos. La huella depende de la importancia: un nombre hasta la próxima carrera, o un monumento para siempre. Un `Hecho` ya guarda lo necesario para registrarlos. Reparar el puente entre todos puede ser el primero, en la prueba del servidor global.

## 8. Fuera de esta entrega

Reinos, guerra, política, leyes, magia, gremios, oficios, mazmorras generadas, editor, galerías, mods y minijuegos. No se descartan: crecen sobre estos cimientos.

## 9. Decisiones que esperan a Ricardo

| Decisión | Hace falta para | Mientras tanto |
|---|---|---|
| ¿Quién puede publicar libros en el global? | Abrir el global | Solo hechos con plantilla fija |
| ¿Qué se pierde al morir? | Después de la Parada 1 | Nada |
| ¿Qué pasa si se pierde la clave de jugador? | Abrir el global | Avisar y ofrecer exportarla |
| ¿El puente se puede volver a romper? | Guerra o eventos | No |
| ¿Dónde corre el servidor y con qué gasto? | Parada 3 | Solo en local |
