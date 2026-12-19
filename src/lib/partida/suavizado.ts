// Cómo se ve a los demás jugadores. Sus poses llegan por la red a saltos (unas 15 por segundo, a
// veces dos juntas y a veces ninguna), así que no se dibujan tal cual: se guarda un poquito de
// historia y se dibuja cada uno unos 120 ms en el pasado, interpolando entre dos poses reales. Si
// la siguiente se atrasa, se sigue un momento en la misma dirección (predicción corta) y luego se
// espera quieto. Sin DOM ni three.js, para probarlo.
//
// Cada pose trae (desde esta versión) el reloj de quien la manda, en milisegundos módulo un
// minuto, en la posición 5. Con él se sabe cuánto tiempo pasó entre dos poses aunque lleguen
// juntas. Las poses de una versión anterior, sin reloj, usan la hora de llegada.
import type { Pose } from '@myria/nucleo';

/** Cuánto en el pasado se dibuja a los demás: lo justo para tener casi siempre dos poses. */
export const RETRASO = 120;
/** Lo más que se predice hacia adelante cuando la siguiente pose no llega. */
export const PREDICCION = 120;
/** Más de esto entre dos poses es un salto (volvió al inicio, lo movió la visita): no se desliza. */
export const SALTO = 6;
/** El reloj de la pose da la vuelta cada minuto. */
export const VUELTA = 60_000;
/** Historia que se guarda por jugador. */
const HISTORIA = 1000;

export type Vista = { pos: { x: number; y: number; z: number }; giro: number; agachado: boolean };

type Muestra = { t: number; x: number; y: number; z: number; giro: number; agachado: boolean; conReloj: boolean };

type Pista = {
	muestras: Muestra[];
	firma: string;
	/** Último reloj recibido y el tiempo acumulado del emisor (sin vueltas). */
	marca: number | null;
	continuo: number;
	/** Diferencia más chica vista entre la llegada y el reloj del emisor (la del paquete más rápido). */
	desfase: number | null;
};

const angulo = (a: number, b: number, k: number) => {
	let d = (b - a) % (Math.PI * 2);
	if (d > Math.PI) d -= Math.PI * 2;
	if (d < -Math.PI) d += Math.PI * 2;
	return a + d * k;
};

const distancia = (a: Muestra, b: Muestra) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

export class Suavizador {
	private pistas = new Map<string, Pista>();

	/** Una pose de `id` tal como está ahora en la sesión. Repetirla no hace nada. */
	recibir(id: string, pose: Pose, ahora: number): void {
		let p = this.pistas.get(id);
		if (!p) this.pistas.set(id, (p = { muestras: [], firma: '', marca: null, continuo: 0, desfase: null }));
		const firma = pose.join(',');
		if (firma === p.firma) return;
		p.firma = firma;

		const marca = pose.length > 5 && Number.isFinite(pose[5]) ? pose[5] : null;
		let t = ahora;
		if (marca !== null) {
			if (p.marca === null) p.continuo = 0;
			else p.continuo += (((marca - p.marca) % VUELTA) + VUELTA) % VUELTA;
			p.marca = marca;
			const llegada = ahora - p.continuo;
			// Se queda con el paquete más rápido, y se suelta medio milisegundo por pose para seguir
			// si los relojes se separan despacio.
			p.desfase = p.desfase === null ? llegada : Math.min(p.desfase + 0.5, llegada);
			t = p.continuo + p.desfase;
		}
		const ultima = p.muestras.at(-1);
		if (ultima && t <= ultima.t) t = ultima.t + 1;
		p.muestras.push({ t, x: pose[0], y: pose[1], z: pose[2], giro: pose[3], agachado: pose[4] === 1, conReloj: marca !== null });
		while (p.muestras.length > 2 && p.muestras[1].t < t - HISTORIA) p.muestras.shift();
	}

	/** Dónde dibujar a cada uno de `vivos` en el instante `ahora`. Olvida a los que ya no están. */
	muestrear(ahora: number, vivos: Iterable<string>): Map<string, Vista> {
		const quedan = new Set(vivos);
		for (const id of [...this.pistas.keys()]) if (!quedan.has(id)) this.pistas.delete(id);
		const r = ahora - RETRASO;
		const salida = new Map<string, Vista>();
		for (const id of quedan) {
			const m = this.pistas.get(id)?.muestras;
			if (!m?.length) continue;
			salida.set(id, vistaEn(m, r));
		}
		return salida;
	}
}

function vistaEn(m: Muestra[], r: number): Vista {
	const ultima = m[m.length - 1];
	if (r >= ultima.t) {
		// Se atrasó la siguiente: un momento en la misma dirección (solo con reloj, que dice de verdad
		// cuánto tardó entre poses; sin él, quieto para no pasarse cuando el otro se detuvo).
		const antes = m[m.length - 2];
		if (antes && ultima.conReloj && distancia(antes, ultima) < SALTO) {
			const dt = ultima.t - antes.t;
			const k = Math.min(r - ultima.t, PREDICCION) / dt;
			if (dt > 0)
				return {
					pos: { x: ultima.x + (ultima.x - antes.x) * k, y: ultima.y + (ultima.y - antes.y) * k, z: ultima.z + (ultima.z - antes.z) * k },
					giro: ultima.giro,
					agachado: ultima.agachado
				};
		}
		return vista(ultima);
	}
	if (r <= m[0].t) return vista(m[0]);
	let i = m.length - 2;
	while (i > 0 && m[i].t > r) i--;
	const a = m[i];
	const b = m[i + 1];
	if (distancia(a, b) >= SALTO) return vista(b);
	const k = (r - a.t) / (b.t - a.t);
	return {
		pos: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k },
		giro: angulo(a.giro, b.giro, k),
		agachado: k < 0.5 ? a.agachado : b.agachado
	};
}

const vista = (m: Muestra): Vista => ({ pos: { x: m.x, y: m.y, z: m.z }, giro: m.giro, agachado: m.agachado });

/** El reloj que viaja en la pose propia. */
export const relojDePose = (ahora: number) => Math.round(ahora) % VUELTA;
