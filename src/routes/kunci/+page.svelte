<script>
	import { onMount } from 'svelte';
	import PageHero from '#lib/components/PageHero.svelte';
	import Step from '#lib/components/Step.svelte';
	import Seal from '#lib/components/Seal.svelte';
	import Value from '#lib/components/Value.svelte';
	import {
		generateKeyPair,
		importPrivateKey,
		publicPointHex,
		shortFingerprint,
		toHex,
		base64UrlToBytes
	} from '#lib/crypto.js';
	import { fetchDirectory, publishKey } from '#lib/directory.js';
	import { downloadText, slug, formatDate } from '#lib/util.js';
	import { session } from '#lib/state.svelte.js';
	import { handoff } from '#lib/handoff.svelte.js';

	let name = $state('');
	let email = $state('');
	let busy = $state(false);
	let error = $state('');

	/** @type {Awaited<ReturnType<typeof generateKeyPair>> | null} */
	let keys = $state.raw(null);
	let ownerName = $state('');
	let downloadedPrivate = $state(false);
	let showD = $state(false);
	let publishState = $state(/** @type {'idle' | 'busy' | 'done'} */ ('idle'));
	let publishError = $state('');

	/** @type {Awaited<ReturnType<typeof fetchDirectory>>} */
	let directory = $state([]);
	let dirError = $state('');
	let dirLoading = $state(true);
	let query = $state('');

	const filtered = $derived(
		directory.filter((k) =>
			`${k.name} ${k.email ?? ''} ${k.fingerprint}`.toLowerCase().includes(query.trim().toLowerCase())
		)
	);
	const Q = $derived(keys ? publicPointHex(keys.publicJwk) : null);
	const base = $derived(slug(ownerName || 'pengguna'));

	async function loadDirectory() {
		dirLoading = true;
		dirError = '';
		try {
			directory = await fetchDirectory();
		} catch (e) {
			dirError = e instanceof Error ? e.message : String(e);
		} finally {
			dirLoading = false;
		}
	}
	onMount(loadDirectory);

	async function generate() {
		busy = true;
		error = '';
		try {
			const k = await generateKeyPair();
			keys = k;
			ownerName = name.trim();
			downloadedPrivate = false;
			showD = false;
			publishState = 'idle';
			publishError = '';
			session.key = { name: ownerName, publicJwk: k.publicJwk, fingerprint: k.fingerprint.hex };
			// Salinan non-extractable untuk dipakai langsung di halaman Tanda tangan.
			const usable = await importPrivateKey(JSON.stringify(k.privateJwk));
			handoff.key = { privateKey: usable.privateKey, publicJwk: k.publicJwk, fingerprint: k.fingerprint, name: ownerName };
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	function downloadPrivate(kind) {
		if (!keys) return;
		if (kind === 'pem') downloadText(`kunci-privat-${base}.pem`, keys.privatePem, 'application/x-pem-file');
		else downloadText(`kunci-privat-${base}.jwk.json`, JSON.stringify(keys.privateJwk, null, 2), 'application/json');
		downloadedPrivate = true;
	}

	/** @param {any} jwk @param {string} who @param {'pem' | 'jwk'} kind @param {string} [pem] */
	function downloadPublic(jwk, who, kind, pem) {
		if (kind === 'pem' && pem) downloadText(`kunci-publik-${slug(who)}.pem`, pem, 'application/x-pem-file');
		else
			downloadText(
				`kunci-publik-${slug(who)}.jwk.json`,
				JSON.stringify({ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, null, 2),
				'application/json'
			);
	}

	async function publish() {
		if (!keys) return;
		publishState = 'busy';
		publishError = '';
		try {
			await publishKey({ name: ownerName, email: email.trim(), publicJwk: keys.publicJwk });
			publishState = 'done';
			await loadDirectory();
		} catch (e) {
			publishError = e instanceof Error ? e.message : String(e);
			publishState = 'idle';
		}
	}

	const s1 = $derived(keys ? 'done' : 'active');
	const s2 = $derived(!keys ? 'todo' : downloadedPrivate ? 'done' : 'active');
	const s3 = $derived(!keys ? 'todo' : publishState === 'done' ? 'done' : downloadedPrivate ? 'active' : 'todo');
	const s4 = $derived(keys && publishState === 'done' ? 'active' : 'todo');
</script>

<svelte:head><title>Kunci | Segel Digital</title></svelte:head>

<PageHero
	module="Modul 1, manajemen pasangan kunci"
	title="Buat kunci tanda tangan Anda"
	intro="Kunci privat dipakai untuk menandatangani dan harus Anda simpan sendiri. Kunci publik dibagikan lewat direktori supaya orang lain bisa memeriksa tanda tangan Anda."
	current="kunci"
/>

<div class="relative z-10 mx-auto -mt-16 grid max-w-6xl items-start gap-6 px-5 lg:grid-cols-[1.15fr_1fr]">
	<div class="card relative p-6 md:p-8">
		<Step n={1} title="Siapa pemilik kunci ini?" help="Nama akan tampil di direktori dan di berkas tanda tangan." status={s1}>
			<form
				class="grid gap-4"
				onsubmit={(e) => {
					e.preventDefault();
					generate();
				}}
			>
				<div class="grid gap-3 sm:grid-cols-2">
					<div>
						<label class="field-label" for="nama">Nama</label>
						<input id="nama" class="input" bind:value={name} placeholder="mis. Alice" required minlength="2" maxlength="80" autocomplete="name" />
					</div>
					<div>
						<label class="field-label" for="email">Email <span class="font-normal text-ink-soft">(opsional)</span></label>
						<input id="email" type="email" class="input" bind:value={email} placeholder="alice@students.del.ac.id" autocomplete="email" />
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-3">
					<button class="btn {keys ? 'btn-quiet' : 'btn-primary'}" disabled={busy || name.trim().length < 2}>
						{busy ? 'Membuat kunci…' : keys ? 'Buat kunci baru lagi' : 'Buat pasangan kunci'}
					</button>
					{#if keys}<span class="text-sm text-valid">Kunci untuk {ownerName} sudah dibuat.</span>{/if}
				</div>
				{#if error}<p class="text-sm text-invalid" role="alert">{error}</p>{/if}
			</form>

			{#if keys}
				<div class="mt-5 flex items-center gap-4 rounded-xl bg-paper p-4">
					<Seal hex={keys.fingerprint.hex} size={84} />
					<div class="min-w-0">
						<div class="font-medium">Segel kunci {ownerName}</div>
						<div class="mt-0.5 text-sm text-ink-soft">Sidik jari SHA-256 kunci publik:</div>
						<div class="hex mt-0.5">{shortFingerprint(keys.fingerprint.hex)}</div>
					</div>
				</div>
			{/if}
		</Step>

		<Step
			n={2}
			title="Simpan kunci privat Anda"
			help="Berkas ini rahasia. Jangan dibagikan dan jangan di-commit ke GitHub. Jika hilang, kunci tidak bisa dipulihkan."
			status={s2}
		>
			{#if keys}
				<div class="flex flex-wrap gap-2">
					<button class="btn btn-primary" onclick={() => downloadPrivate('pem')}>Unduh kunci privat (.pem)</button>
					<button class="btn btn-quiet" onclick={() => downloadPrivate('jwk')}>Unduh sebagai JWK</button>
				</div>
				{#if downloadedPrivate}
					<p class="mt-2 text-sm text-valid">Tersimpan di folder Downloads sebagai kunci-privat-{base}.pem</p>
				{/if}
			{/if}
		</Step>

		<Step
			n={3}
			title="Bagikan kunci publik"
			help="Hanya titik Q = (x, y) dan nama Anda yang dikirim ke server, supaya penerima dokumen bisa memilih kunci Anda saat verifikasi."
			status={s3}
		>
			{#if keys}
				<div class="flex flex-wrap gap-2">
					<button class="btn {publishState === 'done' ? 'btn-quiet' : 'btn-primary'}" onclick={publish} disabled={publishState !== 'idle'}>
						{publishState === 'busy' ? 'Menerbitkan…' : publishState === 'done' ? 'Sudah ada di direktori' : 'Terbitkan ke direktori'}
					</button>
					<button class="btn btn-quiet" onclick={() => keys && downloadPublic(keys.publicJwk, ownerName, 'pem', keys.publicPem)}>
						Unduh kunci publik (.pem)
					</button>
				</div>
				{#if publishError}<p class="mt-2 text-sm text-invalid" role="alert">{publishError}</p>{/if}
			{/if}
		</Step>

		<Step n={4} title="Lanjut menandatangani" help="Kunci yang baru dibuat langsung siap dipakai di halaman berikutnya, tanpa perlu diunggah ulang." status={s4} last>
			{#if keys && publishState === 'done'}
				<a href="/tanda-tangan" class="btn btn-stamp px-5 py-3">Lanjut: tandatangani dokumen sebagai {ownerName}</a>
				<p class="mt-3 text-sm text-ink-soft">
					Untuk skenario pemalsuan identitas, buat juga kunci kedua (misalnya "Mallory") dengan kembali ke langkah 1.
				</p>
			{/if}
		</Step>

		{#if keys && Q}
			<details class="mt-6 rounded-xl border border-rule bg-white/60 p-4">
				<summary class="cursor-pointer font-medium">Lihat isi kunci (untuk inspeksi)</summary>
				<div class="mt-4 grid gap-4">
					<Value label="Qx: koordinat x kunci publik" hex={Q.x} />
					<Value label="Qy: koordinat y kunci publik" hex={Q.y} />
					{#if showD}
						<Value label="d: kunci privat (rahasia)" hex={toHex(base64UrlToBytes(keys.privateJwk.d ?? ''))} tone="invalid" note="Bilangan acak 1 ≤ d < n. Kunci publik dihitung dari Q = d·G." />
					{:else}
						<button class="btn btn-quiet justify-self-start" onclick={() => (showD = true)}>Tampilkan kunci privat d</button>
					{/if}
					<div>
						<div class="mb-1 text-sm font-medium">Kunci publik format PEM (SPKI)</div>
						<pre class="hex overflow-x-auto whitespace-pre-wrap rounded-md border border-rule bg-white px-3 py-2">{keys.publicPem}</pre>
					</div>
				</div>
			</details>
		{/if}
	</div>

	<section class="card flex flex-col p-6 md:p-8" aria-labelledby="direktori">
		<div>
			<h2 id="direktori" class="text-lg font-semibold">Direktori kunci publik</h2>
			<p class="mt-1 text-sm text-ink-soft">Buku alamat kunci. Penerima dokumen memilih pengirim dari daftar ini.</p>
		</div>
		<input class="input mt-4" type="search" placeholder="Cari nama atau sidik jari" bind:value={query} aria-label="Cari di direktori" />

		<div class="mt-2">
			{#if dirLoading}
				<p class="py-6 text-sm text-ink-soft">Memuat direktori…</p>
			{:else if dirError}
				<p class="py-4 text-sm text-invalid" role="alert">{dirError}</p>
				<button class="btn btn-quiet" onclick={loadDirectory}>Coba lagi</button>
			{:else if directory.length === 0}
				<div class="mt-4 rounded-xl border border-dashed border-rule p-6 text-center text-sm leading-relaxed text-ink-soft">
					Direktori masih kosong. Kunci pertama yang Anda terbitkan akan muncul di sini.
				</div>
			{:else if filtered.length === 0}
				<p class="py-6 text-sm text-ink-soft">Tidak ada kunci yang cocok dengan "{query}".</p>
			{:else}
				<ul class="divide-y divide-rule">
					{#each filtered as k (k.id)}
						<li class="flex items-center gap-4 py-3.5">
							<Seal hex={k.fingerprint} size={54} label="Segel kunci {k.name}" />
							<div class="min-w-0 flex-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium">{k.name}</span>
									{#if session.key?.fingerprint === k.fingerprint}
										<span class="rounded-full bg-stamp-soft px-2 py-0.5 text-xs font-medium text-stamp">kunci Anda</span>
									{/if}
								</div>
								{#if k.email}<div class="truncate text-sm text-ink-soft">{k.email}</div>{/if}
								<div class="hex text-[0.72rem] text-ink-soft">{shortFingerprint(k.fingerprint)}</div>
								<div class="text-xs text-ink-soft">Diterbitkan {formatDate(k.createdAt)}</div>
							</div>
							<button class="btn btn-quiet shrink-0 px-3 py-1.5 text-sm" onclick={() => downloadPublic(k.publicKeyJwk, k.name, 'jwk')} aria-label="Unduh kunci publik {k.name}">
								Unduh
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</section>
</div>
