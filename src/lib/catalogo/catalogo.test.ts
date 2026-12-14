/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { filtrar } from './filtrar';

const items = [
	{ nombre: 'Circuito Celeste', descripcion: 'Una pista entre nubes', categoria: 'carreras' },
	{ nombre: 'Ruinas de Cobalto', descripcion: 'Acertijos en un templo', categoria: 'aventura' },
	{ nombre: 'Puerto Boreal', descripcion: 'Un muelle para construir', categoria: 'construccion' }
] as const;

describe('filtrar el catálogo', () => {
	test('sin filtros devuelve todo', () => {
		expect(filtrar(items, { texto: '', categoria: null })).toHaveLength(3);
	});

	test('por categoría', () => {
		expect(filtrar(items, { texto: '', categoria: 'aventura' }).map((i) => i.nombre)).toEqual(['Ruinas de Cobalto']);
	});

	test('el texto ignora mayúsculas y tildes, y busca en la descripción', () => {
		expect(filtrar(items, { texto: 'CELESTÉ', categoria: null }).map((i) => i.nombre)).toEqual(['Circuito Celeste']);
		expect(filtrar(items, { texto: 'acertijos', categoria: null }).map((i) => i.nombre)).toEqual(['Ruinas de Cobalto']);
	});

	test('texto y categoría juntos', () => {
		expect(filtrar(items, { texto: 'un', categoria: 'construccion' }).map((i) => i.nombre)).toEqual(['Puerto Boreal']);
	});
});
