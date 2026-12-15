<script lang="ts">
	import { base, resolve } from '$app/paths';
	import Cube from '~icons/ph/cube';
	import Files from '~icons/ph/folder-open';
	import Play from '~icons/ph/play-fill';
	import Viewer from '~icons/ph/eye';
	import Arrow from '~icons/ph/arrow-up-right';
	import Headphones from '~icons/ph/headphones';
	import MapIcon from '~icons/ph/map-trifold';
	import Music from '~icons/ph/music-notes';
	import Sun from '~icons/ph/sun';
	import Book from '~icons/ph/book-open';
	import Camera from '~icons/ph/camera';
	import Point from '~icons/ph/dots-nine';
	import Spin from '~icons/ph/arrows-clockwise';
	import { partnerShowcase } from '$lib/components/playcanvas/sequence/partner-showcase';
	import { timecode } from '$lib/components/playcanvas/sequence/timeline-ui';

	const tour = partnerShowcase();
	const clock = (seconds: number) => timecode(seconds).split('.')[0];
	const times = new Map(tour.stops.map((stop) => [stop.id, clock(stop.time ?? 0)]));
	const chapters = [
		{
			id: 'fold',
			name: 'Codex Cospi',
			feature: 'Close reading & annotations',
			icon: Book,
			colour: '#dbc288'
		},
		{
			id: 'doll',
			name: 'The Baby Doll',
			feature: 'Model tracks',
			icon: Spin,
			colour: '#e4aecf'
		},
		{
			id: 'lens',
			name: 'Antique Camera',
			feature: 'Camera moves',
			icon: Camera,
			colour: '#93d1df'
		},
		{
			id: 'pillar',
			name: 'Ancient Pillar',
			feature: 'SuperSplat',
			icon: Point,
			colour: '#e4c59d'
		},
		{
			id: 'map',
			name: 'Maastricht',
			feature: '3D map',
			icon: MapIcon,
			colour: '#8fd5af'
		},
		{
			id: 'dublin',
			name: 'Dublin, 1916',
			feature: 'Satellite fly-in · Day to night',
			icon: Sun,
			colour: '#efb46f'
		},
		{
			id: 'motion',
			name: 'Clockwork',
			feature: 'Animation & spatial audio',
			icon: Music,
			colour: '#c1bdf5'
		}
	];
</script>

<div id="studio-home">
	<header>
		<div class="brand"><Cube aria-hidden="true" />PURE3D <span>Studio</span></div>
		<nav aria-label="Workspaces">
			<a href={resolve('/3d-lab')}>3D Lab</a>
			<a href={resolve('/studio/viewer')}><Viewer aria-hidden="true" /> Viewer</a>
		</nav>
	</header>
	<div class="content">
		<div class="title">
			<h1>Projects</h1>
			<div class="actions">
				<a class="button" href={resolve('/3d-lab/authoring')}
					><Files aria-hidden="true" /> Editions & drafts</a
				>
				<a class="button btn-primary" href={resolve('/studio?editor=local')}
					><Cube aria-hidden="true" /> New or open local project</a
				>
			</div>
		</div>
		<section class="hero" aria-labelledby="featured">
			<img
				src={base + '/studio-media/camera.jpg'}
				alt="Antique folding camera with extended bellows"
				width="710"
				height="450"
			/>
			<div class="caption">
				<p class="kicker">
					Featured tour <span>·</span>
					{tour.stops.length} steps <span>·</span>
					{clock(tour.duration)}
				</p>
				<h2 id="featured">{tour.title}</h2>
				<p class="intro">
					Follow a manuscript fold, move through a Dublin street and listen to a clockwork model in
					motion.
				</p>
				<div class="actions">
					<a class="button launch" href={resolve('/studio?demo=opening')}
						><Play aria-hidden="true" /> Open showcase</a
					>
					<span class="note"><Headphones aria-hidden="true" /> Headphones recommended</span>
				</div>
			</div>
		</section>
		<section aria-labelledby="chapters">
			<div class="title">
				<h2 id="chapters">Jump to a demo</h2>
				<span class="note">Opens a fresh, editable tour</span>
			</div>
			<div class="grid">
				{#each chapters as item (item.id)}
					{@const time = times.get(item.id)}
					<a
						href={resolve(`/studio?demo=${item.id}`)}
						style:--tone={item.colour}
						aria-label={item.name + ' · ' + item.feature + ' at ' + time}
					>
						<span class="icon"><item.icon aria-hidden="true" /></span>
						<span class="time">{time}<Arrow aria-hidden="true" /></span>
						<strong>{item.name}</strong><span>{item.feature}</span>
					</a>
				{/each}
			</div>
		</section>
		<footer>
			Online demos stream credited models from PURE3D, SuperSplat and Khronos. Local projects stay
			in your browser.
		</footer>
	</div>
</div>

<style>
	#studio-home {
		height: 100%;
		overflow: auto;
		background: #111516;
		color: #eef3f1;
		font:
			14px/1.45 system-ui,
			sans-serif;
		--line: #303838;
		--accent: #a1e2c5;
		--muted: #a3b2b1;
	}
	header,
	.brand,
	nav,
	a,
	.title,
	.actions,
	.note,
	.kicker,
	.time {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	header,
	.title {
		justify-content: space-between;
	}
	header {
		border-bottom: 1px solid var(--line);
		padding: 16px clamp(18px, 4vw, 70px);
	}
	.brand {
		font-size: 20px;
		letter-spacing: -0.05em;
		font-weight: 750;
		gap: 5px;
	}
	.brand span,
	.brand :global(svg) {
		color: var(--accent);
	}
	.brand :global(svg) {
		font-size: 26px;
		margin-right: 5px;
	}
	nav {
		gap: 24px;
		color: #c3ceca;
		font-size: 13px;
		font-weight: 550;
	}
	a {
		color: inherit;
		text-decoration: none;
		transition:
			background 0.16s,
			border-color 0.16s,
			color 0.16s;
	}
	a:focus-visible {
		outline: 3px solid #afe6cf;
		outline-offset: 3px;
	}
	nav a:hover {
		color: var(--accent);
	}
	a :global(svg),
	.note :global(svg) {
		font-size: 18px;
	}
	.content {
		width: min(1220px, 91vw);
		margin: clamp(22px, 4.7vh, 65px) auto;
	}
	.title {
		flex-wrap: wrap;
		margin-bottom: 18px;
	}
	h1,
	h2,
	p {
		margin: 0;
	}
	h1,
	h2 {
		font-weight: 620;
		letter-spacing: -0.045em;
		font-size: clamp(24px, 2.4vw, 34px);
	}
	#chapters {
		font-size: 21px;
		letter-spacing: -0.03em;
	}
	.actions {
		flex-wrap: wrap;
	}
	.button {
		border: 1px solid #404947;
		border-radius: 7px;
		min-height: 40px;
		padding: 8px 14px;
		background: #1f2726;
		font-size: 13px;
		font-weight: 620;
		line-height: 1.3;
	}
	.button:hover {
		background: #324441;
		border-color: #78998c;
	}
	.btn-primary {
		background: #225840;
		border-color: #367556;
	}
	.btn-primary:hover {
		background: #306b54;
	}
	.hero {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		background: #101115;
		border: 1px solid #364240;
		border-radius: 14px;
		min-height: clamp(275px, 37vh, 420px);
		display: flex;
		align-items: center;
		margin-bottom: clamp(22px, 4vh, 42px);
	}
	.hero img,
	.hero::after {
		position: absolute;
		inset: 0 0 0 auto;
		height: 100%;
		z-index: -1;
	}
	.hero img {
		object-fit: cover;
		object-position: 53% 35%;
		width: 57%;
	}
	.hero::after {
		content: '';
		width: 100%;
		background:
			linear-gradient(98deg, #193c35 0%, #142424 31%, #101115 46%, transparent 65%),
			linear-gradient(0deg, #0d181b60, transparent 55%);
	}
	.caption {
		padding: clamp(24px, 3.8vw, 60px);
		width: 59%;
	}
	.kicker,
	.time {
		font:
			600 11px/1.6 ui-monospace,
			monospace;
		letter-spacing: 0.105em;
		text-transform: uppercase;
		color: var(--accent);
	}
	#featured {
		font-size: clamp(34px, 4.2vw, 62px);
		line-height: 1.09;
		margin: 13px 0;
		letter-spacing: -0.05em;
	}
	.intro {
		max-width: 440px;
		font-size: clamp(14px, 1.3vw, 17px);
		color: #c6d6d2;
		line-height: 1.5;
	}
	.hero .actions {
		margin-top: 24px;
		gap: 16px;
	}
	.launch {
		background: var(--accent);
		border-color: transparent;
		color: #0d2b21;
		min-height: 44px;
		padding-inline: 19px;
		font-size: 14px;
	}
	.launch:hover {
		background: #c2f4dc;
	}
	.note,
	footer {
		font-size: 12px;
		color: var(--muted);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 10px;
	}
	.grid a {
		position: relative;
		display: grid;
		grid-template-rows: auto auto 1fr;
		align-items: start;
		gap: 4px;
		padding: 15px 13px;
		background: #1b2223;
		border: 1px solid var(--line);
		border-radius: 10px;
		font-size: 12px;
		color: #b9c5c3;
	}
	.grid a:hover {
		background: color-mix(in srgb, var(--tone) 9%, #1b2223);
		border-color: var(--tone);
	}
	.grid strong {
		color: #f2f6f5;
		font-weight: 620;
		letter-spacing: -0.02em;
		font-size: 14px;
	}
	.icon {
		background: color-mix(in srgb, var(--tone) 12%, transparent);
		color: var(--tone);
		width: 37px;
		height: 37px;
		display: grid;
		place-items: center;
		border-radius: 8px;
		margin-bottom: 14px;
	}
	.icon :global(svg) {
		font-size: 23px;
	}
	.time {
		position: absolute;
		right: 12px;
		top: 17px;
		font-size: 10px;
		letter-spacing: 0.02em;
		color: var(--muted);
	}
	.time :global(svg) {
		display: none;
	}
	.grid a:hover .time :global(svg) {
		display: block;
		color: var(--tone);
	}
	footer {
		margin: 25px 0 40px;
	}
	@media (max-width: 1070px) {
		.grid {
			grid-template-columns: repeat(4, 1fr);
		}
		.time :global(svg) {
			display: none !important;
		}
		.hero img {
			width: 53%;
		}
	}
	@media (max-width: 700px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		header {
			flex-wrap: wrap;
		}
		nav {
			gap: 12px;
		}
		.brand {
			font-size: 17px;
		}
		.caption {
			width: 100%;
			padding-top: 160px;
		}
		.hero img {
			width: 100%;
			height: 220px;
			object-position: 42% 42%;
		}
		.hero::after {
			background: linear-gradient(to top, #17302c, #142120 55%, transparent 89%);
		}
		.title {
			align-items: flex-start;
			gap: 8px;
		}
		.title .actions {
			display: grid;
			width: 100%;
			grid-template-columns: 1fr 1.4fr;
		}
		.button {
			padding: 9px 10px;
		}
		.note {
			font-size: 11px;
		}
	}
</style>
