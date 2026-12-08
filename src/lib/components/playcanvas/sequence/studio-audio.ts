import type { EvaluatedSequence, SequenceCamera, SequencePoint } from './sequence-model';

type Channel = {
	url: string;
	media: HTMLAudioElement;
	source?: MediaElementAudioSourceNode;
	spatial?: PannerNode;
	blocked?: boolean;
};

/** Audio follows absolute evaluation; nothing is constructed until the reader opts in. */
export function studioAudio(onerror: (message: string) => void) {
	const channels = new Map<string, Channel>();
	let context: AudioContext | undefined;
	let camera: SequenceCamera | undefined;

	function pose(view: SequenceCamera) {
		camera = view;
		if (!context) return;
		const { position, target } = view;
		const [dx, dy, dz] = target.map((value, i) => value - position[i]);
		const length = Math.hypot(dx, dy, dz);
		if (!length) return;
		const forward: SequencePoint = [dx / length, dy / length, dz / length];
		const [x, y, z] = forward;
		const up: SequencePoint = Math.abs(y) > 0.999 ? [0, 0, 1] : [-x * y, 1 - y * y, -z * y];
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

	function unlock() {
		for (const channel of channels.values()) channel.blocked = false;
		try {
			if (!context && typeof AudioContext !== 'undefined') context = new AudioContext();
		} catch {
			onerror('Spatial audio is unavailable in this browser.');
		}
		if (context?.state === 'suspended')
			void context.resume().catch(() => onerror('Spatial audio could not start in this browser.'));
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
			const spatial = !!(cue.mode === 'spatial' && cue.position && context);
			if (channel && (channel.url !== cue.url || !!channel.spatial !== spatial)) {
				release(cue.id);
				channel = undefined;
			}
			if (!channel && running) {
				const media = new Audio();
				channel = { media, url: cue.url };
				if (spatial && context && cue.position) {
					media.crossOrigin = 'anonymous';
					channel.source = context.createMediaElementSource(media);
					channel.spatial = context.createPanner();
					channel.spatial.panningModel = 'HRTF';
					channel.source.connect(channel.spatial).connect(context.destination);
				}
				media.onerror = () =>
					onerror(
						spatial
							? 'A spatial recording could not load. The audio host must allow cross-origin playback. Its transcript is still available.'
							: 'A recording could not load. Its transcript is still available.'
					);
				media.src = cue.url;
				channels.set(cue.id, channel);
			}
			if (!channel) continue;
			const { media } = channel;
			if (channel.spatial && cue.position) {
				const panner = channel.spatial;
				panner.refDistance = cue.radius ?? 1;
				[panner.positionX.value, panner.positionY.value, panner.positionZ.value] = cue.position;
			}
			media.volume = cue.volume;
			media.loop = cue.loop;
			const duration = media.duration;
			const elapsed = Math.max(0, cue.time);
			const target = cue.loop && duration > 0 ? elapsed % duration : elapsed;
			if (media.readyState && Math.abs(media.currentTime - target) > 0.3)
				media.currentTime = Number.isFinite(duration) ? Math.min(duration, target) : target;
			if (!running || (!cue.loop && Number.isFinite(duration) && elapsed >= duration))
				media.pause();
			else if (media.paused && !media.error && !channel.blocked) {
				void media.play().catch((reason) => {
					if (
						reason instanceof DOMException &&
						reason.name !== 'AbortError' &&
						channels.get(cue.id) === channel
					) {
						channel.blocked = true;
						onerror('Playback was blocked. Press Play again or read the transcript.');
					}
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
			if (context) void context.close();
		}
	};
}
