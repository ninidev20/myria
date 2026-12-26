import '../src/app.css';
import { mount } from 'svelte';
import Muestra from './Muestra.svelte';

// En una página incrustada el almacenamiento puede estar cerrado: entonces vale el de memoria.
try {
	localStorage.getItem('x');
} catch {
	const m = new Map<string, string>();
	Object.defineProperty(window, 'localStorage', {
		value: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
	});
}
mount(Muestra, { target: document.getElementById('app')! });
