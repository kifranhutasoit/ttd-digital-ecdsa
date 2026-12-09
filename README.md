# Aplikasi Web Tanda Tangan Digital Dokumen (SHA-256 + ECDSA)

Aplikasi web untuk menandatangani dan memverifikasi dokumen digital (PDF, DOCX, gambar, TXT) dengan
**SHA-256** dan **ECDSA kurva NIST P-256 (secp256r1)**. Seluruh proses kriptografi berjalan di browser
lewat **Web Crypto API**; server hanya menyimpan direktori **kunci publik**.

- **Aplikasi (deploy):** `https://<isi-link-vercel>.vercel.app`
- **Video demo:** `https://youtu.be/<isi-link-unlisted>`
- **Kelompok:** `<nomor kelompok>`, anggota: `<Nama 1 (NIM)>`, `<Nama 2 (NIM)>`, `<Nama 3 (NIM)>`

---

## Fitur

| Modul | Halaman | Isi |
|---|---|---|
| 1. Manajemen pasangan kunci | `/kunci` | Membangkitkan kunci ECDSA P-256, mengunduh kunci privat (PEM PKCS#8 atau JWK), menerbitkan kunci publik ke direktori, mengunduh kunci publik orang lain |
| 2. Penandatanganan dokumen (Alice) | `/tanda-tangan` | Hash SHA-256 dokumen di browser, tanda tangan ECDSA, menghasilkan berkas tanda tangan terpisah `.sig.json` berisi (r, s), algoritma, stempel waktu, dan identitas + kunci publik penanda tangan |
| 3. Verifikasi dokumen (Bob) | `/verifikasi` | Unggah dokumen, berkas tanda tangan, dan pilih kunci publik dari direktori atau unggah berkas kunci. Status **VALID / TIDAK VALID** beserta alasannya, perbandingan hash SHA-256, dan pemeriksaan **v = r** |
| 4. Panel inspeksi kriptografi | `/inspeksi` (dan panel samping tiap modul) | Nilai hex/Base64 message digest, r, s, Q, seluruh nilai antara verifikasi (w, u₁, u₂, x₁, v), lab efek avalanche, dan parameter kurva P-256 |

Alur antarmodul dibuat bersambung supaya mudah dipakai dan didemokan:

- Kunci yang baru dibuat bisa langsung dipakai menandatangani tanpa diunggah ulang (disimpan di memori tab sebagai `CryptoKey` non-extractable, hilang saat halaman dimuat ulang).
- Setelah menandatangani, tombol **Verifikasi sekarang sebagai Bob** mengisi halaman verifikasi secara otomatis.
- Halaman verifikasi punya **simulasi skenario uji** sekali klik: ubah 1 karakter dokumen (skenario 2) dan pakai kunci orang lain (skenario 3). Berkas asli di komputer tidak diubah.
- Tersedia **dokumen contoh** untuk mencoba alur tanpa menyiapkan berkas.

Setiap kunci publik juga ditampilkan sebagai **segel guilloché** yang diturunkan dari sidik jarinya
(RFC 7638 JWK Thumbprint, SHA-256), sehingga kunci yang berbeda mudah dibedakan secara visual.

## Teknologi

- **SvelteKit 3** (Svelte 5) + **Tailwind CSS 4**, deploy ke **Vercel**
- **Web Crypto API** (`crypto.subtle`) untuk SHA-256, pembangkitan kunci, signing, dan verifikasi
- **Supabase (PostgreSQL)** untuk direktori kunci publik
- Tes otomatis dengan `node:test` (Web Crypto bawaan Node.js)

## Arsitektur

```mermaid
flowchart LR
  subgraph Browser["Browser (klien) — semua kriptografi di sini"]
    K["Modul 1: generateKey<br/>ECDSA P-256"] -->|unduh| PK[("Berkas kunci privat<br/>di perangkat pengguna")]
    D1["Dokumen"] --> H1["SHA-256 → e"]
    PK --> S["ECDSA Sign → (r, s)"]
    H1 --> S
    S --> SIG[("Berkas .sig.json")]
    D2["Dokumen diterima"] --> H2["SHA-256 → e′"]
    SIG --> V["ECDSA Verify<br/>v = r ?"]
    H2 --> V
    Q["Kunci publik Q"] --> V
    V --> R{"VALID / TIDAK VALID"}
  end
  subgraph Server["Server SvelteKit (Vercel)"]
    API["/api/keys<br/>GET, POST"]
  end
  DB[("Supabase<br/>tabel public_keys")]
  K -- "hanya Q = (x, y) + nama" --> API
  API <--> DB
  API -- "daftar kunci publik" --> Q
```

**Alur kriptografi** (bukan analogi enkripsi/dekripsi):

| Signing (Alice) | Verification (Bob) |
|---|---|
| e = SHA-256(m) | e′ = SHA-256(m′) |
| k ← acak (CSPRNG di dalam Web Crypto) | w = s⁻¹ mod n |
| (x₁, y₁) = k·G, r = x₁ mod n | u₁ = e′·w mod n, u₂ = r·w mod n |
| s = k⁻¹(e + r·d) mod n | (x₁, y₁) = u₁·G + u₂·Q |
| keluaran: (r, s) | sah ⇔ v = x₁ mod n = r |

Keputusan VALID/TIDAK VALID selalu diambil oleh `crypto.subtle.verify`. Nilai w, u₁, u₂, v pada panel
inspeksi dihitung ulang secara terbuka dengan BigInt (`src/lib/ecmath.js`) hanya untuk ditampilkan, dan
tes otomatis memastikan keduanya selalu sepakat.

## Struktur folder

```
src/
  lib/
    crypto.js            SHA-256, ECDSA, impor/ekspor kunci (PEM/JWK), format berkas tanda tangan
    ecmath.js            matematika kurva P-256 untuk panel edukasi (v = r)
    seal.js              generator segel guilloché dari sidik jari
    state.svelte.js      nilai operasi terakhir untuk panel inspeksi (tanpa kunci privat)
    handoff.svelte.js    serah-terima kunci/berkas antarmodul di memori tab, simulasi skenario
    directory.js         klien API direktori kunci
    server/keystore.js   penyimpanan direktori (Supabase / berkas lokal)
    components/          PageHero, Step, Stamp, Seal, Value (hex/base64 + salin), FilePick
  routes/
    +page.svelte         beranda
    kunci/               Modul 1
    tanda-tangan/        Modul 2
    verifikasi/          Modul 3
    inspeksi/            Modul 4
    api/keys/+server.js  API direktori kunci publik
tests/crypto.test.js     tes 3 skenario wajib
contoh/                  dokumen contoh untuk demo (salinannya juga di static/contoh/)
supabase.sql             skema tabel direktori
```

## Menjalankan di komputer sendiri

Kebutuhan: **Node.js 22.17 atau lebih baru** (cek dengan `node -v`).

```bash
git clone https://github.com/kifranhutasoit/ttd-digital-ecdsa.git
cd ttd-digital-ecdsa
npm install
npm run dev
```

Buka http://localhost:5173. Tanpa konfigurasi Supabase, direktori kunci disimpan di berkas lokal
`.data/keys.json` (cukup untuk pengembangan).

Perintah lain:

```bash
npm test          # tes otomatis 3 skenario wajib
npm run build     # build produksi
npm run preview   # jalankan hasil build
```

## Menyiapkan database Supabase

1. Buat proyek gratis di https://supabase.com.
2. Buka **SQL Editor → New query**, tempel isi [`supabase.sql`](supabase.sql), lalu **Run**.
3. Buka **Project Settings → API Keys**, salin **Project URL** dan **secret key** (`sb_secret_…`, atau `service_role` pada proyek lama).
4. Untuk lokal: salin `.env.example` menjadi `.env`, lalu isi kedua nilai tersebut.

Secret key hanya dipakai di server (`$app/env/private`) dan tidak pernah dikirim ke browser.
Tabel memakai Row Level Security tanpa policy, jadi hanya server aplikasi yang bisa membaca dan menulis.

## Deploy ke Vercel

1. Masuk ke https://vercel.com dengan akun GitHub, lalu **Add New → Project** dan pilih repositori ini.
2. Framework terdeteksi otomatis sebagai **SvelteKit**.
3. Di **Environment Variables**, isi `SUPABASE_URL` dan `SUPABASE_SECRET_KEY`.
4. Klik **Deploy**. Setiap `git push` ke `main` akan men-deploy ulang otomatis.

## Skenario pengujian

Dokumen contoh ada di `contoh/surat-keputusan.txt`. Buat dua pasangan kunci dulu (misalnya **Alice** dan
**Mallory**) dan terbitkan keduanya ke direktori.

| No | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| 1 | Normal (valid signature) | Alice menandatangani `surat-keputusan.txt`; verifikasi dokumen yang sama dengan `surat-keputusan.txt.sig.json` dan kunci Alice | **VALID**: Dokumen asli & utuh, v = r |
| 2 | Manipulasi dokumen | Ubah 1 karakter atau tambah 1 spasi di dokumen setelah ditandatangani, simpan, lalu verifikasi ulang | **TIDAK VALID**: Dokumen telah dimodifikasi; sekitar 128 dari 256 bit hash berubah (efek avalanche), v ≠ r |
| 3a | Kunci publik salah | Verifikasi dokumen asli + tanda tangan Alice, tetapi pilih kunci **Mallory** | **TIDAK VALID**: Tanda tangan palsu atau kunci tidak cocok |
| 3b | Tanda tangan dari dokumen lain | Verifikasi `surat-keputusan.txt` dengan berkas `.sig.json` milik dokumen lain | **TIDAK VALID**, disertai keterangan bahwa berkas tanda tangan dibuat untuk dokumen lain |

Tes otomatis untuk skenario yang sama: `npm test`.

## Format berkas tanda tangan (`.sig.json`)

```json
{
  "format": "ttd-digital-ecdsa/v1",
  "algorithm": {
    "signature": "ECDSA",
    "curve": "P-256 (secp256r1)",
    "hash": "SHA-256",
    "encoding": "IEEE P1363 (r || s, masing-masing 32 byte)"
  },
  "document": { "name": "surat-keputusan.txt", "size": 224, "type": "text/plain", "sha256": "<64 hex>" },
  "signature": { "r": "<64 hex>", "s": "<64 hex>", "base64": "<r||s dalam Base64>" },
  "signer": {
    "name": "Alice",
    "email": "alice@contoh.id",
    "fingerprint": "<SHA-256 JWK thumbprint, hex>",
    "publicKeyJwk": { "kty": "EC", "crv": "P-256", "x": "…", "y": "…" }
  },
  "timestamp": "2026-12-18T03:00:00.000Z"
}
```

## Catatan keamanan

- **Kunci privat tidak pernah ke server.** Kunci dibangkitkan dan dipakai di browser; setelah dimuat untuk
  menandatangani, kunci diimpor sebagai *non-extractable*. API menolak data yang memuat komponen privat `d`.
- **Nonce k** dibangkitkan oleh CSPRNG di dalam Web Crypto untuk setiap tanda tangan dan tidak pernah terlihat
  oleh kode aplikasi. Nonce yang dipakai ulang atau mudah ditebak bisa membocorkan d (kasus Sony PS3, 2010).
- **Tidak ada implementasi ECDSA buatan sendiri** untuk keamanan. `ecmath.js` hanya untuk tampilan, tidak
  constant-time, dan hanya memakai data publik.
- **Validasi kunci publik**: titik Q diperiksa berada pada kurva saat impor, baik di browser maupun di server.
- **Kepercayaan berasal dari kunci yang dipilih penerima**, bukan dari `signer.publicKeyJwk` di berkas tanda
  tangan. Pemalsu bisa menulis kunci apa pun di berkas itu.

Keterbatasan (bahan analisis laporan):

- Direktori kunci terbuka: siapa pun bisa menerbitkan kunci dengan nama apa pun. Sistem nyata memakai PKI /
  Certificate Authority untuk mengikat identitas ke kunci.
- `timestamp` di berkas tanda tangan tidak ikut ditandatangani dan berasal dari jam perangkat penanda tangan,
  jadi bukan *trusted timestamp* (RFC 3161).
- Tidak ada pencabutan kunci (*revocation*). Jika kunci privat bocor, kunci publiknya tetap ada di direktori.
- Keamanan kunci privat bergantung pada perangkat pengguna yang menyimpan berkasnya.
