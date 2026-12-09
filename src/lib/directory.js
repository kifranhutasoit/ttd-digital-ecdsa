// Klien untuk API direktori kunci publik (/api/keys).

/** @returns {Promise<Array<{id: string, name: string, email: string | null, fingerprint: string, publicKeyJwk: any, createdAt: string}>>} */
export async function fetchDirectory() {
	const res = await fetch('/api/keys');
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new Error(data?.error ?? `Direktori tidak dapat dimuat (${res.status}).`);
	return data;
}

/** Kirim HANYA kunci publik (kty, crv, x, y) ke server. */
export async function publishKey({ name, email, publicJwk }) {
	const res = await fetch('/api/keys', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			name,
			email: email || undefined,
			publicKeyJwk: { kty: 'EC', crv: 'P-256', x: publicJwk.x, y: publicJwk.y }
		})
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new Error(data?.error ?? `Gagal menerbitkan kunci (${res.status}).`);
	return data;
}
