<script lang="ts">
	import type { Edition, FilterState } from '$lib/types/collection';
	import { audienceKey } from '$lib/edition-audiences';

	interface FilterCategoryDef {
		key: keyof FilterState;
		label: string;
	}

	interface Props {
		editions: Edition[];
		filters: FilterState;
		audienceTerms: string[];
		onFilterChange: (filters: FilterState) => void;
	}

	let { editions, filters, audienceTerms, onFilterChange }: Props = $props();
	const audienceLabels = $derived(new Map(audienceTerms.map((term) => [audienceKey(term), term])));

	// Category definitions
	const categories: FilterCategoryDef[] = [
		{ key: 'dcSubject', label: 'Subject' },
		{ key: 'dcCoveragePeriod', label: 'Time Period' },
		{ key: 'dcAudience', label: 'Audience' },
		{ key: 'dcLanguage', label: 'Language' },
		{ key: 'dcCoverageCountry', label: 'Country' }
	];

	// Track collapsed state for each category (all collapsed by default)
	let collapsedCategories = $state<Record<string, boolean>>({
		dcSubject: true,
		dcCoveragePeriod: true,
		dcAudience: true,
		dcLanguage: true,
		dcCoverageCountry: true
	});

	// Normalize a filter value (capitalize first letter of each word, merge duplicates)
	function normalizeValue(value: string): string {
		// Remove language codes like (nld), (eng), (deu) etc.
		let normalized = value.replace(/\s*\([a-z]{2,3}\)\s*$/i, '').trim();
		// Capitalize first letter of each word
		normalized = normalized
			.toLowerCase()
			.split(' ')
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(' ');
		return normalized;
	}

	// Extract unique values for each category with counts (normalized)
	const categoryOptions = $derived.by(() => {
		const options: Record<
			keyof FilterState,
			Map<string, { count: number; originalValues: Set<string> }>
		> = {
			dcSubject: new Map(),
			dcAudience: new Map(),
			dcLanguage: new Map(),
			dcCoverageCountry: new Map(),
			dcCoveragePeriod: new Map()
		};

		editions.forEach((edition) => {
			for (const key of Object.keys(options) as (keyof FilterState)[]) {
				const values = edition[key];
				if (Array.isArray(values)) {
					const seen = new Set<string>();
					values.forEach((value) => {
						if (value && typeof value === 'string' && value.trim()) {
							const normalized =
								key === 'dcAudience'
									? audienceLabels.get(audienceKey(value))
									: normalizeValue(value);
							if (!normalized) return;
							const existing = options[key].get(normalized);
							if (existing) {
								if (!seen.has(normalized)) existing.count++;
								existing.originalValues.add(key === 'dcAudience' ? normalized : value);
							} else {
								options[key].set(normalized, {
									count: 1,
									originalValues: new Set([key === 'dcAudience' ? normalized : value])
								});
							}
							seen.add(normalized);
						}
					});
				}
			}
		});

		// Sort each category by count (descending), then alphabetically
		const sorted: Record<
			keyof FilterState,
			Array<{ value: string; count: number; originalValues: string[] }>
		> = {
			dcSubject: [],
			dcAudience: [],
			dcLanguage: [],
			dcCoverageCountry: [],
			dcCoveragePeriod: []
		};

		for (const key of Object.keys(options) as (keyof FilterState)[]) {
			sorted[key] = Array.from(options[key].entries())
				.map(([value, data]) => ({
					value,
					count: data.count,
					originalValues: Array.from(data.originalValues)
				}))
				.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
		}

		return sorted;
	});

	// Count total active filters
	const activeFilterCount = $derived(
		Object.values(filters).reduce((sum, arr) => sum + arr.length, 0)
	);

	// Check if any category has options
	const hasAnyFilters = $derived(
		Object.values(categoryOptions).some((options) => options.length > 0)
	);

	// Check if a normalized value is selected (any of its original values)
	function isValueSelected(category: keyof FilterState, originalValues: string[]): boolean {
		return originalValues.some((v) => filters[category].includes(v));
	}

	function toggleFilter(category: keyof FilterState, originalValues: string[]) {
		const currentValues = filters[category];
		const isSelected = originalValues.some((v) => currentValues.includes(v));

		let newValues: string[];
		if (isSelected) {
			// Remove all original values
			newValues = currentValues.filter((v) => !originalValues.includes(v));
		} else {
			newValues = [...currentValues, originalValues[0]];
		}

		onFilterChange({
			...filters,
			[category]: newValues
		});
	}

	function clearCategory(category: keyof FilterState) {
		onFilterChange({
			...filters,
			[category]: []
		});
	}

	function clearAllFilters() {
		onFilterChange({
			dcSubject: [],
			dcAudience: [],
			dcLanguage: [],
			dcCoverageCountry: [],
			dcCoveragePeriod: []
		});
	}

	function toggleCategory(category: string) {
		collapsedCategories[category] = !collapsedCategories[category];
	}
</script>

<aside class="w-full">
	<!-- Header with clear all -->
	<div class="mb-4 flex items-center justify-between border-b border-base-300 pb-2">
		<h2 class="text-lg font-semibold">Filters</h2>
		{#if activeFilterCount > 0}
			<button class="btn text-error btn-ghost btn-xs" onclick={clearAllFilters}>
				Clear all ({activeFilterCount})
			</button>
		{/if}
	</div>

	{#if !hasAnyFilters}
		<p class="text-sm text-base-content/60 italic">No filter options available</p>
	{:else}
		<div class="space-y-2">
			{#each categories as category (category.key)}
				{@const options = categoryOptions[category.key]}
				{@const selectedCount = filters[category.key].length}
				{@const isCollapsed = collapsedCategories[category.key]}

				{#if options.length > 0}
					<div class="overflow-hidden rounded-lg border border-base-300">
						<!-- Category header -->
						<div class="flex items-center justify-between p-3 transition-colors hover:bg-base-200">
							<button
								class="flex flex-1 items-center gap-2 text-left"
								onclick={() => toggleCategory(category.key)}
							>
								<svg
									class="h-4 w-4 transition-transform {isCollapsed ? '' : 'rotate-90'}"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M9 5l7 7-7 7"
									/>
								</svg>
								<span class="font-medium">{category.label}</span>
								{#if selectedCount > 0}
									<span class="badge badge-sm badge-primary">{selectedCount}</span>
								{/if}
							</button>
							{#if selectedCount > 0}
								<button class="btn btn-ghost btn-xs" onclick={() => clearCategory(category.key)}>
									Clear
								</button>
							{/if}
						</div>

						<!-- Options list - no fixed height -->
						{#if !isCollapsed}
							<div class="space-y-1 px-3 pb-3">
								{#each options as option (option.value)}
									{@const isSelected = isValueSelected(category.key, option.originalValues)}
									<label
										class="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 transition-colors hover:bg-base-200"
									>
										<input
											type="checkbox"
											class="checkbox checkbox-sm checkbox-primary"
											checked={isSelected}
											onchange={() => toggleFilter(category.key, option.originalValues)}
										/>
										<span class="flex-1 truncate text-sm" title={option.value}>
											{option.value}
										</span>
										<span class="text-xs text-base-content/50">({option.count})</span>
									</label>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			{/each}
		</div>
	{/if}
</aside>
