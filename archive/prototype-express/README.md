# Arsip prototipe Express

Folder ini menyimpan kode historis sebelum aplikasi beralih ke SvelteKit. Struktur asli dipertahankan:

```text
server.js          server Express lama
public/index.html  halaman HTML lama
public/app.js      logika browser lama
```

Kode ini tidak dipakai oleh `npm run dev`, `npm run build`, atau deployment aplikasi SvelteKit.
`server.js` masih menggunakan CommonJS, sedangkan paket utama memakai ES modules dan tidak
menyertakan dependensi Express. Prototipe ini tidak didukung oleh konfigurasi paket saat ini.

Untuk meninjau riwayat implementasi, buka berkas-berkas di folder ini melalui editor. Untuk
menjalankan dan menguji aplikasi yang aktif, ikuti [README utama](../../README.md).
