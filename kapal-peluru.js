// kapal-peluru.js | versi 1 | Peluru: gerak, umur, dan gambar
// Satuan: 1 px = 1 m. Peluru ditembakkan oleh kapal-meriam.js dengan kecepatan kapal sudah ditambahkan.
// Tahap ini: peluru hanya terbang. Tabrakan dan penghentian peluru menunggu tahap berikutnya.

const PELURU_KECEPATAN = 800;   // px/s relatif moncong (belum termasuk kecepatan kapal)
const PELURU_UMUR = 3;          // detik

const gbrPeluru = new Image();
gbrPeluru.src = 'peluru-4x12px.png';

let peluru = [];

function tambahPeluru(x, y, vx, vy) {
    peluru.push({ x, y, vx, vy, umur: PELURU_UMUR });
}

function updatePeluru(dt) {
    for (const b of peluru) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.umur -= dt;
    }
    peluru = peluru.filter(b => b.umur > 0);
}

// Peluru dalam koordinat dunia. Pakai sprite; kalau belum siap, pakai persegi.
function gambarPeluru() {
    if (peluru.length === 0) return;
    const siap = gbrPeluru.complete && gbrPeluru.naturalWidth > 0;
    ctx.save();
    ctx.fillStyle = '#fde68a';
    for (const b of peluru) {
        ctx.save();
        ctx.translate(sx(b.x), sy(b.y));
        ctx.rotate(Math.atan2(b.vx, -b.vy));
        if (siap) ctx.drawImage(gbrPeluru, -2 * kamera.s, -6 * kamera.s, 4 * kamera.s, 12 * kamera.s);
        else ctx.fillRect(-2 * kamera.s, -6 * kamera.s, 4 * kamera.s, 12 * kamera.s);
        ctx.restore();
    }
    ctx.restore();
}
