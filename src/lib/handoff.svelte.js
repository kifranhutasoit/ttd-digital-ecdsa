// Serah-terima antarmodul, HANYA di memori tab (hilang saat halaman dimuat ulang).
// - Kunci yang baru dibuat di Modul 1 bisa langsung dipakai di Modul 2 tanpa diunggah ulang.
//   Kunci privat disimpan sebagai CryptoKey non-extractable: kode halaman tidak bisa membaca isinya.
// - Dokumen + berkas tanda tangan dari Modul 2 bisa langsung diverifikasi di Modul 3.
// Tidak ada yang dikirim ke server atau ditulis ke penyimpanan browser.

/**
 * @typedef {{ privateKey: CryptoKey, publicJwk: {x: string, y: string}, fingerprint: {hex: string, base64url: string}, name: string }} HandoffKey
 * @typedef {{ doc: File, sig: File, fingerprint: string }} HandoffVerify
 */

export const handoff = $state({
	/** @type {HandoffKey | null} */
	key: null,
	/** @type {HandoffVerify | null} */
	verify: null
});

/** Dokumen contoh untuk mencoba alur tanpa menyiapkan berkas sendiri. */
export async function loadSampleDocument() {
	const res = await fetch('/contoh/surat-keputusan.txt');
	const blob = await res.blob();
	return new File([blob], 'surat-keputusan.txt', { type: 'text/plain' });
}

/**
 * Simulasi skenario 2: ubah dokumen sekecil mungkin.
 * Teks → tambah 1 spasi di akhir. Berkas biner → ubah 1 bit pada byte terakhir.
 * @param {File} file
 */
export async function tamperOneCharacter(file) {
	const bytes = new Uint8Array(await file.arrayBuffer());
	const isText = file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name);
	let out, change;
	if (isText) {
		out = new Uint8Array(bytes.length + 1);
		out.set(bytes);
		out[bytes.length] = 0x20;
		change = 'Ditambahkan 1 spasi di akhir dokumen.';
	} else {
		out = bytes.slice();
		if (out.length) out[out.length - 1] ^= 0x01;
		change = 'Diubah 1 bit pada byte terakhir dokumen.';
	}
	return { file: new File([out], file.name, { type: file.type }), change };
}
