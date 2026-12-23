import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import path from 'path';
import adapter from '@sveltejs/adapter-auto';

/** @type {import('vite').UserConfig} */
export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter()
		})
	],
	server: {
		port: 3000
	},
	resolve: {
		alias: {
			$lib: path.resolve('/src/lib'),
			$components: path.resolve('/src/components')
		}
	}
});
