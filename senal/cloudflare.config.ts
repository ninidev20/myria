// Señalización de Myria (ADR 0012): Worker aparte del sitio porque tiene código de servidor.
// Workers Builds (proyecto propio, carpeta `senal`): build `bun install`, deploy `bunx cf deploy`.
import { bindings, defineConfig, exports } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'myria-senal',
		compatibilityDate: '2026-12-01',
		entrypoint: 'src/index.ts',
		domains: ['senal.myria.ninidev20.dev'],
		env: {
			ENCUENTROS: bindings.durableObject({ worker: 'myria-senal', exportName: 'Encuentro' })
		},
		exports: {
			Encuentro: exports.durableObject({ storage: 'sqlite' })
		}
	}
});
