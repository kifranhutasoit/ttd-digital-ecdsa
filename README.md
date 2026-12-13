# Aplikasi Web Tanda Tangan Digital Dokumen (SHA-256 + ECDSA)

Aplikasi web untuk menandatangani dan memverifikasi dokumen digital (PDF, DOCX, gambar, TXT) dengan
**SHA-256** dan **ECDSA kurva NIST P-256 (secp256r1)**. Seluruh proses kriptografi berjalan di browser
lewat **Web Crypto API**; server hanya menyimpan direktori **kunci publik**.

Proyek ini dikerjakan untuk tugas mata kuliah **Kriptografi** oleh:

| Nama | NIM |
|---|---|
| Kifran Hutasoit | 11S24028 |
| Martulut Simbolon | 11S24042 |
| Panji Ananda Lumbantoruan | 11S24044 |

- **Repositori:** [kifranhutasoit/ttd-digital-ecdsa](https://github.com/kifranhutasoit/ttd-digital-ecdsa)
- **Aplikasi (deploy):** tautan belum dicantumkan.
- **Video demo:** tautan YouTube unlisted belum dicantumkan.
- **Laporan teknis:** berkas atau tautan belum dicantumkan.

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
- Setelah menandatangani, tombol **Verifikasi sekarang sebagai Bob** mengisi dokumen dan berkas tanda tangan di halaman verifikasi. Kunci publik dipilih dan verifikasi dijalankan otomatis jika kunci yang cocok sudah ada di direktori.
- Halaman verifikasi punya **simulasi skenario uji**: tambahkan 1 spasi untuk berkas teks atau ubah 1 bit untuk berkas biner (skenario 2), serta pakai kunci orang lain (skenario 3). Manipulasi dan pemulihan mendukung kunci publik dari berkas maupun direktori. Simulasi kunci orang lain membutuhkan kunci berbeda di direktori; berkas asli di komputer tidak diubah.
- Tersedia **dokumen contoh** untuk mencoba alur tanpa menyiapkan berkas.

Ukuran dokumen untuk penandatanganan dan verifikasi dibatasi **25 MB**.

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
    D1["Dokumen"] --> H1["SHA-256 untuk panel inspeksi"]
    PK --> S["ECDSA Sign → (r, s)"]
    D1 --> S
    S --> SIG[("Berkas .sig.json")]
    H1 --> SIG
    D2["Dokumen diterima"] --> H2["SHA-256 untuk perbandingan hash"]
    SIG --> V["ECDSA Verify<br/>v = r ?"]
    D2 --> V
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
tes otomatis memeriksa perhitungan edukasi pada contoh dokumen asli dan dokumen yang dimanipulasi.

`crypto.subtle.sign` dan `crypto.subtle.verify` menerima byte dokumen dan menghitung SHA-256 di dalam
operasi ECDSA. Pemanggilan `sha256()` secara terpisah menyediakan nilai hash untuk panel inspeksi,
perbandingan hash, dan metadata berkas tanda tangan.

## Struktur folder

```
src/
  app.html              templat HTML aplikasi SvelteKit
  app.css               gaya global dan Tailwind CSS
  env.js                deklarasi variabel lingkungan server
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
    +layout.svelte       tata letak dan navigasi bersama
    +page.svelte         beranda
    kunci/               Modul 1
    tanda-tangan/        Modul 2
    verifikasi/          Modul 3
    inspeksi/            Modul 4
    api/keys/+server.js  API direktori kunci publik
static/                  aset publik SvelteKit, favicon, dan contoh/surat-keputusan.txt
contoh/                  dokumen contoh untuk demo
tests/crypto.test.js     10 pengujian kriptografi, termasuk 3 skenario wajib
tests/ui-flows.test.js   9 pengujian regresi handler penandatanganan dan verifikasi
supabase.sql             skema tabel direktori
.env.example             contoh konfigurasi Supabase
vite.config.js           konfigurasi SvelteKit, Tailwind CSS, dan adapter Vercel
package.json             dependensi dan perintah npm
archive/prototype-express/
  README.md              keterangan arsip prototipe yang tidak digunakan aplikasi aktif
  server.js              server Express historis
  public/index.html      halaman HTML historis
  public/app.js          logika browser historis
```

Aplikasi utama berjalan melalui `src/` menggunakan perintah npm di bawah. Kode prototipe lama
disimpan utuh di [`archive/prototype-express/`](archive/prototype-express/README.md) untuk ditinjau
melalui editor dan tidak digunakan oleh perintah npm atau deployment aplikasi aktif. Baca README
arsip tersebut, lalu buka `server.js`, `public/index.html`, atau `public/app.js` di dalam folder
arsip untuk melihat implementasi sebelumnya.

## Menjalankan di komputer sendiri

Kebutuhan: **Node.js 22.17 atau lebih baru**, npm, dan browser yang mendukung Web Crypto API.
Periksa versi Node.js dengan `node -v`.

```bash
git clone https://github.com/kifranhutasoit/ttd-digital-ecdsa.git
cd ttd-digital-ecdsa
npm ci
npm run dev
```

Buka http://localhost:5173. Tanpa konfigurasi Supabase, direktori kunci disimpan di berkas lokal
`.data/keys.json` (cukup untuk pengembangan).

Untuk mencoba mode lokal, kedua variabel Supabase dapat dibiarkan kosong atau tidak diatur. Jika
menyalin `.env.example`, kosongkan nilai contohnya sampai konfigurasi Supabase yang sebenarnya tersedia.

Perintah lain:

```bash
npm test          # 19 tes kriptografi dan regresi alur halaman
npm run build     # build produksi
npm run preview   # jalankan hasil build
```

Jika PowerShell menolak `npm.ps1` karena execution policy, gunakan `npm.cmd` pada perintah yang sama,
misalnya `npm.cmd ci`, `npm.cmd run dev`, dan `npm.cmd test`.

Pada Windows, tahap adapter Vercel memerlukan izin membuat symbolic link. Jika `npm run build`
berhenti dengan `EPERM ... symlink`, gunakan lingkungan yang mengizinkan symbolic link untuk
menyelesaikan build. Aplikasi lokal tetap dapat dicoba melalui `npm run dev`.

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
4. Klik **Deploy**. Jika integrasi Git diaktifkan, perubahan pada cabang produksi memicu deploy berikutnya.
5. Cantumkan tautan aplikasi aktif pada bagian awal README ini.

Gunakan Supabase untuk direktori kunci pada deployment Vercel. Penyimpanan `.data/keys.json` ditujukan
untuk pengembangan lokal dan tidak dijadikan penyimpanan permanen pada deployment tersebut.

## Skenario pengujian

Dokumen contoh ada di `contoh/surat-keputusan.txt`. Buat dua pasangan kunci, unduh kunci privatnya, dan
terbitkan kedua kunci publik ke direktori. Untuk memakai kunci sesi langsung saat demo, buat **Mallory**
terlebih dahulu, lalu **Alice**: kunci yang terakhir dibuat menjadi kunci aktif di modul penandatanganan.
Jika urutannya berbeda, unggah berkas kunci privat Alice sebelum menandatangani.

| No | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| 1 | Normal (valid signature) | Alice menandatangani `surat-keputusan.txt`; verifikasi dokumen yang sama dengan `surat-keputusan.txt.sig.json` dan kunci Alice | **VALID**: Dokumen asli & utuh, v = r |
| 2 | Manipulasi dokumen | Ubah 1 karakter atau tambah 1 spasi di dokumen setelah ditandatangani, simpan, lalu verifikasi ulang | **TIDAK VALID**: Dokumen telah dimodifikasi; perubahan hash menunjukkan efek avalanche (rata-rata sekitar 128 dari 256 bit, hasil dapat bervariasi), v ≠ r |
| 3a | Kunci publik salah | Verifikasi dokumen asli + tanda tangan Alice, tetapi pilih kunci **Mallory** | **TIDAK VALID**: Tanda tangan palsu atau kunci tidak cocok |
| 3b | Tanda tangan dari dokumen lain | Verifikasi `surat-keputusan.txt` dengan berkas `.sig.json` milik dokumen lain | **TIDAK VALID**; jika nama dokumen pada berkas tanda tangan berbeda, aplikasi juga menampilkan keterangan asal dokumen |

Untuk demo melalui tombol simulasi, gunakan kunci publik Alice dari direktori atau unggah berkas
kunci publik Alice. Skenario 3 melalui tombol simulasi membutuhkan kunci berbeda di direktori.
Tombol pemulihan mengembalikan dokumen dan sumber kunci yang dipakai sebelum simulasi. Untuk menguji
perubahan satu karakter atau satu spasi sesuai tugas, gunakan dokumen contoh TXT.

Jalankan `npm test` untuk 19 pengujian: 10 pengujian pustaka kriptografi (termasuk ketiga skenario wajib)
dan 9 pengujian regresi alur penandatanganan serta verifikasi. Uji regresi menjalankan handler dari
script komponen dengan Web Crypto, termasuk perubahan input ketika operasi masih berlangsung.
Rendering dan interaksi browser, API direktori, integrasi Supabase, serta build produksi perlu
diperiksa secara terpisah.

### Pemeriksaan manual alur antarmodul

Jalankan aplikasi dengan `npm run dev`, lalu periksa dua alur berikut di browser:

- [ ] **Ganti sumber kunci privat:** buat kunci Alice dan Mallory, simpan keduanya, dan biarkan
  Mallory menjadi kunci sesi terakhir. Di `/tanda-tangan`, tandatangani dokumen dengan kunci sesi.
  Ganti ke **Unggah berkas kunci privat** dan pastikan hasil, nilai r/s, serta tombol unduh dan
  verifikasi sebelumnya hilang. Unggah kunci Alice, tandatangani ulang, lalu pastikan fingerprint
  pada `.sig.json` cocok dengan Alice. Ganti kembali ke kunci sesi dan pastikan hasil dikosongkan
  lagi sebelum tanda tangan baru dibuat.
- [ ] **Simulasi dan pemulihan sumber kunci:** di `/verifikasi`, unggah dokumen asli, `.sig.json`,
  dan kunci publik Alice sebagai berkas. Pastikan hasil awal **VALID**. Klik **Ubah 1 karakter
  dokumen** untuk mendapat **TIDAK VALID**, lalu **Kembalikan ke kondisi asli** untuk mendapat
  **VALID** dengan sumber kunci tetap berupa berkas Alice. Ulangi menggunakan kunci Alice dari
  direktori. Jika kunci Mallory sudah diterbitkan, uji **Pakai kunci orang lain** dan pastikan
  hasil **TIDAK VALID**; tombol pemulihan harus kembali ke dokumen dan sumber kunci Alice semula.
  Jika tidak ada kunci berbeda di direktori, tombol kunci orang lain harus nonaktif.

## Kelengkapan pengumpulan

Luaran yang diminta dalam deskripsi tugas:

| Luaran | Ketentuan | Status di repositori ini |
|---|---|---|
| Repositori kode sumber | GitHub/GitLab beserta instruksi instalasi | Tautan repositori dan instruksi tersedia di README |
| Aplikasi web aktif | Tautan deployment yang dapat diakses | Tautan belum dicantumkan |
| Video demo | Maksimal 5 menit, YouTube unlisted | Tautan belum dicantumkan |
| Laporan teknis | Maksimal 5 halaman: arsitektur, tangkapan layar 3 skenario pengujian, dan analisis keamanan | Berkas atau tautan belum dicantumkan |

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
