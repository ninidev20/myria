// Material de piedra, pasto y tierra con el pixel art proyectado en coordenadas del mundo (32
// píxeles por metro), sin depender de las UV de la malla. Así un bloque puesto por el jugador, una
// losa girada y el arco usan la misma textura sin cortes entre caras.
//
// - Cada píxel toma una sola proyección, la del eje de su normal: es una lectura de textura (lo más
//   barato para celulares) y los píxeles nunca salen mezclados ni borrosos.
// - Los bloques llevan un canto de un píxel (atributo `bisel` de la malla): luz arriba y a la
//   izquierda, sombra abajo y a la derecha. Se apaga de lejos, donde un píxel ya no se distingue.
// - La luz es difusa (Lambert): el brillo lo trae pintado la textura.
import * as THREE from 'three';
import { POR_METRO } from './pixeles';
import { METROS } from './texturas';

export type Triplanar = { material: THREE.MeshLambertMaterial };

type Opciones = {
	mapa: THREE.Texture;
	/** Lo que multiplica a la textura (blanco si ya trae su color). */
	color?: THREE.ColorRepresentation;
	/** Oclusión ambiental por vértice (los bloques la traen en el atributo color). */
	ao?: boolean;
	/** Fuerza del canto pixelado de cada bloque, de 0 a 1; sin él no se pide el atributo `bisel`. */
	canto?: number;
	/**
	 * Se dibuja un poco hacia atrás en profundidad: para el piso bajo una losa, que así nunca
	 * parpadea contra ella y aun así tapa el vacío que deja ver el bisel del borde.
	 */
	atras?: boolean;
};

export function materialTriplanar(o: Opciones): Triplanar {
	const conCanto = o.canto !== undefined;
	const material = new THREE.MeshLambertMaterial({
		color: o.color ?? '#ffffff',
		vertexColors: !!o.ao,
		polygonOffset: !!o.atras,
		polygonOffsetFactor: o.atras ? 2 : 0,
		polygonOffsetUnits: o.atras ? 4 : 0
	});
	const uniforms = { mapaTri: { value: o.mapa }, canto: { value: o.canto ?? 0 } };
	material.defines = { ...(material.defines ?? {}), ...(conCanto ? { CON_BISEL: '' } : {}) };
	material.customProgramCacheKey = () => `tri-${conCanto}`;
	material.onBeforeCompile = (s) => {
		Object.assign(s.uniforms, uniforms);
		s.vertexShader = s.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				varying vec3 vPosTri;
				varying vec3 vNormalTri;
				#ifdef CON_BISEL
				attribute vec3 bisel;
				varying vec3 vBisel;
				#endif`
			)
			.replace(
				'#include <worldpos_vertex>',
				`#include <worldpos_vertex>
				{
					vec4 pm = vec4(transformed, 1.0);
					#ifdef USE_INSTANCING
					pm = instanceMatrix * pm;
					#endif
					vPosTri = (modelMatrix * pm).xyz;
					vec3 nm = objectNormal;
					#ifdef USE_INSTANCING
					nm = mat3(instanceMatrix) * nm;
					#endif
					vNormalTri = normalize(mat3(modelMatrix) * nm);
					#ifdef CON_BISEL
					vBisel = bisel;
					#endif
				}`
			);
		s.fragmentShader = s.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				uniform sampler2D mapaTri;
				uniform float canto;
				varying vec3 vPosTri;
				varying vec3 vNormalTri;
				#ifdef CON_BISEL
				varying vec3 vBisel;
				#endif`
			)
			.replace(
				'#include <map_fragment>',
				`{
					vec3 nT = vNormalTri;
					vec3 aT = abs(nT);
					// En las piezas curvas los gradientes salen de la posición, que es continua: así no
					// se marca una línea donde cambia el eje.
					vec3 p = vPosTri / ${METROS.toFixed(1)};
					vec3 gx = dFdx(p);
					vec3 gy = dFdy(p);
					vec2 uvT; vec2 dx; vec2 dy;
					if (aT.y >= aT.x && aT.y >= aT.z) { uvT = vec2(p.x, -p.z); dx = gx.xz; dy = gy.xz; }
					else if (aT.x >= aT.z) { uvT = vec2(nT.x > 0.0 ? -p.z : p.z, p.y); dx = gx.zy; dy = gy.zy; }
					else { uvT = vec2(nT.z > 0.0 ? p.x : -p.x, p.y); dx = gx.xy; dy = gy.xy; }
					#ifdef CON_BISEL
					// Bloques: cada cara es plana, y la lectura simple es la más barata.
					diffuseColor *= texture2D(mapaTri, uvT);
					#else
					diffuseColor *= textureGrad(mapaTri, uvT, dx, dy);
					#endif
					#ifdef CON_BISEL
					vec2 q = floor(vBisel.xy * ${POR_METRO.toFixed(1)});
					vec2 fino = fwidth(vBisel.xy) * ${POR_METRO.toFixed(1)};
					float ver = canto * vBisel.z * (1.0 - smoothstep(0.7, 2.0, max(fino.x, fino.y)));
					float sombraT = max(step(q.y, 0.5), step(${(POR_METRO - 1.5).toFixed(1)}, q.x));
					float luzT = max(step(${(POR_METRO - 1.5).toFixed(1)}, q.y), step(q.x, 0.5)) * (1.0 - sombraT);
					diffuseColor.rgb *= 1.0 - 0.5 * ver * sombraT + 0.3 * ver * luzT;
					#endif
				}`
			);
	};
	return { material };
}
