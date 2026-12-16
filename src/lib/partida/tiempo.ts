/** Llama a `fn` unas cuatro veces por segundo (relojes de pantalla). Devuelve cómo pararlo. */
export function reloj(fn: () => void, cada = 250): () => void {
	fn();
	const id = setInterval(fn, cada);
	return () => clearInterval(id);
}
