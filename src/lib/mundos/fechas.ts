const DIA = 86_400_000;

/** Día del calendario (en la zona del jugador) como número, para contar días sin líos de horas. */
function diaLocal(ms: number, zona?: string): number {
	const partes = new Intl.DateTimeFormat('en-CA', {
		timeZone: zona,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(ms);
	return Date.parse(partes + 'T00:00:00Z') / DIA;
}

export function cuandoSeEdito(editado: number, ahora: number, zona?: string): string {
	const dias = diaLocal(ahora, zona) - diaLocal(editado, zona);
	if (dias <= 0) return 'Editado hoy';
	if (dias === 1) return 'Editado ayer';
	if (dias < 7) return `Editado hace ${dias} días`;
	const fecha = new Intl.DateTimeFormat('es', {
		timeZone: zona,
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	}).format(editado);
	return `Editado el ${fecha}`;
}
