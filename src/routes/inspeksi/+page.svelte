<script>
	import Value from '#lib/components/Value.svelte';
	import PageHero from '#lib/components/PageHero.svelte';
	import Seal from '#lib/components/Seal.svelte';
	import { session } from '#lib/state.svelte.js';
	import { sha256, toHex, compareHashes, publicPointHex, shortFingerprint } from '#lib/crypto.js';
	import { explainVerification, P256, hex64 } from '#lib/ecmath.js';
	import { formatDate } from '#lib/util.js';

	// --- Lab efek avalanche --------------------------------------------------
	let textA = $state('Saya, Alice, menyetujui pembayaran sebesar Rp1.000.000 kepada Bob.');
	let textB = $state('Saya, Alice, menyetujui pembayaran sebesar Rp1.000.000 kepada Bob!');
	let hashA = $state('');
	let hashB = $state('');
	const enc = new TextEncoder();
	$effect(() => {
		const a = textA;
		sha256(enc.encode(a)).then((h) => {
			if (textA === a) hashA = toHex(h);
		});
	});
	$effect(() => {
		const b = textB;
		sha256(enc.encode(b)).then((h) => {
			if (textB === b) hashB = toHex(h);
		});
	});
	const avalanche = $derived(hashA && hashB ? compareHashes(hashA, hashB) : null);

	// --- Rincian verifikasi --------------------------------------------------
	// Pakai hasil verifikasi terakhir; jika belum ada, periksa tanda tangan terakhir terhadap dokumennya sendiri.
	const steps = $derived.by(() => {
		if (session.verified) return { source: 'verify', ...session.verified.edu, doc: session.verified.documentName };
		if (session.signed) {
			const Q = publicPointHex(session.signed.publicJwk);
			return {
				source: 'sign',
				...explainVerification({ eHex: session.signed.digestHex, rHex: session.signed.r, sHex: session.signed.s, qxHex: Q.x, qyHex: Q.y }),
				doc: session.signed.documentName
			};
		}
		return null;
	});

	const curve = [
		['p (bilangan prima medan)', hex64(P256.p)],
		['a = −3 mod p', hex64(P256.a)],
		['b', hex64(P256.b)],
		['n (orde titik G)', hex64(P256.n)],
		['Gx (titik basis)', hex64(P256.G.x)],
		['Gy', hex64(P256.G.y)]
	];

	const signedQ = $derived(session.signed ? publicPointHex(session.signed.publicJwk) : null);
</script>

<svelte:head><title>Inspeksi | Segel Digital</title></svelte:head>

<PageHero
	module="Modul 4, panel inspeksi kriptografi"
	title="Lihat isi setiap perhitungan"
	intro="Semua nilai dari operasi terakhir di tab ini: message digest, komponen tanda tangan (r, s), kunci publik Q, dan setiap nilai antara pada persamaan verifikasi ECDSA. Kunci privat tidak pernah ditampilkan di sini."
	current="inspeksi"
/>

<div class="relative z-10 mx-auto -mt-16 max-w-6xl px-5">

<div class="grid gap-6 lg:grid-cols-2">
	<section class="card grid content-start gap-5 p-6" aria-labelledby="ttd">
		<h2 id="ttd" class="text-lg font-semibold">Penandatanganan terakhir</h2>
		{#if session.signed && signedQ}
			<div class="flex items-center gap-3">
				<Seal hex={session.signed.fingerprint} size={48} />
				<div class="min-w-0 text-sm">
					<div class="truncate font-medium">{session.signed.documentName}</div>
					<div class="text-ink-soft">{session.signed.signerName}, {formatDate(session.signed.timestamp)}</div>
				</div>
			</div>
			<Value label="e = SHA-256(m)" hex={session.signed.digestHex} />
			<Value label="r" hex={session.signed.r} />
			<Value label="s" hex={session.signed.s} />
			<Value label="Qx" hex={signedQ.x} />
			<Value label="Qy" hex={signedQ.y} />
			<p class="text-xs text-ink-soft">Sidik jari Q: <span class="hex">{shortFingerprint(session.signed.fingerprint)}</span></p>
		{:else}
			<p class="text-sm text-ink-soft">Belum ada dokumen yang ditandatangani di sesi ini.</p>
			<a href="/tanda-tangan" class="btn btn-quiet justify-self-start">Tandatangani dokumen</a>
		{/if}
	</section>

	<section class="card grid content-start gap-5 p-6" aria-labelledby="langkah">
		<div>
			<h2 id="langkah" class="text-lg font-semibold">Langkah verifikasi ECDSA</h2>
			{#if steps}
				<p class="mt-1 text-sm text-ink-soft">
					{steps.source === 'verify' ? 'Dari verifikasi terakhir' : 'Pemeriksaan mandiri tanda tangan terakhir'}: {steps.doc}
				</p>
			{/if}
		</div>
		{#if steps && steps.ok}
			<ol class="grid gap-4">
				<li><Value label="1. e′ = SHA-256(dokumen) sebagai bilangan bulat" hex={steps.e} base64={false} /></li>
				<li><Value label="2. w = s⁻¹ mod n" hex={steps.w} base64={false} /></li>
				<li><Value label="3. u₁ = e′·w mod n" hex={steps.u1} base64={false} /></li>
				<li><Value label="4. u₂ = r·w mod n" hex={steps.u2} base64={false} /></li>
				<li><Value label="5. X = u₁·G + u₂·Q, koordinat x₁" hex={steps.x1} base64={false} /></li>
				<li>
					<Value label="6. v = x₁ mod n" hex={steps.v} base64={false} tone={steps.valid ? 'valid' : 'invalid'} />
				</li>
				<li><Value label="7. r dari tanda tangan" hex={steps.r} base64={false} tone={steps.valid ? 'valid' : 'invalid'} /></li>
			</ol>
			<p class="rounded-md px-3 py-2 text-sm font-medium" class:bg-valid-soft={steps.valid} class:text-valid={steps.valid} class:bg-invalid-soft={!steps.valid} class:text-invalid={!steps.valid}>
				{steps.valid ? 'v = r, tanda tangan sah.' : 'v ≠ r, tanda tangan tidak sah.'}
			</p>
			<p class="text-xs leading-relaxed text-ink-soft">
				Perhitungan ini memakai BigInt dan hanya untuk ditampilkan. Keputusan VALID/TIDAK VALID di aplikasi diambil oleh
				<span class="font-mono">crypto.subtle.verify</span>, dan keduanya selalu sepakat.
			</p>
		{:else if steps}
			<p class="text-sm text-invalid">Nilai r atau s di luar rentang yang sah, sehingga verifikasi berhenti sebelum perhitungan titik.</p>
		{:else}
			<p class="text-sm text-ink-soft">Tandatangani atau verifikasi sebuah dokumen untuk melihat perhitungan ini.</p>
		{/if}
	</section>
</div>

<section class="card mt-6 p-6" aria-labelledby="avalanche">
	<h2 id="avalanche" class="text-lg font-semibold">Lab efek avalanche</h2>
	<p class="mt-1 max-w-[70ch] text-sm leading-relaxed text-ink-soft">
		Ubah satu karakter saja pada salah satu teks. Hash SHA-256 keduanya akan berbeda di sekitar separuh bitnya, sehingga
		tanda tangan untuk teks pertama tidak berlaku untuk teks kedua.
	</p>
	<div class="mt-5 grid gap-6 md:grid-cols-2">
		<div class="grid gap-3">
			<label class="field-label" for="ta">Teks asli</label>
			<textarea id="ta" class="input min-h-24 font-mono text-sm" bind:value={textA}></textarea>
			{#if hashA}<Value label="SHA-256" hex={hashA} />{/if}
		</div>
		<div class="grid gap-3">
			<label class="field-label" for="tb">Teks yang diubah</label>
			<textarea id="tb" class="input min-h-24 font-mono text-sm" bind:value={textB}></textarea>
			{#if hashB}<Value label="SHA-256" hex={hashB} mask={avalanche && !avalanche.equal ? avalanche.charMask : null} />{/if}
		</div>
	</div>
	{#if avalanche}
		<div class="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3">
			<div>
				<div class="font-mono text-3xl font-medium" class:text-stamp={!avalanche.equal}>{avalanche.diffBits}<span class="text-lg text-ink-soft"> / 256 bit</span></div>
				<div class="text-sm text-ink-soft">bit yang berbeda</div>
			</div>
			<div class="h-3 min-w-48 flex-1 overflow-hidden rounded-full bg-paper" role="img" aria-label="{avalanche.diffBits} dari 256 bit berbeda">
				<div class="h-full rounded-full bg-stamp transition-[width] duration-300" style="width: {(avalanche.diffBits / 256) * 100}%"></div>
			</div>
			<div class="text-sm text-ink-soft">{avalanche.equal ? 'Teks sama, hash sama.' : `${avalanche.diffChars} dari 64 digit hex berubah`}</div>
		</div>
	{/if}
</section>

<details class="card mt-6 p-6">
	<summary class="cursor-pointer text-lg font-semibold">Parameter kurva NIST P-256</summary>
	<p class="mt-2 text-sm text-ink-soft">Kurva y² = x³ + ax + b atas medan prima 𝔽ₚ (FIPS 186-4, SEC 2: secp256r1).</p>
	<div class="mt-4 grid gap-4 md:grid-cols-2">
		{#each curve as [label, value] (label)}
			<Value {label} hex={value} base64={false} />
		{/each}
	</div>
</details>
</div>
