<script>
	import { sealGeometry } from '#lib/seal.js';

	/** @type {{ hex: string, size?: number, draw?: boolean, label?: string }} */
	let { hex, size = 120, draw = false, label = 'Segel sidik jari kunci publik' } = $props();

	const geo = $derived(sealGeometry(hex || '0'.repeat(64), 200));
	const colors = ['var(--color-line)', 'var(--color-stamp)', 'var(--color-ink)'];
</script>

<svg
	viewBox="0 0 200 200"
	width={size}
	height={size}
	role="img"
	aria-label={label}
	class:draw
	class="shrink-0"
>
	<circle cx="100" cy="100" r="98" fill="var(--color-sheet)" stroke="var(--color-ink)" stroke-width="1.2" />
	<circle cx="100" cy="100" r="81" fill="none" stroke="var(--color-rule)" stroke-width="0.8" />
	{#each geo.ticks as t, i (i)}
		<line x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke="var(--color-ink)" stroke-width="1.1" stroke-linecap="round" />
	{/each}
	{#each geo.paths as p, i (i)}
		<path
			d={p.d}
			fill="none"
			stroke={colors[p.ring]}
			stroke-width={p.ring === 2 ? 0.6 : 0.45}
			stroke-opacity="0.85"
			pathLength="1"
			style="--i:{i}"
		/>
	{/each}
	<circle cx="100" cy="100" r="9" fill="var(--color-ink)" />
	<path d="M95.5 100.4l3 3 6-6.4" fill="none" stroke="var(--color-sheet)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
</svg>

<style>
	svg.draw path[pathLength] {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		animation: draw 2.4s cubic-bezier(0.6, 0, 0.2, 1) forwards;
		animation-delay: calc(var(--i) * 45ms);
	}
	@keyframes draw {
		to {
			stroke-dashoffset: 0;
		}
	}
</style>
