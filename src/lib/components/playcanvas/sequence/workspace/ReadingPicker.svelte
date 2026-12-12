<script lang="ts">
	import BookOpen from '~icons/ph/book-open';
	import { readingGroup, sameReading, type readingChoicesFor } from './readings';

	let {
		choices,
		current,
		onselect
	}: {
		choices: ReturnType<typeof readingChoicesFor>;
		current: string;
		onselect: (id: string) => void;
	} = $props();

	const selected = $derived(choices.find((item) => item.id === current));
	const groups = $derived([...new Set(choices.map(readingGroup))]);
	const translations = $derived(choices.filter((item) => selected && sameReading(selected, item)));

	function choose(select: HTMLSelectElement) {
		const id = select.value;
		// The parent may need confirmation before discarding a pending story edit.
		select.value = current;
		if (id !== current) onselect(id);
	}
</script>

<div id="reading-picker" class="studio-field">
	<label class="studio-glyph-label" for="studio-reading">
		<BookOpen aria-hidden="true" /> Tours and lists ({choices.length})
	</label>
	<select
		id="studio-reading"
		value={current}
		disabled={choices.length === 1}
		onchange={(event) => choose(event.currentTarget)}
	>
		{#each groups as group (group)}
			<optgroup label={group}>
				{#each choices.filter((item) => readingGroup(item) === group) as item (item.id)}
					<option value={item.id}>
						{item.language.toUpperCase()} · {item.sequence.title} ({item.sequence.stops.length})
					</option>
				{/each}
			</optgroup>
		{/each}
	</select>
	{#if translations.length > 1}
		<label for="studio-language">Language</label>
		<select id="studio-language" value={current} onchange={(event) => choose(event.currentTarget)}>
			{#each translations as item (item.id)}
				<option value={item.id}>{item.language.toUpperCase()}</option>
			{/each}
		</select>
	{/if}
	<p class="studio-hint">
		{#if selected}
			{selected.kind === 'tour'
				? readingGroup(selected) === 'Voyager tours'
					? 'Voyager tour'
					: 'Studio tour'
				: selected.kind === 'scene'
					? 'Scene'
					: 'Reading index'}
			· {selected.language.toUpperCase()}
		{/if}
		{#if choices.length > 1}
			· Each list has its own copy.{/if}
	</p>
</div>
