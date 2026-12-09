<script>
	import '@fontsource/ibm-plex-sans/400.css';
	import '@fontsource/ibm-plex-sans/500.css';
	import '@fontsource/ibm-plex-sans/600.css';
	import '@fontsource/ibm-plex-sans/700.css';
	import '@fontsource/ibm-plex-mono/400.css';
	import '@fontsource/ibm-plex-mono/500.css';
	import '../app.css';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { startSessionPersistence } from '#lib/state.svelte.js';

	onMount(startSessionPersistence);

	let { children } = $props();

	const nav = [
		{ href: '/kunci', label: 'Kunci' },
		{ href: '/tanda-tangan', label: 'Tanda tangan' },
		{ href: '/verifikasi', label: 'Verifikasi' },
		{ href: '/inspeksi', label: 'Inspeksi' }
	];
</script>

<a href="#isi" class="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-sheet focus:px-3 focus:py-2">Lewati ke isi</a>

<header class="sticky top-0 z-40 border-b border-white/10 bg-night/95 text-sheet backdrop-blur">
	<div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
		<a href="/" class="flex items-center gap-2.5 font-semibold">
			<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
				<circle cx="16" cy="16" r="15" fill="var(--color-mint)" />
				<circle cx="16" cy="16" r="10.5" fill="none" stroke="var(--color-night)" stroke-width="1.2" stroke-dasharray="2 1.6" />
				<path d="M11 16.5l3.4 3.4L21.5 12" fill="none" stroke="var(--color-night)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
			<span>Segel Digital</span>
		</a>
		<nav aria-label="Modul">
			<ul class="flex flex-wrap gap-1 text-sm">
				{#each nav as item (item.href)}
					{@const active = page.url.pathname.startsWith(item.href)}
					<li>
						<a
							href={item.href}
							aria-current={active ? 'page' : undefined}
							class="block rounded-full px-3.5 py-1.5 transition-colors {active ? 'bg-mint text-night font-medium' : 'text-mist hover:bg-white/10 hover:text-sheet'}"
						>
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
	</div>
</header>

<main id="isi">
	{@render children()}
</main>

<footer class="mt-20 border-t border-rule">
	<div class="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-6 text-xs text-ink-soft">
		<p>SHA-256 + ECDSA P-256 lewat Web Crypto API. Kunci privat tidak pernah meninggalkan browser Anda.</p>
		<p>Tugas proyek kelompok, Desember 2026</p>
	</div>
</footer>
