// kapal-peluru.js | versi 2 | Peluru: gerak, umur, jejak, dan gambar
// Satuan: 1 px = 1 m. Peluru ditembakkan oleh kapal-meriam.js dengan kecepatan kapal sudah ditambahkan.
// Tahap ini: peluru hanya terbang. Tabrakan dan penghentian peluru menunggu tahap berikutnya.

const PELURU_KECEPATAN = 800;   // px/s relatif moncong (belum termasuk kecepatan kapal)
const PELURU_UMUR = 3;          // detik
const JEJAK_DETIK = 0.5;        // panjang jejak dalam waktu (0,5 s = 400 px pada 800 px/s)
const PELURU_MIN_LEBAR = 3;     // px di layar, supaya tetap terlihat saat zoom kecil
const PELURU_MIN_TINGGI = 9;    // px di layar

const gbrPeluru = new Image();
gbrPeluru.src = 'peluru-4x12px.png';

let peluru = [];
let waktuPeluru = 0;            // waktu simulasi peluru (detik), dipakai untuk memotong jejak

function tambahPeluru(x, y, vx, vy) {
    peluru.push({ x, y, vx, vy, umur: PELURU_UMUR, jejak: [{ x, y, t: waktuPeluru }] });
}

function updatePeluru(dt) {
    waktuPeluru += dt;
    for (const b of peluru) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.umur -= dt;
        b.jejak.push({ x: b.x, y: b.y, t: waktuPeluru });
        // Buang titik jejak yang sudah lebih tua dari JEJAK_DETIK
        while (b.jejak.length > 1 && waktuPeluru - b.jejak[0].t > JEJAK_DETIK) b.jejak.shift();
    }
    peluru = peluru.filter(b => b.umur > 0);
}

// Peluru dalam koordinat dunia: jejak bergradasi dari kepala ke ekor, kepala bercahaya, lalu sprite
function gambarPeluru() {
    if (peluru.length === 0) return;
    const siap = gbrPeluru.complete && gbrPeluru.naturalWidth > 0;
    ctx.save();
    ctx.lineCap = 'round';
    for (const b of peluru) {
        const hx = sx(b.x), hy = sy(b.y);

        // Jejak: garis lurus dari kepala ke titik tertua (lintasan peluru memang lurus)
        const ekor = b.jejak[0];
        if (b.jejak.length > 1) {
            const ex = sx(ekor.x), ey = sy(ekor.y);
            const g = ctx.createLinearGradient(hx, hy, ex, ey);
            g.addColorStop(0, 'rgba(255,200,110,0.95)');
            g.addColorStop(0.35, 'rgba(255,140,40,0.5)');
            g.addColorStop(1, 'rgba(255,100,20,0)');
            ctx.strokeStyle = g;
            ctx.lineWidth = Math.max(1.5, 2 * kamera.s);
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(ex, ey);
            ctx.stroke();
        }

        // Cahaya kepala
        const r = Math.max(6, 8 * kamera.s);
        const cg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r);
        cg.addColorStop(0, 'rgba(255,255,255,0.9)');
        cg.addColorStop(0.4, 'rgba(255,190,90,0.5)');
        cg.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.fill();

        // Sprite peluru searah kecepatan
        const ang = Math.atan2(b.vx, -b.vy);
        const lw = Math.max(PELURU_MIN_LEBAR, 4 * kamera.s);
        const lh = Math.max(PELURU_MIN_TINGGI, 12 * kamera.s);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(ang);
        if (siap) {
            ctx.drawImage(gbrPeluru, -lw / 2, -lh / 2, lw, lh);
        } else {
            ctx.fillStyle = '#fde68a';
            ctx.fillRect(-lw / 2, -lh / 2, lw, lh);
        }
        ctx.restore();
    }
    ctx.restore();
}
