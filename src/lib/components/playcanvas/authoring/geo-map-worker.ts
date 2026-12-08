/// <reference types="vite/client" />
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

export function configureMapWorker() {
	// Vite owns the worker bundle and deployment base, rather than a prebundled module's URL.
	setWorkerUrl(workerUrl);
}
