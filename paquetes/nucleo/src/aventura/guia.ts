// Qué se puede tocar aquí y qué conviene hacer ahora. Solo lee el estado: la autoridad vuelve a
// validar cada intención, así que esto nunca da permiso de nada.
import type { Vec3 } from '../caja';
import type { IdJugador } from '../partidas/ronda';
import { CLARO, LUGARES } from './mapa';
import type { EstadoAventura, MapaAventura } from './reglas';

/** Algo al alcance de la mano. */
export type Cercano =
	| { t: 'recurso'; id: string }
	| { t: 'comerciante' }
	| { t: 'cartel'; solar: string }
	| { t: 'puente' }
	| { t: 'placa' }
	| { t: 'libro' };

const disponible = (e: EstadoAventura, id: string, ahora: number) => !(id in e.agotados) || e.agotados[id] <= ahora;

/** Lo más cercano que se puede usar, con ventaja para lo que se tiene enfrente. */
export function cercano(e: EstadoAventura, mapa: MapaAventura, pies: Vec3, giro: number, ahora: number): Cercano | null {
	const opciones: { que: Cercano; pos: Vec3 }[] = [
		...mapa.recursos.filter((r) => disponible(e, r.id, ahora)).map((r) => ({ que: { t: 'recurso', id: r.id } as const, pos: r.pos })),
		{ que: { t: 'comerciante' }, pos: mapa.comerciante },
		{ que: { t: 'cartel', solar: mapa.solares[0].id }, pos: LUGARES.cartel }
	];
	if (e.pieza === 'puesta') opciones.push({ que: { t: 'placa' }, pos: LUGARES.placa }, { que: { t: 'libro' }, pos: LUGARES.libro });
	else opciones.push({ que: { t: 'puente' }, pos: mapa.puente });

	let mejor: Cercano | null = null;
	let nota = Infinity;
	for (const { que, pos } of opciones) {
		const dx = pos.x - pies.x;
		const dz = pos.z - pies.z;
		const d = Math.hypot(dx, pos.y - pies.y, dz);
		if (d > mapa.alcance) continue;
		const plano = Math.hypot(dx, dz) || 1;
		const enfrente = (-Math.sin(giro) * dx - Math.cos(giro) * dz) / plano;
		const n = d - enfrente * 1.2;
		if (n < nota) [mejor, nota] = [que, n];
	}
	return mejor;
}

export type PasoAventura = 'recoger' | 'vender' | 'comprar' | 'guardian' | 'reparar' | 'contar' | 'explorar';
export type ObjetivoAventura = { paso: PasoAventura; destino: Vec3 };

/** Lo que sigue, para quien no sabe qué hacer. Es una sugerencia: todo se puede hacer en otro orden. */
export function objetivoDe(e: EstadoAventura, mapa: MapaAventura, yo: IdJugador, pies: Vec3, ahora: number): ObjetivoAventura {
	const mio = e.personajes[yo];
	const solar = mapa.solares[0];
	if (e.pieza === 'disponible') return { paso: 'reparar', destino: mapa.puente };
	if (mio && !(solar.id in e.solares)) {
		if (mio.saldo >= solar.precio) return { paso: 'comprar', destino: mapa.comerciante };
		if (mio.saldo + mio.recursos * mapa.precioRecurso >= solar.precio) return { paso: 'vender', destino: mapa.comerciante };
		const cruzable = e.pieza === 'puesta';
		const lista = mapa.recursos.filter((r) => disponible(e, r.id, ahora) && (cruzable || r.pos.x < mapa.puente.x));
		const lejos = (p: Vec3) => Math.hypot(p.x - pies.x, p.z - pies.z);
		const r = lista.reduce<(typeof lista)[number] | null>((m, x) => (!m || lejos(x.pos) < lejos(m.pos) ? x : m), null);
		// Sin cristales a la vista y con algo en la bolsa, se aprovecha para vender.
		if (r) return { paso: 'recoger', destino: r.pos };
		if (mio.recursos) return { paso: 'vender', destino: mapa.comerciante };
	}
	if (e.pieza === 'guardian') return { paso: 'guardian', destino: { x: CLARO.x, y: 0, z: CLARO.z } };
	const hecho = e.hechos.findLast((h) => h.tipo === 'puente-reparado');
	const puedeContar = mapa.textoLibre && hecho?.participantes.some((p) => p.id === yo) && !e.cronicas.some((c) => c.hecho === hecho.id && c.autor.id === yo);
	return puedeContar ? { paso: 'contar', destino: LUGARES.libro } : { paso: 'explorar', destino: LUGARES.mirador };
}
