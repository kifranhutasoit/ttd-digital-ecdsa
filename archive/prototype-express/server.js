const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const DB = path.join(__dirname, 'keys.json');

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function load() {
  try { return JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { return []; }
}
function save(data) { fs.writeFileSync(DB, JSON.stringify(data, null, 2)); }

// Ambil semua kunci publik di direktori
app.get('/api/keys', (req, res) => res.json(load()));

// Publikasikan kunci publik baru
app.post('/api/keys', (req, res) => {
  const { name, publicKeyJwk } = req.body || {};
  if (!name || !publicKeyJwk || publicKeyJwk.kty !== 'EC' || publicKeyJwk.crv !== 'P-256') {
    return res.status(400).json({ error: 'Data kunci tidak valid' });
  }
  if (publicKeyJwk.d) {
    return res.status(400).json({ error: 'Ditolak: ini kunci PRIVAT, jangan dikirim ke server!' });
  }
  const keys = load();
  const entry = {
    id: Date.now().toString(36),
    name: String(name).slice(0, 100),
    publicKeyJwk: { kty: 'EC', crv: 'P-256', x: publicKeyJwk.x, y: publicKeyJwk.y },
    createdAt: new Date().toISOString()
  };
  keys.push(entry);
  save(keys);
  res.status(201).json(entry);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server jalan di http://localhost:${PORT}`));
