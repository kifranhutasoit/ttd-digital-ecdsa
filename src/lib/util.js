/** Unduh teks sebagai berkas lokal (tidak lewat server). */
export function downloadText(filename, text, mime = 'application/octet-stream') {
	const blob = new Blob([text], { type: mime });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ubah nama menjadi bagian nama berkas yang aman. */
export function slug(text) {
	return (
		text
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[^\w\s-]/g, '')
			.trim()
			.replace(/[\s_]+/g, '-')
			.slice(0, 40) || 'pengguna'
	);
}

export function formatBytes(n) {
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
	return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function formatDate(iso) {
	try {
		return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
	} catch {
		return iso;
	}
}

/** Batas ukuran dokumen agar browser tetap responsif. */
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const DOCUMENT_ACCEPT = '.pdf,.docx,.doc,.txt,.png,.jpg,.jpeg,.gif,.webp,application/pdf,text/plain,image/*';
