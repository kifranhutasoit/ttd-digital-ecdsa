import { defineEnvVars } from '@sveltejs/kit/env';

// Variabel lingkungan untuk direktori kunci publik (Supabase).
// Keduanya opsional: kalau kosong, aplikasi memakai file lokal .data/keys.json (khusus pengembangan).
const optional = (value) => (value ? value : undefined);

export const variables = defineEnvVars({
	SUPABASE_URL: {
		schema: optional,
		description: 'URL proyek Supabase, mis. https://abcd.supabase.co'
	},
	SUPABASE_SECRET_KEY: {
		schema: optional,
		description: 'Secret key / service_role key Supabase. Hanya dipakai di server, jangan dibagikan.'
	}
});
