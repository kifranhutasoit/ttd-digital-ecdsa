import { listKeys, insertKey, KeyStoreError } from '#lib/server/keystore.js';
import { importPublicKey } from '#lib/crypto.js';

const B64URL_32 = /^[A-Za-z0-9_-]{43}$/; // 32 byte dalam base64url tanpa padding

/** Daftar kunci publik di direktori. */
export async function GET() {
	try {
		return Response.json(await listKeys());
	} catch (err) {
		const status = err instanceof KeyStoreError ? err.status : 500;
		return Response.json({ error: err instanceof Error ? err.message : 'Kesalahan server' }, { status });
	}
}

/** Publikasikan kunci publik ke direktori. */
export async function POST({ request }) {
	let body;
	try {
		body = await request.json();
	} catch {
		return Response.json({ error: 'Body harus JSON.' }, { status: 400 });
	}

	const name = typeof body?.name === 'string' ? body.name.trim() : '';
	const email = typeof body?.email === 'string' ? body.email.trim() : '';
	const jwk = body?.publicKeyJwk;

	if (name.length < 2 || name.length > 80) {
		return Response.json({ error: 'Nama pemilik kunci wajib diisi (2–80 karakter).' }, { status: 400 });
	}
	if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
		return Response.json({ error: 'Format email tidak valid.' }, { status: 400 });
	}
	if (!jwk || typeof jwk !== 'object') {
		return Response.json({ error: 'publicKeyJwk wajib dikirim.' }, { status: 400 });
	}
	// Pertahanan berlapis: tolak bila klien tidak sengaja mengirim kunci privat.
	if ('d' in jwk) {
		return Response.json(
			{ error: 'Ditolak: data berisi kunci PRIVAT (d). Hanya kunci publik yang boleh dikirim ke server.' },
			{ status: 400 }
		);
	}
	if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !B64URL_32.test(jwk.x ?? '') || !B64URL_32.test(jwk.y ?? '')) {
		return Response.json({ error: 'Kunci publik harus JWK ECDSA kurva P-256.' }, { status: 400 });
	}

	let imported;
	try {
		// Server ikut memeriksa bahwa titik Q berada pada kurva, lalu menghitung sidik jarinya sendiri.
		imported = await importPublicKey({ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y });
	} catch (err) {
		return Response.json({ error: err instanceof Error ? err.message : 'Kunci tidak valid.' }, { status: 400 });
	}

	try {
		const saved = await insertKey({
			name,
			email: email || null,
			fingerprint: imported.fingerprint.hex,
			publicKeyJwk: /** @type {any} */ (imported.publicJwk)
		});
		return Response.json(saved, { status: 201 });
	} catch (err) {
		const status = err instanceof KeyStoreError ? err.status : 500;
		return Response.json({ error: err instanceof Error ? err.message : 'Kesalahan server' }, { status });
	}
}
