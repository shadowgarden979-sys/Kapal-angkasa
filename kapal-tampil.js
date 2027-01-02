// kapal-tampil.js | versi 1 | Kamera, sentuhan kamera, dan gambar
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 9. KAMERA DAN SENTUHAN KAPAL
// ==========================================
function dekatKapal(p) {
    return Math.hypot(p.x - sx(kapal.x), p.y - sy(kapal.y)) < RADIUS_SENTUH_KAPAL;
}

function dekatUjung(p) {
    if (!kapal.target) return false;
    return Math.hypot(p.x - sx(kapal.target.x), p.y - sy(kapal.target.y)) < UJUNG_SENTUH;
}

function pusatKamera() {
    kameraBebas = false;
    kamera.x = kapal.x;
    kamera.y = kapal.y;
    tampilPesan('Kamera ke kapal');
}

// Bayangan titik henti: transparan saat dekat, penuh saat jauh
function alphaBayangan() {
    const jarak = dist(kapal, kapal.target);
    const f = clamp((jarak - BAYANGAN_JARAK_DEKAT) / (BAYANGAN_JARAK_JAUH - BAYANGAN_JARAK_DEKAT), 0, 1);
    return BAYANGAN_ALPHA * f;
}

// Garis tepi kapal: hanya kontur luar, dibuat SEKALI saat kapal dimuat.
// Caranya: siluet kapal dibuat dari sel, diperbesar ke segala arah, lalu bagian dalamnya dihapus.
function buatGarisTepi() {
    garisTepi = null;
    if (!fisika) return;
    const f = fisika;
    const semua = [];
    let minI = Infinity, minJ = Infinity, maksI = -Infinity, maksJ = -Infinity;
    for (const c of comps) {
        for (const [i, j] of cellAbs(c)) {
            semua.push([i, j]);
            if (i < minI) minI = i;
            if (j < minJ) minJ = j;
            if (i > maksI) maksI = i;
            if (j > maksJ) maksJ = j;
        }
    }
    if (semua.length === 0) return;

    const pad = TEBAL_TEPI;
    const lebar = (maksI - minI + 1) * C + pad * 2;
    const tinggi = (maksJ - minJ + 1) * C + pad * 2;

    // Siluet solid
    const siluet = document.createElement('canvas');
    siluet.width = lebar; siluet.height = tinggi;
    const gs = siluet.getContext('2d');
    gs.fillStyle = '#fde68a';
    for (const [i, j] of semua) gs.fillRect(pad + (i - minI) * C, pad + (j - minJ) * C, C, C);

    // Siluet diperbesar ke 16 arah, lalu bagian dalam (siluet asli) dihapus
    const tepi = document.createElement('canvas');
    tepi.width = lebar; tepi.height = tinggi;
    const gt = tepi.getContext('2d');
    for (let k = 0; k < 16; k++) {
        const a = k / 16 * 2 * Math.PI;
        gt.drawImage(siluet, Math.cos(a) * pad, Math.sin(a) * pad);
    }
    gt.globalCompositeOperation = 'destination-out';
    gt.drawImage(siluet, 0, 0);

    // Posisi di dunia, sama dengan cara sel digambar (relatif COM)
    garisTepi = {
        img: tepi,
        x: minI * C - f.cmx - pad,
        y: minJ * C - f.cmy - pad
    };
}

// ==========================================
// 10. GAMBAR
// ==========================================
// Pita: garis tebal selebar kanvas kapal. Lebarnya ikut zoom.
// Tanda titik mulai rem di pita (hanya saat rute aktif)
function gambarTandaRem() {
    if (!kapal.target || !kapal.titikMulaiRem) return;
    const X = sx(kapal.titikMulaiRem.x), Y = sy(kapal.titikMulaiRem.y);
    ctx.save();
    ctx.fillStyle = 'rgba(251,146,60,0.9)';
    ctx.beginPath();
    ctx.arc(X, Y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '12px monospace';
    ctx.fillStyle = '#fdba74';
    ctx.fillText('rem', X + 9, Y - 6);
    ctx.restore();
}

// Api pendorong dari sheet frame. Frame dipilih berdasarkan waktu, tiap pendorong beda fase.
// Panjang mengikuti intensitas yang sudah dihaluskan (t.api): saat gaya turun, api memendek lalu memudar.
// Pangkal api tetap di lubang semburan. Lebar api = lebar nozzle - 2 px (1 px tiap sisi).
// Dipanggil di dalam transformasi kapal, jadi koordinatnya dalam satuan dunia.
// Gambar kapal di posisi (x, y) = COM, dengan rotasi th. Dipakai untuk kapal asli dan bayangan.
// Format jarak untuk penanda: meter di bawah 1000 m, km dengan satu desimal bila perlu di atasnya.
function formatJarak(d) {
    if (d < 1000) return Math.round(d) + ' m';
    const km = Math.round(d / 100) / 10;
    const teks = Number.isInteger(km) ? String(km) : km.toFixed(1).replace('.', ',');
    return teks + ' km';
}

// Penanda tepi layar: panah di tepi layar yang menunjuk ke arah kapal, hanya saat kapal di luar layar.
// Jarak dihitung dari pusat pandang kamera ke kapal. Satuan dunia: 1 px = 1 m.
function gambarPenandaTepi() {
    if (!fisika) return;
    const X = sx(kapal.x), Y = sy(kapal.y);
    if (X >= 0 && X <= W && Y >= 0 && Y <= H) return;   // kapal terlihat: tidak perlu penanda

    const cx = W / 2, cy = H / 2;
    const dx = X - cx, dy = Y - cy;
    const L = Math.hypot(dx, dy);
    if (L < 1) return;
    const ux = dx / L, uy = dy / L;

    // Titik di tepi layar (dengan margin) yang dilewati garis dari pusat ke kapal
    const tx = Math.abs(ux) > 1e-6 ? (cx - PENANDA_MARGIN) / Math.abs(ux) : Infinity;
    const ty = Math.abs(uy) > 1e-6 ? (cy - PENANDA_MARGIN) / Math.abs(uy) : Infinity;
    const t = Math.min(tx, ty);
    const px = cx + ux * t, py = cy + uy * t;

    const jarak = dist(kapal, { x: kamera.x, y: kamera.y });
    const teks = formatJarak(jarak);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(PENANDA_UKURAN, 0);
    ctx.lineTo(-PENANDA_UKURAN * 0.6, -PENANDA_UKURAN * 0.7);
    ctx.lineTo(-PENANDA_UKURAN * 0.6, PENANDA_UKURAN * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Teks diletakkan ke arah dalam layar dari panah
    ctx.save();
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(teks, px - ux * (PENANDA_UKURAN + 16), py - uy * (PENANDA_UKURAN + 16));
    ctx.restore();
}

function gambarHUD() {
    const baris = [];
    if (!fisika) {
        baris.push('Belum ada kapal. Tekan Pilih Kapal.');
    } else {
        const v = Math.hypot(kapal.vx, kapal.vy);
        const aktif = fisika.th.filter(t => t.t > 0.05).length;
        baris.push('Kapal: ' + kapal.namaDesain);
        baris.push('Massa: ' + Math.round(fisika.m / 1000).toLocaleString('id-ID') + ' ton');
        baris.push('Inersia: ' + (fisika.I / 1e9).toFixed(1) + ' x 10^9 kg·m²');
        baris.push('Torsi samping maks: ' + (fisika.tauSamping / 1e6).toFixed(1) + ' juta N·m');
        baris.push('Percepatan putar maks: ' + fisika.aPutar.toFixed(4) + ' rad/s²');
        baris.push('Laju putar tunak: ' + fisika.omegaFisika.toFixed(3) + ' rad/s');
        baris.push('Batas laju putar: ' + OMEGA_KENDALI.toFixed(3) + ' rad/s');
        baris.push('Ambang pita: ' + (ambangPitaRad() * 180 / Math.PI).toFixed(1) + '° / ' + tolSederhana().toFixed(0) + ' px');
        baris.push('Kecepatan: ' + v.toFixed(1) + ' m/s');
        baris.push('Laju putar: ' + kapal.w.toFixed(3) + ' rad/s');
        baris.push('Gaya dorong: ' + (Math.hypot(kapal.Fx, kapal.Fy) / 1e6).toFixed(2) + ' MN');
        baris.push('Daya: ' + (kapal.pDem / 1e9).toFixed(2) + ' / ' + (kapal.pAv / 1e9).toFixed(1) + ' GW');
        baris.push('Pendorong aktif: ' + aktif + ' / ' + fisika.th.length);
        baris.push('Nozzle utama: ' + fisika.nzUtama.toFixed(0) + ' px, samping: ' + fisika.nzSamping.toFixed(0) + ' px');
        baris.push('Suara: ' + Math.round(kapal.volSfx * 100) + '%');
        baris.push('Simpangan: ' + kapal.sim.toFixed(0) + ' px');
        if (kapal.target) {
            const proj = proyeksiDariSeg(kapal.seg);
            const sisa = proj ? sisaRute(proj) : dist(kapal, kapal.target);
            const selisihArah = Math.abs(sudutSelisih(kapal.target.th, kapal.th)) * 180 / Math.PI;
            const bp = batasProfilDi(proj);
            baris.push('Pita sisa: ' + sisa.toFixed(0) + ' px');
            baris.push('Segmen pita: ' + (proj ? proj.seg : '-') + ' dari ' + Math.max(0, kapal.rute.length - 2));
            baris.push('Mulai rem: ' + kapal.jarakRem.toFixed(0) + ' px sebelum tujuan');
            baris.push('Perlambatan teori: ' + kapal.aRemTeori.toFixed(2) + ' m/s²');
            baris.push('Perlambatan pakai: ' + kapal.aRemPakai.toFixed(2) + ' m/s²');
            baris.push('Batas hambatan: ' + kapal.vFisik.toFixed(1) + ' m/s');
            baris.push('Batas profil di sini: ' + (isFinite(bp) ? bp.toFixed(1) : '-') + ' m/s');
            baris.push('Kurva rem sekarang: ' + Math.sqrt(2 * kapal.aRemPakai * Math.max(0, sisa)).toFixed(1) + ' m/s');
            baris.push('Laju puncak profil: ' + kapal.vPuncak.toFixed(1) + ' m/s');
            baris.push('Mode: ' + kapal.mode);
            baris.push('Jarak tujuan: ' + dist(kapal, kapal.target).toFixed(0) + ' px (radius ' + tolRadius().toFixed(0) + ')');
            baris.push('Selisih arah: ' + selisihArah.toFixed(1) + '° (maks 5°)');
        }
        baris.push('Status: ' + (kapal.target ? 'menuju tujuan' : 'diam'));
        baris.push('Heading: ' + ((kapal.th * 180 / Math.PI + 360) % 360).toFixed(0) + '°');
    }
    baris.push('Kamera: ' + (kameraBebas ? 'bebas (geser)' : 'ikut kapal'));
    baris.push('Sentuh: ' + (pinch ? 'cubit' : (ptr ? ptr.aksi : '-')));
    baris.push('Titik rute: ' + kapal.rute.length);
    if (pesan && performance.now() < pesanSampai) baris.push(pesan);

    ctx.save();
    ctx.font = '13px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let lebar = 0;
    for (const t of baris) lebar = Math.max(lebar, ctx.measureText(t).width);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(6, 6, lebar + 12, baris.length * 17 + 8);
    ctx.fillStyle = '#fde68a';
    baris.forEach((t, k) => ctx.fillText(t, 12, 10 + k * 17));
    ctx.restore();
}

// Panel diagnosa: default mati agar tidak menutupi kapal
let panelAktif = false;
const btnPanel = document.getElementById('btn-panel');
if (btnPanel) {
    const perbarui = () => { btnPanel.textContent = panelAktif ? 'Panel: on' : 'Panel: off'; };
    btnPanel.addEventListener('click', () => { panelAktif = !panelAktif; perbarui(); });
    perbarui();
}


// Layer di WebGL (kapal-gl.js): latar, grid, jalur, bayangan, kapal, meriam, peluru, kilatan.
// Di atasnya Canvas 2D: tanda rem, bidikan, penanda tepi, dan HUD.
// Diagnostik: mengukur tiap bagian gambar untuk 3 frame pertama (catatDiag ada di kapal-gl.js)
let frameDiag2D = 0;
function ukurBagian2D(nama, fn) {
    if (frameDiag2D >= 3) return fn();
    const t = performance.now();
    fn();
    catatDiag('2D ' + nama, performance.now() - t, 'frame ' + frameDiag2D);
}
function gambar() {
    // Saklar diagnosis: kanvas 2D tidak digambar sama sekali, hanya WebGL
    if (window.lapis2DMati) { ukurBagian2D('GL', gambarGL); frameDiag2D++; return; }
    ukurBagian2D('bersih', () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); });
    ukurBagian2D('GL', gambarGL);
    const pratinjau = ptr && (ptr.aksi === 'rute' || ptr.aksi === 'sambung') && draftPts.length > 1;
    if (fisika && !pratinjau && kapal.target && kapal.rute.length >= 2) ukurBagian2D('tanda rem', gambarTandaRem);
    ukurBagian2D('bidikan', gambarBidikan);
    ukurBagian2D('penanda tepi', gambarPenandaTepi);
    if (panelAktif) ukurBagian2D('HUD', gambarHUD);
    frameDiag2D++;
}
