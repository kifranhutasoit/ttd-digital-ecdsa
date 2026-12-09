// =============================================================================
// Matematika ECDSA P-256 untuk PANEL EDUKASI saja.
// -----------------------------------------------------------------------------
// Keputusan VALID / TIDAK VALID di aplikasi selalu diambil oleh crypto.subtle.verify.
// Modul ini menghitung ulang langkah verifikasi secara terbuka (w, u1, u2, titik X,
// v) memakai BigInt, agar kesamaan koordinat v = r bisa ditampilkan di layar.
// Hanya memakai data publik (e, r, s, Q), jadi tidak menyentuh kunci privat.
// Kode ini TIDAK constant-time dan tidak boleh dipakai untuk menandatangani.
// =============================================================================

/** Parameter domain kurva NIST P-256 (FIPS 186-4 / SEC 2: secp256r1). */
export const P256 = {
	p: 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn,
	a: 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn, // a = -3 mod p
	b: 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn,
	n: 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n,
	G: {
		x: 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
		y: 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n
	}
};

const { p, a, b, n, G } = P256;

/** @param {bigint} x @param {bigint} m */
const mod = (x, m) => ((x % m) + m) % m;

/** Invers modular dengan algoritma Euclid diperluas. */
export function modInverse(x, m) {
	let [r0, r1] = [mod(x, m), m];
	let [s0, s1] = [1n, 0n];
	while (r1 !== 0n) {
		const q = r0 / r1;
		[r0, r1] = [r1, r0 - q * r1];
		[s0, s1] = [s1, s0 - q * s1];
	}
	if (r0 !== 1n) throw new Error('Nilai tidak memiliki invers modular');
	return mod(s0, m);
}

/** @typedef {{x: bigint, y: bigint} | null} Point  (null = titik di tak hingga O) */

/** @param {Point} P */
export function isOnCurve(P) {
	if (!P) return true;
	return mod(P.y * P.y - (P.x * P.x * P.x + a * P.x + b), p) === 0n;
}

/** @param {Point} P @returns {Point} */
function double(P) {
	if (!P || P.y === 0n) return null;
	const l = mod((3n * P.x * P.x + a) * modInverse(2n * P.y, p), p);
	const x = mod(l * l - 2n * P.x, p);
	return { x, y: mod(l * (P.x - x) - P.y, p) };
}

/** @param {Point} P @param {Point} Q @returns {Point} */
function add(P, Q) {
	if (!P) return Q;
	if (!Q) return P;
	if (P.x === Q.x) return mod(P.y + Q.y, p) === 0n ? null : double(P);
	const l = mod((Q.y - P.y) * modInverse(Q.x - P.x, p), p);
	const x = mod(l * l - P.x - Q.x, p);
	return { x, y: mod(l * (P.x - x) - P.y, p) };
}

/** Hitung u1·G + u2·Q sekaligus (trik Shamir). */
function shamir(u1, P, u2, Q) {
	const PQ = add(P, Q);
	let R = null;
	const bits = Math.max(u1.toString(2).length, u2.toString(2).length);
	for (let i = bits - 1; i >= 0; i--) {
		R = double(R);
		const b1 = (u1 >> BigInt(i)) & 1n;
		const b2 = (u2 >> BigInt(i)) & 1n;
		if (b1 && b2) R = add(R, PQ);
		else if (b1) R = add(R, P);
		else if (b2) R = add(R, Q);
	}
	return R;
}

/** @param {bigint} x */
export const hex64 = (x) => x.toString(16).padStart(64, '0');

/**
 * Langkah verifikasi ECDSA (FIPS 186-4 §6.4.2) dengan nilai antara.
 * @param {{ eHex: string, rHex: string, sHex: string, qxHex: string, qyHex: string }} input
 */
export function explainVerification({ eHex, rHex, sHex, qxHex, qyHex }) {
	const e = BigInt('0x' + eHex);
	const r = BigInt('0x' + rHex);
	const s = BigInt('0x' + sHex);
	const Q = { x: BigInt('0x' + qxHex), y: BigInt('0x' + qyHex) };

	const rangeOk = r >= 1n && r < n && s >= 1n && s < n;
	const qOnCurve = isOnCurve(Q);
	if (!rangeOk || !qOnCurve) {
		return { ok: false, rangeOk, qOnCurve, valid: false };
	}
	const w = modInverse(s, n); // w = s⁻¹ mod n
	const u1 = mod(e * w, n); // u1 = e'·w mod n
	const u2 = mod(r * w, n); // u2 = r·w mod n
	const X = shamir(u1, G, u2, Q); // X = u1·G + u2·Q
	if (!X) return { ok: false, rangeOk, qOnCurve, valid: false };
	const v = mod(X.x, n); // v = x₁ mod n
	return {
		ok: true,
		rangeOk,
		qOnCurve,
		e: hex64(e),
		w: hex64(w),
		u1: hex64(u1),
		u2: hex64(u2),
		x1: hex64(X.x),
		y1: hex64(X.y),
		v: hex64(v),
		r: hex64(r),
		valid: v === r
	};
}
