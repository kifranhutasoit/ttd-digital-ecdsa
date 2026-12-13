<script>
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import PageHero from '#lib/components/PageHero.svelte';
	import Step from '#lib/components/Step.svelte';
	import FilePick from '#lib/components/FilePick.svelte';
	import Seal from '#lib/components/Seal.svelte';
	import Value from '#lib/components/Value.svelte';
	import {
		sha256,
		toHex,
		toBase64,
		importPrivateKey,
		signDocument,
		buildSignatureFile,
		publicPointHex,
		shortFingerprint
	} from '#lib/crypto.js';
	import { fetchDirectory } from '#lib/directory.js';
	import { downloadText, DOCUMENT_ACCEPT, MAX_DOCUMENT_BYTES, formatDate, formatBytes } from '#lib/util.js';
	import { session } from '#lib/state.svelte.js';
	import { handoff, loadSampleDocument } from '#lib/handoff.svelte.js';

	/** @type {File | null} */
	let docFile = $state(null);
	/** @type {Uint8Array | null} */
	let docBytes = $state.raw(null);
	let digestHex = $state('');
	let docError = $state('');

	let keySource = $state(/** @type {'session' | 'file'} */ (handoff.key ? 'session' : 'file'));
	/** @type {File | null} */
	let keyFile = $state(null);
	/** @type {{ privateKey: CryptoKey, publicJwk: {x: string, y: string}, fingerprint: {hex: string, base64url: string} } | null} */
	let fileKey = $state.raw(null);
	let keyError = $state('');
	const loadedKey = $derived(keySource === 'session' ? handoff.key : fileKey);

	let signerName = $state(handoff.key?.name ?? '');
	let signerEmail = $state('');
	/** @type {any[]} */
	let directory = $state([]);
	const dirMatch = $derived(loadedKey ? directory.find((k) => k.fingerprint === loadedKey?.fingerprint.hex) : null);

	let busy = $state(false);
	let signError = $state('');
	/** @type {any} */
	let result = $state.raw(null);
	let downloaded = $state(false);
	/** @type {File | null} */
	let signedDocument = $state.raw(null);
	let inputRevision = 0;
	let documentReadId = 0;
	let keyReadId = 0;

	// Hasil hanya berlaku untuk dokumen, kunci, dan identitas yang dipakai saat signing.
	function invalidateSignature() {
		inputRevision++;
		result = null;
		signedDocument = null;
		downloaded = false;
		signError = '';
		busy = false;
	}

	/** @param {'session' | 'file'} source */
	function changeKeySource(source) {
		if (source === keySource) return;
		keySource = source;
		invalidateSignature();
		keyError = '';
		keyReadId++;
		if (source === 'file' && keyFile) onKey(keyFile);
	}

	onDestroy(() => {
		inputRevision++;
		documentReadId++;
		keyReadId++;
	});

	onMount(async () => {
		try {
			directory = await fetchDirectory();
		} catch {
			/* direktori opsional di halaman ini */
		}
	});

	/** @param {File | null} f */
	async function onDocument(f) {
		const readId = ++documentReadId;
		invalidateSignature();
		docBytes = null;
		digestHex = '';
		docError = '';
		if (!f) return;
		if (f.size > MAX_DOCUMENT_BYTES) {
			docError = 'Ukuran dokumen melebihi 25 MB.';
			return;
		}
		try {
			const bytes = new Uint8Array(await f.arrayBuffer());
			const digest = toHex(await sha256(bytes));
			if (readId !== documentReadId || docFile !== f) return;
			docBytes = bytes;
			digestHex = digest;
		} catch (e) {
			if (readId === documentReadId && docFile === f)
				docError = e instanceof Error ? e.message : String(e);
		}
	}

	async function useSample() {
		const readId = ++documentReadId;
		invalidateSignature();
		docError = '';
		try {
			const f = await loadSampleDocument();
			if (readId !== documentReadId || docFile) return;
			docFile = f;
			await onDocument(f);
		} catch (e) {
			if (readId === documentReadId) docError = e instanceof Error ? e.message : String(e);
		}
	}

	/** @param {File | null} f */
	async function onKey(f) {
		const readId = ++keyReadId;
		invalidateSignature();
		fileKey = null;
		keyError = '';
		if (!f) return;
		if (f.size > 20000) {
			keyError = 'Berkas terlalu besar untuk sebuah kunci.';
			return;
		}
		try {
			const key = await importPrivateKey(await f.text());
			if (readId !== keyReadId || keyFile !== f || keySource !== 'file') return;
			fileKey = key;
			const match = directory.find((k) => k.fingerprint === key.fingerprint.hex);
			if (match) {
				signerName = match.name;
				signerEmail = match.email ?? '';
			}
		} catch (e) {
			if (readId === keyReadId && keyFile === f && keySource === 'file')
				keyError = e instanceof Error ? e.message : String(e);
		}
	}

	async function sign() {
		if (!docFile || !docBytes || !loadedKey || !ready || busy) return;
		invalidateSignature();
		const revision = inputRevision;
		const document = docFile;
		const bytes = docBytes;
		const digest = digestHex;
		const key = loadedKey;
		const signer = { name: signerName.trim(), email: signerEmail.trim() || undefined };
		busy = true;
		try {
			const { signature, r, s } = await signDocument(key.privateKey, bytes);
			if (revision !== inputRevision) return;
			const file = buildSignatureFile({
				document: { name: document.name, size: document.size, type: document.type },
				digestHex: digest,
				r,
				s,
				signature,
				signer,
				publicJwk: key.publicJwk,
				fingerprint: key.fingerprint
			});
			result = file;
			signedDocument = document;
			session.signed = {
				documentName: document.name,
				documentSize: document.size,
				digestHex: digest,
				r,
				s,
				signatureB64: toBase64(signature),
				publicJwk: key.publicJwk,
				fingerprint: key.fingerprint.hex,
				signerName: signer.name,
				timestamp: file.timestamp
			};
		} catch (e) {
			if (revision === inputRevision) signError = e instanceof Error ? e.message : String(e);
		} finally {
			if (revision === inputRevision) busy = false;
		}
	}

	const sigName = $derived(result ? `${result.document.name}.sig.json` : docFile ? `${docFile.name}.sig.json` : 'tanda-tangan.sig.json');

	function downloadSignature() {
		if (!result) return;
		downloadText(sigName, JSON.stringify(result, null, 2), 'application/json');
		downloaded = true;
	}

	function verifyNow() {
		if (!result || !signedDocument) return;
		const sig = new File([JSON.stringify(result, null, 2)], sigName, { type: 'application/json' });
		handoff.verify = { doc: signedDocument, sig, fingerprint: result.signer.fingerprint };
		goto('/verifikasi');
	}

	const Q = $derived(loadedKey ? publicPointHex(loadedKey.publicJwk) : null);
	const ready = $derived(Boolean(docBytes && loadedKey && signerName.trim().length >= 2));
	const s1 = $derived(docBytes ? 'done' : 'active');
	const s2 = $derived(loadedKey ? 'done' : docBytes ? 'active' : 'todo');
	const s3 = $derived(result ? 'done' : ready ? 'active' : 'todo');
	const s4 = $derived(result ? 'active' : 'todo');
</script>

<svelte:head><title>Tanda tangan | Segel Digital</title></svelte:head>

<PageHero
	module="Modul 2, sisi pengirim (Alice)"
	title="Tandatangani dokumen"
	intro="Dokumen dan kunci privat dibaca langsung oleh browser, tidak ada yang diunggah ke server. Hasilnya berkas tanda tangan terpisah yang Anda kirim bersama dokumen."
	current="tanda-tangan"
/>

<div class="relative z-10 mx-auto -mt-16 grid max-w-6xl items-start gap-6 px-5 lg:grid-cols-[1.15fr_1fr]">
	<div class="card p-6 md:p-8">
		<Step n={1} title="Pilih dokumen yang akan ditandatangani" help="PDF, DOCX, gambar, atau TXT, maksimal 25 MB." status={s1}>
			<FilePick id="dok" label="Dokumen" accept={DOCUMENT_ACCEPT} bind:file={docFile} onpick={onDocument} />
			{#if !docFile}
				<button type="button" class="mt-2 text-sm font-medium text-stamp underline underline-offset-4" onclick={useSample}>
					Belum punya dokumen? Pakai dokumen contoh
				</button>
			{/if}
			{#if docError}<p class="mt-2 text-sm text-invalid" role="alert">{docError}</p>{/if}
			{#if digestHex}
				<p class="mt-3 text-sm text-ink-soft">
					Sidik jari SHA-256 dokumen: <span class="hex text-ink">{digestHex.slice(0, 16)}…</span>
				</p>
			{/if}
		</Step>

		<Step n={2} title="Pilih kunci privat Anda" status={s2}>
			{#if handoff.key}
				<div class="grid gap-2" role="radiogroup" aria-label="Sumber kunci privat">
					<label class="flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors {keySource === 'session' ? 'border-stamp bg-stamp-soft/60' : 'border-rule bg-white'}">
						<input type="radio" name="src" value="session" checked={keySource === 'session'} onchange={() => changeKeySource('session')} class="accent-[var(--color-stamp)]" />
						<Seal hex={handoff.key.fingerprint.hex} size={40} />
						<span class="min-w-0 text-sm">
							<span class="block font-medium">Kunci {handoff.key.name} yang baru dibuat</span>
							<span class="hex block text-[0.72rem] text-ink-soft">{shortFingerprint(handoff.key.fingerprint.hex)}</span>
						</span>
					</label>
					<label class="flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors {keySource === 'file' ? 'border-stamp bg-stamp-soft/60' : 'border-rule bg-white'}">
						<input type="radio" name="src" value="file" checked={keySource === 'file'} onchange={() => changeKeySource('file')} class="accent-[var(--color-stamp)]" />
						<span class="text-sm font-medium">Unggah berkas kunci privat (.pem / .jwk.json)</span>
					</label>
				</div>
			{/if}
			{#if keySource === 'file'}
				<div class:mt-3={!!handoff.key}>
					<FilePick id="kunci" label="Berkas kunci privat" hint="Dari folder Downloads, mis. kunci-privat-alice.pem" accept=".pem,.json,.jwk,.key,application/json" bind:file={keyFile} onpick={onKey} />
				</div>
				{#if keyError}<p class="mt-2 text-sm text-invalid" role="alert">{keyError}</p>{/if}
				{#if !handoff.key && !keyFile}
					<p class="mt-2 text-sm text-ink-soft">Belum punya kunci? <a href="/kunci" class="font-medium text-stamp underline underline-offset-4">Buat di Modul 1</a>.</p>
				{/if}
			{/if}
			{#if loadedKey && keySource === 'file'}
				<div class="mt-3 flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5">
					<Seal hex={loadedKey.fingerprint.hex} size={40} />
					<div class="min-w-0 text-sm">
						<div class="font-medium">{dirMatch ? `Terdaftar di direktori atas nama ${dirMatch.name}` : 'Kunci ini belum terdaftar di direktori'}</div>
						<div class="hex text-[0.72rem] text-ink-soft">{shortFingerprint(loadedKey.fingerprint.hex)}</div>
					</div>
				</div>
			{/if}
		</Step>

		<Step n={3} title="Tandatangani" help="Nama ini dicantumkan di berkas tanda tangan." status={s3}>
			<div class="grid gap-3 sm:grid-cols-2">
				<input class="input" bind:value={signerName} oninput={invalidateSignature} placeholder="Nama penanda tangan" aria-label="Nama penanda tangan" minlength="2" maxlength="80" />
				<input class="input" type="email" bind:value={signerEmail} oninput={invalidateSignature} placeholder="Email (opsional)" aria-label="Email penanda tangan" />
			</div>
			<button class="btn btn-primary mt-4 px-5 py-3" onclick={sign} disabled={!ready || busy}>
				{busy ? 'Menandatangani…' : result ? 'Tandatangani ulang' : 'Tandatangani dokumen'}
			</button>
			{#if signError}<p class="mt-2 text-sm text-invalid" role="alert">{signError}</p>{/if}
		</Step>

		<Step n={4} title="Kirim ke penerima" status={s4} last>
			{#if result}
				<div class="rounded-xl border border-valid/40 bg-valid-soft p-5">
					<div class="flex items-start gap-3">
						<Seal hex={result.signer.fingerprint} size={52} />
						<div class="min-w-0">
							<p class="font-semibold text-valid">Dokumen sudah bersegel</p>
							<p class="mt-0.5 text-sm text-ink-soft">
								{result.document.name} ({formatBytes(result.document.size)}), oleh {result.signer.name}, {formatDate(result.timestamp)}
							</p>
						</div>
					</div>
					<div class="mt-4 flex flex-wrap gap-2">
						<button class="btn btn-primary" onclick={downloadSignature}>Unduh {sigName}</button>
						<button class="btn btn-stamp" onclick={verifyNow}>Verifikasi sekarang sebagai Bob</button>
					</div>
					{#if downloaded}<p class="mt-2 text-sm text-valid">Tersimpan di folder Downloads.</p>{/if}
					<details class="mt-4">
						<summary class="cursor-pointer text-sm font-medium">Lihat isi berkas tanda tangan</summary>
						<pre class="hex mt-2 max-h-72 overflow-auto whitespace-pre rounded-md border border-rule bg-white p-3">{JSON.stringify(result, null, 2)}</pre>
					</details>
				</div>
			{/if}
		</Step>
	</div>

	<aside class="card grid gap-5 p-6 lg:sticky lg:top-20" aria-labelledby="inspeksi">
		<div>
			<h2 id="inspeksi" class="text-lg font-semibold">Panel inspeksi</h2>
			<p class="mt-1 text-sm text-ink-soft">Nilai yang diproses, mengikuti urutan diagram signing.</p>
		</div>
		{#if digestHex}
			<Value label="e = SHA-256(dokumen), 256 bit" hex={digestHex} note="Message digest dihitung di browser dengan crypto.subtle.digest." />
		{:else}
			<p class="rounded-xl border border-dashed border-rule p-5 text-sm text-ink-soft">Pilih dokumen untuk melihat message digest SHA-256.</p>
		{/if}
		{#if Q}
			<Value label="Qx: kunci publik penanda tangan" hex={Q.x} />
			<Value label="Qy" hex={Q.y} />
		{/if}
		{#if result}
			<Value label="r = x₁ mod n, dengan (x₁, y₁) = k·G" hex={result.signature.r} />
			<Value label="s = k⁻¹(e + r·d) mod n" hex={result.signature.s} />
			<p class="rounded-xl bg-stamp-soft px-4 py-3 text-sm leading-relaxed">
				Nonce <span class="font-mono">k</span> dibangkitkan acak oleh Web Crypto setiap kali menandatangani dan tidak pernah
				terlihat oleh kode aplikasi. Coba "Tandatangani ulang": nilai r dan s akan berubah, tetapi keduanya tetap sah.
			</p>
		{/if}
	</aside>
</div>
