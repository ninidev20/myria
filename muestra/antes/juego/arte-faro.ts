// Carga de decoración de Vuelta al Faro. Los bloques y karts sencillos siguen listos antes.
import * as THREE from 'three';
import { archivo } from '../../rutas';
import type { Pieza } from './rotulos';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

const nombres = ['chispa', 'brasa', 'marea', 'lucero'] as const;
export type KartFaro = (typeof nombres)[number];
const rivales: Record<string, KartFaro> = {
 'piloto-marea': 'marea', 'piloto-bruma': 'lucero', 'piloto-chispa': 'chispa'
};
export function skinFaro(id: string, modoSolo: boolean, color: number): KartFaro {
 if (modoSolo) return rivales[id] ?? 'brasa';
 return nombres[((color % nombres.length) + nombres.length) % nombres.length];
}
export function abrirArteFaro() {
 let cerrado = false;
 const recibidos = new Map<string, GLTF>();
 const pedidos = new Map<string, Promise<GLTF | undefined>>();
 function soltar(g: GLTF) {
  const mallas = new Set<THREE.BufferGeometry>(), materiales = new Set<THREE.Material>();
  g.scene.traverse(o => {
   if (!(o instanceof THREE.Mesh)) return;
   mallas.add(o.geometry);
   for (const m of Array.isArray(o.material) ? o.material : [o.material]) materiales.add(m);
  });
  for (const m of mallas) m.dispose();
  for (const m of materiales) m.dispose();
 }
 function pedir(nombre: string) {
  if (cerrado) return Promise.resolve(undefined);
  let p = pedidos.get(nombre);
  if (!p) {
   p = import('three/addons/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(archivo('arte/faro-v2/' + nombre + '.glb')))
    .then(g => {
     if (cerrado) { soltar(g); return undefined; }
     recibidos.set(nombre, g);
     return g;
    })
    .catch(() => undefined);
   pedidos.set(nombre, p);
  }
  return p;
 }
 return {
  faro: () => pedir('faro-umbral'),
  kart(skin: KartFaro) {
   const nombre = 'kart-' + skin;
   const g = recibidos.get(nombre);
   if (!g) { void pedir(nombre); return undefined; }
   return g.scene.clone(true);
  },
  dispose() { cerrado = true; for (const g of recibidos.values()) soltar(g); recibidos.clear(); pedidos.clear(); }
 };
}
export function montarKartFaro(m: THREE.Group, p: Pieza, reducido: boolean) {
 m.rotation.y = Math.PI;
 const ruedas = ['LF','LB','RF','RB'].map(id => m.getObjectByName('Spin_' + id));
 const delanteras = ['LF','RF'].map(id => m.getObjectByName('Steer_' + id));
 const chasis = m.getObjectByName('ChassisPivot');
 const base = chasis?.position.y ?? 0;
 let x=p.x, z=p.z, giro=p.giro ?? 0, fase=0, giroRuedas=0;
 return (s: Pieza) => {
  const g=s.giro ?? 0, dx=s.x-x, dz=s.z-z;
  const dtheta=Math.atan2(Math.sin(g-giro), Math.cos(g-giro));
  const dist=-(dx*Math.sin(g)+dz*Math.cos(g));
  x=s.x; z=s.z; giro=g;
  if (reducido) return;
  // No hacer saltar las llantas tras un reset de pista o un ajuste brusco de red.
  if (Math.hypot(dx,dz)<3) fase=(fase+dist/.233)%(2*Math.PI);
  const esperado=Math.abs(dist)>.002 ? THREE.MathUtils.clamp(dtheta*1.3/Math.abs(dist),-.5,.5) : 0;
  giroRuedas=THREE.MathUtils.lerp(giroRuedas, esperado,.27);
  for (const wheel of ruedas) if (wheel) wheel.rotation.x=fase;
  for (const joint of delanteras) if (joint) joint.rotation.y=giroRuedas;
  if (chasis) {
   chasis.rotation.z=-giroRuedas*.13;
   chasis.position.y=base+Math.abs(giroRuedas)*.023;
  }
 };
}
