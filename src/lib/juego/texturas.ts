// Lleva el pixel art de pixeles.ts a la tarjeta gráfica: de cerca se ven los píxeles nítidos
// (`NearestFilter`) y de lejos se promedian (mipmaps), para que no hormigueen al caminar.
import * as THREE from 'three';
import { pintar, plantar, promedio, LADO_TEXTURA, POR_METRO, type Lienzo, type NombrePlanta, type NombreTextura } from './pixeles';

/** Metros que cubre una textura antes de repetirse. */
export const METROS = LADO_TEXTURA / POR_METRO;

function subir(l: Lienzo, repetir: boolean, anisotropia: number): THREE.DataTexture {
	const t = new THREE.DataTexture(l.d, l.w, l.h);
	t.colorSpace = THREE.SRGBColorSpace;
	t.wrapS = t.wrapT = repetir ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
	t.magFilter = THREE.NearestFilter;
	t.minFilter = THREE.LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = anisotropia;
	t.needsUpdate = true;
	return t;
}

export const texturaPixel = (nombre: NombreTextura, anisotropia = 1) => subir(pintar(nombre), true, anisotropia);
export const texturaPlanta = (nombre: NombrePlanta) => subir(plantar(nombre), false, 1);

/** Cuánto correr una textura para avanzar `metros` de píxel en píxel, como el resto del dibujo. */
export const pasoDePixel = (metros: number) => (Math.floor(metros * POR_METRO) / LADO_TEXTURA) % 1;

/**
 * Color para una textura que tiñe (corteza, hojas, talla, tablas): se aclara lo que la textura
 * oscurece, y así la pieza conserva de lejos el color que tenía.
 */
export function tenir(color: THREE.Color, nombre: NombreTextura): THREE.Color {
	const [r, g, b] = promedio(pintar(nombre));
	const m = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
	return new THREE.Color().setRGB(color.r / m.r, color.g / m.g, color.b / m.b, THREE.LinearSRGBColorSpace);
}
