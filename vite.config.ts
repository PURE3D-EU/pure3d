import { execSync } from 'child_process';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import devtoolsJson from 'vite-plugin-devtools-json';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import Icons from 'unplugin-icons/vite';

const getVersion = (): string => {
	if (process.env.APP_VERSION) return process.env.APP_VERSION;

	try {
		return `dev+${execSync('git rev-parse --short=12 HEAD').toString().trim()}`;
	} catch {
		return 'dev';
	}
};

export default defineConfig(({ command, isPreview }) => ({
	server: {
		host: '127.0.0.1',
		port: 60020,
		allowedHosts: ['m3-max.tail33436f.ts.net'],
		...(process.env.DEV_WATCH_POLLING === '1'
			? { watch: { usePolling: true, useFsEvents: false } }
			: {}),
		...(command === 'serve' && !isPreview && process.env.DEV_HTTPS === '1'
			? {
					strictPort: true,
					https: {
						cert: readFileSync('.certs/localhost.pem'),
						key: readFileSync('.certs/localhost-key.pem')
					},
					proxy: {
						'^/api(?:/|$)': {
							target: process.env.DEV_POCKETBASE_TARGET,
							changeOrigin: true
						},
						'^/assets(?:/|\\?|$)': {
							target: process.env.DEV_ASSET_TARGET,
							changeOrigin: true,
							rewrite: (path: string) =>
								path.replace(
									/^\/assets(?=\/|\?|$)/,
									() => `/${encodeURIComponent(process.env.DEV_ASSET_BUCKET || 'pure3d-assets')}`
								)
						}
					}
				}
			: {})
	},
	preview: {
		port: 60025
	},
	define: {
		__APP_VERSION__: JSON.stringify(getVersion()),
		__BUILD_DATE__: JSON.stringify(new Date().toISOString())
	},
	plugins: [
		{
			name: 'docker-public-url',
			configureServer(server) {
				if (process.env.DEV_PUBLIC_URL) {
					server.printUrls = () => {
						server.config.logger.info(`  ➜  Local:   ${process.env.DEV_PUBLIC_URL}`);
					};
				}
			}
		},
		{
			// A deliberately provisioned, untracked rehearsal copy. Never a production endpoint.
			name: 'studio-local-preview',
			apply: 'serve',
			configResolved(config) {
				// Exclude raw file paths from Vite's normal file server.
				config.server.fs.deny.push('**/data/studio-rehearsal/**');
			},
			configureServer(server) {
				const file = 'data/studio-rehearsal/dublin.glb';
				server.middlewares.use((request, response, next) => {
					if (request.url !== '/studio-preview/dublin.glb') return next();
					if (
						!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
							request.socket.remoteAddress ?? ''
						) ||
						!/^127\.0\.0\.1(?::\d+)?$/.test(request.headers.host ?? '') ||
						request.headers['sec-fetch-site'] !== 'same-origin' ||
						!['GET', 'HEAD'].includes(request.method ?? '') ||
						!existsSync(file)
					) {
						response.writeHead(404).end();
						return;
					}
					response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
					response.setHeader('Cache-Control', 'private, no-store');
					response.setHeader('Content-Type', 'model/gltf-binary');
					if (request.method === 'HEAD') return response.end();
					createReadStream(file)
						.on('error', () => response.destroy())
						.pipe(response);
				});
			}
		},
		sveltekit(),
		paraglideVitePlugin({
			project: './locale/project.inlang',
			outdir: './src/lib/paraglide'
		}),
		devtoolsJson(),
		Icons({
			compiler: 'svelte',
			autoInstall: true
		})
	]
}));
