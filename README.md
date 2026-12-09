# Aplikasi Web Tanda Tangan Digital Dokumen (SHA-256 + ECDSA)

Aplikasi web untuk menandatangani dan memverifikasi dokumen digital menggunakan
**SHA-256** dan **ECDSA kurva NIST P-256**, dengan **Web Crypto API** di browser.
Kunci privat tidak pernah dikirim ke server; server hanya menyimpan direktori kunci publik.

## Cara menjalankan

Kebutuhan: Node.js versi 18 atau lebih baru.

```bash
git clone <url-repo-ini>
cd <nama-folder-repo>
npm install
npm start
```

Lalu buka http://localhost:3000

## Struktur

```
server.js        backend: API direktori kunci publik (/api/keys)
public/
  index.html     tampilan
  app.js         seluruh proses kriptografi (berjalan di browser)
```

> README ini akan dilengkapi (fitur, tangkapan layar, link deploy) di langkah-langkah berikutnya.
