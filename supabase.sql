-- Jalankan sekali di Supabase: Dashboard → SQL Editor → New query → tempel → Run.
-- Tabel direktori kunci publik. Kunci privat TIDAK PERNAH disimpan di sini.

create table if not exists public.public_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  email text check (email is null or char_length(email) <= 120),
  fingerprint text not null unique,          -- SHA-256 JWK thumbprint (RFC 7638), hex
  public_key_jwk jsonb not null,             -- { kty: "EC", crv: "P-256", x, y }
  created_at timestamptz not null default now()
);

-- Row Level Security aktif tanpa policy: tabel tidak bisa diakses langsung dengan
-- kunci publik (anon) Supabase. Hanya server aplikasi (memakai secret key) yang bisa
-- membaca dan menulis, sehingga semua validasi di /api/keys tidak bisa dilewati.
alter table public.public_keys enable row level security;
