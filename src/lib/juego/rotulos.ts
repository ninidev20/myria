// Rótulos y piezas sobre el piso de un juego: números pintados en una casilla, banderas con
// mástil y tela (se distinguen por la forma, no solo por el color) y minas. Solo se dibuja lo que
// se pide; lo que deja de nombrarse se quita. Las texturas de texto se reusan.
import * as THREE from 'three';

/** Un texto plano sobre el piso, leído desde el lado sur (mirando hacia -z). */
export type Rotulo = { x: number; y: number; z: number; texto: string; color: string; tam: number };
/** Una pieza que se para sobre el piso. */
export type Pieza = { tipo: 'bandera' | 'mina'; x: number; y: number; z: number; color: string };

export type Rotulos = {
	objeto: THREE.Group;
	rotulos(lista: readonly Rotulo[]): void;
	piezas(lista: readonly Pieza[]): void;
	dispose(): void;
};

export function crearRotulos(): Rotulos {
	const objeto = new THREE.Group();
	const grupoTextos = new THREE.Group();
	const grupoPiezas = new THREE.Group();
	objeto.add(grupoTextos, grupoPiezas);

	const texturas = new Map<string, THREE.CanvasTexture>();
	const materiales = new Map<string, THREE.Material>();
	const plano = new THREE.PlaneGeometry(1, 1);
	const mastil = new THREE.CylinderGeometry(0.045, 0.045, 1.25, 8);
	const tela = (() => {
		const f = new THREE.Shape();
		f.moveTo(0, 0).lineTo(0.62, -0.2).lineTo(0, -0.42).lineTo(0, 0);
		return new THREE.ShapeGeometry(f);
	})();
	const cuerpoMina = new THREE.IcosahedronGeometry(0.34, 0);
	const puas = new THREE.OctahedronGeometry(0.5, 0);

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

	const vaciar = (g: THREE.Group) => {
		for (const hijo of [...g.children]) g.remove(hijo);
	};

	return {
		objeto,
		rotulos(lista) {
			vaciar(grupoTextos);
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
			vaciar(grupoPiezas);
			for (const p of lista) {
				const g = new THREE.Group();
				g.position.set(p.x, p.y, p.z);
				if (p.tipo === 'bandera') {
					const palo = new THREE.Mesh(mastil, material('palo', () => new THREE.MeshLambertMaterial({ color: '#3a2f2a' })));
					palo.position.y = 0.62;
					const trapo = new THREE.Mesh(
						tela,
						material(`tela|${p.color}`, () => new THREE.MeshLambertMaterial({ color: p.color, side: THREE.DoubleSide }))
					);
					trapo.position.set(0.04, 1.24, 0);
					g.add(palo, trapo);
					// Se ve igual desde cualquier lado: la tela mira en diagonal.
					g.rotation.y = Math.PI / 4;
				} else {
					const m = material(`mina|${p.color}`, () => new THREE.MeshLambertMaterial({ color: p.color, flatShading: true }));
					const cuerpo = new THREE.Mesh(cuerpoMina, m);
					const pua = new THREE.Mesh(puas, m);
					pua.scale.setScalar(0.85);
					cuerpo.position.y = pua.position.y = 0.38;
					g.add(cuerpo, pua);
				}
				grupoPiezas.add(g);
			}
		},
		dispose() {
			vaciar(grupoTextos);
			vaciar(grupoPiezas);
			for (const t of texturas.values()) t.dispose();
			for (const m of materiales.values()) m.dispose();
			plano.dispose();
			mastil.dispose();
			tela.dispose();
			cuerpoMina.dispose();
			puas.dispose();
		}
	};
}
