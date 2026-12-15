import { base } from '$app/paths';
import type { EvaluatedSequence, SequenceCamera, SequencePoint } from './sequence-model';
import { cameraBasis } from './stage-orientation';

type Channel = {
	url: string;
	media: HTMLAudioElement;
	source?: MediaElementAudioSourceNode;
	spatial?: PannerNode;
	blocked?: boolean;
	starting?: boolean;
};

/** Audio follows absolute evaluation; nothing is constructed until the reader opts in. */
export function studioAudio(
	onerror: (message: string) => void,
	modelPoint: (instanceId: string, localPoint: SequencePoint) => SequencePoint | undefined
) {
	const channels = new Map<string, Channel>();
	let context: AudioContext | undefined;
	let camera: SequenceCamera | undefined;
	let unavailable = false;

	function pose(view: SequenceCamera) {
		camera = view;
		if (!context) return;
		const basis = cameraBasis(view);
		if (!basis) return;
		const {
			forward: [x, y, z],
			up
		} = basis;
		const { position } = view;
		const { listener } = context;
		const [px, py, pz] = position;
		listener.positionX.value = px;
		listener.positionY.value = py;
		listener.positionZ.value = pz;
		listener.forwardX.value = x;
		listener.forwardY.value = y;
		listener.forwardZ.value = z;
		[listener.upX.value, listener.upY.value, listener.upZ.value] = up;
	}

	function unlock(spatial: boolean) {
		for (const channel of channels.values()) channel.blocked = false;
		unavailable = false;
		if (!spatial) return;
		try {
			if (!context && typeof AudioContext !== 'undefined') context = new AudioContext();
		} catch {
			// Plain narration can still play without Web Audio.
		}
		const activeContext = context;
		if (activeContext && activeContext.state !== 'running' && activeContext.state !== 'closed')
			void activeContext.resume().catch(() => {
				if (context === activeContext) onerror('Positional sound could not start in this browser.');
			});
		if (camera) pose(camera);
	}

	function release(id: string) {
		const channel = channels.get(id);
		if (!channel) return;
		channels.delete(id);
		const { media, source, spatial } = channel;
		media.pause();
		media.onerror = null;
		media.removeAttribute('src');
		media.load();
		source?.disconnect();
		spatial?.disconnect();
	}

	function sync(frame: EvaluatedSequence, enabled: boolean, running: boolean) {
		if (!enabled) {
			for (const id of channels.keys()) release(id);
			return;
		}
		const cues = frame.activeAudio.slice(0, frame.soundtrack ? 11 : 12);
		if (frame.soundtrack) cues.push({ ...frame.soundtrack, id: '$soundtrack', start: 0, end: 0 });
		const active = new Set(cues.map((cue) => cue.id));
		for (const id of channels.keys()) if (!active.has(id)) release(id);
		for (const cue of cues) {
			let channel = channels.get(cue.id);
			const spatial = cue.mode === 'spatial';
			if (channel && (channel.url !== cue.url || !!channel.spatial !== spatial)) {
				release(cue.id);
				channel = undefined;
			}
			const position =
				spatial &&
				cue.position &&
				(cue.instanceId ? modelPoint(cue.instanceId, cue.position) : cue.position);
			if (spatial && (!context || !camera || !position || !position.every(Number.isFinite))) {
				channel?.media.pause();
				if (running && !context && !unavailable) {
					unavailable = true;
					onerror(
						'Positional sound is unavailable in this browser. The transcript is still available.'
					);
				}
				continue;
			}
			if (!channel && running) {
				const media = new Audio();
				channel = { media, url: cue.url };
				if (spatial && context) {
					media.crossOrigin = 'anonymous';
					channel.source = context.createMediaElementSource(media);
					channel.spatial = context.createPanner();
					channel.spatial.panningModel = 'HRTF';
					channel.spatial.distanceModel = 'inverse';
					channel.source.connect(channel.spatial).connect(context.destination);
				}
				media.onerror = () =>
					onerror(
						spatial
							? 'A spatial recording could not load. The audio host must allow cross-origin playback. Its transcript is still available.'
							: 'A recording could not load. Its transcript is still available.'
					);
				// Resolve only the two first-party showcase recordings against this installation.
				media.src = /^https:\/\/pure3d\.eu\/studio-media\/(bell|keys)\.wav$/.test(cue.url)
					? base + new URL(cue.url).pathname
					: cue.url;
				if (cue.time > 0) media.currentTime = cue.time;
				channels.set(cue.id, channel);
			}
			if (!channel) continue;
			const { media } = channel;
			if (channel.spatial && position) {
				const panner = channel.spatial;
				panner.refDistance = cue.radius ?? 1;
				[panner.positionX.value, panner.positionY.value, panner.positionZ.value] = position;
			}
			media.volume = cue.volume;
			media.loop = cue.loop;
			const duration = media.duration;
			const elapsed = Math.max(0, cue.time);
			const target = cue.loop && duration > 0 ? elapsed % duration : elapsed;
			if (media.readyState && Math.abs(media.currentTime - target) > (running ? 0.3 : 0.025))
				media.currentTime = Number.isFinite(duration) ? Math.min(duration, target) : target;
			if (!running || (!cue.loop && Number.isFinite(duration) && elapsed >= duration))
				media.pause();
			else if (media.paused && !media.error && !channel.blocked && !channel.starting) {
				const current = channel;
				current.starting = true;
				void media
					.play()
					.catch((reason) => {
						if (reason?.name !== 'AbortError' && channels.get(cue.id) === current) {
							current.blocked = true;
							onerror('Playback was blocked. Press Play again or read the transcript.');
						}
					})
					.finally(() => {
						current.starting = false;
					});
			}
		}
	}

	return {
		pose,
		unlock,
		sync,
		dispose() {
			for (const id of channels.keys()) release(id);
			const activeContext = context;
			context = undefined;
			if (activeContext && activeContext.state !== 'closed')
				void activeContext.close().catch(() => {});
		}
	};
}
