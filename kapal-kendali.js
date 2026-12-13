// kapal-kendali.js | versi 1 | Rencana rute dan kendali gerak
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 6. RENCANA RUTE: PROFIL KECEPATAN DAN TITIK MULAI REM
// ==========================================
// Batas dari hambatan: gaya dorong maju dibagi hambatan linear. Daya inti juga ikut membatasi.
function batasHambatan() {
    const f = fisika;
    const tMaks = Math.min(f.dorongMaju, 2 * f.nInti * DAYA_SEL / V_E);
    return {
        vFisik: tMaks / (HAMBAT * f.m),
        aAcc: Math.max(0.05, FAKTOR_REM * tMaks / f.m)
    };
}

// Profil kecepatan untuk satu rute, dihitung sekali saat tujuan dipasang:
// 1. Batas tiap titik = min(batas hambatan, batas tikungan dari kelengkungan lintasan).
// 2. Maju: kapal mempercepat sebisanya dari kecepatan awal, tidak melewati batas tiap titik.
// 3. Mundur: dari tujuan (kecepatan 0), kecepatan dibatasi kemampuan rem.
// Hasil: kecepatan tertinggi di tiap titik yang tetap bisa berhenti tepat di tujuan.
function hitungProfil(list, v0, aRem) {
    const n = list.length;
    const { vFisik, aAcc } = batasHambatan();

    // Panjang lintasan sampai tiap titik
    const s = [0];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + dist(list[i - 1], list[i]));
    const L = s[n - 1];

    // Sudut belok di tiap titik rute
    const belok = new Array(n).fill(0);
    for (let j = 1; j < n - 1; j++) {
        const a1 = Math.atan2(list[j].y - list[j - 1].y, list[j].x - list[j - 1].x);
        const a2 = Math.atan2(list[j + 1].y - list[j].y, list[j + 1].x - list[j].x);
        belok[j] = Math.abs(sudutSelisih(a2, a1));
    }

    // Batas tikungan: kelengkungan = total belok dalam jendela PROFIL_WINDOW dibagi panjangnya.
    // Memakai OMEGA_KENDALI, sama dengan laju putar kendali.
    const batasTikung = new Array(n);
    for (let i = 0; i < n; i++) {
        const a = Math.max(0, s[i] - PROFIL_WINDOW), b = Math.min(L, s[i] + PROFIL_WINDOW);
        let jumlah = 0;
        for (let j = 0; j < n; j++) if (s[j] >= a && s[j] <= b) jumlah += belok[j];
        const panjang = b - a;
        const k = panjang > 1 ? jumlah / panjang : 0;
        let v = vFisik;
        if (k > 1e-6) v = Math.min(v, Math.sqrt(A_LATERAL / k), OMEGA_KENDALI / k);
        batasTikung[i] = v;
    }

    // Maju. Kecepatan awal dibatasi minimal LEWAT_V supaya kapal yang diam tetap bisa berangkat.
    const vf = new Array(n);
    vf[0] = Math.min(batasTikung[0], Math.max(v0, LEWAT_V));
    for (let i = 1; i < n; i++) {
        vf[i] = Math.min(batasTikung[i], Math.sqrt(vf[i - 1] * vf[i - 1] + 2 * aAcc * (s[i] - s[i - 1])));
    }

    // Mundur dari tujuan
    const vb = new Array(n);
    vb[n - 1] = 0;
    for (let i = n - 2; i >= 0; i--) {
        vb[i] = Math.min(vf[i], Math.sqrt(vb[i + 1] * vb[i + 1] + 2 * aRem * (s[i + 1] - s[i])));
    }

    // Titik mulai rem: titik pertama tempat batas rem mulai mengikat
    let jarakRem = 0;
    for (let i = 0; i < n; i++) {
        if (vb[i] < vf[i] - 1e-6) { jarakRem = L - s[i]; break; }
    }

    let vmaks = 0;
    for (const v of vb) if (v > vmaks) vmaks = v;

    return { vs: vb, s, L, vmaks, vFisik, aAcc, aRem, jarakRem };
}

// Batas profil di posisi proyeksi kapal (p = { seg, x, y }).
// Di dalam segmen, batas naik dari ujung awal dengan percepatan, lalu turun menuju ujung akhir
// mengikuti kurva rem. Hasilnya nilai terkecil dari dua batas itu.
function batasProfilDi(p) {
    const P = kapal.profil;
    if (!P || !p) return Infinity;
    const i = p.seg;
    if (i + 1 >= P.vs.length) return P.vs[P.vs.length - 1];
    const a = P.vs[i], b = P.vs[i + 1];
    const panjangSeg = P.s[i + 1] - P.s[i];
    const dari = Math.min(panjangSeg, dist(kapal.rute[i], p));   // jarak dari awal segmen
    const sisaSeg = Math.max(0, panjangSeg - dari);             // jarak ke akhir segmen
    const vNaik = Math.sqrt(a * a + 2 * P.aAcc * dari);
    const vTurun = Math.sqrt(b * b + 2 * P.aRem * sisaSeg);
    return Math.min(vNaik, vTurun);
}

// Titik di pita yang berjarak d dari titik akhir (dihitung mundur sepanjang rute)
function titikDariAkhir(list, d) {
    let sisa = 0;
    for (let i = list.length - 1; i > 0; i--) {
        const seg = dist(list[i - 1], list[i]);
        if (seg > 0 && sisa + seg >= d) {
            const t = (d - sisa) / seg;
            return {
                x: list[i].x + (list[i - 1].x - list[i].x) * t,
                y: list[i].y + (list[i - 1].y - list[i].y) * t
            };
        }
        sisa += seg;
    }
    return { x: list[0].x, y: list[0].y };
}

// Rencana perjalanan: dihitung sekali saat tujuan dipasang.
// Perlambatan dimulai dari nilai awal yang konservatif, lalu diperbarui dari pengukuran saat rem.
function hitungRencana(list) {
    const m = fisika.m;
    const aTeori = Math.max(0.05, FAKTOR_REM * fisika.remMax / m);
    const aAwal = Math.max(0.05, aTeori * SKALA_REM_AWAL);
    const v0 = Math.hypot(kapal.vx, kapal.vy);
    const P = hitungProfil(list, v0, aAwal);

    kapal.aRemTeori = aTeori;
    kapal.aRemUkur = aAwal;
    kapal.aRemPakai = aAwal;
    kapal.profil = P;
    kapal.vFisik = P.vFisik;
    kapal.vPuncak = P.vmaks;
    kapal.jarakRem = P.jarakRem;
    kapal.titikMulaiRem = titikDariAkhir(list, P.jarakRem);
}

// Panjang total sebuah daftar titik
function panjangDaftar(list) {
    let s = 0;
    for (let i = 0; i < list.length - 1; i++) s += dist(list[i], list[i + 1]);
    return s;
}

// Arah segmen pita di posisi proyeksi kapal (arah gerak yang diinginkan)
function arahSegmen(p) {
    const r = kapal.rute;
    const a = r[p.seg], b = r[p.seg + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.hypot(dx, dy) < 1) return kapal.th;
    return arahKe(dx, dy);
}

// Kendali gerak. Urutan keputusan:
// 1. Dalam radius: kendalikan posisi menuju pusat tujuan, dan luruskan arah ke bayangan.
// 2. Lewat tujuan: rem lurus dulu sampai pelan, baru berputar menuju bayangan.
// 3. Fase rem: mulai saat sisa pita sama dengan jarak rem terhitung dari kecepatan sekarang.
//    Kecepatan dibatasi kurva sqrt(2 · aRem · sisa) dan dipaksa turun, tanpa peduli arah kapal.
// 4. Jalan: ikuti pita, koreksi tepi, dan batasi kecepatan dengan profil fisika.
function autopilot(m, I) {
    const k = kapal;
    let hd = k.th, kv = KV;
    let vdx = 0, vdy = 0;      // kecepatan yang diinginkan (m/s), arah dunia
    k.sim = 0;
    k.belok = false;
    k.mengerem = false;
    k.remPenuh = false;

    if (k.target) {
        const proj = updateSeg();
        const dTarget = dist(k, k.target);
        const kecepatan = Math.hypot(k.vx, k.vy);
        const radius = tolRadius();
        const selisihArah = Math.abs(sudutSelisih(k.target.th, k.th));

        // Berhenti: posisi, kecepatan, arah, dan laju putar memenuhi toleransi
        if (dTarget <= radius && kecepatan <= TOL_V && selisihArah <= TOL_SUDUT && Math.abs(k.w) <= TOL_W) {
            k.target = null;
            k.rute = [];
            k.seg = 0;
            k.mode = 'diam';
            k.vPuncak = 0;
            k.vFisik = 0;
            k.profil = null;
            k.jarakRem = 0;
            k.titikMulaiRem = null;
            tampilPesan('Sampai di tujuan');
        } else {
            let sisa = dTarget, sim = 0;
            let arahPita = arahKe(k.target.x - k.x, k.target.y - k.y);
            if (proj) {
                sisa = sisaRute(proj);
                sim = simpanganDariRute(proj);
                arahPita = arahSegmen(proj);
            }
            k.sim = sim;

            const aR = k.aRemPakai;
            const vEnv = Math.sqrt(2 * aR * Math.max(0, sisa));
            const jarakRemNow = (kecepatan * kecepatan) / (2 * aR) * MARGIN_REM;
            const dalamRadius = dTarget <= radius;
            const lewat = sisa <= 0.5 && dTarget > radius;

            if (dalamRadius) {
                // Kendali posisi akhir: dorong menuju pusat tujuan, bukan hanya menahan
                k.mode = 'tahan';
                hd = k.target.th;
                kv = KV_AKHIR;
                const vPos = Math.min(KPOS * dTarget, Math.sqrt(2 * aR * dTarget));
                if (dTarget > 1e-6) {
                    vdx = (k.target.x - k.x) / dTarget * vPos;
                    vdy = (k.target.y - k.y) / dTarget * vPos;
                }
            } else if (lewat) {
                k.mode = 'lewat';
                if (kecepatan > LEWAT_V) {
                    // Rem lurus ke arah gerak sekarang. Heading tidak dipindah ke bayangan dulu.
                    hd = arahKe(k.vx, k.vy);
                    k.remPenuh = true;
                    kv = KV_REM;
                } else {
                    hd = arahKe(k.target.x - k.x, k.target.y - k.y);
                    const vT = Math.min(KPOS * dTarget, LEWAT_V);
                    vdx = Math.sin(hd) * vT; vdy = -Math.cos(hd) * vT;
                    kv = KV_AKHIR;
                }
            } else if (sisa <= jarakRemNow || kecepatan > vEnv + 0.5) {
                k.mode = 'rem';
                k.mengerem = true;
                hd = arahPita;
                kv = KV_REM;
                if (kecepatan > vEnv) {
                    k.remPenuh = true;      // di atas kurva: rem penuh, kecepatan dipaksa turun
                } else {
                    vdx = Math.sin(hd) * vEnv; vdy = -Math.cos(hd) * vEnv;
                }
            } else if (sisa <= ZONA_AKHIR) {
                k.mode = 'akhir';
                hd = arahKe(k.target.x - k.x, k.target.y - k.y);
                const vT = Math.min(vEnv, KPOS * dTarget);
                vdx = Math.sin(hd) * vT; vdy = -Math.cos(hd) * vT;
                kv = kecepatan > vT ? KV_REM : KV_AKHIR;
            } else {
                k.mode = 'jalan';
                const tp = proj ? titikDepan(proj, LOOK) : { x: k.target.x, y: k.target.y };
                hd = arahKe(tp.x - k.x, tp.y - k.y);

                // Koreksi tepi lunak: mulai menggeser arah kembali ke rute
                if (proj) {
                    const batasLunak = (LEBAR_PITA / 2) * KOREKSI_TEPI;
                    const batasKeras = LEBAR_PITA / 2;
                    const lewatTepi = Math.abs(sim) - batasLunak;
                    if (lewatTepi > 0) {
                        const porsi = clamp(lewatTepi / (batasKeras - batasLunak), 0, 1);
                        hd += (sim > 0 ? -1 : 1) * porsi * AMBANG_BELOK;
                    }
                }

                const besarErr = Math.abs(sudutSelisih(hd, k.th));
                k.belok = besarErr > AMBANG_BELOK;

                // Kecepatan = batas profil fisika di titik ini, dan kurva rem
                let vT = batasProfilDi(proj);
                if (proj && Math.abs(sim) > LEBAR_PITA / 2) vT = Math.min(vT, kecepatanBelok(Math.PI / 2));
                vT = Math.min(vT, vEnv);
                vdx = Math.sin(hd) * vT; vdy = -Math.cos(hd) * vT;
                kv = kecepatan > vT ? KV_REM : KV;
            }
        }
    }

    const e = sudutSelisih(hd, k.th);

    // Gaya menuju kecepatan yang diinginkan. Saat rem penuh, vdx/vdy = 0: gaya melawan kecepatan kapal.
    const Fx = m * kv * (vdx - k.vx) + HAMBAT * m * k.vx;
    const Fy = m * kv * (vdy - k.vy) + HAMBAT * m * k.vy;

    // Rem sudut: laju putar yang diinginkan mengikuti sisa sudut, seperti kurva rem jalur.
    // ω = √(2 · aPutar · |e|) · faktor pengaman. Dibatasi OMEGA_KENDALI (laju putar desain).
    const aP = fisika.aPutar;
    const wRem = Math.sqrt(2 * aP * Math.abs(e)) * FAKTOR_REM_PUTAR;
    const wDes = Math.sign(e) * Math.min(wRem, OMEGA_KENDALI);

    // Torsi yang diminta dibatasi ke torsi pendorong samping yang tersedia, supaya tidak menumpuk (windup)
    const tauMaks = fisika.tauSamping;
    const tau = clamp(I * KD * (wDes - k.w), -tauMaks, tauMaks);
    return { Fx, Fy, tau };
}

// Alokasi terpadu (dari patch): memilih kombinasi pendorong yang paling mendekati
// tiga permintaan sekaligus, yaitu gaya X, gaya Y, dan torsi, dengan batas 0..1 per pendorong.
function alokasi(Fx, Fy, tau) {
    const th = fisika.th;
    for (const t of th) t.t = 0;
    if (th.length === 0) return;

    // Torsi dinormalisasi menjadi satuan gaya memakai panjang karakteristik kapal
    const L = Math.max(C, AREA * C * 0.25);
    const target = [Fx, Fy, tau / L];

    // Kontribusi setiap pendorong terhadap gaya X, gaya Y, dan torsi
    const kolom = th.map(t => [
        t.wdx * t.fmax,
        t.wdy * t.fmax,
        t.tq * t.fmax / L
    ]);
    const norm = kolom.map(c => c[0] * c[0] + c[1] * c[1] + c[2] * c[2]);

    // Residual = target - kontribusi yang sudah dialokasikan
    const residual = [...target];

    // Coordinate descent dengan batas keluaran 0..1 per pendorong
    const MAKS_ITERASI = 100;
    const TOL_DELTA = 1e-6;

    for (let iter = 0; iter < MAKS_ITERASI; iter++) {
        let deltaMaks = 0;

        for (let i = 0; i < th.length; i++) {
            if (norm[i] < 1e-12) continue;

            const c = kolom[i];
            const lama = th[i].t;

            const koreksi = (
                c[0] * residual[0] +
                c[1] * residual[1] +
                c[2] * residual[2]
            ) / norm[i];

            const baru = clamp(lama + koreksi, 0, 1);
            const delta = baru - lama;

            if (Math.abs(delta) < 1e-12) continue;

            th[i].t = baru;

            residual[0] -= c[0] * delta;
            residual[1] -= c[1] * delta;
            residual[2] -= c[2] * delta;

            deltaMaks = Math.max(deltaMaks, Math.abs(delta));
        }

        if (deltaMaks < TOL_DELTA) break;
    }
}

