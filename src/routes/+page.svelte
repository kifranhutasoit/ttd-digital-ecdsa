<script>
	import Seal from '#lib/components/Seal.svelte';
	import { session } from '#lib/state.svelte.js';

	// Sidik jari contoh untuk segel di halaman depan: SHA-256("Alice").
	const demoHex = '3bc51062973c458d5a6f2d8d64a023246354ad7e064b1e4e009ec8a0699a3043';

	const flow = [
		{
			href: '/kunci',
			who: 'Alice',
			title: 'Buat pasangan kunci',
			body: 'Satu klik menghasilkan kunci privat (disimpan Alice) dan kunci publik (dibagikan lewat direktori).',
			icon: 'M15 7a4 4 0 1 1-3.9 5H7v3H4v-3H3v-3h8.1A4 4 0 0 1 15 7z'
		},
		{
			href: '/tanda-tangan',
			who: 'Alice',
			title: 'Tandatangani dokumen',
			body: 'Dokumen di-hash dengan SHA-256 lalu ditandatangani. Hasilnya berkas .sig.json yang dikirim bersama dokumen.',
			icon: 'M4 20h4L19 9l-4-4L4 16v4z M13.5 6.5l4 4'
		},
		{
			href: '/verifikasi',
			who: 'Bob',
			title: 'Verifikasi keaslian',
			body: 'Bob memeriksa dokumen, tanda tangan, dan kunci publik Alice. Jawabannya tegas: VALID atau TIDAK VALID.',
			icon: 'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z M8.5 12l2.5 2.5 4.5-5'
		}
	];
	const done = $derived([Boolean(session.key), Boolean(session.signed), Boolean(session.verified)]);
</script>

<svelte:head>
	<title>Segel Digital: tanda tangan dokumen SHA-256 + ECDSA</title>
</svelte:head>

<section class="relative overflow-hidden bg-night text-sheet">
	<div class="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-14 md:grid-cols-[1.1fr_1fr] md:pb-28 md:pt-20">
		<div>
			<p class="inline-flex items-center gap-2 rounded-full bg-night-2 px-3 py-1 text-sm text-mint">
				<span class="h-1.5 w-1.5 rounded-full bg-mint"></span> SHA-256 + ECDSA P-256, langsung di browser
			</p>
			<h1 class="mt-5 text-4xl font-bold leading-[1.08] md:text-[3.4rem]">
				Beri segel digital pada dokumen. Siapa pun bisa memeriksa keasliannya.
			</h1>
			<p class="mt-5 max-w-[56ch] text-lg leading-relaxed text-mist">
				Tanda tangan digital membuktikan dua hal: dokumen dibuat oleh pemilik kunci, dan isinya tidak berubah satu
				karakter pun. Kunci privat Anda tidak pernah meninggalkan perangkat ini.
			</p>
			<div class="mt-8 flex flex-wrap gap-3">
				<a href="/kunci" class="btn btn-light px-5 py-3 text-base">Mulai: buat kunci</a>
				<a href="/verifikasi" class="btn btn-ghost-dark px-5 py-3 text-base">Saya mau verifikasi dokumen</a>
			</div>
		</div>
		<figure class="relative flex flex-col items-center">
			<div class="absolute inset-0 m-auto h-72 w-72 rounded-full bg-mint/10 blur-3xl" aria-hidden="true"></div>
			<div class="relative rounded-full bg-sheet p-3 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)]">
				<Seal hex={demoHex} size={300} draw label="Contoh segel guilloché dari sidik jari kunci" />
			</div>
			<figcaption class="mt-5 max-w-[34ch] text-center text-sm text-mist">
				Setiap kunci punya segel unik. Polanya digambar dari sidik jari SHA-256 kunci publik tersebut.
			</figcaption>
		</figure>
	</div>
</section>

<section class="relative z-10 mx-auto -mt-10 max-w-6xl px-5" aria-labelledby="alur">
	<h2 id="alur" class="sr-only">Alur kerja</h2>
	<ol class="grid gap-4 md:grid-cols-3">
		{#each flow as step, i (step.href)}
			<li>
				<a href={step.href} class="card group flex h-full flex-col p-6 transition-transform hover:-translate-y-0.5">
					<div class="flex items-center justify-between">
						<span class="grid h-11 w-11 place-items-center rounded-xl {done[i] ? 'bg-valid text-white' : 'bg-stamp-soft text-stamp'}">
							<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
								<path d={step.icon} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
							</svg>
						</span>
						<span class="text-sm text-ink-soft">Langkah {i + 1}, oleh {step.who}</span>
					</div>
					<h3 class="mt-5 text-xl font-semibold">{step.title}</h3>
					<p class="mt-2 flex-1 leading-relaxed text-ink-soft">{step.body}</p>
					<span class="mt-5 text-sm font-medium text-stamp group-hover:underline group-hover:underline-offset-4">
						{done[i] ? 'Sudah dilakukan, buka lagi' : 'Buka langkah ini'}
					</span>
				</a>
			</li>
		{/each}
	</ol>
</section>

<section class="mx-auto mt-20 grid max-w-6xl gap-10 px-5 md:grid-cols-[1fr_1.1fr]" aria-labelledby="rumus">
	<div>
		<h2 id="rumus" class="text-2xl font-semibold">Bukan enkripsi, melainkan persamaan kurva</h2>
		<p class="mt-3 max-w-[56ch] leading-relaxed text-ink-soft">
			ECDSA tidak "mendekripsi" tanda tangan untuk memunculkan hash asli. Alice menghasilkan pasangan angka (r, s).
			Bob memasukkan hash yang ia hitung sendiri, (r, s), dan kunci publik Q ke persamaan verifikasi, lalu memeriksa
			apakah koordinat-x titik hasilnya sama dengan r.
		</p>
		<a href="/inspeksi" class="btn btn-quiet mt-6">Lihat perhitungannya langkah demi langkah</a>
	</div>
	<div class="grid gap-4 sm:grid-cols-2">
		<div class="card p-6">
			<h3 class="font-semibold">Signing, di sisi Alice</h3>
			<ul class="hex mt-4 space-y-2 text-[0.85rem]">
				<li>e = SHA-256(m)</li>
				<li>k ← acak, 1 ≤ k &lt; n</li>
				<li>(x₁, y₁) = k·G</li>
				<li>r = x₁ mod n</li>
				<li>s = k⁻¹(e + r·d) mod n</li>
			</ul>
		</div>
		<div class="card p-6">
			<h3 class="font-semibold">Verification, di sisi Bob</h3>
			<ul class="hex mt-4 space-y-2 text-[0.85rem]">
				<li>e′ = SHA-256(m′)</li>
				<li>w = s⁻¹ mod n</li>
				<li>u₁ = e′·w, u₂ = r·w</li>
				<li>(x₁, y₁) = u₁·G + u₂·Q</li>
				<li>sah ⇔ x₁ mod n = r</li>
			</ul>
		</div>
	</div>
</section>
