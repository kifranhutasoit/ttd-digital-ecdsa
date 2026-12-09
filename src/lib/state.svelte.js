// Status bersama antarhalaman, dipakai Panel Inspeksi untuk menampilkan nilai dari operasi terakhir.
// Disimpan di sessionStorage tab ini (hilang saat tab ditutup). Isinya hanya nilai PUBLIK:
// hash, r, s, dan kunci publik. Kunci privat TIDAK PERNAH disimpan di sini.

/**
 * @typedef {{ x: string, y: string }} PublicJwkXY
 * @typedef {{
 *   documentName: string, documentSize: number, digestHex: string,
 *   r: string, s: string, signatureB64: string,
 *   publicJwk: PublicJwkXY, fingerprint: string, signerName: string, timestamp: string
 * }} SignRecord
 * @typedef {{
 *   documentName: string, digestNow: string, digestInFile: string | null,
 *   r: string, s: string, publicJwk: PublicJwkXY, fingerprint: string,
 *   valid: boolean, edu: any
 * }} VerifyRecord
 */

const STORAGE_KEY = 'ttd-digital-ecdsa:sesi';

export const session = $state({
	/** @type {{ name: string, publicJwk: PublicJwkXY, fingerprint: string } | null} */
	key: null,
	/** @type {SignRecord | null} */
	signed: null,
	/** @type {VerifyRecord | null} */
	verified: null
});

let started = false;

/** Panggil sekali di browser (onMount layout): pulihkan sesi lalu simpan setiap perubahan. */
export function startSessionPersistence() {
	if (started) return;
	started = true;
	try {
		const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
		if (saved) {
			session.key = saved.key ?? null;
			session.signed = saved.signed ?? null;
			session.verified = saved.verified ?? null;
		}
	} catch {
		/* penyimpanan tidak tersedia */
	}
	$effect.root(() => {
		$effect(() => {
			const snapshot = JSON.stringify(session);
			try {
				sessionStorage.setItem(STORAGE_KEY, snapshot);
			} catch {
				/* penyimpanan tidak tersedia */
			}
		});
	});
}
