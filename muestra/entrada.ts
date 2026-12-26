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
// Dentro de una app, un arrastre puede acabar moviendo la página: aquí cada dedo es del juego.
for (const tipo of ['touchstart', 'touchmove'] as const)
	addEventListener(tipo, (e) => (e.target as Element).closest?.('canvas, .palanca') && e.cancelable && e.preventDefault(), { passive: false });
mount(Muestra, { target: document.getElementById('app')! });
