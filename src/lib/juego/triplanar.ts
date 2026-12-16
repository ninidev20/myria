// Material de piedra, pasto y tierra con las texturas del kit proyectadas en coordenadas del mundo
// (1 repetición por metro), sin depender de las UV de la malla. Así un bloque puesto por el
// jugador, una losa girada y el arco usan la misma textura sin cortes entre caras.
//
// - `eje: 'dominante'` (bloques): cada cara es plana y alineada, así que basta una lectura por
//   textura, la del eje de su normal. Es lo más barato para celulares.
// - `eje: 'mezcla'` (piezas curvas): mezcla las tres proyecciones según la normal.
// - El relieve usa la mezcla «whiteout» de normales de Ben Golus (convención OpenGL, verde +Y).
// - Las texturas llegan después (carga por etapas): mientras tanto se usan una textura blanca de
//   1×1 y una normal plana, y el color del material es el color base del kit. Cambiar de textura
//   solo cambia un uniform: el material no se vuelve a compilar.
import * as THREE from 'three';

export type Triplanar = {
	material: THREE.MeshStandardMaterial;
	/** Pone el albedo (sRGB) y el color que lo multiplica (blanco si la textura ya trae el color). */
	albedo(textura: THREE.Texture, color: THREE.ColorRepresentation): void;
	relieve(textura: THREE.Texture | null): void;
};

export const BLANCA = (() => {
	const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
	t.colorSpace = THREE.SRGBColorSpace;
	t.needsUpdate = true;
	return t;
})();

export const NORMAL_PLANA = (() => {
	const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
	t.needsUpdate = true;
	return t;
})();

type Opciones = {
	color: THREE.ColorRepresentation;
	aspereza: number;
	escalaRelieve: number;
	eje: 'dominante' | 'mezcla';
	/** Oclusión ambiental por vértice (los bloques la traen en el atributo color). */
	ao?: boolean;
	/** Microbisel sugerido en el sombreado (atributo `bisel` de la malla de bloques). */
	bisel?: boolean;
	/**
	 * Se dibuja un poco hacia atrás en profundidad: para el piso bajo una losa, que así nunca
	 * parpadea contra ella y aun así tapa el vacío que deja ver el bisel del borde.
	 */
	atras?: boolean;
};

export function materialTriplanar(o: Opciones): Triplanar {
	const material = new THREE.MeshStandardMaterial({
		color: o.color,
		roughness: o.aspereza,
		metalness: 0,
		vertexColors: !!o.ao,
		polygonOffset: !!o.atras,
		polygonOffsetFactor: o.atras ? 2 : 0,
		polygonOffsetUnits: o.atras ? 4 : 0
	});
	const uniforms = {
		mapaTri: { value: BLANCA as THREE.Texture },
		normalTri: { value: NORMAL_PLANA as THREE.Texture },
		escalaRelieve: { value: 0 }
	};
	material.defines = { ...(material.defines ?? {}), ...(o.eje === 'dominante' ? { TRI_DOMINANTE: '' } : {}), ...(o.bisel ? { CON_BISEL: '' } : {}) };
	material.customProgramCacheKey = () => `tri-${o.eje}-${!!o.bisel}`;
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
				uniform sampler2D normalTri;
				uniform float escalaRelieve;
				varying vec3 vPosTri;
				varying vec3 vNormalTri;
				#ifdef CON_BISEL
				varying vec3 vBisel;
				#endif
				vec3 pesosTri(vec3 n) {
					#ifdef TRI_DOMINANTE
					vec3 a = abs(n);
					return a.x >= a.y && a.x >= a.z ? vec3(1.0, 0.0, 0.0) : a.y >= a.z ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
					#else
					vec3 w = pow(abs(n), vec3(4.0));
					return w / (w.x + w.y + w.z);
					#endif
				}
				vec3 signoTri(vec3 n) { return vec3(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0); }`
			)
			.replace(
				'#include <map_fragment>',
				`{
					vec3 nT = normalize(vNormalTri);
					vec3 wT = pesosTri(nT);
					vec3 sT = signoTri(nT);
					vec2 uvX = vec2(vPosTri.z * sT.x, vPosTri.y);
					vec2 uvY = vec2(vPosTri.x * sT.y, vPosTri.z);
					vec2 uvZ = vec2(-vPosTri.x * sT.z, vPosTri.y);
					vec4 colorT = vec4(0.0);
					if (wT.x > 0.0) colorT += texture2D(mapaTri, uvX) * wT.x;
					if (wT.y > 0.0) colorT += texture2D(mapaTri, uvY) * wT.y;
					if (wT.z > 0.0) colorT += texture2D(mapaTri, uvZ) * wT.z;
					diffuseColor *= colorT;
					#ifdef CON_BISEL
					vec2 bq = min(vBisel.xy, 1.0 - vBisel.xy);
					float borde = min(bq.x, bq.y);
					float canto = 1.0 - smoothstep(0.0, 0.05, borde);
					float brillo = smoothstep(0.025, 0.06, borde) * (1.0 - smoothstep(0.06, 0.1, borde));
					diffuseColor.rgb *= mix(1.0, 0.86, canto * vBisel.z);
					diffuseColor.rgb += diffuseColor.rgb * 0.05 * brillo * vBisel.z;
					#endif
				}`
			)
			.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>
				if (escalaRelieve > 0.0) {
					vec3 nG = normalize(vNormalTri) * faceDirection;
					vec3 wG = pesosTri(nG);
					vec3 sG = signoTri(nG);
					vec2 uvX = vec2(vPosTri.z * sG.x, vPosTri.y);
					vec2 uvY = vec2(vPosTri.x * sG.y, vPosTri.z);
					vec2 uvZ = vec2(-vPosTri.x * sG.z, vPosTri.y);
					vec3 nMundo = vec3(0.0);
					vec2 esc = vec2(escalaRelieve);
					if (wG.x > 0.0) {
						vec3 t = texture2D(normalTri, uvX).xyz * 2.0 - 1.0;
						t.xy *= esc;
						t.x *= sG.x;
						t = vec3(t.xy + nG.zy, abs(t.z) * nG.x);
						nMundo += t.zyx * wG.x;
					}
					if (wG.y > 0.0) {
						vec3 t = texture2D(normalTri, uvY).xyz * 2.0 - 1.0;
						t.xy *= esc;
						t.x *= sG.y;
						t = vec3(t.xy + nG.xz, abs(t.z) * nG.y);
						nMundo += t.xzy * wG.y;
					}
					if (wG.z > 0.0) {
						vec3 t = texture2D(normalTri, uvZ).xyz * 2.0 - 1.0;
						t.xy *= esc;
						t.x *= -sG.z;
						t = vec3(t.xy + nG.xy, abs(t.z) * nG.z);
						nMundo += t.xyz * wG.z;
					}
					normal = normalize(mat3(viewMatrix) * nMundo);
				}`
			);
	};

	return {
		material,
		albedo(textura, color) {
			uniforms.mapaTri.value = textura;
			material.color.set(color);
		},
		relieve(textura) {
			uniforms.normalTri.value = textura ?? NORMAL_PLANA;
			uniforms.escalaRelieve.value = textura ? o.escalaRelieve : 0;
		}
	};
}
