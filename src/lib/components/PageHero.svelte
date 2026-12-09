<script>
	import { sealGeometry } from '#lib/seal.js';
	import { session } from '#lib/state.svelte.js';

	/** @type {{ module: string, title: string, intro: string, current?: 'kunci' | 'tanda-tangan' | 'verifikasi' | 'inspeksi' }} */
	let { module, title, intro, current } = $props();

	// Pola dekoratif: segel besar dari sidik jari tetap, sangat redup di latar.
	const bg = sealGeometry('6a45bf0d25240e8a9fe0c916784fc2362b0d2524a9e5d0a1b2c3d4e5f6071829', 200);

	const steps = $derived([
		{ id: 'kunci', label: 'Buat kunci', href: '/kunci', done: Boolean(session.key) },
		{ id: 'tanda-tangan', label: 'Tandatangani', href: '/tanda-tangan', done: Boolean(session.signed) },
		{ id: 'verifikasi', label: 'Verifikasi', href: '/verifikasi', done: Boolean(session.verified) }
	]);
</script>

<section class="relative overflow-hidden bg-night text-sheet">
	<svg class="pointer-events-none absolute -right-40 -top-24 h-[34rem] w-[34rem] opacity-[0.13] md:-right-16" viewBox="0 0 200 200" aria-hidden="true">
		{#each bg.paths as p, i (i)}
			<path d={p.d} fill="none" stroke="var(--color-mint)" stroke-width="0.35" />
		{/each}
	</svg>
	<div class="relative mx-auto max-w-6xl px-5 pb-24 pt-9">
		<p class="text-sm text-mint">{module}</p>
		<h1 class="mt-1.5 text-3xl font-semibold md:text-4xl">{title}</h1>
		<p class="mt-3 max-w-[62ch] leading-relaxed text-mist">{intro}</p>

		<nav aria-label="Progres alur" class="mt-7">
			<ol class="flex flex-wrap items-center gap-2 text-sm">
				{#each steps as s, i (s.id)}
					{@const here = current === s.id}
					<li class="flex items-center gap-2">
						<a
							href={s.href}
							aria-current={here ? 'step' : undefined}
							class="flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 transition-colors {here
								? 'bg-sheet text-night'
								: 'bg-night-2 text-mist hover:text-sheet'}"
						>
							<span
								class="grid h-6 w-6 place-items-center rounded-full text-xs font-semibold {s.done
									? 'bg-mint text-night'
									: here
										? 'bg-night text-sheet'
										: 'border border-mist/50'}"
							>
								{#if s.done}
									<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>
									<span class="sr-only">selesai</span>
								{:else}{i + 1}{/if}
							</span>
							{s.label}
						</a>
						{#if i < steps.length - 1}<span class="h-px w-5 bg-mist/40" aria-hidden="true"></span>{/if}
					</li>
				{/each}
			</ol>
		</nav>
	</div>
</section>
