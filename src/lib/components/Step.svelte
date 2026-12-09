<script>
	/**
	 * Satu langkah bernomor dalam alur kerja. Status: 'done' | 'active' | 'todo'.
	 * @type {{ n: number, title: string, help?: string, status?: 'done' | 'active' | 'todo', last?: boolean, children?: import('svelte').Snippet }}
	 */
	let { n, title, help = '', status = 'active', last = false, children } = $props();
</script>

<section class="step relative grid grid-cols-[2.25rem_1fr] gap-x-4" data-status={status} aria-label="Langkah {n}: {title}">
	<div class="relative flex justify-center">
		<span
			class="relative z-10 grid h-9 w-9 place-items-center rounded-full text-sm font-semibold transition-colors {status === 'done'
				? 'bg-valid text-white'
				: status === 'active'
					? 'bg-night text-sheet ring-4 ring-mint/50'
					: 'border border-rule bg-sheet text-ink-soft'}"
		>
			{#if status === 'done'}
				<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>
				<span class="sr-only">Selesai</span>
			{:else}{n}{/if}
		</span>
		{#if !last}<span class="absolute bottom-0 top-9 w-px {status === 'done' ? 'bg-valid/50' : 'bg-rule'}" aria-hidden="true"></span>{/if}
	</div>
	<div class="min-w-0 {last ? 'pb-1' : 'pb-8'}" class:opacity-60={status === 'todo'}>
		<h2 class="pt-1.5 text-lg font-semibold leading-snug">{title}</h2>
		{#if help}<p class="mt-1 text-sm leading-relaxed text-ink-soft">{help}</p>{/if}
		{#if children}<div class="mt-4">{@render children()}</div>{/if}
	</div>
</section>
