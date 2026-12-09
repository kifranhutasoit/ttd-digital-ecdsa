// Segel guilloché: gambar unik yang diturunkan secara deterministik dari sebuah nilai hash
// (sidik jari kunci publik). Kunci berbeda → pola berbeda, sehingga mudah dibandingkan secara visual.
// Lingkar terluar memuat 64 garis pendek: panjangnya adalah 64 digit hex sidik jari itu sendiri.

/** @param {string} hex */
function bytesOf(hex) {
	const out = [];
	for (let i = 0; i < hex.length; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16) || 0);
	while (out.length < 32) out.push(0);
	return out;
}

const r2 = (v) => Math.round(v * 100) / 100;

/**
 * @param {string} hex 64 karakter hex
 * @param {number} size ukuran viewBox
 */
export function sealGeometry(hex, size = 200) {
	const b = bytesOf(hex);
	const c = size / 2;
	const rings = [
		{ R: 0.66, A: 0.07, m: 14 + (b[0] % 9), k: 2 + (b[1] % 4), lines: 9, rot: b[2] / 40 },
		{ R: 0.45, A: 0.085, m: 8 + (b[3] % 6), k: 1 + (b[4] % 3), lines: 8, rot: b[5] / 40 },
		{ R: 0.24, A: 0.075, m: 5 + (b[6] % 4), k: 1 + (b[7] % 3), lines: 7, rot: b[8] / 40 }
	];
	const steps = 540;
	/** @type {{ d: string, ring: number }[]} */
	const paths = [];
	rings.forEach((ring, ri) => {
		for (let j = 0; j < ring.lines; j++) {
			const shift = (j / ring.lines) * ((2 * Math.PI) / ring.m);
			let d = '';
			for (let i = 0; i <= steps; i++) {
				const t = (i / steps) * 2 * Math.PI;
				const mod = 0.65 + 0.35 * Math.cos(ring.k * t + ring.rot);
				const rad = c * (ring.R + ring.A * mod * Math.sin(ring.m * t + shift + ring.rot));
				const x = c + rad * Math.cos(t);
				const y = c + rad * Math.sin(t);
				d += `${i === 0 ? 'M' : 'L'}${r2(x)} ${r2(y)}`;
			}
			paths.push({ d: d + 'Z', ring: ri });
		}
	});

	const ticks = [];
	for (let i = 0; i < 64; i++) {
		const nibble = parseInt(hex[i] ?? '0', 16) || 0;
		const t = (i / 64) * 2 * Math.PI - Math.PI / 2;
		const r0 = c * 0.82;
		const r1 = c * (0.84 + 0.009 * (nibble + 1));
		ticks.push({
			x1: r2(c + r0 * Math.cos(t)),
			y1: r2(c + r0 * Math.sin(t)),
			x2: r2(c + r1 * Math.cos(t)),
			y2: r2(c + r1 * Math.sin(t))
		});
	}
	return { paths, ticks, c };
}
