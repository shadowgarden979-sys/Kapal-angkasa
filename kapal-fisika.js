// kapal-fisika.js | versi 1 | Fisika massa, inersia, pendorong, dan langkah fisika
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 5. FISIKA: MASSA, INERSIA, DAN PENDORONG
// ==========================================
// Ukur lubang semburan dari piksel gambar pendorong yang sudah diputar dan dicerminkan.
// Posisi lubang = piksel aktif paling jauh searah semburan (relatif COM).
// Lebar nozzle = rentang seluruh piksel sprite yang tegak lurus semburan (bukan hanya baris ujung).
function ukurNozzle(c, cmx, cmy, ex, ey) {
    const s = sh(c);
    const cv = s.canvas;
    const fallback = {
        x: c.ox * C + cv.width / 2 - cmx,
        y: c.oy * C + cv.height / 2 - cmy,
        w: NOZZLE_DEFAULT_PX
    };
    if (!cv || cv.width === 0 || cv.height === 0) return fallback;

    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const pts = [];
    let best = -Infinity;
    for (let y = 0; y < cv.height; y++) {
        for (let x = 0; x < cv.width; x++) {
            if (d[(y * cv.width + x) * 4 + 3] === 0) continue;
            const px = x + 0.5, py = y + 0.5;
            const dot = px * ex + py * ey;
            if (dot > best) best = dot;
            pts.push([px, py, dot]);
        }
    }
    if (pts.length === 0) return fallback;

    // Posisi: rata-rata piksel dalam satu piksel dari titik paling jauh (ujung semburan)
    const ujung = pts.filter(p => p[2] >= best - 1);
    let sx0 = 0, sy0 = 0;
    for (const p of ujung) { sx0 += p[0]; sy0 += p[1]; }
    const cx = sx0 / ujung.length, cy = sy0 / ujung.length;

    // Lebar: rentang tegak lurus semburan, dari SELURUH piksel sprite
    const px0 = -ey, py0 = ex;
    let minP = Infinity, maksP = -Infinity;
    for (const p of pts) {
        const q = p[0] * px0 + p[1] * py0;
        if (q < minP) minP = q;
        if (q > maksP) maksP = q;
    }
    const lebar = Math.max(1, Math.round(maksP - minP + 1));

    return {
        x: c.ox * C + cx - cmx,
        y: c.oy * C + cy - cmy,
        w: lebar
    };
}

function hitungFisika() {
    const sel = new Map();
    for (const c of comps) for (const [i, j] of cellAbs(c)) sel.set(kunci(i, j), [i, j]);
    const n = sel.size;

    let sumX = 0, sumY = 0;
    for (const [i, j] of sel.values()) { sumX += (i + 0.5) * C; sumY += (j + 0.5) * C; }
    const cmx = sumX / n, cmy = sumY / n;

    let I = 0;
    for (const [i, j] of sel.values()) {
        const dx = (i + 0.5) * C - cmx, dy = (j + 0.5) * C - cmy;
        I += KG_SEL * (dx * dx + dy * dy);
    }

    const nInti = bentuk.inti.rot[0].cells.length;

    const th = [];
    for (const c of comps) {
        if (c.id !== ID_UTAMA && c.id !== ID_SAMPING) continue;
        const s = sh(c);
        const cx = (c.ox + s.w / 2) * C, cy = (c.oy + s.h / 2) * C;

        // Arah semburan di badan kapal. Utama: ke bawah. Samping: ke kanan saat rotasi 0.
        let ex = c.id === ID_UTAMA ? 0 : 1;
        let ey = c.id === ID_UTAMA ? 1 : 0;
        for (let r = 0; r < c.rot; r++) { const t = ex; ex = -ey; ey = t; }
        if (c.flip) ex = -ex;

        const lx = cx - cmx, ly = cy - cmy;
        const nz = ukurNozzle(c, cmx, cmy, ex, ey);
        th.push({
            tipe: c.id === ID_UTAMA ? 'utama' : 'samping',
            lx, ly,
            ex, ey,
            dx: -ex, dy: -ey,                     // arah dorong = berlawanan semburan
            ax: nz.x, ay: nz.y,                   // titik lubang semburan (hasil ukur piksel)
            nw: nz.w,                             // lebar nozzle (px = m)
            fmax: c.id === ID_UTAMA ? GAYA_UTAMA : GAYA_SAMPING,
            t: 0, wdx: 0, wdy: 0, wrx: 0, wry: 0, tq: 0,
            api: 0,                               // intensitas api yang sudah dihaluskan (0..1), hanya untuk tampilan
            fase: th.length * 3                   // beda fase frame api tiap pendorong supaya tidak serempak
        });
    }

    // Pendorong lawan arah: semburan menghadap ke depan (ke atas di badan kapal)
    const remMax = th.filter(t => t.ey < -0.7).reduce((s, t) => s + t.fmax, 0);
    // Pendorong maju: dorongan mengarah ke depan (ke atas di badan kapal)
    const dorongMaju = th.filter(t => t.dy < -0.7).reduce((s, t) => s + t.fmax, 0);
    // Total gaya maksimum semua pendorong, untuk menghitung fraksi daya suara
    const totalFmax = th.reduce((s, t) => s + t.fmax, 0);

    // Torsi maksimum pendorong samping: jumlah |lengan x gaya| tiap pendorong (batas atas, dalam N·m).
    // Lengan dihitung di badan kapal, jadi tidak berubah saat kapal berputar.
    const tauSamping = th
        .filter(t => t.tipe === 'samping')
        .reduce((s, t) => s + Math.abs(t.lx * t.dy - t.ly * t.dx) * t.fmax, 0);
    // Percepatan putar maksimum (rad/s²): torsi dibagi inersia. Dipakai untuk rem sudut.
    const aPutar = I > 0 ? tauSamping / I : 0;
    // Laju putar tunak: torsi dibagi hambatan putar (tanpa gaya lain), dalam rad/s.
    const omegaFisika = (I > 0 && tauSamping > 0) ? tauSamping / (I * HAMBAT_PUTAR) : 0;
    // Batas laju putar yang dipakai bersama oleh kendali dan geometri: yang terkecil dari fisika dan desain.
    OMEGA_KENDALI = (omegaFisika > 0 && isFinite(omegaFisika))
        ? Math.min(omegaFisika, JENIS_AKTIF.omega)
        : JENIS_AKTIF.omega;

    // Rata-rata lebar nozzle per tipe, untuk HUD
    const rataNw = tipe => {
        const a = th.filter(t => t.tipe === tipe);
        return a.length ? a.reduce((s, t) => s + t.nw, 0) / a.length : 0;
    };

    fisika = {
        m: n * KG_SEL, I, cmx, cmy, nInti, th, remMax, dorongMaju, totalFmax, n,
        nzUtama: rataNw('utama'),
        nzSamping: rataNw('samping'),
        tauSamping,
        aPutar,
        omegaFisika
    };
}

// Kecepatan belok untuk sudut tikungan tertentu, dipakai saat melengkungkan sudut rute (geometri).
// Memakai OMEGA_KENDALI, sama dengan laju putar yang dipakai kendali.
function kecepatanBelok(besarSudut) {
    const belokMaks = A_LATERAL / OMEGA_KENDALI;
    let f = FAKTOR_SUDUT[FAKTOR_SUDUT.length - 1].f;
    for (const t of FAKTOR_SUDUT) {
        if (besarSudut <= t.maks) { f = t.f; break; }
    }
    return belokMaks * f;
}

// Jari-jari belok dari kecepatan belok, dengan laju putar yang sama dengan kendali
function jariBelok(v) {
    return v / OMEGA_KENDALI;
}


// ==========================================
// 7. LANGKAH FISIKA
// ==========================================
function langkah(dt) {
    const f = fisika;
    const m = f.m, I = f.I;
    const cs = Math.cos(kapal.th), sn = Math.sin(kapal.th);
    const vSebelum = Math.hypot(kapal.vx, kapal.vy);

    for (const t of f.th) {
        t.wdx = t.dx * cs - t.dy * sn;  t.wdy = t.dx * sn + t.dy * cs;
        t.wrx = t.lx * cs - t.ly * sn;  t.wry = t.lx * sn + t.ly * cs;
        t.tq = t.wrx * t.wdy - t.wry * t.wdx;
    }

    const d = autopilot(m, I);
    alokasi(d.Fx, d.Fy, d.tau);

    // Batas daya dari inti reaktor
    const pDem = f.th.reduce((s, t) => s + t.t * t.fmax, 0) * V_E / 2;
    const pAv = f.nInti * DAYA_SEL;
    const sP = pDem > pAv ? pAv / pDem : 1;

    let Fx = 0, Fy = 0, tau = 0;
    for (const t of f.th) {
        t.t *= sP;
        const g = t.t * t.fmax;
        const gx = g * t.wdx, gy = g * t.wdy;
        Fx += gx; Fy += gy;
        tau += t.wrx * gy - t.wry * gx;
    }

    // Animasi api: intensitas mengejar gaya dorong riil (setelah batas daya), dengan waktu naik dan turun.
    // Hanya untuk tampilan; gaya dan gerak tidak dipengaruhi.
    for (const t of f.th) {
        const target = clamp(t.t, 0, 1);
        const tau_ = target > t.api ? API_NAIK_DETIK : API_TURUN_DETIK;
        t.api += (target - t.api) * (1 - Math.exp(-dt / tau_));
    }

    // Hambatan linear
    Fx -= HAMBAT * m * kapal.vx;
    Fy -= HAMBAT * m * kapal.vy;

    kapal.vx += Fx / m * dt;
    kapal.vy += Fy / m * dt;
    kapal.x += kapal.vx * dt;
    kapal.y += kapal.vy * dt;

    // Rotasi, dengan laju putar dibatasi oleh OMEGA_KENDALI
    const alpha = tau * ROT_FAKTOR / I - HAMBAT_PUTAR * kapal.w;
    kapal.w += alpha * dt;
    kapal.w = clamp(kapal.w, -OMEGA_KENDALI, OMEGA_KENDALI);
    kapal.th += kapal.w * dt;

    // Pengukuran perlambatan nyata saat rem penuh. Hasilnya dipakai untuk rencana berikutnya.
    if (kapal.remPenuh && dt > 0) {
        const vSesudah = Math.hypot(kapal.vx, kapal.vy);
        const aObs = (vSebelum - vSesudah) / dt;
        if (aObs > 0) {
            kapal.aRemUkur = (1 - ALPHA_UKUR) * kapal.aRemUkur + ALPHA_UKUR * aObs;
            kapal.aRemPakai = clamp(kapal.aRemUkur, SKALA_REM_MIN * kapal.aRemTeori, kapal.aRemTeori);
        }
    }

    kapal.Fx = Fx; kapal.Fy = Fy;
    kapal.pDem = pDem; kapal.pAv = pAv;
}

