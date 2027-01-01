// Ukuran peluru dalam meter dunia, jadi ikut zoom (ukuran layar = meter x zoom).
// kapal-peluru.js | versi 4 | Peluru: gerak dan umur. Jejak dan bentuk dihitung saat digambar (kapal-gl.js).
// Satuan: 1 px = 1 m. Peluru ditembakkan oleh kapal-meriam.js dengan kecepatan kapal sudah ditambahkan.
// Tahap ini: peluru hanya terbang. Tabrakan dan penghentian peluru menunggu tahap berikutnya.
// Peluru bergerak lurus dan kecepatannya konstan, jadi jejak = kepala - v * min(usia, JEJAK_DETIK).
// Karena itu tidak perlu menyimpan riwayat titik per peluru.

const PELURU_KECEPATAN = 800;   // px/s relatif moncong (belum termasuk kecepatan kapal)
const PELURU_UMUR = 3;          // detik
const JEJAK_DETIK = 0.5;        // panjang jejak dalam waktu (0,5 s = 400 px pada 800 px/s)
const PELURU_LEBAR_M = 4;          // m (lebar kepala peluru di dunia)
const PELURU_TINGGI_M = 10;       // m (panjang kepala peluru di dunia)
const JEJAK_LEBAR_M = 2;           // m (lebar jejak di dunia)

let peluru = [];

function tambahPeluru(x, y, vx, vy) {
    peluru.push({ x, y, vx, vy, umur: PELURU_UMUR });
}

// Gerak dan buang peluru yang sudah habis umurnya, tanpa membuat array baru
function updatePeluru(dt) {
    let n = 0;
    for (let i = 0; i < peluru.length; i++) {
        const b = peluru[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.umur -= dt;
        if (b.umur > 0) peluru[n++] = b;
    }
    peluru.length = n;
}
