<script lang="ts">
	import type { InspectionMaterial } from './inspection/inspection';
	const finishes = [
		{ mode: 'default', name: 'Original' },
		{ mode: 'clay', name: 'Clay' },
		{ mode: 'xray', name: 'X-ray' },
		{ mode: 'normals', name: 'Normals' },
		{ mode: 'wireframe', name: 'Wire' }
	] as const;
	let {
		value,
		onchange
	}: {
		value: InspectionMaterial | 'default';
		onchange: (next: InspectionMaterial | 'default') => void;
	} = $props();
</script>

<div id="shading-picker" role="group" aria-label="Mesh shading">
	{#each finishes as item (item.mode)}
		<button
			type="button"
			class="studio-button"
			aria-pressed={value === item.mode}
			data-studio-tip={item.mode === 'wireframe' ? 'Wireframe' : item.name}
			onclick={() => onchange(item.mode)}
		>
			<span class={item.mode} aria-hidden="true"></span>{item.name}
		</button>
	{/each}
</div>

<style>
	#shading-picker {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 3px;
		margin: 6px 0;
	}
	#shading-picker button.studio-button {
		display: grid;
		justify-items: center;
		gap: 4px;
		padding: 7px 0;
		font-size: 10px;
	}
	span {
		display: block;
		width: 25px;
		height: 25px;
		border-radius: 50%;
		box-shadow:
			inset -3px -4px 6px #0005,
			0 1px 3px #0005;
	}
	.default {
		background: radial-gradient(circle at 30% 25%, #ffdeb4, #b68054 50%, #593c25);
	}
	.clay {
		background: radial-gradient(circle at 32% 26%, #fff, #a6a6af 60%, #59585b);
	}
	.xray {
		background: radial-gradient(#2c62773b, #5cedff6b 56%, #caf4ff 70%);
		border: 1px solid #85ceff;
	}
	.normals {
		background:
			radial-gradient(circle, #8789ff, transparent 65%),
			conic-gradient(#84fabe, #ec84a2, #660fa9, #00aafb, #84fabe);
	}
	.wireframe {
		border: 1px solid #aeb8bf;
		background:
			repeating-linear-gradient(45deg, transparent 0 4px, #cbd9e3 4px 5px),
			repeating-linear-gradient(-45deg, transparent 0 4px, #cbd9e3 4px 5px);
	}
	@container (max-width:254px) {
		#shading-picker {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
