import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { aerial, streetOrigin } from './dublin-aerial';
import type { SequenceCamera, TourMap } from './sequence-model';

type Path = { points: number[]; left: number; top: number; right: number; bottom: number };
type Layer = 'park' | 'water' | 'river' | 'canal' | 'building' | 'rail' | 'lane' | 'road' | 'main';
export type Atlas = Record<Layer, Path[]>;

export function prepareAtlas(layers: Record<Layer, number[][]>): Atlas {
	return Object.fromEntries(
		Object.entries(layers).map(([name, paths]) => [
			name,
			paths.map((points) => {
				let left = Infinity,
					top = Infinity,
					right = -Infinity,
					bottom = -Infinity;
				for (let i = 0; i < points.length; i += 2) {
					left = Math.min(points[i], left);
					right = Math.max(points[i], right);
					top = Math.min(points[i + 1], top);
					bottom = Math.max(points[i + 1], bottom);
				}
				return { points, left, top, right, bottom };
			})
		])
	) as Atlas;
}

// Project the local map through the very same lens as the street. No tile server,
// second WebGL context, or independent animation clock during tour playback.
export function drawAtlas(
	ctx: CanvasRenderingContext2D,
	atlas: Atlas | undefined,
	map: TourMap,
	view: SequenceCamera,
	width: number,
	height: number,
	satellite?: HTMLImageElement,
	survey?: HTMLImageElement
) {
	const camera = new PerspectiveCamera(view.fov ?? 45, width / height, 0.01, 1e6);
	camera.position.set(...view.position);
	if (view.up) camera.up.set(...view.up);
	camera.lookAt(...view.target);
	camera.updateMatrixWorld();
	const heading = (map.heading * Math.PI) / 180;
	const [east, south] = streetOrigin(map);
	const toStreet = new Matrix4()
		.makeRotationY(heading)
		.multiply(new Matrix4().makeTranslation(-east, 0, -south))
		.premultiply(new Matrix4().makeScale(1 / map.scale, 1 / map.scale, 1 / map.scale));
	const projection = camera.projectionMatrix.multiply(camera.matrixWorldInverse).multiply(toStreet);
	const m = projection.elements;
	const centre = new Vector3(...view.target).applyMatrix4(toStreet.invert());
	const distance = camera.position.distanceTo(new Vector3(...view.target)) * map.scale;
	const extent = 1.8 * distance;
	const unit = height / (distance * 2 * Math.tan((camera.fov * Math.PI) / 360));
	function project(x: number, y: number) {
		const w = m[3] * x + m[11] * y + m[15];
		if (w <= 0) return;
		return {
			x: (width * (1 + (m[0] * x + m[8] * y + m[12]) / w)) / 2,
			y: (height * (1 - (m[1] * x + m[9] * y + m[13]) / w)) / 2
		};
	}
	// Both images share the camera projection, including its perspective divide.
	const screen = new Matrix4()
		.set(width / 2, 0, 0, width / 2, 0, -height / 2, 0, height / 2, 0, 0, 1, 0, 0, 0, 0, 1)
		.multiply(projection);
	function place(image: HTMLImageElement, u: number, x: number, y: number, opacity: number) {
		const transform = new Matrix4()
			.set(u, 0, 0, -x * u, 0, 0, 1, 0, 0, u, 0, -y * u, 0, 0, 0, 1)
			.premultiply(screen);
		image.style.transform = 'matrix3d(' + transform.elements.join(',') + ')';
		image.style.opacity = String(opacity);
	}
	// Local Sentinel-2 mosaic, Web Mercator z13 columns 3952–3955, rows 2654–2656.
	if (satellite) place(satellite, 2917.728154 / 256, 511.5146, 446.82084, 1);
	if (survey) {
		const detail = Math.min(1, Math.max(0, (2000 - distance) / 1400));
		place(survey, aerial.resolution, aerial.x, aerial.y, detail);
	}
	ctx.clearRect(0, 0, width, height);
	if (!satellite && !survey && !atlas) return;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	function layer(name: Layer, colour: string, thickness = 0, edge?: string) {
		ctx.beginPath();
		for (const { points, left, right, top, bottom } of atlas?.[name] ?? []) {
			if (
				left > centre.x + extent ||
				right < centre.x - extent ||
				top > centre.z + extent ||
				bottom < centre.z - extent
			)
				continue;
			let start = true;
			for (let i = 0; i < points.length; i += 2) {
				const p = project(points[i], points[i + 1]);
				if (!p) {
					start = true;
					continue;
				}
				if (start) ctx.moveTo(p.x, p.y);
				else ctx.lineTo(p.x, p.y);
				start = false;
			}
		}
		if (!thickness) {
			ctx.fillStyle = colour;
			ctx.fill();
			return;
		}
		if (edge) {
			ctx.strokeStyle = edge;
			ctx.lineWidth = thickness + 1.3;
			ctx.stroke();
		}
		ctx.strokeStyle = colour;
		ctx.lineWidth = thickness;
		ctx.stroke();
	}
	const photographic = satellite || survey;
	if (!photographic) {
		ctx.fillStyle = '#e8e4d7';
		ctx.fillRect(0, 0, width, height);
		layer('park', '#aec8a1');
		layer('water', '#84b7c8');
		layer('river', '#84b7c8', Math.max(2, 14 * unit));
		layer('canal', '#69a4b9', Math.max(2, 15 * unit));
		if (distance < 1500) layer('building', '#c9bcaa');
		layer('lane', '#fffdf7', Math.max(0.95, 6 * unit));
		layer('road', '#fffffb', Math.max(1.7, 11 * unit), '#d2c8b3');
		layer('main', '#f8cc85', Math.max(2, 15 * unit), '#dfb478');
		ctx.setLineDash([3, 3]);
		layer('rail', '#827e78', Math.max(0.8, 2 * unit));
		ctx.setLineDash([]);
	}
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	const size = Math.max(11, Math.min(16, width / 70));
	function label(x: number, y: number, text: string, large = false) {
		const p = project(x, y);
		if (!p) return;
		ctx.font = large ? `bold ${2.55 * size}px Georgia, serif` : `600 ${size}px system-ui`;
		const half = ctx.measureText(text).width / 2;
		if (p.x < half || p.x > width - half || p.y < size || p.y > height - size) return;
		ctx.strokeStyle = photographic ? '#0c2527c9' : '#f9f8ed';
		ctx.lineWidth = large ? 5 : 3;
		ctx.strokeText(text, p.x, p.y);
		ctx.fillStyle = photographic ? '#fffdf1' : large ? '#162f31' : '#385155';
		ctx.fillText(text, p.x, p.y);
	}
	if (distance > 1200) {
		label(-1380, -1150, 'Dublin', true);
		label(-2790, -960, 'River Liffey');
		label(-1260, 460, 'Grand Canal');
		label(1570, -900, 'Dublin Port');
	}
	if (distance < 1500 && distance > 310) label(-132, 147, 'Grand Canal');
	const pin = project(east, south);
	if (!pin) return;
	const text = map.place;
	ctx.font = `600 ${size}px system-ui`;
	const w = ctx.measureText(text).width + 24;
	const x = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, pin.x));
	const y = pin.y - 28;
	ctx.fillStyle = '#143936';
	ctx.beginPath();
	ctx.roundRect(x - w / 2, y - size - 16, w, size + 16, 7);
	ctx.fill();
	ctx.fillStyle = '#ffffff';
	ctx.fillText(text, x, y - size / 2 - 7);
	ctx.strokeStyle = '#143936';
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.lineTo(pin.x, pin.y);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(pin.x, pin.y, 6, 0, Math.PI * 2);
	ctx.fillStyle = '#87f5cf';
	ctx.fill();
	ctx.stroke();
}
