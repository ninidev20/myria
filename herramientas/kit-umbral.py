#!/usr/bin/env python3
"""Prepara los recursos del kit 3D de Isla Umbral (paquete de Arais) para el juego.

Uso: python3 herramientas/kit-umbral.py RUTA/AL/kit-3d-v1 static/arte/umbral

Hace los archivos livianos que descarga /jugar (nunca la portada):
- piezas.glb.gz: 12 piezas (sin la planta y sin UV) en un solo GLB, con posiciones en enteros de
  16 bits y normales en 8 bits (KHR_mesh_quantization, que three.js lee sin decodificador), y
  comprimido con gzip (el navegador lo abre con DecompressionStream). Cada pieza es un nodo de
  primer nivel con su id del catálogo.
- texturas/<material>-{albedo,normal}-{512,1024}.webp
- plantas/<id>.webp (256 con transparencia)
- cielo-{2048,4096}.webp

Necesita Python 3 con numpy y Pillow.
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

PIEZAS = [
    'losa-1x2', 'losa-2x2', 'escalon', 'borde-recto', 'borde-exterior', 'borde-interior',
    'borde-curvo', 'roca-p', 'roca-m', 'roca-g', 'arco', 'arbol'
]
# Sin UV: el juego pinta la piedra con proyección triplanar en coordenadas del mundo (1 repetición
# por metro, sin cortes entre caras) y el árbol usa colores de fábrica. Las plantas son planos con
# sus WebP, así que planta.glb no hace falta.

FLOAT, SHORT, BYTE = 5126, 5122, 5120


def leer_glb(ruta: Path):
    datos = ruta.read_bytes()
    largo = struct.unpack('<I', datos[12:16])[0]
    gltf = json.loads(datos[20:20 + largo])
    pos = 20 + largo
    largo_bin = struct.unpack('<I', datos[pos:pos + 4])[0]
    binario = datos[pos + 8:pos + 8 + largo_bin]
    return gltf, binario


def leer_accesor(gltf, binario, i):
    a = gltf['accessors'][i]
    vista = gltf['bufferViews'][a['bufferView']]
    tipos = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
    comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = tipos[a['componentType']]
    inicio = vista.get('byteOffset', 0) + a.get('byteOffset', 0)
    paso = vista.get('byteStride')
    tam = np.dtype(dt).itemsize * comps
    if paso and paso != tam:
        filas = [np.frombuffer(binario, dt, comps, inicio + k * paso) for k in range(a['count'])]
        return np.array(filas)
    arr = np.frombuffer(binario, dt, a['count'] * comps, inicio)
    return arr.reshape(a['count'], comps) if comps > 1 else arr


class Salida:
    def __init__(self):
        self.gltf = {
            'asset': {'version': '2.0', 'generator': 'myria/herramientas/kit-umbral.py'},
            'extensionsUsed': ['KHR_mesh_quantization'],
            'extensionsRequired': ['KHR_mesh_quantization'],
            'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [],
            'accessors': [], 'bufferViews': [], 'buffers': [{'byteLength': 0}]
        }
        self.binario = bytearray()
        self.materiales = {}

    def vista(self, datos: bytes, objetivo=None, paso=None):
        while len(self.binario) % 4:
            self.binario.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.binario), 'byteLength': len(datos)}
        if objetivo:
            v['target'] = objetivo
        if paso:
            v['byteStride'] = paso
        self.binario.extend(datos)
        self.gltf['bufferViews'].append(v)
        return len(self.gltf['bufferViews']) - 1

    def accesor(self, vista, tipo_comp, cuenta, tipo, normalizado=False, minimo=None, maximo=None):
        a = {'bufferView': vista, 'componentType': tipo_comp, 'count': cuenta, 'type': tipo}
        if normalizado:
            a['normalized'] = True
        if minimo is not None:
            a['min'] = minimo
            a['max'] = maximo
        self.gltf['accessors'].append(a)
        return len(self.gltf['accessors']) - 1

    def material(self, m):
        nombre = m.get('name', 'material').split('.')[0]
        clave = json.dumps({**m, 'name': nombre}, sort_keys=True)
        if clave not in self.materiales:
            self.gltf['materials'].append({**m, 'name': nombre})
            self.materiales[clave] = len(self.gltf['materials']) - 1
        return self.materiales[clave]

    def guardar(self, ruta: Path):
        while len(self.binario) % 4:
            self.binario.append(0)
        self.gltf['buffers'][0]['byteLength'] = len(self.binario)
        texto = json.dumps(self.gltf, separators=(',', ':')).encode()
        while len(texto) % 4:
            texto += b' '
        total = 12 + 8 + len(texto) + 8 + len(self.binario)
        with open(ruta, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(texto), 0x4E4F534A))
            f.write(texto)
            f.write(struct.pack('<II', len(self.binario), 0x004E4942))
            f.write(self.binario)


def agregar_pieza(salida: Salida, pieza: str, gltf, binario):
    """Junta las partes de la pieza en una malla por material (menos llamadas de dibujo) y la cuantiza."""
    grupos = {}
    for nodo in gltf['nodes']:
        if 'mesh' not in nodo:
            continue
        # Las piezas del kit solo traen traslación por nodo (sin giro ni escala).
        assert not any(k in nodo for k in ('rotation', 'scale', 'matrix')), nodo.get('name')
        t = np.array(nodo.get('translation', [0, 0, 0]), np.float64)
        for p in gltf['meshes'][nodo['mesh']]['primitives']:
            assert p.get('mode', 4) == 4
            mat = gltf['materials'][p['material']] if 'material' in p else {'name': 'material'}
            g = grupos.setdefault(mat.get('name', 'material').split('.')[0], {'mat': mat, 'pos': [], 'nor': [], 'idx': [], 'n': 0})
            pos = leer_accesor(gltf, binario, p['attributes']['POSITION']).astype(np.float64) + t
            nor = leer_accesor(gltf, binario, p['attributes']['NORMAL']).astype(np.float64)
            idx = leer_accesor(gltf, binario, p['indices']).astype(np.int64) if 'indices' in p else np.arange(len(pos))
            g['pos'].append(pos)
            g['nor'].append(nor)
            g['idx'].append(idx + g['n'])
            g['n'] += len(pos)

    hijos = []
    for nombre, g in grupos.items():
        pos = np.concatenate(g['pos'])
        nor = np.concatenate(g['nor'])
        idx = np.concatenate(g['idx'])
        centro = (pos.min(0) + pos.max(0)) / 2
        # Escala uniforme: así la matriz de normales no deforma el sombreado.
        paso = float(np.max(pos.max(0) - pos.min(0)) / 65000) or 1e-6
        q = np.round((pos - centro) / paso).astype(np.int16)
        q4 = np.zeros((len(q), 4), np.int16)
        q4[:, :3] = q
        vp = salida.vista(q4.tobytes(), 34962, 8)
        atributos = {'POSITION': salida.accesor(vp, SHORT, len(q), 'VEC3', False, q.min(0).tolist(), q.max(0).tolist())}
        nq = np.zeros((len(nor), 4), np.int8)
        nq[:, :3] = np.clip(np.round(nor * 127), -127, 127)
        vn = salida.vista(nq.tobytes(), 34962, 4)
        atributos['NORMAL'] = salida.accesor(vn, BYTE, len(nor), 'VEC3', True)
        tipo = 5123 if len(pos) < 65536 else 5125
        vi = salida.vista(idx.astype(np.uint16 if tipo == 5123 else np.uint32).tobytes(), 34963)
        prim = {'attributes': atributos, 'mode': 4, 'indices': salida.accesor(vi, tipo, len(idx), 'SCALAR'),
                'material': salida.material(g['mat'])}
        salida.gltf['meshes'].append({'name': f'{pieza}/{nombre}', 'primitives': [prim]})
        salida.gltf['nodes'].append({
            # El nombre suelto queda solo para la pieza (el nodo de arriba): sus partes van como pieza/material.
            'name': f'{pieza}/{nombre}', 'mesh': len(salida.gltf['meshes']) - 1,
            'translation': [round(float(v), 6) for v in centro], 'scale': [paso, paso, paso]
        })
        hijos.append(len(salida.gltf['nodes']) - 1)
    salida.gltf['nodes'].append({'name': pieza, 'children': hijos})
    salida.gltf['scenes'][0]['nodes'].append(len(salida.gltf['nodes']) - 1)


def webp(origen: Path, destino: Path, lado: int, calidad: int, sin_perdida=False):
    destino.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(origen)
    if img.size[0] != lado:
        img = img.resize((lado, lado * img.size[1] // img.size[0]), Image.LANCZOS)
    img.save(destino, 'WEBP', quality=calidad, method=6, lossless=sin_perdida, exact=True)


def main():
    kit, salida_dir = Path(sys.argv[1]), Path(sys.argv[2])
    salida_dir.mkdir(parents=True, exist_ok=True)

    s = Salida()
    for pieza in PIEZAS:
        agregar_pieza(s, pieza, *leer_glb(kit / 'piezas' / 'glb' / f'{pieza}.glb'))
    glb = salida_dir / 'piezas.glb'
    s.guardar(glb)
    # gzip sin fecha ni nombre: el mismo kit da siempre el mismo archivo.
    with open(salida_dir / 'piezas.glb.gz', 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', compresslevel=9, mtime=0, filename='') as z:
        z.write(glb.read_bytes())
    glb.unlink()

    materiales = json.loads((kit / 'texturas' / 'materiales.json').read_text())['materials']
    for m in materiales:
        for tipo, calidad in (('albedo', 80), ('normal', 88)):
            origen = kit / 'texturas' / m[tipo]
            for lado in (512, 1024):
                webp(origen, salida_dir / 'texturas' / f"{m['id']}-{tipo}-{lado}.webp", lado, calidad)

    plantas = json.loads((kit / 'vegetacion' / 'plantas.json').read_text())['plantas']
    for p in plantas:
        webp(kit / 'vegetacion' / p['archivo'], salida_dir / 'plantas' / f"{p['id']}.webp", 256, 88)

    cielo = kit / 'cielo' / 'umbral-atardecer-360-4096x2048.webp'
    webp(cielo, salida_dir / 'cielo-2048.webp', 2048, 82)
    (salida_dir / 'cielo-4096.webp').write_bytes(cielo.read_bytes())


if __name__ == '__main__':
    main()
