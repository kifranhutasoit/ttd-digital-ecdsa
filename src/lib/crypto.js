// =============================================================================
// Pustaka kriptografi aplikasi: SHA-256 + ECDSA P-256 (secp256r1)
// -----------------------------------------------------------------------------
// Semua operasi memakai Web Crypto API (crypto.subtle), pustaka kriptografi
// standar bawaan browser (dan Node.js >= 20). Tidak ada algoritma kriptografi
// yang ditulis ulang secara manual untuk keperluan keamanan:
//   - pembangkitan kunci, nonce k, signing, dan verifikasi dikerjakan crypto.subtle
//   - nonce k dibangkitkan di dalam crypto.subtle dengan CSPRNG dan tidak pernah
//     keluar dari pustaka, sehingga tidak bisa bocor lewat kode aplikasi.
// File ini berjalan di browser; kunci privat tidak pernah dikirim ke server.
// =============================================================================

const subtle = globalThis.crypto.subtle;

/** Parameter kunci ECDSA: kurva NIST P-256 (= secp256r1 = prime256v1). */
export const KEY_ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' };
/** Parameter tanda tangan: ECDSA dengan fungsi hash SHA-256. */
export const SIGN_ALGORITHM = { name: 'ECDSA', hash: { name: 'SHA-256' } };

export const SIGNATURE_FORMAT = 'ttd-digital-ecdsa/v1';

// ---------------------------------------------------------------------------
// Konversi encoding
// ---------------------------------------------------------------------------

/** @param {ArrayBuffer | Uint8Array} buf */
export function toHex(buf) {
	const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
	let out = '';
	for (const b of bytes) out += b.toString(16).padStart(2, '0');
	return out;
}

/** @param {string} hex */
export function hexToBytes(hex) {
	const clean = hex.trim().toLowerCase();
	if (!/^([0-9a-f]{2})*$/.test(clean)) throw new Error('Nilai hex tidak valid');
	const out = new Uint8Array(clean.length / 2);
	for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
	return out;
}

/** @param {ArrayBuffer | Uint8Array} buf */
export function toBase64(buf) {
	const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(bin);
}

/** @param {string} b64 */
export function base64ToBytes(b64) {
	const bin = atob(b64.replace(/\s+/g, ''));
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

/** @param {ArrayBuffer | Uint8Array} buf */
export function toBase64Url(buf) {
	return toBase64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** @param {string} b64url */
export function base64UrlToBytes(b64url) {
	const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
	return base64ToBytes(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
}

/**
 * Bungkus DER (base64) menjadi teks PEM 64 karakter per baris.
 * @param {ArrayBuffer} der @param {string} label
 */
export function toPem(der, label) {
	const lines = toBase64(der).match(/.{1,64}/g) ?? [];
	return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

/** @param {string} text */
export function parsePem(text) {
	const m = text.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
	if (!m) return null;
	return { label: m[1], der: base64ToBytes(m[2]) };
}

// ---------------------------------------------------------------------------
// Hash
// ---------------------------------------------------------------------------

/**
 * SHA-256 dari isi berkas. Menghasilkan message digest 256-bit (32 byte).
 * @param {ArrayBuffer | Uint8Array} data
 */
export async function sha256(data) {
	return new Uint8Array(await subtle.digest('SHA-256', data));
}

/**
 * Sidik jari kunci publik menurut RFC 7638 (JWK Thumbprint, SHA-256).
 * Dipakai sebagai identitas kunci yang ringkas dan unik.
 * @param {{x: string, y: string}} publicJwk
 */
export async function jwkThumbprint(publicJwk) {
	const canonical = `{"crv":"P-256","kty":"EC","x":"${publicJwk.x}","y":"${publicJwk.y}"}`;
	const digest = await sha256(new TextEncoder().encode(canonical));
	return { base64url: toBase64Url(digest), hex: toHex(digest) };
}

/** Bentuk ringkas sidik jari agar mudah dibaca: 8 kelompok 4 karakter hex. */
export function shortFingerprint(hex) {
	return hex.slice(0, 32).match(/.{4}/g)?.join(' ') ?? hex;
}

// ---------------------------------------------------------------------------
// Kunci
// ---------------------------------------------------------------------------

/** @param {JsonWebKey} jwk */
function publicPart(jwk) {
	return { kty: 'EC', crv: 'P-256', x: /** @type {string} */ (jwk.x), y: /** @type {string} */ (jwk.y) };
}

/** Koordinat titik kunci publik Q = (Qx, Qy) dalam hex. */
export function publicPointHex(publicJwk) {
	return { x: toHex(base64UrlToBytes(publicJwk.x)), y: toHex(base64UrlToBytes(publicJwk.y)) };
}

/**
 * Bangkitkan pasangan kunci ECDSA P-256 baru beserta semua format ekspornya.
 * Kunci privat d dibangkitkan oleh CSPRNG di dalam crypto.subtle.
 */
export async function generateKeyPair() {
	const pair = await subtle.generateKey(KEY_ALGORITHM, true, ['sign', 'verify']);
	const privateJwk = await subtle.exportKey('jwk', pair.privateKey);
	const publicJwk = publicPart(privateJwk);
	const privatePem = toPem(await subtle.exportKey('pkcs8', pair.privateKey), 'PRIVATE KEY');
	const publicPem = toPem(await subtle.exportKey('spki', pair.publicKey), 'PUBLIC KEY');
	const fingerprint = await jwkThumbprint(publicJwk);
	return {
		privateKey: pair.privateKey,
		publicKey: pair.publicKey,
		privateJwk: { kty: 'EC', crv: 'P-256', x: privateJwk.x, y: privateJwk.y, d: privateJwk.d },
		publicJwk,
		privatePem,
		publicPem,
		fingerprint
	};
}

/**
 * Muat kunci privat dari isi berkas (JWK JSON atau PEM PKCS#8).
 * Kunci publik pasangannya diturunkan dari kunci privat (JWK memuat x, y).
 * @param {string} text
 */
export async function importPrivateKey(text) {
	const trimmed = text.trim();
	/** @type {JsonWebKey} */
	let jwk;
	if (trimmed.startsWith('{')) {
		let parsed;
		try {
			parsed = JSON.parse(trimmed);
		} catch {
			throw new Error('Berkas kunci bukan JSON yang valid.');
		}
		if (parsed.privateKeyJwk) parsed = parsed.privateKeyJwk;
		if (!parsed.d) throw new Error('Berkas ini kunci PUBLIK. Untuk menandatangani, muat berkas kunci PRIVAT Anda.');
		jwk = parsed;
	} else {
		const pem = parsePem(trimmed);
		if (!pem) throw new Error('Format kunci tidak dikenali. Gunakan berkas .jwk.json atau .pem dari aplikasi ini.');
		if (pem.label === 'PUBLIC KEY') throw new Error('Berkas ini kunci PUBLIK. Untuk menandatangani, muat berkas kunci PRIVAT Anda.');
		if (pem.label === 'EC PRIVATE KEY') throw new Error('Format SEC1 ("EC PRIVATE KEY") tidak didukung Web Crypto. Gunakan PKCS#8 ("PRIVATE KEY").');
		if (pem.label !== 'PRIVATE KEY') throw new Error(`Label PEM "${pem.label}" tidak didukung.`);
		let tmp;
		try {
			tmp = await subtle.importKey('pkcs8', pem.der, KEY_ALGORITHM, true, ['sign']);
		} catch {
			throw new Error('Kunci PEM gagal dimuat. Pastikan kunci ECDSA kurva P-256.');
		}
		jwk = await subtle.exportKey('jwk', tmp);
	}
	if (jwk.kty !== 'EC' || jwk.crv !== 'P-256') throw new Error('Kunci harus ECDSA dengan kurva P-256.');

	const clean = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d };
	let privateKey;
	try {
		// extractable = false: setelah dimuat, kunci privat tidak bisa diekspor lagi oleh kode halaman.
		privateKey = await subtle.importKey('jwk', clean, KEY_ALGORITHM, false, ['sign']);
	} catch {
		throw new Error('Kunci privat tidak valid untuk kurva P-256.');
	}
	const publicJwk = publicPart(clean);
	return { privateKey, publicJwk, fingerprint: await jwkThumbprint(publicJwk) };
}

/**
 * Muat kunci publik dari objek JWK atau teks (JWK JSON / PEM SPKI).
 * @param {string | JsonWebKey} input
 */
export async function importPublicKey(input) {
	/** @type {JsonWebKey} */
	let jwk;
	if (typeof input === 'object') {
		jwk = input;
	} else {
		const trimmed = input.trim();
		if (trimmed.startsWith('{')) {
			let parsed;
			try {
				parsed = JSON.parse(trimmed);
			} catch {
				throw new Error('Berkas kunci bukan JSON yang valid.');
			}
			jwk = parsed.publicKeyJwk ?? parsed;
		} else {
			const pem = parsePem(trimmed);
			if (!pem) throw new Error('Format kunci publik tidak dikenali. Gunakan .jwk.json atau .pem.');
			if (pem.label !== 'PUBLIC KEY') throw new Error('Berkas PEM ini bukan kunci publik ("PUBLIC KEY").');
			let tmp;
			try {
				tmp = await subtle.importKey('spki', pem.der, KEY_ALGORITHM, true, ['verify']);
			} catch {
				throw new Error('Kunci publik PEM gagal dimuat. Pastikan kunci ECDSA kurva P-256.');
			}
			jwk = await subtle.exportKey('jwk', tmp);
		}
	}
	if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) {
		throw new Error('Kunci publik harus ECDSA kurva P-256.');
	}
	const publicJwk = publicPart(jwk);
	let publicKey;
	try {
		// importKey juga memeriksa bahwa titik Q benar-benar berada pada kurva P-256.
		publicKey = await subtle.importKey('jwk', publicJwk, KEY_ALGORITHM, true, ['verify']);
	} catch {
		throw new Error('Kunci publik tidak valid: titik Q tidak berada pada kurva P-256.');
	}
	return { publicKey, publicJwk, fingerprint: await jwkThumbprint(publicJwk) };
}

// ---------------------------------------------------------------------------
// Tanda tangan & verifikasi
// ---------------------------------------------------------------------------

/**
 * ECDSA Signing. crypto.subtle.sign menghitung e = SHA-256(dokumen) di dalamnya,
 * membangkitkan nonce k secara acak (CSPRNG), lalu menghasilkan (r, s).
 * Keluaran Web Crypto berformat IEEE P1363: 64 byte = r (32 byte) || s (32 byte).
 * @param {CryptoKey} privateKey @param {ArrayBuffer | Uint8Array} documentBytes
 */
export async function signDocument(privateKey, documentBytes) {
	const sig = new Uint8Array(await subtle.sign(SIGN_ALGORITHM, privateKey, documentBytes));
	return { signature: sig, r: toHex(sig.slice(0, 32)), s: toHex(sig.slice(32, 64)) };
}

/**
 * ECDSA Verification. crypto.subtle.verify menghitung ulang e' = SHA-256(dokumen),
 * lalu memeriksa apakah v (koordinat-x dari u1·G + u2·Q, mod n) sama dengan r.
 * @param {CryptoKey} publicKey @param {ArrayBuffer | Uint8Array} documentBytes @param {Uint8Array} signature
 */
export async function verifyDocument(publicKey, documentBytes, signature) {
	return subtle.verify(SIGN_ALGORITHM, publicKey, signature, documentBytes);
}

/** Gabungkan r dan s (hex) menjadi 64 byte format P1363. */
export function rsToSignature(rHex, sHex) {
	const r = hexToBytes(rHex.padStart(64, '0'));
	const s = hexToBytes(sHex.padStart(64, '0'));
	if (r.length !== 32 || s.length !== 32) throw new Error('Panjang r atau s tidak valid (harus 32 byte).');
	const out = new Uint8Array(64);
	out.set(r, 0);
	out.set(s, 32);
	return out;
}

// ---------------------------------------------------------------------------
// Berkas tanda tangan terpisah (detached signature, .sig.json)
// ---------------------------------------------------------------------------

/**
 * @param {{
 *   document: {name: string, size: number, type: string},
 *   digestHex: string, r: string, s: string, signature: Uint8Array,
 *   signer: {name: string, email?: string}, publicJwk: {x: string, y: string},
 *   fingerprint: {hex: string, base64url: string}, timestamp?: string
 * }} p
 */
export function buildSignatureFile(p) {
	return {
		format: SIGNATURE_FORMAT,
		algorithm: {
			signature: 'ECDSA',
			curve: 'P-256 (secp256r1)',
			hash: 'SHA-256',
			encoding: 'IEEE P1363 (r || s, masing-masing 32 byte)'
		},
		document: {
			name: p.document.name,
			size: p.document.size,
			type: p.document.type || 'application/octet-stream',
			sha256: p.digestHex
		},
		signature: {
			r: p.r,
			s: p.s,
			base64: toBase64(p.signature)
		},
		signer: {
			name: p.signer.name,
			...(p.signer.email ? { email: p.signer.email } : {}),
			fingerprint: p.fingerprint.hex,
			publicKeyJwk: { kty: 'EC', crv: 'P-256', x: p.publicJwk.x, y: p.publicJwk.y }
		},
		timestamp: p.timestamp ?? new Date().toISOString()
	};
}

/**
 * Baca dan periksa struktur berkas tanda tangan.
 * @param {string} text
 */
export function parseSignatureFile(text) {
	let data;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error('Berkas tanda tangan bukan JSON yang valid.');
	}
	const sig = data?.signature;
	if (!sig || typeof sig.r !== 'string' || typeof sig.s !== 'string') {
		throw new Error('Berkas tanda tangan tidak memuat nilai r dan s.');
	}
	if (data.algorithm && (data.algorithm.signature !== 'ECDSA' || data.algorithm.hash !== 'SHA-256')) {
		throw new Error('Algoritma pada berkas tanda tangan bukan ECDSA + SHA-256.');
	}
	const signature = rsToSignature(sig.r, sig.s);
	return {
		raw: data,
		r: sig.r.toLowerCase(),
		s: sig.s.toLowerCase(),
		signature,
		digestHex: typeof data.document?.sha256 === 'string' ? data.document.sha256.toLowerCase() : null,
		documentName: data.document?.name ?? null,
		signer: data.signer ?? null,
		timestamp: data.timestamp ?? null
	};
}

// ---------------------------------------------------------------------------
// Efek avalanche
// ---------------------------------------------------------------------------

/**
 * Bandingkan dua nilai hash hex: jumlah bit dan karakter hex yang berbeda.
 * @param {string} a @param {string} b
 */
export function compareHashes(a, b) {
	const ba = hexToBytes(a);
	const bb = hexToBytes(b);
	let bits = 0;
	for (let i = 0; i < Math.min(ba.length, bb.length); i++) {
		let x = ba[i] ^ bb[i];
		while (x) {
			bits += x & 1;
			x >>= 1;
		}
	}
	const chars = [];
	for (let i = 0; i < a.length; i++) chars.push(a[i] !== b[i]);
	return {
		equal: a === b,
		diffBits: bits,
		totalBits: ba.length * 8,
		diffChars: chars.filter(Boolean).length,
		charMask: chars
	};
}
