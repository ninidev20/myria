import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			// Todo se prerenderiza a HTML estático en build/, que sirve Cloudflare Workers (assets).
			adapter: adapter({ pages: 'build', assets: 'build', strict: true })
		})
	]
});
