// Penyimpanan direktori kunci publik.
// - Produksi (Vercel): tabel `public_keys` di Supabase lewat REST API.
// - Pengembangan lokal tanpa Supabase: berkas .data/keys.json.
// Server hanya pernah menyimpan KUNCI PUBLIK. Kunci privat tidak pernah dikirim ke sini.
import { SUPABASE_URL, SUPABASE_SECRET_KEY } from '$app/env/private';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export class KeyStoreError extends Error {
	/** @param {string} message @param {number} status */
	constructor(message, status) {
		super(message);
		this.status = status;
	}
}

/**
 * @typedef {{ id: string, name: string, email: string | null, fingerprint: string,
 *   publicKeyJwk: { kty: 'EC', crv: 'P-256', x: string, y: string }, createdAt: string }} KeyEntry
 */

export const usingSupabase = Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY);

// ---------------------------------------------------------------------------
// Supabase (PostgREST)
// ---------------------------------------------------------------------------

function supabaseHeaders() {
	const key = /** @type {string} */ (SUPABASE_SECRET_KEY);
	/** @type {Record<string, string>} */
	const headers = { apikey: key, 'Content-Type': 'application/json' };
	// Kunci lama (service_role JWT) juga dikirim sebagai Bearer; kunci baru (sb_secret_…) cukup lewat apikey.
	if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`;
	return headers;
}

/** @param {any} row @returns {KeyEntry} */
function fromRow(row) {
	return {
		id: row.id,
		name: row.name,
		email: row.email ?? null,
		fingerprint: row.fingerprint,
		publicKeyJwk: row.public_key_jwk,
		createdAt: row.created_at
	};
}

/** fetch ke Supabase dengan pesan error yang jelas bila server tidak terjangkau. */
async function sbFetch(url, init) {
	try {
		return await fetch(url, init);
	} catch {
		throw new KeyStoreError('Tidak dapat terhubung ke Supabase. Periksa SUPABASE_URL.', 502);
	}
}

async function supabaseList() {
	const res = await sbFetch(
		`${SUPABASE_URL}/rest/v1/public_keys?select=*&order=created_at.desc`,
		{ headers: supabaseHeaders() }
	);
	if (!res.ok) throw new KeyStoreError(`Gagal membaca direktori dari Supabase (${res.status}). Pastikan supabase.sql sudah dijalankan dan secret key benar.`, 502);
	return (await res.json()).map(fromRow);
}

/** @param {Omit<KeyEntry, 'id' | 'createdAt'>} entry */
async function supabaseInsert(entry) {
	const res = await sbFetch(`${SUPABASE_URL}/rest/v1/public_keys`, {
		method: 'POST',
		headers: { ...supabaseHeaders(), Prefer: 'return=representation' },
		body: JSON.stringify({
			name: entry.name,
			email: entry.email,
			fingerprint: entry.fingerprint,
			public_key_jwk: entry.publicKeyJwk
		})
	});
	if (res.status === 409) throw new KeyStoreError('Kunci publik ini sudah ada di direktori.', 409);
	if (!res.ok) throw new KeyStoreError(`Gagal menyimpan ke Supabase (${res.status}).`, 502);
	const [row] = await res.json();
	return fromRow(row);
}

// ---------------------------------------------------------------------------
// Berkas lokal (khusus pengembangan)
// ---------------------------------------------------------------------------

const LOCAL_FILE = path.resolve('.data/keys.json');

/** @returns {Promise<KeyEntry[]>} */
async function localList() {
	try {
		return JSON.parse(await readFile(LOCAL_FILE, 'utf8'));
	} catch {
		return [];
	}
}

/** @param {Omit<KeyEntry, 'id' | 'createdAt'>} entry */
async function localInsert(entry) {
	const all = await localList();
	if (all.some((k) => k.fingerprint === entry.fingerprint)) {
		throw new KeyStoreError('Kunci publik ini sudah ada di direktori.', 409);
	}
	/** @type {KeyEntry} */
	const saved = { id: crypto.randomUUID(), ...entry, createdAt: new Date().toISOString() };
	all.unshift(saved);
	try {
		await mkdir(path.dirname(LOCAL_FILE), { recursive: true });
		await writeFile(LOCAL_FILE, JSON.stringify(all, null, 2));
	} catch {
		throw new KeyStoreError(
			'Direktori belum terhubung ke database. Isi SUPABASE_URL dan SUPABASE_SECRET_KEY (lihat README).',
			503
		);
	}
	return saved;
}

// ---------------------------------------------------------------------------

export function listKeys() {
	return usingSupabase ? supabaseList() : localList();
}

/** @param {Omit<KeyEntry, 'id' | 'createdAt'>} entry */
export function insertKey(entry) {
	return usingSupabase ? supabaseInsert(entry) : localInsert(entry);
}
