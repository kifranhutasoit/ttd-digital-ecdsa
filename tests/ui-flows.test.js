// Regresi alur halaman: jalankan handler dari script komponen yang sebenarnya.
// Rune state diganti penyimpanan biasa dan derived menjadi getter; ini menguji
// alur JavaScript dengan Web Crypto asli, bukan rendering DOM/reaktivitas Svelte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import * as crypto from '../src/lib/crypto.js';
import * as util from '../src/lib/util.js';
import { explainVerification } from '../src/lib/ecmath.js';

const state = (value) => value;
state.raw = state;

// Gunakan fungsi simulasi produksi tanpa memuat rune Svelte di Node.
const handoffContext = createContext({ $state: state, File, Uint8Array });
runInContext(
	readFileSync(new URL('../src/lib/handoff.svelte.js', import.meta.url), 'utf8')
		.replace(/^export /gm, ''),
	handoffContext
);
const tamperOneCharacter = runInContext('tamperOneCharacter', handoffContext);

function loadPage(route, overrides = {}) {
	const text = readFileSync(new URL(`../src/routes/${route}/+page.svelte`, import.meta.url), 'utf8');
	const script = text.match(/<script>([\s\S]*?)<\/script>/)?.[1];
	assert.ok(script, 'Komponen harus memiliki script halaman.');
	const downloads = [];
	const navigation = [];
	const destroyCallbacks = [];
	const session = { signed: null, verified: null };
	const context = createContext({
		...crypto,
		...util,
		explainVerification,
		tamperOneCharacter,
		File,
		Uint8Array,
		TextEncoder,
		Error,
		$state: state,
		onMount: () => {},
		onDestroy: (callback) => destroyCallbacks.push(callback),
		tick: async () => {},
		fetchDirectory: async () => [],
		session,
		handoff: { key: null, verify: null },
		downloadText: (...args) => downloads.push(args),
		goto: (path) => navigation.push(path),
		...overrides
	});
	const executable = script
		.replace(/^[ \t]*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?/gm, '')
		.replace(/\bconst\s+(\w+)\s*=\s*\$derived\(([\s\S]*?)\);/g,
			(_, name, expression) =>
				`Object.defineProperty(globalThis, '${name}', { get: () => (${expression}) });`);
	runInContext(executable, context, { filename: `${route}/+page.svelte` });
	return {
		get: (name) => runInContext(name, context),
		set(values) {
			for (const [name, value] of Object.entries(values)) {
				context.__testValue = value;
				runInContext(`${name} = __testValue`, context);
			}
			delete context.__testValue;
		},
		call: (name, ...args) => runInContext(name, context)(...args),
		destroy: () => destroyCallbacks.forEach((callback) => callback()),
		session,
		downloads,
		navigation,
		handoff: context.handoff
	};
}

async function fixture() {
	const [alice, mallory] = await Promise.all([crypto.generateKeyPair(), crypto.generateKeyPair()]);
	const doc = new File(['Dokumen asli untuk pengujian alur halaman.'], 'surat.txt', { type: 'text/plain' });
	const bytes = new Uint8Array(await doc.arrayBuffer());
	const signed = await crypto.signDocument(alice.privateKey, bytes);
	const signature = crypto.buildSignatureFile({
		document: { name: doc.name, size: doc.size, type: doc.type },
		digestHex: crypto.toHex(await crypto.sha256(bytes)),
		...signed,
		signer: { name: 'Alice' },
		publicJwk: alice.publicJwk,
		fingerprint: alice.fingerprint
	});
	return {
		alice,
		mallory,
		doc,
		sigFile: new File([JSON.stringify(signature)], 'surat.txt.sig.json'),
		keyFile: new File([alice.publicPem], 'alice.pem'),
		directory: [
			{ id: 'alice', name: 'Alice', fingerprint: alice.fingerprint.hex, publicKeyJwk: alice.publicJwk },
			{ id: 'mallory', name: 'Mallory', fingerprint: mallory.fingerprint.hex, publicKeyJwk: mallory.publicJwk }
		]
	};
}

function verificationPage(data, values = {}, overrides = {}) {
	const page = loadPage('verifikasi', overrides);
	page.set({ docFile: data.doc, sigFile: data.sigFile, keyFile: data.keyFile, ...values });
	return page;
}

async function signingPage(data, overrides = {}) {
	const page = loadPage('tanda-tangan', {
		handoff: { key: { ...data.alice, name: 'Alice' }, verify: null },
		...overrides
	});
	page.set({ docFile: data.doc });
	await page.call('onDocument', data.doc);
	return page;
}

function deferred() {
	let resolve;
	const promise = new Promise((done) => { resolve = done; });
	return { promise, resolve };
}

test('Simulasi dengan kunci berkas dan direktori kosong: VALID → TIDAK VALID → VALID', async () => {
	const data = await fixture();
	const page = verificationPage(data, { keySource: 'file', directory: [] });
	await page.call('verify');
	assert.equal(page.get('outcome').valid, true);

	await page.call('simulateTamper');
	assert.equal(page.get('error'), '');
	assert.equal(page.get('keySource'), 'file');
	assert.equal(page.get('keyFile'), data.keyFile);
	assert.equal(page.get('outcome').valid, false);
	assert.ok(page.get('outcome').hashCompare.diffBits > 0);

	// Menekan ulang tombol tetap mensimulasikan satu perubahan dari dokumen asli.
	await page.call('simulateTamper');
	assert.equal(await page.get('docFile').text(), `${await data.doc.text()} `);
	await page.call('restore');
	assert.equal(page.get('error'), '');
	assert.equal(page.get('outcome').valid, true);
	assert.equal(page.get('docFile'), data.doc);
	assert.equal(page.get('keySource'), 'file');
	assert.equal(page.get('keyFile'), data.keyFile);
});

test('Simulasi berantai memulihkan pilihan kunci direktori yang asli', async () => {
	const data = await fixture();
	const page = verificationPage(data, {
		keySource: 'directory', directory: data.directory, selectedId: 'alice'
	});
	await page.call('verify');
	assert.equal(page.get('outcome').valid, true);
	await page.call('simulateWrongKey');
	assert.equal(page.get('selectedId'), 'mallory');
	assert.equal(page.get('outcome').valid, false);
	await page.call('simulateTamper');
	assert.equal(page.get('selectedId'), 'alice');
	assert.equal(page.get('outcome').valid, false);
	await page.call('restore');
	assert.equal(page.get('selectedId'), 'alice');
	assert.equal(page.get('keySource'), 'directory');
	assert.equal(page.get('outcome').valid, true);
});

test('Kunci publik yang sama dari berkas tidak dianggap kunci orang lain', async () => {
	const data = await fixture();
	const page = verificationPage(data, { keySource: 'file', directory: [data.directory[0]] });
	await page.call('verify');
	assert.equal(page.get('others').length, 0);

	page.set({ directory: data.directory });
	assert.deepEqual(Array.from(page.get('others'), (key) => key.id), ['mallory']);
	await page.call('simulateWrongKey');
	assert.equal(page.get('selectedId'), 'mallory');
	assert.equal(page.get('outcome').valid, false);
	await page.call('simulateWrongKey');
	assert.equal(page.get('outcome').valid, false);
	await page.call('restore');
	assert.equal(page.get('keySource'), 'file');
	assert.equal(page.get('keyFile'), data.keyFile);
	assert.equal(page.get('outcome').valid, true);
});

test('Verifikasi lama tidak menerbitkan hasil atau menghentikan verifikasi input baru', async () => {
	const data = await fixture();
	const operations = [
		{ started: deferred(), pending: deferred() },
		{ started: deferred(), pending: deferred() }
	];
	let count = 0;
	const page = verificationPage(data, { keySource: 'file' }, {
		verifyDocument: async (...args) => {
			const operation = operations[count++];
			operation.started.resolve();
			await operation.pending.promise;
			return crypto.verifyDocument(...args);
		}
	});
	const first = page.call('verify');
	await operations[0].started.promise;
	const changed = new File(['Dokumen berubah saat verifikasi berjalan.'], 'baru.txt', { type: 'text/plain' });
	page.set({ docFile: changed });
	page.call('reset');
	const second = page.call('verify');
	await operations[1].started.promise;
	assert.equal(page.get('busy'), true);

	operations[0].pending.resolve();
	await first;
	assert.equal(page.get('outcome'), null);
	assert.equal(page.session.verified, null);
	assert.equal(page.get('busy'), true, 'Verifikasi lama tidak boleh menghentikan operasi baru.');

	operations[1].pending.resolve();
	await second;
	assert.equal(page.get('outcome').valid, false);
	assert.equal(page.session.verified.documentName, changed.name);
	assert.equal(page.get('busy'), false);
});

test('Simulasi manipulasi yang terlambat tidak menimpa dokumen dan sumber kunci baru', async () => {
	const data = await fixture();
	const started = deferred();
	const pending = deferred();
	const page = verificationPage(data, { keySource: 'file', directory: data.directory }, {
		tamperOneCharacter: async (file) => {
			started.resolve();
			await pending.promise;
			return tamperOneCharacter(file);
		}
	});
	await page.call('verify');
	assert.equal(page.get('outcome').valid, true);
	const simulation = page.call('simulateTamper');
	await started.promise;
	const changed = new File(['Dokumen pilihan baru.'], 'baru.txt', { type: 'text/plain' });
	page.set({ docFile: changed, keySource: 'directory', selectedId: 'mallory' });
	page.call('reset');

	pending.resolve();
	await simulation;
	assert.equal(page.get('docFile'), changed);
	assert.equal(page.get('keySource'), 'directory');
	assert.equal(page.get('selectedId'), 'mallory');
	assert.equal(page.get('original'), null);
	assert.equal(page.get('outcome'), null);
	assert.equal(page.get('simulation'), '');
	assert.equal(page.get('busy'), false);
});

test('Mengganti sumber kunci privat menghapus hasil dan status unduhan di kedua arah', async () => {
	const data = await fixture();
	const page = await signingPage(data);
	await page.call('sign');
	assert.equal(page.get('result').signer.fingerprint, data.alice.fingerprint.hex);
	page.call('downloadSignature');
	assert.equal(page.get('downloaded'), true);
	page.set({ signError: 'Kesalahan lama' });
	page.call('changeKeySource', 'file');
	assert.equal(page.get('result'), null);
	assert.equal(page.get('downloaded'), false);
	assert.equal(page.get('signError'), '');

	const keyFile = new File([data.mallory.privatePem], 'mallory.pem');
	page.set({ keyFile });
	await page.call('onKey', keyFile);
	page.set({ signerName: 'Mallory' });
	await page.call('sign');
	assert.equal(page.get('result').signer.fingerprint, data.mallory.fingerprint.hex);
	page.call('downloadSignature');
	page.call('changeKeySource', 'session');
	assert.equal(page.get('result'), null);
	assert.equal(page.get('downloaded'), false);
	assert.equal(page.get('loadedKey').fingerprint.hex, data.alice.fingerprint.hex);
});

test('Hasil signing yang selesai setelah sumber kunci berubah dibuang', async () => {
	const data = await fixture();
	const pending = deferred();
	const page = await signingPage(data, {
		signDocument: async (...args) => {
			await pending.promise;
			return crypto.signDocument(...args);
		}
	});
	const signing = page.call('sign');
	page.call('changeKeySource', 'file');
	pending.resolve();
	await signing;
	assert.equal(page.get('result'), null);
	assert.equal(page.get('downloaded'), false);
	assert.equal(page.get('busy'), false);
	assert.equal(page.session.signed, null);
});

test('Hasil signing yang selesai setelah identitas berubah atau halaman ditutup dibuang', async () => {
	for (const change of ['identity', 'destroy']) {
		const data = await fixture();
		const pending = deferred();
		const page = await signingPage(data, {
			signDocument: async (...args) => {
				await pending.promise;
				return crypto.signDocument(...args);
			}
		});
		const signing = page.call('sign');
		if (change === 'identity') {
			page.set({ signerName: 'Identitas baru' });
			page.call('invalidateSignature');
		} else page.destroy();
		pending.resolve();
		await signing;
		assert.equal(page.get('result'), null, change);
		assert.equal(page.session.signed, null, change);
	}
});

test('Verifikasi lanjutan memakai dokumen dan fingerprint hasil tanda tangan', async () => {
	const data = await fixture();
	const page = await signingPage(data);
	await page.call('sign');
	// Serah-terima harus terikat hasil sukses, walau referensi input sesudahnya berubah.
	page.handoff.key = { ...data.mallory, name: 'Mallory' };
	page.set({ docFile: new File(['Dokumen lain'], 'lain.txt') });
	page.call('verifyNow');
	assert.equal(page.handoff.verify.fingerprint, data.alice.fingerprint.hex);
	assert.equal(page.handoff.verify.doc, data.doc);
	assert.equal(JSON.parse(await page.handoff.verify.sig.text()).signer.fingerprint, data.alice.fingerprint.hex);
	assert.deepEqual(page.navigation, ['/verifikasi']);
});
