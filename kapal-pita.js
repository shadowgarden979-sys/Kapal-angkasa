// kapal-pita.js | versi 1 | Pita jalur dan penyederhanaan
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 8. PITA (JALUR) DAN PENYEDERHANAAN
// ==========================================
function jarakKeSegmen(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

// Penyederhanaan jalur: titik jitter (simpangan di bawah tolSederhana) dibuang.
function sederhanakan(pts) {
    if (pts.length <= 2) return pts.map(p => ({ x: p.x, y: p.y }));
    const tol = tolSederhana();
    const out = [{ x: pts[0].x, y: pts[0].y }];
    let anchor = 0;
    for (let k = 2; k < pts.length; k++) {
        let ok = true;
        for (let m = anchor + 1; m < k; m++) {
            if (jarakKeSegmen(pts[m], pts[anchor], pts[k]) > tol) { ok = false; break; }
        }
        if (!ok) { anchor = k - 1; out.push({ x: pts[anchor].x, y: pts[anchor].y }); }
    }
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
    return out;
}

// Geometri satu sudut rute: A -> P -> B. Null kalau tidak bisa dihitung.
function geometriTikungan(A, P, B) {
    const d1 = { x: A.x - P.x, y: A.y - P.y };
    const d2 = { x: B.x - P.x, y: B.y - P.y };
    const l1 = Math.hypot(d1.x, d1.y), l2 = Math.hypot(d2.x, d2.y);
    if (l1 < 1 || l2 < 1) return null;
    const u1 = { x: d1.x / l1, y: d1.y / l1 };
    const u2 = { x: d2.x / l2, y: d2.y / l2 };
    const cosA = clamp(u1.x * u2.x + u1.y * u2.y, -1, 1);
    const sudut = Math.acos(cosA);
    const bis = { x: u1.x + u2.x, y: u1.y + u2.y };
    const lb = Math.hypot(bis.x, bis.y);
    if (lb < 1e-6) return null;
    return { u1, u2, l1, l2, sudut, belok: Math.PI - sudut, bis: { x: bis.x / lb, y: bis.y / lb } };
}

// Lengkung untuk sudut P. Null kalau lengkung memakai lebih dari setengah panjang salah satu segmen.
// Aturan setengah segmen: dua lengkung yang berbagi satu segmen tidak akan saling menimpa.
function busurDariGeometri(P, g) {
    const v = kecepatanBelok(g.belok);
    const R = jariBelok(v);
    const jarakTangen = R / Math.tan(g.sudut / 2);
    if (jarakTangen > 0.5 * Math.min(g.l1, g.l2)) return null;

    const T1 = { x: P.x + g.u1.x * jarakTangen, y: P.y + g.u1.y * jarakTangen };
    const T2 = { x: P.x + g.u2.x * jarakTangen, y: P.y + g.u2.y * jarakTangen };
    const jarakPusat = R / Math.sin(g.sudut / 2);
    const C0 = { x: P.x + g.bis.x * jarakPusat, y: P.y + g.bis.y * jarakPusat };
    const a1 = Math.atan2(T1.y - C0.y, T1.x - C0.x);
    const a2 = Math.atan2(T2.y - C0.y, T2.x - C0.x);
    const da = sudutSelisih(a2, a1);
    const titik = [];
    const n = Math.max(2, Math.ceil(Math.abs(da) / BUSUR_LANGKAH));
    for (let i = 0; i <= n; i++) {
        const a = a1 + da * (i / n);
        titik.push({ x: C0.x + R * Math.cos(a), y: C0.y + R * Math.sin(a) });
    }
    return { T1, T2, titik };
}

// Lintasan tikungan: setiap titik sudut diproses berurutan.
// - Sudut di bawah ambang pita dibuang (rute lurus melewatinya).
// - Sudut di bawah AMBANG_BELOK dibiarkan tajam.
// - Sudut lain dilengkungkan jika lengkungnya muat dalam setengah segmen.
// - Kalau tidak muat, sudut dibiarkan tajam. Titik tidak lagi digeser keluar, jadi tidak ada lonjakan.
function lebarkanTikungan(pts) {
    if (pts.length < 3) return pts;
    const ambangBuang = ambangPitaRad();
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
        const A = pts[i - 1], P = pts[i], B = pts[i + 1];
        const g = geometriTikungan(A, P, B);
        if (!g) { out.push(P); continue; }                       // tidak bisa dihitung: dibiarkan
        if (g.belok < ambangBuang) continue;                     // sudut sangat kecil: dibuang
        if (g.belok < AMBANG_BELOK) { out.push(P); continue; }   // belok kecil: tetap tajam
        const busur = busurDariGeometri(P, g);
        if (!busur) { out.push(P); continue; }                   // tidak muat: tetap tajam
        out.push(busur.T1, ...busur.titik.slice(1, -1), busur.T2);
    }
    out.push(pts[pts.length - 1]);
    return out;
}

function proyeksiDariSeg(fromSeg) {
    const r = kapal.rute;
    if (r.length < 2) return null;
    let best = null;
    const hi = Math.min(r.length - 2, fromSeg + SEG_WINDOW);
    for (let i = fromSeg; i <= hi; i++) {
        const a = r[i], b = r[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const L2 = dx * dx + dy * dy;
        let t = L2 > 0 ? ((kapal.x - a.x) * dx + (kapal.y - a.y) * dy) / L2 : 0;
        t = clamp(t, 0, 1);
        const px = a.x + dx * t, py = a.y + dy * t;
        const d = Math.hypot(kapal.x - px, kapal.y - py);
        if (!best || d < best.d) best = { seg: i, x: px, y: py, d };
    }
    return best;
}

// Simpangan tegak lurus dari garis rute. Positif = ke kiri arah rute.
function simpanganDariRute(p) {
    const r = kapal.rute;
    const a = r[p.seg], b = r[p.seg + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const L = Math.hypot(dx, dy);
    if (L < 1) return 0;
    const nx = -dy / L, ny = dx / L;
    return (kapal.x - p.x) * nx + (kapal.y - p.y) * ny;
}

function updateSeg() {
    const p = proyeksiDariSeg(kapal.seg);
    if (p) kapal.seg = p.seg;
    return p;
}

function sisaRuteDepan() {
    const r = kapal.rute;
    if (r.length < 2) return [];
    const p = proyeksiDariSeg(kapal.seg);
    if (!p) return [];
    return [{ x: p.x, y: p.y }, ...r.slice(p.seg + 1)];
}

// Panjang pita yang tersisa dari posisi proyeksi kapal sampai titik terakhir
function sisaRute(p) {
    const r = kapal.rute;
    let s = dist(p, r[p.seg + 1]);
    for (let i = p.seg + 1; i < r.length - 1; i++) s += dist(r[i], r[i + 1]);
    return s;
}

function titikDepan(p, jarak) {
    const r = kapal.rute;
    let prev = { x: p.x, y: p.y }, acc = 0;
    for (let i = p.seg + 1; i < r.length; i++) {
        const seg = dist(prev, r[i]);
        if (seg > 0 && acc + seg >= jarak) {
            const t = (jarak - acc) / seg;
            return { x: prev.x + (r[i].x - prev.x) * t, y: prev.y + (r[i].y - prev.y) * t };
        }
        acc += seg;
        prev = r[i];
    }
    return r[r.length - 1];
}

// Daftar titik yang sedang digambar. Saat menyambung, bagian rute lama ikut di depannya.
function previewList() {
    if (ptr && ptr.aksi === 'sambung') return [...sisaRuteDepan(), ...draftPts.slice(1)];
    return draftPts;
}

// Pasang rute: sederhanakan, lalu lebarkan tikungan. Tujuan = titik terakhir, dengan arah hadap.
// Rencana perjalanan (profil kecepatan, titik mulai rem) dihitung di sini.
function kunciJalur() {
    let list = sederhanakan(previewList());
    if (list.length < 2) return;
    const akhir = list[list.length - 1];
    const prev = list[list.length - 2];
    list = lebarkanTikungan(list);
    kapal.rute = list;
    kapal.seg = 0;
    kapal.target = { x: akhir.x, y: akhir.y, th: arahKe(akhir.x - prev.x, akhir.y - prev.y) };
    if (fisika) hitungRencana(list);
    tampilPesan('Tujuan dipasang');
}

function resetGerak() {
    kapal.target = null;
    kapal.rute = [];
    kapal.seg = 0;
    kapal.mengerem = false;
    kapal.remPenuh = false;
    kapal.mode = 'diam';
    kapal.vPuncak = 0;
    kapal.vFisik = 0;
    kapal.profil = null;
    kapal.aRemTeori = 0;
    kapal.aRemUkur = 0;
    kapal.aRemPakai = 0;
    kapal.jarakRem = 0;
    kapal.titikMulaiRem = null;
}

