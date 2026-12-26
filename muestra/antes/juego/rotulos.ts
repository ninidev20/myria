// Rótulos y piezas sobre el piso de un juego: números pintados en una casilla, banderas con
// mástil y tela (se distinguen por la forma, no solo por el color), minas, coches y puertas de una
// pista. Solo se dibuja lo que se pide; lo que deja de nombrarse se quita. Las texturas de texto,
// las formas y los materiales se reusan, y una pieza que ya estaba solo se mueve.
import * as THREE from 'three';
import { montarKartFaro, type KartFaro } from './arte-faro';

/** Un texto plano sobre el piso, leído desde el lado sur (mirando hacia -z). */
export type Rotulo = { x: number; y: number; z: number; texto: string; color: string; tam: number };

/**
 * Una pieza que se para sobre el piso. El giro (radianes, como el de la cámara: 0 mira a −z) orienta
 * el coche y la puerta; el ancho es el de la puerta.
 */
export type Pieza = {
	tipo: 'bandera' | 'mina' | 'coche' | 'puerta';
	x: number;
	y: number;
	z: number;
	color: string;
	giro?: number;
	ancho?: number;
	/** Más chica y transparente (una puerta que todavía no toca). */
	tenue?: boolean;
	/** Para reusar la misma pieza entre cuadros (un coche que se mueve). */
	id?: string;
	kart?: KartFaro;
};

export type Rotulos = {
	objeto: THREE.Group;
	rotulos(lista: readonly Rotulo[]): void;
	piezas(lista: readonly Pieza[]): void;
	dispose(): void;
};

export function crearRotulos(karts?: (skin: KartFaro) => THREE.Group | undefined, reducido = false): Rotulos {
	const movimiento = new WeakMap<THREE.Group, (p: Pieza) => void>();
	const objeto = new THREE.Group();
	const grupoTextos = new THREE.Group();
	const grupoPiezas = new THREE.Group();
	objeto.add(grupoTextos, grupoPiezas);

	const texturas = new Map<string, THREE.CanvasTexture>();
	const materiales = new Map<string, THREE.Material>();
	let piezasVivas = new Map<string, THREE.Group>();

	const plano = new THREE.PlaneGeometry(1, 1);
	const mastil = new THREE.CylinderGeometry(0.045, 0.045, 1.25, 8);
	const tela = (() => {
		const f = new THREE.Shape();
		f.moveTo(0, 0).lineTo(0.62, -0.2).lineTo(0, -0.42).lineTo(0, 0);
		return new THREE.ShapeGeometry(f);
	})();
	const cuerpoMina = new THREE.IcosahedronGeometry(0.34, 0);
	const puas = new THREE.OctahedronGeometry(0.5, 0);
	const chasis = new THREE.BoxGeometry(1.1, 0.42, 1.8);
	const cabina = new THREE.BoxGeometry(0.8, 0.32, 0.7);
	const rueda = new THREE.CylinderGeometry(0.26, 0.26, 0.2, 12);
	const poste = new THREE.BoxGeometry(0.3, 1, 0.3);
	const barra = new THREE.BoxGeometry(1, 0.45, 0.16);
	const formas = [plano, mastil, tela, cuerpoMina, puas, chasis, cabina, rueda, poste, barra];

	function textura(texto: string, color: string) {
		const clave = `${texto}|${color}`;
		let t = texturas.get(clave);
		if (!t) {
			const lienzo = document.createElement('canvas');
			lienzo.width = lienzo.height = 128;
			const c = lienzo.getContext('2d')!;
			c.font = '800 104px system-ui, sans-serif';
			c.textAlign = 'center';
			c.textBaseline = 'middle';
			// Borde claro: el número se lee sobre cualquier piso y con poca luz.
			c.lineWidth = 14;
			c.lineJoin = 'round';
			c.strokeStyle = '#fbf6e8';
			c.strokeText(texto, 64, 70);
			c.fillStyle = color;
			c.fillText(texto, 64, 70);
			t = new THREE.CanvasTexture(lienzo);
			t.colorSpace = THREE.SRGBColorSpace;
			t.anisotropy = 4;
			texturas.set(clave, t);
		}
		return t;
	}

	function material(clave: string, crear: () => THREE.Material) {
		let m = materiales.get(clave);
		if (!m) {
			m = crear();
			materiales.set(clave, m);
		}
		return m;
	}

	const lambert = (color: string) => material(`l|${color}`, () => new THREE.MeshLambertMaterial({ color }));

	function armar(p: Pieza): THREE.Group {
		const g = new THREE.Group();
		if (p.tipo === 'bandera') {
			const palo = new THREE.Mesh(mastil, lambert('#3a2f2a'));
			palo.position.y = 0.62;
			const trapo = new THREE.Mesh(
				tela,
				material(`tela|${p.color}`, () => new THREE.MeshLambertMaterial({ color: p.color, side: THREE.DoubleSide }))
			);
			trapo.position.set(0.04, 1.24, 0);
			// Se ve igual desde cualquier lado: la tela mira en diagonal.
			trapo.rotation.y = Math.PI / 4;
			g.add(palo, trapo);
		} else if (p.tipo === 'mina') {
			const m = material(`mina|${p.color}`, () => new THREE.MeshLambertMaterial({ color: p.color, flatShading: true }));
			const cuerpo = new THREE.Mesh(cuerpoMina, m);
			const pua = new THREE.Mesh(puas, m);
			pua.scale.setScalar(0.85);
			cuerpo.position.y = pua.position.y = 0.38;
			g.add(cuerpo, pua);
		} else if (p.tipo === 'coche') {
			const negro = lambert('#1e1b22');
			const cuerpo = new THREE.Mesh(chasis, lambert(p.color));
			cuerpo.position.y = 0.42;
			const techo = new THREE.Mesh(cabina, negro);
			techo.position.set(0, 0.78, 0.35);
			g.add(cuerpo, techo);
			for (const [rx, rz] of [
				[-0.6, -0.6],
				[0.6, -0.6],
				[-0.6, 0.6],
				[0.6, 0.6]
			]) {
				const r = new THREE.Mesh(rueda, negro);
				r.rotation.z = Math.PI / 2;
				r.position.set(rx, 0.26, rz);
				g.add(r);
			}
		} else {
			// La puerta cruza la pista: su ancho va de lado a lado de la marcha.
			const ancho = p.ancho ?? 6;
			const alto = p.tenue ? 2.2 : 3;
			const m = material(`puerta|${p.color}|${p.tenue ? 1 : 0}`, () =>
				p.tenue
					? new THREE.MeshLambertMaterial({ color: p.color, transparent: true, opacity: 0.45, depthWrite: false })
					: new THREE.MeshLambertMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.35 })
			);
			for (const lado of [-1, 1]) {
				const pp = new THREE.Mesh(poste, m);
				pp.scale.y = alto;
				pp.position.set((lado * ancho) / 2, alto / 2, 0);
				g.add(pp);
			}
			const arriba = new THREE.Mesh(barra, m);
			arriba.scale.x = ancho + 0.3;
			arriba.position.y = alto;
			g.add(arriba);
		}
		return g;
	}

	return {
		objeto,
		rotulos(lista) {
			for (const hijo of [...grupoTextos.children]) grupoTextos.remove(hijo);
			for (const r of lista) {
				const m = material(`t|${r.texto}|${r.color}`, () => {
					return new THREE.MeshBasicMaterial({ map: textura(r.texto, r.color), transparent: true, depthWrite: false, fog: false });
				});
				const malla = new THREE.Mesh(plano, m);
				malla.rotation.x = -Math.PI / 2;
				malla.scale.setScalar(r.tam);
				malla.position.set(r.x, r.y + 0.02, r.z);
				grupoTextos.add(malla);
			}
		},
		piezas(lista) {
			const vivas = new Map<string, THREE.Group>();
			lista.forEach((p, i) => {
				const clave = `${p.tipo}|${p.color}|${p.ancho ?? ''}|${p.tenue ? 1 : 0}|${p.id ?? i}|${p.kart ?? ''}`;
				let g = piezasVivas.get(clave);
				if (!g) {
					g = armar(p);
					grupoPiezas.add(g);
				}
				if (p.tipo === 'coche' && p.kart && karts && !movimiento.has(g)) {
					const m = karts(p.kart);
					if (m) { g.clear(); g.add(m); movimiento.set(g, montarKartFaro(m, p, reducido)); }
				}
				movimiento.get(g)?.(p);
				g.position.set(p.x, p.y, p.z);
				g.rotation.y = p.giro ?? 0;
				vivas.set(clave, g);
			});
			for (const [clave, g] of piezasVivas) if (!vivas.has(clave)) grupoPiezas.remove(g);
			piezasVivas = vivas;
		},
		dispose() {
			for (const hijo of [...grupoTextos.children]) grupoTextos.remove(hijo);
			for (const hijo of [...grupoPiezas.children]) grupoPiezas.remove(hijo);
			piezasVivas.clear();
			for (const t of texturas.values()) t.dispose();
			for (const m of materiales.values()) m.dispose();
			for (const f of formas) f.dispose();
		}
	};
}
