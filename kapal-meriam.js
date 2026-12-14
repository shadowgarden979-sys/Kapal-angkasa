// kapal-meriam.js | versi 1 | Meriam: bidik, tembak, recoil, dan peluru
// Satuan: 1 px = 1 m. Peluru lahir di moncong dan mewarisi kecepatan kapal.
// Tahap ini: peluru hanya terbang. Tabrakan dan penghentian peluru menunggu tahap berikutnya.
// Angka recoil dan jeda diambil dari tes-meriam3.html.

const MERIAM_KECEPATAN_PELURU = 800;   // px/s relatif terhadap moncong
const MERIAM_UMUR_PELURU = 3;          // detik
const MERIAM_OMEGA_RUMAH = 1.2;        // rad/s, kecepatan putar rumah (perkiraan, perlu dicek di HP)
const MERIAM_TOLERANSI_BIDIK = 0.05;   // rad, sekitar 3 derajat
const MERIAM_JARAK_LARAS = 16;         // px, pusat ke pusat antar laras
const MERIAM_UJUNG_LARAS_Y = -96;      // px, ujung atas laras relatif pusat putar
const MERIAM_JEDA_PER_LARAS = 0.6;     // detik antar tembakan dari laras yang sama
const MERIAM_JEDA_ANTAR_LARAS = 0.2;   // detik antar laras
const MERIAM_RECOIL_RUMAH = 2;         // px
const MERIAM_RECOIL_LARAS = 5;         // px, tambahan untuk laras yang menembak
const MERIAM_RECOIL_DURASI = 0.5;      // detik

const bidikan = { aktif: false, tembak: false };
let peluru = [];

function putarTitik(x, y, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: x * c - y * s, y: x * s + y * c };
}
// Sudut dalam rentang (-PI, PI]
function sudutNormal(a) {
    a = (a + Math.PI) % (2 * Math.PI);
    if (a < 0) a += 2 * Math.PI;
    return a - Math.PI;
}
// Recoil: t = 0 saat menembak (mundur penuh), t = 1 kembali
function mundurMeriam(t, jarak) {
    return jarak * (1 - t) * (1 - t);
}

// Keadaan turret disimpan di objek alas, jadi ikut berpindah dan terhapus bersama alas
function turretDari(c) {
    if (!c.meriam) {
        c.meriam = { sudut: 0, siap: [0, 0, 0], giliran: 0, cooldownAntar: 0, recoilT: [1, 1, 1], rumahT: 1 };
    }
    return c.meriam;
}
function daftarAlas() {
    return comps.filter(c => c.id === MERIAM_ID && !c.visual && !c.permanen);
}

// Pusat putar turret, dalam px relatif pusat massa kapal (sama dengan koordinat gambar bagian)
function pusatPutar(c) {
    const s = sh(c);
    return { x: c.ox * C + s.w * C / 2 - fisika.cmx, y: c.oy * C + s.h * C / 2 - fisika.cmy };
}

// Sudut turret (relatif kapal) agar moncong menghadap titik bidik (tengah layar)
function sudutKeBidik(p) {
    const P = putarTitik(p.x, p.y, kapal.th);
    const dx = kamera.x - (kapal.x + P.x);
    const dy = kamera.y - (kapal.y + P.y);
    return sudutNormal(Math.atan2(dx, -dy) - kapal.th);
}

function tembak(t, p) {
    const g = t.giliran;
    const geser = [-MERIAM_JARAK_LARAS, 0, MERIAM_JARAK_LARAS][g];
    // Moncong: ujung laras, tidak ikut recoil
    const mulutLokal = putarTitik(geser, MERIAM_UJUNG_LARAS_Y, t.sudut);
    const mulut = putarTitik(p.x + mulutLokal.x, p.y + mulutLokal.y, kapal.th);
    const arahLokal = putarTitik(0, -1, t.sudut);
    const arah = putarTitik(arahLokal.x, arahLokal.y, kapal.th);
    // Kecepatan titik moncong = kecepatan kapal + omega x r
    const vx = kapal.vx - kapal.w * mulut.y;
    const vy = kapal.vy + kapal.w * mulut.x;
    peluru.push({
        x: kapal.x + mulut.x,
        y: kapal.y + mulut.y,
        vx: vx + arah.x * MERIAM_KECEPATAN_PELURU,
        vy: vy + arah.y * MERIAM_KECEPATAN_PELURU,
        umur: MERIAM_UMUR_PELURU
    });
    t.recoilT[g] = 0;
    t.siap[g] = MERIAM_JEDA_PER_LARAS;
    t.cooldownAntar = MERIAM_JEDA_ANTAR_LARAS;
    t.rumahT = 0;
    t.giliran = (g + 1) % 3;
}

// Dipanggil dari loop setiap frame
function updateMeriam(dt) {
    if (!fisika) return;
    for (const c of daftarAlas()) {
        const t = turretDari(c);
        const p = pusatPutar(c);
        const tujuan = bidikan.aktif ? sudutKeBidik(p) : t.sudut;
        if (bidikan.aktif) {
            const beda = sudutNormal(tujuan - t.sudut);
            const langkahMax = MERIAM_OMEGA_RUMAH * dt;
            t.sudut = sudutNormal(t.sudut + Math.max(-langkahMax, Math.min(langkahMax, beda)));
        }
        for (let i = 0; i < 3; i++) {
            t.siap[i] = Math.max(0, t.siap[i] - dt);
            t.recoilT[i] = Math.min(1, t.recoilT[i] + dt / MERIAM_RECOIL_DURASI);
        }
        t.cooldownAntar = Math.max(0, t.cooldownAntar - dt);
        t.rumahT = Math.min(1, t.rumahT + dt / MERIAM_RECOIL_DURASI);

        const siapTembak = bidikan.aktif && bidikan.tembak &&
            t.cooldownAntar <= 0 && t.siap[t.giliran] <= 0 &&
            Math.abs(sudutNormal(tujuan - t.sudut)) < MERIAM_TOLERANSI_BIDIK;
        if (siapTembak) tembak(t, p);
    }
    for (const b of peluru) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.umur -= dt;
    }
    peluru = peluru.filter(b => b.umur > 0);
}

// Rumah dan tiga laras, digambar di dalam bingkai kapal (sudah di-translate dan di-rotate kapal)
function gambarMeriam(f) {
    for (const c of daftarAlas()) {
        const t = turretDari(c);
        const p = pusatPutar(c);
        const mundurRumah = mundurMeriam(t.rumahT, MERIAM_RECOIL_RUMAH);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t.sudut);
        ctx.drawImage(gbr.rumah96x96, -48, -48 + mundurRumah);
        const geser = [-MERIAM_JARAK_LARAS, 0, MERIAM_JARAK_LARAS];
        for (let i = 0; i < 3; i++) {
            const mundur = mundurRumah + mundurMeriam(t.recoilT[i], MERIAM_RECOIL_LARAS);
            ctx.drawImage(gbr.laras96x144, -48 + geser[i], MERIAM_UJUNG_LARAS_Y + mundur);
        }
        ctx.restore();
    }
}

// Peluru dalam koordinat dunia
function gambarPeluru() {
    if (peluru.length === 0) return;
    ctx.save();
    ctx.fillStyle = '#fde68a';
    for (const b of peluru) {
        ctx.save();
        ctx.translate(sx(b.x), sy(b.y));
        ctx.rotate(Math.atan2(b.vx, -b.vy));
        ctx.fillRect(-2 * kamera.s, -6 * kamera.s, 4 * kamera.s, 12 * kamera.s);
        ctx.restore();
    }
    ctx.restore();
}

// Tanda bidik di tengah layar: titik ini adalah titik tujuan turret
function gambarBidikan() {
    if (!bidikan.aktif) return;
    const X = W / 2, Y = H / 2;
    ctx.save();
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(X, Y, 14, 0, 2 * Math.PI);
    ctx.moveTo(X - 22, Y); ctx.lineTo(X + 22, Y);
    ctx.moveTo(X, Y - 22); ctx.lineTo(X, Y + 22);
    ctx.stroke();
    ctx.restore();
}

function perbaruiTombolMeriam() {
    const tb = document.getElementById('btn-bidik');
    const tt = document.getElementById('btn-tembak');
    if (!tb || !tt) return;
    tb.textContent = bidikan.aktif ? 'Bidik: on' : 'Bidik: off';
    tt.textContent = bidikan.tembak ? 'Tembak: on' : 'Tembak: off';
    tt.disabled = !bidikan.aktif;
}
document.getElementById('btn-bidik').addEventListener('click', () => {
    bidikan.aktif = !bidikan.aktif;
    if (!bidikan.aktif) bidikan.tembak = false;
    perbaruiTombolMeriam();
});
document.getElementById('btn-tembak').addEventListener('click', () => {
    bidikan.tembak = !bidikan.tembak;
    perbaruiTombolMeriam();
});
perbaruiTombolMeriam();
