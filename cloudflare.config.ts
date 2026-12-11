// Configuración de Cloudflare para el CLI cf. Solo sirve los archivos estáticos de `build/`:
// no hay código de servidor ni se guarda nada de quien visita.
// Workers Builds: comando de build `bun run build`, comando de deploy `bunx cf deploy build`.
export default {
	worker: {
		name: 'myria',
		compatibilityDate: '2026-12-01',
		// Dominio propio (decisión de Ricardo, 2026-12-11): al desplegar, Cloudflare crea el DNS y el certificado.
		domains: ['myria.ninidev20.dev'],
		assets: {
			notFoundHandling: '404-page'
		}
	}
};
