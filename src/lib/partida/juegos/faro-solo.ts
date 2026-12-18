// Carrera local: la mesa simula y valida a los rivales. Nunca entra en la sesión por enlace.
import {
	azar, conducir, cruzaPuerta, enPista, faro, giroDe, LARGO_PISTA, PISTA, puntoDePista,
	reaparecer, siguientePuerta, salida, type AccionFaro, type Coche, type ConfigFaro, type EstadoFaro,
	type Mando, type Reglas
} from '@myria/nucleo';

const PASO = 25; // ms, independiente de FPS.
const ATRASO_MAXIMO = 250; // No simular minutos de pestaña suspendida en un solo cuadro.
const DESFASE_SALIDA = PISTA.recta / 2;
const GIRAR = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export const PILOTOS_FARO = [
	{ id: 'piloto-marea', apodo: 'Marea', color: 1, lado: 1.62, recta: 14.6, curva: 9.6, demora: 230 },
	{ id: 'piloto-bruma', apodo: 'Bruma', color: 2, lado: -.85, recta: 13, curva: 11.8, demora: 390 },
	{ id: 'piloto-chispa', apodo: 'Chispa', color: 3, lado: .38, recta: 12.5, curva: 9.3, demora: 620 }
] as const;
type Piloto = (typeof PILOTOS_FARO)[number];

type RivalFaro = {
	piloto: Piloto;
	coche: Coche;
	mando: Mando;
	/** Coordenada longitudinal estimada; solo para orientar, no puntúa. */
	s: number;
	fuera: number;
	variacion: number;
};

export type EstadoFaroSolo = EstadoFaro & { rivales: RivalFaro[]; simulado: number };

const quieto: Mando = { acelerar: 0, girar: 0 };

/** Proyecta localmente sobre la pista; no puede saltar a la recta del otro lado. */
function estimarS(c: Coche, s: number) {
	const p = puntoDePista(s);
	const d = clamp((c.x - p.x) * p.tx + (c.z - p.z) * p.tz, -3, 3);
	return s + d;
}

function pasoRival(r: RivalFaro, antes: number, inicio: number, ultima: number): RivalFaro {
	const c = r.coche;
	if (antes < inicio + r.piloto.demora) return r;
	const s = estimarS(c, r.s);
	const anticipar = Math.max(4, 1.2 + c.vel * .36);
	const p = puntoDePista(s + anticipar);
	const lejos = puntoDePista(s + anticipar + 3);
	const cambioCurva = Math.abs(GIRAR(giroDe(lejos.tx, lejos.tz) - giroDe(p.tx, p.tz)));
	const curva = clamp(cambioCurva * 5, 0, 1);
	const velocidad = r.piloto.recta + (r.piloto.curva - r.piloto.recta) * curva + r.variacion;
	// Mantiene su trazada; Chispa arranca exterior derecho y pasa gradualmente al centro.
	const desv = r.piloto.lado;
	const apunta = giroDe(p.x - p.tz * desv - c.x, p.z + p.tx * desv - c.z);
	const error = GIRAR(apunta - c.giro);
	const mando = { acelerar: clamp((velocidad - c.vel) * .72, -1, 1), girar: clamp(-error * 2.15, -1, 1) };
	let coche = conducir(c, mando, PASO / 1000);
	const fuera = enPista(coche.x, coche.z) ? 0 : r.fuera + PASO;
	if (fuera >= 3000) {
		coche = reaparecer(ultima);
		const re = DESFASE_SALIDA + ultima * LARGO_PISTA / PISTA.puertas + .8;
		return { ...r, coche, mando: quieto, s: re, fuera: 0 };
	}
	return { ...r, coche, mando, s, fuera };
}

export function cocheRivalVisual(r: RivalFaro, e: EstadoFaroSolo, ahora: number): Coche {
	// Solo suaviza la pose; esta posición nunca llega a las reglas ni al marcador.
	if (e.fase !== 'juego' || e.progreso[r.piloto.id].llegada !== null) return r.coche;
	return conducir(r.coche, r.mando, clamp(ahora - e.simulado, 0, 100) / 1000);
}

export const faroSolo: Reglas<ConfigFaro, EstadoFaroSolo, AccionFaro, EstadoFaroSolo> = {
	...faro,
	salio: undefined,
	posesVisibles: undefined,
	crear(config, jugadores, semilla, ahora) {
		const e = faro.crear(config, [...jugadores.slice(0, 1), ...PILOTOS_FARO.map(({ id, apodo, color }) => ({ id, apodo, color }))], semilla, ahora);
		const rp = azar(semilla);
		const rivales = PILOTOS_FARO.map((piloto): RivalFaro => {
			const carril = e.carriles[piloto.id];
			return { piloto, coche: salida(carril), mando: quieto, s: DESFASE_SALIDA + 2 + Math.floor(carril / 2) * 3, fuera: 0, variacion: (rp() - .5) * .48 };
		});
		return { ...e, rivales, simulado: e.inicio };
	},
	aplicar(e, quien, a, ahora) {
		if (e.rivales.some(({ piloto }) => piloto.id === quien)) return null;
		const sig = faro.aplicar(e, quien, a, ahora);
		return sig ? { ...e, ...sig } : null;
	},
	avanzar(e, ahora) {
		let base = faro.avanzar(e, ahora);
		if (base.fase !== 'juego') return base === e ? e : { ...e, ...base };
		// Mantiene el paso fijo en condiciones normales; al volver de una pestaña dormida,
		// descarta tiempo de simulación atrasado, no otorga puertas que no se cruzaron.
		let simulado = ahora - e.simulado > ATRASO_MAXIMO ? ahora - ATRASO_MAXIMO : e.simulado;
		if (simulado + PASO > ahora) return base === e ? e : { ...e, ...base };
		let rivales = e.rivales;
		while (simulado + PASO <= ahora && base.fase === 'juego') {
			const antes = simulado;
			simulado += PASO;
			rivales = rivales.map((r) => {
				const p = base.progreso[r.piloto.id];
				if (p.llegada !== null) return r;
				const n = siguientePuerta(p);
				const siguiente = pasoRival(r, antes, base.inicio, (p.pasadas - 1) % PISTA.puertas);
				if (siguiente.fuera !== 0 || r.fuera + PASO >= 3000) return siguiente;
				if (cruzaPuerta(n, r.coche.x, r.coche.z, siguiente.coche.x, siguiente.coche.z)) {
					base = faro.aplicar(base, r.piloto.id, { t: 'puerta', n }, simulado) ?? base;
				}
				return siguiente;
			});
		}
		return { ...e, ...base, rivales, simulado };
	},
	vista: (e) => e
};
