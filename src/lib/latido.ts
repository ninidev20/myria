// Cuánta gente juega, sin saber quién es nadie. El código vive en la web (ninidev20.dev/latido.js) y lo que
// se cuenta se explica en ninidev20.dev/privacidad. Fuera de ninidev20.dev no hace nada.
const ID = 'myria';
const aqui = () => location.hostname === 'ninidev20.dev';
interface Latido { partida(id: string): void; gente(id: string, idioma?: string): Promise<string> }
let pedido: Promise<Latido> | undefined;
/** Llega con una etiqueta y no con `import()`, como en los demás juegos: así la web lo cambia sin volver a publicar Myria. */
const casa = () => (pedido ??= new Promise((si, no) => {
	const s = Object.assign(document.createElement('script'), { type: 'module', src: '/latido.js', onload: () => si((window as unknown as { latido: Latido }).latido), onerror: no });
	document.head.appendChild(s);
}));
/** Entró a un mundo o a una partida. No se dice a cuál. */
export function empezoPartida() {
	if (aqui()) void casa().then((m) => m.partida(ID)).catch(() => {});
}
