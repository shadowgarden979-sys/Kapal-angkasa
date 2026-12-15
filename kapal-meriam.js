// kapal-meriam.js | versi 1 | Meriam: bidik, tembak, recoil, dan kilatan
// Satuan: 1 px = 1 m. Peluru dibuat oleh kapal-peluru.js.
// Angka recoil dan kilatan diambil dari tes-meriam3.html.

// Rumah berputar 6 derajat per detik
const MERIAM_OMEGA_RUMAH = 6 * Math.PI / 180;
const MERIAM_RELOAD = 10;              // detik, per laras
const MERIAM_JEDA_ANTAR = 2;           // detik, antar laras
const MERIAM_TOLERANSI_BIDIK = 0.05;   // rad, sekitar 3 derajat
const MERIAM_JARAK_LARAS = 16;         // px, pusat ke pusat antar laras
const MERIAM_UJUNG_LARAS_Y = -96;      // px, ujung atas laras relatif pusat putar
const MERIAM_RECOIL_RUMAH = 2;         // px
const MERIAM_RECOIL_LARAS = 5;         // px, tambahan untuk laras yang menembak
const MERIAM_RECOIL_DURASI = 0.5;      // detik

const KILATAN_SKALA = 0.25, KILATAN_DURASI = 0.06, KILATAN_MAJU = 0.5;
const BIDIK_RADIUS = 800;              // px, jarak maksimal crosshair dari kapal
const BIDIK_SENTUH = 40;               // px, jarak sentuh ke ikon crosshair

const bidikan = { aktif: false, tembak: false, ada: false, x: 0, y: 0 };
const gbrKilatan = [new Image(), new Image()];
gbrKilatan[0].src = 'kilatan1.png';
gbrKilatan[1].src = 'kilatan2.png';
let efekKilatan = [];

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

// Pusat putar turret, dalam px relatif pusat massa kapal
function pusatPutar(c) {
    const s = sh(c);
    return { x: c.ox * C + s.w * C / 2 - fisika.cmx, y: c.oy * C + s.h * C / 2 - fisika.cmy };
}

// Sudut turret (relatif kapal) agar moncong menghadap crosshair
function sudutKeBidik(p) {
    const P = putarTitik(p.x, p.y, kapal.th);
    const dx = bidikan.x - (kapal.x + P.x);
    const dy = bidikan.y - (kapal.y + P.y);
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
    const x = kapal.x + mulut.x, y = kapal.y + mulut.y;
    tambahPeluru(x, y, vx + arah.x * PELURU_KECEPATAN, vy + arah.y * PELURU_KECEPATAN);
    efekKilatan.push({ x, y, ang: Math.atan2(arah.y, arah.x), img: gbrKilatan[g % 2], life: KILATAN_DURASI });
    t.recoilT[g] = 0;
    t.siap[g] = MERIAM_RELOAD;
    t.cooldownAntar = MERIAM_JEDA_ANTAR;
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
    updatePeluru(dt);
    for (const f of efekKilatan) f.life -= dt;
    efekKilatan = efekKilatan.filter(f => f.life > 0);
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

// Kilatan moncong dalam koordinat dunia, seperti di tes-meriam3
function gambarKilatan() {
    for (const f of efekKilatan) {
        if (!f.img.complete || f.img.naturalWidth === 0) continue;
        const X = sx(f.x), Y = sy(f.y);
        const maju = f.img.naturalHeight * KILATAN_SKALA * KILATAN_MAJU * kamera.s;
        ctx.save();
        ctx.translate(X + Math.cos(f.ang) * maju, Y + Math.sin(f.ang) * maju);
        ctx.rotate(f.ang + Math.PI / 2);
        ctx.globalAlpha = Math.max(0, f.life / KILATAN_DURASI);
        const w = Math.max(f.img.naturalWidth * KILATAN_SKALA * kamera.s, 3);
        const h = Math.max(f.img.naturalHeight * KILATAN_SKALA * kamera.s, 4);
        ctx.drawImage(f.img, -w / 2, -h / 2, w, h);
        ctx.restore();
    }
}

// Crosshair: ikon yang bisa disentuh dan digeser, dibatasi radius dari kapal
function gambarBidikan() {
    if (!bidikan.aktif || !fisika) return;
    const X = sx(bidikan.x), Y = sy(bidikan.y);
    ctx.save();
    // Batas jangkauan crosshair, redup
    ctx.strokeStyle = 'rgba(248,113,113,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx(kapal.x), sy(kapal.y), BIDIK_RADIUS * kamera.s, 0, 2 * Math.PI);
    ctx.stroke();
    // Ikon crosshair
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(X, Y, 14, 0, 2 * Math.PI);
    ctx.moveTo(X - 22, Y); ctx.lineTo(X + 22, Y);
    ctx.moveTo(X, Y - 22); ctx.lineTo(X, Y + 22);
    ctx.stroke();
    ctx.restore();
}

// Apakah sentuhan (koordinat layar) mengenai ikon crosshair?
function dekatBidik(p) {
    if (!bidikan.aktif || !fisika) return false;
    return Math.hypot(p.x - sx(bidikan.x), p.y - sy(bidikan.y)) <= BIDIK_SENTUH;
}

// Geser crosshair ke titik sentuh, tetapi tidak lebih jauh dari BIDIK_RADIUS dari kapal
function setBidikDariLayar(p) {
    if (!fisika) return;
    const wx = dariSX(p.x), wy = dariSY(p.y);
    let dx = wx - kapal.x, dy = wy - kapal.y;
    const d = Math.hypot(dx, dy);
    if (d > BIDIK_RADIUS) {
        dx *= BIDIK_RADIUS / d;
        dy *= BIDIK_RADIUS / d;
    }
    bidikan.x = kapal.x + dx;
    bidikan.y = kapal.y + dy;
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
    if (bidikan.aktif && !bidikan.ada && fisika) {
        // Letakkan crosshair 300 px di depan kapal, lalu bisa digeser
        bidikan.x = kapal.x;
        bidikan.y = kapal.y - 300;
        bidikan.ada = true;
    }
    if (!bidikan.aktif) bidikan.tembak = false;
    perbaruiTombolMeriam();
});
document.getElementById('btn-tembak').addEventListener('click', () => {
    bidikan.tembak = !bidikan.tembak;
    perbaruiTombolMeriam();
});
perbaruiTombolMeriam();
