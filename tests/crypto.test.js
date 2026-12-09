// Uji otomatis pustaka kriptografi untuk 3 skenario wajib.
// Jalankan: npm test   (Node.js >= 20, memakai Web Crypto bawaan Node)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	generateKeyPair,
	importPrivateKey,
	importPublicKey,
	signDocument,
	verifyDocument,
	sha256,
	toHex,
	buildSignatureFile,
	parseSignatureFile,
	compareHashes,
	publicPointHex,
	jwkThumbprint
} from '../src/lib/crypto.js';
import { explainVerification } from '../src/lib/ecmath.js';

const enc = new TextEncoder();
const original = enc.encode('Surat Keputusan No. 12/2026: Rapat kelompok diadakan hari Jumat.');
const tampered = enc.encode('Surat Keputusan No. 12/2026: Rapat kelompok diadakan hari Jumat!');

async function signAsFile(keys, doc, name = 'surat.txt') {
	const digest = toHex(await sha256(doc));
	const { signature, r, s } = await signDocument(keys.privateKey, doc);
	return JSON.stringify(
		buildSignatureFile({
			document: { name, size: doc.length, type: 'text/plain' },
			digestHex: digest,
			r,
			s,
			signature,
			signer: { name: 'Alice' },
			publicJwk: keys.publicJwk,
			fingerprint: keys.fingerprint
		})
	);
}

async function verifyWith(publicJwk, doc, sigText) {
	const { publicKey } = await importPublicKey(publicJwk);
	const sig = parseSignatureFile(sigText);
	return verifyDocument(publicKey, doc, sig.signature);
}

test('SHA-256 menghasilkan digest 256-bit yang benar (vektor uji "abc")', async () => {
	assert.equal(
		toHex(await sha256(enc.encode('abc'))),
		'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
	);
});

test('Skenario 1 - dokumen asli + tanda tangan + kunci publik yang benar → VALID', async () => {
	const alice = await generateKeyPair();
	const sigText = await signAsFile(alice, original);
	assert.equal(await verifyWith(alice.publicJwk, original, sigText), true);
});

test('Skenario 2 - 1 karakter dokumen diubah → hash berubah drastis & TIDAK VALID', async () => {
	const alice = await generateKeyPair();
	const sigText = await signAsFile(alice, original);
	assert.equal(await verifyWith(alice.publicJwk, tampered, sigText), false);

	const diff = compareHashes(toHex(await sha256(original)), toHex(await sha256(tampered)));
	assert.equal(diff.equal, false);
	// Efek avalanche: rata-rata ~128 dari 256 bit berubah.
	assert.ok(diff.diffBits > 80, `hanya ${diff.diffBits} bit berbeda`);
});

test('Skenario 3a - kunci publik milik pengguna lain → TIDAK VALID', async () => {
	const alice = await generateKeyPair();
	const mallory = await generateKeyPair();
	const sigText = await signAsFile(alice, original);
	assert.equal(await verifyWith(mallory.publicJwk, original, sigText), false);
});

test('Skenario 3b - berkas tanda tangan dari dokumen lain → TIDAK VALID', async () => {
	const alice = await generateKeyPair();
	const otherSig = await signAsFile(alice, enc.encode('Dokumen lain sama sekali'));
	assert.equal(await verifyWith(alice.publicJwk, original, otherSig), false);
});

test('Kunci privat bisa dimuat ulang dari PEM dan JWK, lalu tanda tangannya terverifikasi', async () => {
	const alice = await generateKeyPair();
	for (const text of [alice.privatePem, JSON.stringify(alice.privateJwk)]) {
		const loaded = await importPrivateKey(text);
		assert.equal(loaded.fingerprint.hex, alice.fingerprint.hex);
		const { signature } = await signDocument(loaded.privateKey, original);
		const { publicKey } = await importPublicKey(alice.publicPem);
		assert.equal(await verifyDocument(publicKey, original, signature), true);
	}
});

test('Kunci publik ditolak saat dimuat sebagai kunci privat', async () => {
	const alice = await generateKeyPair();
	await assert.rejects(importPrivateKey(alice.publicPem), /PUBLIK/);
	await assert.rejects(importPrivateKey(JSON.stringify(alice.publicJwk)), /PUBLIK/);
});

test('Tanda tangan ECDSA bersifat acak (nonce k baru setiap kali)', async () => {
	const alice = await generateKeyPair();
	const a = await signDocument(alice.privateKey, original);
	const b = await signDocument(alice.privateKey, original);
	assert.notEqual(a.r, b.r);
});

test('Panel edukasi: v = r untuk tanda tangan valid, v ≠ r untuk dokumen dimanipulasi', async () => {
	const alice = await generateKeyPair();
	const { r, s } = await signDocument(alice.privateKey, original);
	const Q = publicPointHex(alice.publicJwk);
	const ok = explainVerification({
		eHex: toHex(await sha256(original)),
		rHex: r,
		sHex: s,
		qxHex: Q.x,
		qyHex: Q.y
	});
	assert.equal(ok.valid, true);
	assert.equal(ok.v, ok.r);

	const bad = explainVerification({
		eHex: toHex(await sha256(tampered)),
		rHex: r,
		sHex: s,
		qxHex: Q.x,
		qyHex: Q.y
	});
	assert.equal(bad.valid, false);
	assert.notEqual(bad.v, bad.r);
});

test('Sidik jari RFC 7638 konsisten dan berukuran 256-bit', async () => {
	const alice = await generateKeyPair();
	const again = await jwkThumbprint({ x: alice.publicJwk.x, y: alice.publicJwk.y });
	assert.equal(again.hex, alice.fingerprint.hex);
	assert.equal(again.hex.length, 64);
});
