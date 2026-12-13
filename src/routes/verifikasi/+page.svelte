<script>
	import { onDestroy, onMount, tick } from 'svelte';
	import PageHero from '#lib/components/PageHero.svelte';
	import Step from '#lib/components/Step.svelte';
	import FilePick from '#lib/components/FilePick.svelte';
	import Seal from '#lib/components/Seal.svelte';
	import Stamp from '#lib/components/Stamp.svelte';
	import Value from '#lib/components/Value.svelte';
	import {
		sha256,
		toHex,
		importPublicKey,
		verifyDocument,
		parseSignatureFile,
		compareHashes,
		publicPointHex,
		shortFingerprint
	} from '#lib/crypto.js';
	import { explainVerification } from '#lib/ecmath.js';
	import { fetchDirectory } from '#lib/directory.js';
	import { DOCUMENT_ACCEPT, MAX_DOCUMENT_BYTES, formatDate } from '#lib/util.js';
	import { session } from '#lib/state.svelte.js';
	import { handoff, tamperOneCharacter } from '#lib/handoff.svelte.js';

	/** @type {File | null} */ let docFile = $state(null);
	/** @type {File | null} */ let sigFile = $state(null);
	/** @type {File | null} */ let keyFile = $state(null);

	let keySource = $state(/** @type {'directory' | 'file'} */ ('directory'));
	/** @type {any[]} */
	let directory = $state([]);
	let dirError = $state('');
	let selectedId = $state('');

	let busy = $state(false);
	let error = $state('');
	/** @type {any} */
	let outcome = $state.raw(null);
	let runId = $state(0);
	let inputRevision = 0;

	onDestroy(() => {
		inputRevision++;
	});

	// Untuk simulasi skenario
	/** @type {{ doc: File, keySource: 'directory' | 'file', selectedId: string, keyFile: File | null, fingerprint: string | null } | null} */
	let original = $state.raw(null);
	let prefilled = $state(false);
	let simulation = $state('');

	const selected = $derived(directory.find((k) => k.id === selectedId) ?? null);
	const ready = $derived(Boolean(docFile && sigFile && (keySource === 'directory' ? selected : keyFile)));
	const originalFingerprint = $derived(original?.fingerprint ?? outcome?.pub.fingerprint.hex ?? selected?.fingerprint);
	const others = $derived(directory.filter((k) => k.fingerprint !== originalFingerprint));

	onMount(async () => {
		try {
			directory = await fetchDirectory();
		} catch (e) {
			dirError = e instanceof Error ? e.message : String(e);
		}
		const h = handoff.verify;
		if (h) {
			handoff.verify = null;
			docFile = h.doc;
			sigFile = h.sig;
			const match = directory.find((k) => k.fingerprint === h.fingerprint);
			if (match) {
				keySource = 'directory';
				selectedId = match.id;
			}
			prefilled = true;
			await tick();
			if (ready) verify();
		}
	});

	function reset() {
		inputRevision++;
		busy = false;
		outcome = null;
		error = '';
		simulation = '';
		// Masukan diganti manual: masukan baru menjadi "kondisi asli" untuk simulasi berikutnya.
		original = null;
	}

	async function verify() {
		if (!docFile || !sigFile) return false;
		const revision = ++inputRevision;
		const document = docFile;
		const signatureFile = sigFile;
		const publicKeyFile = keyFile;
		const source = keySource;
		const directoryKey = selected;
		const keys = directory;
		busy = true;
		error = '';
		outcome = null;
		try {
			if (document.size > MAX_DOCUMENT_BYTES) throw new Error('Ukuran dokumen melebihi 25 MB.');
			const sig = parseSignatureFile(await signatureFile.text());

			let pub, ownerName;
			if (source === 'directory') {
				if (!directoryKey) throw new Error('Pilih kunci publik pengirim dari direktori.');
				pub = await importPublicKey(directoryKey.publicKeyJwk);
				ownerName = directoryKey.name;
			} else {
				if (!publicKeyFile) throw new Error('Unggah berkas kunci publik pengirim.');
				pub = await importPublicKey(await publicKeyFile.text());
				ownerName = keys.find((k) => k.fingerprint === pub.fingerprint.hex)?.name ?? null;
			}

			const docBytes = new Uint8Array(await document.arrayBuffer());
			const digestNow = toHex(await sha256(docBytes));

			// Keputusan kriptografis: crypto.subtle.verify(e′, (r, s), Q)
			const valid = await verifyDocument(pub.publicKey, docBytes, sig.signature);
			if (revision !== inputRevision) return false;

			// Nilai antara untuk edukasi (v dibandingkan dengan r)
			const Q = publicPointHex(pub.publicJwk);
			const edu = explainVerification({ eHex: digestNow, rHex: sig.r, sHex: sig.s, qxHex: Q.x, qyHex: Q.y });

			const hashMatches = sig.digestHex ? sig.digestHex === digestNow : null;
			const claimedFp = sig.signer?.fingerprint ?? null;
			const keyMatchesClaim = claimedFp ? claimedFp === pub.fingerprint.hex : null;

			/** @type {string[]} */
			const reasons = [];
			if (!valid) {
				if (hashMatches === false)
					reasons.push('Isi dokumen berbeda dengan dokumen yang ditandatangani: nilai SHA-256 tidak sama.');
				if (hashMatches === false && sig.documentName && sig.documentName !== document.name)
					reasons.push(
						`Berkas tanda tangan ini dibuat untuk dokumen bernama "${sig.documentName}". Mungkin berkas tanda tangan berasal dari dokumen lain.`
					);
				if (keyMatchesClaim === false)
					reasons.push(
						`Kunci publik yang dipakai (${ownerName ?? 'tanpa nama'}) bukan milik penanda tangan yang tercantum di berkas (${sig.signer?.name ?? 'tidak diketahui'}).`
					);
				if (hashMatches !== false && keyMatchesClaim !== false)
					reasons.push('Tanda tangan (r, s) tidak cocok dengan dokumen dan kunci publik ini. Berkas tanda tangan mungkin dipalsukan atau berasal dari dokumen lain.');
			}

			const headline = valid
				? 'Dokumen asli & utuh'
				: hashMatches === false
					? 'Dokumen telah dimodifikasi'
					: 'Tanda tangan palsu atau kunci tidak cocok';

			outcome = {
				valid,
				headline,
				reasons,
				digestNow,
				digestInFile: sig.digestHex,
				hashCompare: sig.digestHex && sig.digestHex.length === 64 ? compareHashes(sig.digestHex, digestNow) : null,
				sig,
				pub,
				ownerName,
				Q,
				edu,
				keyMatchesClaim
			};
			runId++;
			session.verified = {
				documentName: document.name,
				digestNow,
				digestInFile: sig.digestHex,
				r: sig.r,
				s: sig.s,
				publicJwk: pub.publicJwk,
				fingerprint: pub.fingerprint.hex,
				valid,
				edu
			};
			return true;
		} catch (e) {
			if (revision === inputRevision) error = e instanceof Error ? e.message : String(e);
			return false;
		} finally {
			if (revision === inputRevision) busy = false;
		}
	}

	// --- Simulasi cepat skenario uji -------------------------------------
	function rememberOriginal() {
		if (!original && docFile) {
			original = {
				doc: docFile,
				keySource,
				selectedId,
				keyFile,
				fingerprint: outcome?.pub.fingerprint.hex ?? selected?.fingerprint ?? null
			};
		}
	}

	function restoreOriginalKey() {
		if (!original) return;
		keySource = original.keySource;
		selectedId = original.selectedId;
		keyFile = original.keyFile;
	}

	async function simulateTamper() {
		if (!docFile || busy) return;
		rememberOriginal();
		const base = original;
		if (!base) return;
		const revision = ++inputRevision;
		busy = true;
		try {
			const { file, change } = await tamperOneCharacter(base.doc);
			if (revision !== inputRevision) return;
			docFile = file;
			restoreOriginalKey();
			if (await verify()) simulation = `Skenario 2: ${change}`;
		} catch (e) {
			if (revision === inputRevision) error = e instanceof Error ? e.message : String(e);
		} finally {
			if (revision === inputRevision) busy = false;
		}
	}

	async function simulateWrongKey() {
		const other = others[0];
		if (!other || busy) return;
		rememberOriginal();
		docFile = original?.doc ?? docFile;
		keySource = 'directory';
		selectedId = other.id;
		if (await verify()) simulation = `Skenario 3: memakai kunci publik milik ${other.name}.`;
	}

	async function restore() {
		if (!original || busy) return;
		docFile = original.doc;
		restoreOriginalKey();
		if (await verify()) simulation = '';
	}

	const s1 = $derived(docFile ? 'done' : 'active');
	const s2 = $derived(sigFile ? 'done' : docFile ? 'active' : 'todo');
	const s3 = $derived((keySource === 'directory' ? selected : keyFile) ? 'done' : sigFile ? 'active' : 'todo');
	const s4 = $derived(outcome ? 'done' : ready ? 'active' : 'todo');
</script>

<svelte:head><title>Verifikasi | Segel Digital</title></svelte:head>

<PageHero
	module="Modul 3, sisi penerima (Bob)"
	title="Periksa keaslian dokumen"
	intro="Masukkan dokumen yang Anda terima, berkas tanda tangannya, dan kunci publik pengirim. Kepercayaan berasal dari kunci yang Anda pilih, bukan dari nama yang tertulis di berkas tanda tangan."
	current="verifikasi"
/>

<div class="relative z-10 mx-auto -mt-16 grid max-w-6xl items-start gap-6 px-5 lg:grid-cols-[1fr_1.15fr]">
	<div class="card p-6 md:p-8">
		{#if prefilled}
			<p class="mb-6 rounded-xl bg-stamp-soft px-4 py-3 text-sm leading-relaxed">
				Diisi otomatis dari dokumen yang baru Anda tandatangani. Ganti salah satu berkas untuk menguji skenario lain.
			</p>
		{/if}

		<Step n={1} title="Dokumen yang diterima" status={s1}>
			<FilePick id="dok" label="Dokumen" accept={DOCUMENT_ACCEPT} bind:file={docFile} onpick={reset} />
		</Step>

		<Step n={2} title="Berkas tanda tangan" help="Berkas .sig.json yang dikirim bersama dokumen." status={s2}>
			<FilePick id="sig" label="Berkas tanda tangan" hint=".sig.json, .json, atau .sig" accept=".json,.sig,application/json" bind:file={sigFile} onpick={reset} />
		</Step>

		<Step n={3} title="Kunci publik pengirim" status={s3}>
			<div class="mb-3 inline-flex rounded-full border border-rule bg-white p-1 text-sm" role="radiogroup" aria-label="Sumber kunci publik">
				{#each [['directory', 'Dari direktori'], ['file', 'Unggah berkas kunci']] as [value, text] (value)}
					<button
						type="button"
						role="radio"
						aria-checked={keySource === value}
						class="rounded-full px-4 py-1.5 transition-colors {keySource === value ? 'bg-night text-sheet' : 'text-ink-soft hover:text-ink'}"
						onclick={() => {
							keySource = /** @type {any} */ (value);
							reset();
						}}>{text}</button
					>
				{/each}
			</div>

			{#if keySource === 'directory'}
				{#if dirError}
					<p class="text-sm text-invalid">{dirError}</p>
				{:else if directory.length === 0}
					<p class="text-sm text-ink-soft">Direktori masih kosong. <a href="/kunci" class="font-medium text-stamp underline underline-offset-4">Terbitkan kunci di Modul 1</a> atau unggah berkas kunci publik.</p>
				{:else}
					<div class="grid max-h-64 gap-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Kunci publik dari direktori">
						{#each directory as k (k.id)}
							<label class="flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors {selectedId === k.id ? 'border-stamp bg-stamp-soft/60' : 'border-rule bg-white hover:border-ink-soft'}">
								<input type="radio" name="pub" value={k.id} bind:group={selectedId} onchange={reset} class="accent-[var(--color-stamp)]" />
								<Seal hex={k.fingerprint} size={38} />
								<span class="min-w-0 text-sm">
									<span class="block font-medium">{k.name}</span>
									<span class="hex block text-[0.7rem] text-ink-soft">{shortFingerprint(k.fingerprint)}</span>
								</span>
							</label>
						{/each}
					</div>
				{/if}
			{:else}
				<FilePick id="pub" label="Berkas kunci publik" hint=".pem atau .jwk.json" accept=".pem,.json,.jwk,application/json" bind:file={keyFile} onpick={reset} />
			{/if}
		</Step>

		<Step n={4} title="Verifikasi" status={s4} last>
			<button class="btn btn-primary px-5 py-3" onclick={verify} disabled={!ready || busy}>{busy ? 'Memeriksa…' : 'Verifikasi dokumen'}</button>
			{#if error}<p class="mt-2 text-sm text-invalid" role="alert">{error}</p>{/if}
		</Step>
	</div>

	<section aria-live="polite" aria-label="Hasil verifikasi" class="grid gap-6">
		{#if outcome}
			{#key runId}
				<div class="card overflow-hidden">
					<div class="flex flex-col items-center gap-6 p-6 sm:flex-row md:p-8 {outcome.valid ? 'bg-valid-soft' : 'bg-invalid-soft'}">
						<Stamp valid={outcome.valid} size={150} />
						<div class="text-center sm:text-left">
							<p class="text-sm font-semibold tracking-wide {outcome.valid ? 'text-valid' : 'text-invalid'}">
								{outcome.valid ? 'VALID' : 'TIDAK VALID'}
							</p>
							<h2 class="mt-1 text-2xl font-bold md:text-3xl">{outcome.headline}</h2>
							{#if outcome.valid}
								<p class="mt-2 leading-relaxed text-ink-soft">
									Ditandatangani dengan kunci milik <strong class="text-ink">{outcome.ownerName ?? outcome.sig.signer?.name ?? 'tanpa nama'}</strong>{#if outcome.sig.timestamp}, {formatDate(outcome.sig.timestamp)}{/if}. Isi dokumen tidak berubah sejak ditandatangani.
								</p>
							{:else}
								<ul class="mt-2 space-y-1.5 text-left text-sm leading-relaxed">
									{#each outcome.reasons as r, i (i)}<li class="flex gap-2"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-invalid"></span>{r}</li>{/each}
								</ul>
							{/if}
						</div>
					</div>
					{#if simulation}
						<p class="border-t border-rule bg-sheet px-6 py-3 text-sm"><span class="font-medium text-stamp">Simulasi.</span> {simulation}</p>
					{/if}
				</div>
			{/key}

			<div class="card p-6">
				<h3 class="font-semibold">Coba skenario uji</h3>
				<p class="mt-1 text-sm text-ink-soft">Simulasi cepat untuk demo. Berkas asli di komputer Anda tidak diubah.</p>
				<div class="mt-4 flex flex-wrap gap-2">
					<button class="btn btn-quiet" onclick={simulateTamper} disabled={busy}>Ubah 1 karakter dokumen</button>
					<button class="btn btn-quiet" onclick={simulateWrongKey} disabled={busy || others.length === 0} title={others.length === 0 ? 'Buat kunci kedua di Modul 1' : ''}>
						Pakai kunci orang lain
					</button>
					{#if simulation}<button class="btn btn-stamp" onclick={restore} disabled={busy}>Kembalikan ke kondisi asli</button>{/if}
				</div>
				{#if others.length === 0}
					<p class="mt-2 text-xs text-ink-soft">Untuk skenario kunci orang lain, terbitkan kunci kedua di Modul 1 (misalnya "Mallory").</p>
				{/if}
			</div>

			<div class="card grid gap-5 p-6">
				<div>
					<h3 class="font-semibold">Perbandingan hash SHA-256</h3>
					{#if outcome.hashCompare && !outcome.hashCompare.equal}
						<p class="mt-1 text-sm text-ink-soft">
							<strong class="text-stamp">{outcome.hashCompare.diffBits} dari 256 bit</strong> berbeda ({outcome.hashCompare.diffChars} dari 64 digit hex).
							Perubahan sekecil apa pun mengubah sekitar separuh bit hash. Inilah efek avalanche.
						</p>
						<div class="mt-3 h-2.5 overflow-hidden rounded-full bg-paper" role="img" aria-label="{outcome.hashCompare.diffBits} dari 256 bit berbeda">
							<div class="h-full rounded-full bg-stamp" style="width: {(outcome.hashCompare.diffBits / 256) * 100}%"></div>
						</div>
					{:else if outcome.hashCompare}
						<p class="mt-1 text-sm text-ink-soft">Kedua nilai identik: isi dokumen sama persis, bit demi bit.</p>
					{/if}
				</div>
				{#if outcome.digestInFile}
					<Value label="Hash saat ditandatangani (dari berkas tanda tangan)" hex={outcome.digestInFile} />
				{/if}
				<Value
					label="e′ = SHA-256(dokumen diterima), dihitung ulang"
					hex={outcome.digestNow}
					mask={outcome.hashCompare && !outcome.hashCompare.equal ? outcome.hashCompare.charMask : null}
					tone={outcome.hashCompare ? (outcome.hashCompare.equal ? 'valid' : 'invalid') : 'plain'}
				/>
			</div>

			<div class="card grid gap-5 p-6">
				<div>
					<h3 class="font-semibold">Pemeriksaan koordinat v = r</h3>
					<p class="mt-1 text-sm leading-relaxed text-ink-soft">
						X = u₁·G + u₂·Q dengan u₁ = e′·s⁻¹ dan u₂ = r·s⁻¹ (mod n). Tanda tangan sah jika koordinat-x titik X (mod n) sama dengan r.
					</p>
				</div>
				{#if outcome.edu.ok}
					<Value label="r dari berkas tanda tangan" hex={outcome.edu.r} base64={false} />
					<Value label="v = x₁ mod n, dihitung ulang" hex={outcome.edu.v} base64={false} tone={outcome.edu.valid ? 'valid' : 'invalid'} />
					<p class="text-sm font-medium" class:text-valid={outcome.edu.valid} class:text-invalid={!outcome.edu.valid}>
						{outcome.edu.valid ? 'v = r: titik hasil persamaan jatuh tepat di koordinat r.' : 'v ≠ r: persamaan tidak menghasilkan titik yang sama.'}
					</p>
				{:else}
					<p class="text-sm text-invalid">Nilai r atau s di luar rentang 1…n−1, tanda tangan ditolak sebelum perhitungan.</p>
				{/if}
				<a href="/inspeksi" class="text-sm font-medium text-stamp underline underline-offset-4">Lihat semua nilai antara di panel inspeksi</a>
			</div>

			<div class="card grid gap-4 p-6">
				<h3 class="font-semibold">Kunci publik yang dipakai</h3>
				<div class="flex items-center gap-4">
					<Seal hex={outcome.pub.fingerprint.hex} size={64} />
					<div class="min-w-0 text-sm">
						<div class="font-medium">{outcome.ownerName ?? 'Tidak terdaftar di direktori'}</div>
						<div class="hex text-[0.72rem] text-ink-soft">{shortFingerprint(outcome.pub.fingerprint.hex)}</div>
						{#if outcome.keyMatchesClaim === false}
							<div class="mt-1 text-invalid">Berbeda dari sidik jari yang tercantum di berkas tanda tangan.</div>
						{:else if outcome.keyMatchesClaim}
							<div class="mt-1 text-valid">Sama dengan sidik jari yang tercantum di berkas tanda tangan.</div>
						{/if}
					</div>
				</div>
				<Value label="Qx" hex={outcome.Q.x} />
				<Value label="Qy" hex={outcome.Q.y} />
			</div>
		{:else}
			<div class="card grid min-h-80 place-items-center p-8 text-center">
				<div class="max-w-[38ch]">
					<div class="mx-auto grid h-20 w-20 place-items-center rounded-full border-2 border-dashed border-rule text-ink-soft">
						<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" /></svg>
					</div>
					<p class="mt-4 font-medium">Hasil verifikasi muncul di sini</p>
					<p class="mt-1 text-sm text-ink-soft">Lengkapi keempat langkah verifikasi, lalu klik Verifikasi dokumen.</p>
				</div>
			</div>
		{/if}
	</section>
</div>
