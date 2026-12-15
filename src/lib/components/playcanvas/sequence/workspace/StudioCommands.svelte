<script lang="ts">
	import { flushSync } from 'svelte';
	import MagnifyingGlass from '~icons/ph/magnifying-glass';
	import X from '~icons/ph/x';

	type Command = {
		id: string;
		label: string;
		group: string;
		stepNumber?: number;
		keywords?: string;
		shortcut?: string;
		run: () => void;
	};

	let { commands }: { commands: Command[] } = $props();
	let dialog: HTMLDialogElement;
	let input: HTMLInputElement;
	let list: HTMLDivElement;
	let query = $state<string>();
	let active = $state(0);

	function normalise(text: string) {
		return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	}

	const index = $derived(
		commands.map(({ label, group, keywords }) => normalise(`${label} ${group} ${keywords ?? ''}`))
	);
	const results = $derived.by(() => {
		if (query === undefined) return [];
		const search = normalise(query).trim();
		if (!search) return commands;
		const terms = search.split(/\s+/);
		return commands.filter(({ stepNumber }, i) =>
			terms.every((term) =>
				/^#\d+$/.test(term) ? stepNumber === Number(term.slice(1)) : index[i].includes(term)
			)
		);
	});
	const selected = $derived(Math.min(active, results.length - 1));

	function reset(value: string) {
		query = value;
		active = 0;
		list.scrollTop = 0;
	}

	export function show() {
		flushSync(() => reset(''));
		if (!dialog.open) dialog.showModal();
		input.focus({ preventScroll: true });
	}

	function run(command: Command) {
		// Keep file pickers and follow-up dialogs in the original user activation.
		dialog.close();
		command.run();
	}

	function keydown(event: KeyboardEvent) {
		if (event.isComposing || event.defaultPrevented) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			if (selected >= 0 && !event.repeat) run(results[selected]);
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!results.length) return;
			const delta = event.key === 'ArrowDown' ? 1 : -1;
			active = (selected + delta + results.length) % results.length;
			list.children[active]?.scrollIntoView({ block: 'nearest' });
		}
	}
</script>

<dialog
	id="studio-commands"
	bind:this={dialog}
	aria-label="Studio commands"
	closedby="any"
	onclose={() => {
		if (!dialog.open) query = undefined;
	}}
>
	<div class="search">
		<MagnifyingGlass aria-hidden="true" />
		<input
			bind:this={input}
			role="combobox"
			aria-label="Search commands and steps"
			aria-autocomplete="list"
			aria-expanded="true"
			aria-controls="studio-command-results"
			aria-activedescendant={selected >= 0 ? `studio-command-${selected}` : undefined}
			placeholder="Find a command or step…"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			enterkeyhint="go"
			value={query ?? ''}
			oninput={(event) => reset(event.currentTarget.value)}
			onkeydown={keydown}
		/>
		<button
			type="button"
			class="studio-button"
			aria-label="Close commands"
			onclick={() => dialog.close()}><X aria-hidden="true" /></button
		>
	</div>
	<div id="studio-command-results" bind:this={list} role="listbox" aria-label="Commands">
		{#each results as command, i (command.id)}
			<button
				type="button"
				role="option"
				id={`studio-command-${i}`}
				aria-selected={i === selected}
				tabindex="-1"
				onpointermove={(event) => {
					if (event.pointerType !== 'touch') active = i;
				}}
				onmousedown={(event) => event.preventDefault()}
				onclick={() => run(command)}
			>
				<span class="command-label">{command.label}</span>
				<span class="command-group">{command.group}</span>
				{#if command.shortcut}<kbd>{command.shortcut}</kbd>{/if}
			</button>
		{/each}
	</div>
	{#if !results.length}
		<p>No matches. Try a command, title or step number.</p>
	{/if}
	<footer>
		<span role="status">{results.length} {results.length === 1 ? 'result' : 'results'}</span>
		<span class="keys"
			><kbd>↑</kbd> <kbd>↓</kbd> Move <kbd>Enter</kbd> Run <kbd>Esc</kbd> Close</span
		>
	</footer>
</dialog>

<style>
	#studio-commands[open] {
		display: flex;
		flex-direction: column;
		width: min(36rem, calc(100% - 1.5rem));
		margin-block-start: min(12dvh, 7rem);
		max-height: min(30rem, 80dvh);
		box-shadow: 0 1rem 4rem #0008;
	}

	.search,
	footer,
	[role='option'] {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 0.75rem;
	}

	.search,
	footer {
		background: var(--studio-inset);
		color: var(--studio-muted);
	}

	.search :global(svg) {
		flex-shrink: 0;
	}

	#studio-commands input {
		flex: 1;
		min-width: 0;
		padding: 0.5rem;
		background: transparent;
		border: 0;
		box-shadow: none;
		color: #fff;
		caret-color: var(--studio-accent);
		font-size: 1rem;
		border-radius: 0.375rem;
	}

	input::placeholder {
		color: var(--studio-muted);
	}

	[role='listbox'] {
		overflow-y: auto;
		overscroll-behavior: contain;
		overflow-anchor: none;
		padding: 0.5rem;
		scroll-padding-block: 0.5rem;
	}

	[role='option'] {
		width: 100%;
		min-height: 2.5rem;
		border-radius: 0.375rem;
		overflow-wrap: anywhere;
		text-align: left;
		cursor: pointer;
	}

	[role='option'][aria-selected='true'] {
		background: #294337;
		outline: 1px solid var(--studio-accent);
		outline-offset: -1px;
	}

	.command-label {
		flex: 1;
	}

	.command-group,
	footer {
		color: var(--studio-muted);
		font-size: 0.75rem;
	}

	.command-group,
	kbd {
		max-width: 33%;
	}

	kbd {
		padding: 0.125rem 0.375rem;
		background: var(--studio-raised);
		border: 1px solid var(--studio-border);
		border-radius: 0.25rem;
		font: 0.75rem var(--studio-mono);
	}

	footer {
		justify-content: space-between;
		font-variant-numeric: tabular-nums;
	}

	p {
		padding: 1rem 1rem 2rem;
		text-align: center;
		color: var(--studio-muted);
	}

	@media (max-width: 30rem), (pointer: coarse) {
		#studio-commands[open] {
			margin-block-start: max(0.75rem, env(safe-area-inset-top));
			max-height: min(30rem, 55dvh);
		}

		.keys {
			display: none;
		}

		.search {
			gap: 0.5rem;
		}

		[role='option'] {
			min-height: 2.75rem;
		}
	}
</style>
