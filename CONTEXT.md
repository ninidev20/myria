# Myria

Myria es una plataforma open source de NiniDev20 para crear y jugar mundos en el navegador, sin registro, offline y con amigos de navegador a navegador. Este glosario fija las palabras que usamos al hablar de ella.

## Personas

**Jugador**:
Cualquier persona que entra a Myria a jugar, de cualquier edad, sin cuenta ni registro.
_Evitar_: usuario, cliente, cuenta

**Creador**:
Un jugador que construye mundos o escribe mods y los comparte con otros.
_Evitar_: desarrollador (cuando se habla del público), autor

**Apodo**:
El nombre que un jugador elige para que otros lo vean; no tiene que ser único.
_Evitar_: usuario, nombre de usuario, nick

**Clave de jugador**:
La identidad de un jugador sin cuenta: la genera su navegador, prueba que es la misma persona en cada partida y se puede llevar a otro equipo.
_Evitar_: cuenta, login, sesión

## Formas de jugar

**Modo offline**:
Jugar en una sola computadora sin ninguna conexión; nada sale del dispositivo.
_Evitar_: modo local, un jugador

**Partida P2P**:
Una sesión entre amigos conectados de navegador a navegador, sin pasar por un servidor de juego.
_Evitar_: sala, lobby (para esto)

**Anfitrión**:
El jugador que abre una partida P2P e invita a los demás; su navegador guarda el mundo y corre los mods, y si se va, la partida termina.
_Evitar_: host, servidor, dueño de la sala

**Link de invitación**:
El enlace que el anfitrión comparte para que sus amigos entren a su partida P2P; dura mientras la partida esté abierta.
_Evitar_: código de sala, invitación

**Señalización**:
El servicio pequeño en Cloudflare que solo ayuda a dos navegadores a encontrarse; no ve la partida.
_Evitar_: servidor de juego, relé, lobby

**Servidor comunitario**:
Un servidor de Myria que corre una persona o comunidad, fuera del servicio oficial.
_Evitar_: servidor privado, servidor propio

**Servicio oficial**:
La infraestructura que opera NiniDev20 para Myria y a la que la comunidad puede conectarse.
_Evitar_: servidor central, la nube

**Hosting gestionado**:
El servicio de pago opcional que mantiene un mundo disponible 24/7 en el servicio oficial.
_Evitar_: plan premium, suscripción

## Controles

**Vista**:
Primera persona (la cámara en los ojos) o tercera persona (la cámara detrás del avatar); es un ajuste del dispositivo, no del mundo.
_Evitar_: cámara, perspectiva (para el ajuste)

**Puntero**:
Mira fija (se captura el ratón y se apunta con el centro) o cursor libre (se apunta con el ratón y arrastrar con clic derecho gira); se elige aparte de la vista.
_Evitar_: modo ratón

**Borde seguro**:
Agachado en suelo firme, caminar no te tira del borde; bajar un escalón o saltar sigue valiendo.
_Evitar_: anti-caída

**Bloque fantasma**:
La vista previa de dónde iría el bloque; la misma elección que usa poner, con aviso de por qué no cabe.
_Evitar_: cursor de bloque

## Juegos del catálogo

**Ronda**:
Una vuelta de un juego, de la cuenta 3, 2, 1 al resultado; la revancha abre otra con la misma gente y la misma configuración.
_Evitar_: match, nivel

**Variante**:
Una copia de un juego del catálogo con datos propios (nombre, tema, tiempo, tablero, vueltas) y sin código; se guarda solo en el dispositivo donde se creó, aparte de los mundos, y tiene su propia revisión, así que su link de invitación no sirve para el juego original.
_Evitar_: experiencia, mod, mapa, copia (eso es de mundos)

**Revisión**:
La versión de las reglas más una huella de la configuración de la variante; un link de invitación solo sirve para su revisión exacta.
_Evitar_: build, versión (a secas)

**Parcela**:
En Construye en 3 minutos, el cuadro de 7 × 7 donde construye cada quien; tiene el marco de su color.
_Evitar_: lote, zona

**Visita**:
El rato al final de una ronda de construir en que se recorren las obras y se vota (sin votarse a sí mismo).
_Evitar_: galería, desfile

## Mundo principal

**Aventura**:
La experiencia principal de Myria (pueblo, expediciones, solares e historia). La misma se juega en el mundo global o en un mundo propio, a solas o con amigos.
_Evitar_: campaña, modo historia, RPG (como nombre)

**Mundo global**:
La aventura que corre en el servicio oficial, la misma para todos; su historia es la oficial de Myria.
_Evitar_: servidor principal, MMO

**Autoridad**:
Quien decide qué pasó en un mundo: el navegador propio, el del anfitrión o el servicio oficial, según dónde se juegue.
_Evitar_: servidor (cuando puede ser un navegador)

**Intención**:
Lo que un jugador pide hacer (recoger, comprar). La autoridad decide si vale; nunca es un resultado.
_Evitar_: comando, evento

**Hecho**:
Algo que ocurrió en un mundo, con su fecha y quiénes participaron. Solo se agregan; nadie los edita.
_Evitar_: evento, logro, registro

**Crónica**:
Lo que un participante cuenta de un hecho, con su firma. Reescribirla no cambia el hecho.
_Evitar_: libro (es solo cómo se ve), historia

**Solar**:
Terreno de la aventura que un jugador compra con moneda del juego y donde construye. No es la parcela de Construye en 3 minutos.
_Evitar_: parcela (para esto), lote

**Cristal**:
El recurso de la aventura: se recoge, se le vende al comerciante y vuelve a salir al rato.
_Evitar_: gema, mineral

**Rombo**:
La pieza dorada que le falta al puente; la suelta el guardián del claro.
_Evitar_: llave

## Contenido

**Mundo**:
Todo lo que un jugador puede abrir y jugar: los bloques, sus reglas y sus mods. Un mundo con mods que cambian cómo se juega sigue siendo un mundo, y todos viven en la lista de mundos de cada jugador.
_Evitar_: experiencia, juego, mapa, nivel

**Copia**:
Un mundo descargado que pasa a ser del jugador, independiente del original y con el crédito de su autor.
_Evitar_: fork, clon, versión

**Forma de bloque**:
La figura que ocupa un bloque dentro de su celda: cubo, medio bloque, escalón o rampa en la fase 0, y formas libres más adelante.
_Evitar_: modelo, malla, tipo de bloque (cuando se habla de la figura)

**Mod**:
Contenido con código que un creador agrega a un mundo y que corre aislado del resto.
_Evitar_: plugin, script, addon

## Comunicación

**Frases fijas**:
El chat de mensajes y emojis ya escritos que Myria ofrece donde puede haber desconocidos.
_Evitar_: chat seguro, chat limitado

**Chat libre**:
El chat de texto escrito por los jugadores, que solo existe en partidas P2P a las que se entró por link de invitación.
_Evitar_: chat abierto, chat general

## Métricas

**Contador de jugadores**:
El número agregado y anónimo de jugadores conectados al servicio oficial en este momento.
_Evitar_: usuarios activos, jugadores en línea (si se refiere a todo Myria)

**Telemetría**:
Datos de uso para mejorar Myria, apagados por defecto y que cada jugador decide activar.
_Evitar_: analítica, tracking
