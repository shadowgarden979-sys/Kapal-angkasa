// kapal-ui.js | versi 1 | Daftar, modal, input, dan loop
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 12. DAFTAR DAN MODAL
// ==========================================
function bacaDaftar() {
    if (location.protocol === 'file:') return Promise.resolve({ kind: 'file' });
    return fetch(FILE_DAFTAR, { cache: 'no-store' })
        .then(r => {
            if (r.status === 404) return { kind: 'tidak_ada' };
            if (!r.ok) return { kind: 'http', status: r.status };
            return r.text().then(t => {
                let o;
                try { o = JSON.parse(t); } catch (e) { return { kind: 'json' }; }
                if (!o || !Array.isArray(o.desain)) return { kind: 'format' };
                return { kind: 'ok', desain: o.desain };
            });
        })
        .catch(() => ({ kind: 'offline' }));
}

function pesanDaftar(h) {
    switch (h.kind) {
        case 'file': return 'Game dibuka dari file di HP. Buka lewat link GitHub Pages.';
        case 'offline': return 'Daftar tidak bisa dibaca. Cek koneksi.';
        case 'tidak_ada': return FILE_DAFTAR + ' belum ada di repo.';
        case 'json': return FILE_DAFTAR + ' rusak: bukan JSON yang valid.';
        case 'format': return 'Format daftar tidak sesuai: harus ada kunci "desain".';
        case 'http': return 'Gagal membaca daftar (HTTP ' + h.status + ').';
        default: return '';
    }
}

const modal = document.getElementById('modal');
const modalIsi = document.getElementById('modal-isi');
function bukaModal(isi) {
    modalIsi.innerHTML = '';
    modalIsi.appendChild(isi);
    modal.classList.remove('sembunyi');
}
function tutupModal() { modal.classList.add('sembunyi'); }
function tombol(label, fn) {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
}
function paragraf(t) {
    const p = document.createElement('p');
    p.textContent = t;
    p.style.margin = '0';
    return p;
}
modal.addEventListener('click', e => { if (e.target === modal) tutupModal(); });

function bukaPilihKapal() {
    const k = document.createElement('div');
    k.className = 'kolom';
    k.appendChild(paragraf('Memuat daftar...'));
    bukaModal(k);
    bacaDaftar().then(h => {
        k.innerHTML = '';
        if (h.kind !== 'ok') {
            k.appendChild(paragraf(pesanDaftar(h)));
        } else {
            const daftar = h.desain.filter(d => d && d.versi === 2 && d.tema === 'kruiser');
            if (daftar.length === 0) k.appendChild(paragraf('Belum ada desain kruiser di ' + FILE_DAFTAR + '.'));
            for (const d of daftar) {
                k.appendChild(tombol(d.nama || '(tanpa nama)', () => { tutupModal(); muatDesain(d); }));
            }
        }
        k.appendChild(tombol('Tutup', tutupModal));
    });
}

function muatDesain(d) {
    const hasil = bentukDariDesain(d);
    if (hasil.list.length === 0) { tampilPesan('Desain kosong atau tidak valid'); return; }
    comps = hasil.list;
    hitungFisika();
    buatGarisTepi();
    kapal.x = fisika.cmx;
    kapal.y = fisika.cmy;
    kapal.vx = 0; kapal.vy = 0; kapal.th = 0; kapal.w = 0;
    resetGerak();
    kapal.namaDesain = d.nama || '';
    kapal.Fx = 0; kapal.Fy = 0;
    kapal.pDem = 0; kapal.pAv = fisika.nInti * DAYA_SEL;
    kapal.sim = 0;
    kapal.volSfx = 0;
    kameraBebas = false;   // kapal baru dimuat: kamera kembali mengikuti kapal
    kapalDisorot = false;
    tampilPesan('Dimuat ' + comps.length + ' bagian' + (hasil.galat ? ', ' + hasil.galat + ' dilewati' : ''));
}

// ==========================================
// 13. INPUT
// ==========================================
// Satu jari: geser kamera, tap kapal untuk sorot, tahan lalu seret untuk rute.
// Dua jari: cubit untuk zoom. Rute yang sedang digambar dibatalkan saat jari kedua masuk.

// Mulai cubit dari dua jari yang sedang menyentuh layar
function mulaiCubit() {
    if (ptr) {
        clearTimeout(ptr.timer);
        draftPts = [];
        ptr = null;
    }
    const [a, b] = [...sentuhan.values()];
    const tengah = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    pinch = {
        jarak0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
        zoom0: kamera.s,
        tengah0: tengah,
        // Titik dunia di bawah tengah dua jari saat cubit dimulai. Titik ini tetap di tempatnya.
        dunia: { x: dariSX(tengah.x), y: dariSY(tengah.y) }
    };
    kameraBebas = true;
    kapalDisorot = false;
}

canvas.addEventListener('pointerdown', aman('pointerdown', e => {
    e.preventDefault();
    sudahSentuh = true;
    siapAudio();   // harus di dalam gestur pengguna
    const p = posisi(e);
    sentuhan.set(e.pointerId, p);
    canvas.setPointerCapture(e.pointerId);

    // Jari kedua masuk: mulai cubit. Jari ketiga dan seterusnya diabaikan.
    if (sentuhan.size === 2) { mulaiCubit(); return; }
    if (sentuhan.size > 2 || pinch) return;
    if (ptr) return;

    const pt = { id: e.pointerId, sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false, aksi: 'pan', timer: null };
    ptr = pt;

    if (dekatBidik(p)) {
        // Ikon crosshair: seret untuk menggeser bidikan, kamera tidak ikut bergerak
        pt.aksi = 'bidik';
        setBidikDariLayar(p);
    } else if (fisika && dekatUjung(p)) {
        // Ujung rute: seret langsung untuk menyambung, tanpa tahan
        pt.aksi = 'sambung';
        draftPts = [{ x: kapal.target.x, y: kapal.target.y }];
    } else if (fisika && dekatKapal(p)) {
        // Kapal: tap = sorot. Tahan HOLD_MS lalu seret = gambar rute.
        pt.aksi = 'tunggu';
        pt.timer = setTimeout(() => {
            if (ptr === pt && pt.aksi === 'tunggu') {
                pt.aksi = 'rute';
                draftPts = [{ x: kapal.x, y: kapal.y }];
                tampilPesan('Seret ke tujuan');
            }
        }, HOLD_MS);
    }
    // Selain itu: pan
}));

canvas.addEventListener('pointermove', aman('pointermove', e => {
    if (sentuhan.has(e.pointerId)) sentuhan.set(e.pointerId, posisi(e));
    e.preventDefault();

    // Cubit: jarak dua jari menentukan zoom. Titik dunia di tengah awal tetap di tempatnya.
    if (pinch) {
        if (sentuhan.size < 2) return;
        const [a, b] = [...sentuhan.values()];
        const jarak = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        kamera.s = clamp(pinch.zoom0 * jarak / pinch.jarak0, ZOOM_MIN, ZOOM_MAKS);
        kamera.x = pinch.dunia.x - (pinch.tengah0.x - W / 2) / kamera.s;
        kamera.y = pinch.dunia.y - (pinch.tengah0.y - H / 2) / kamera.s;
        return;
    }

    if (!ptr || ptr.id !== e.pointerId) return;
    const p = posisi(e);
    const dx = p.x - ptr.lx, dy = p.y - ptr.ly;

    if (!ptr.moved && Math.hypot(p.x - ptr.sx, p.y - ptr.sy) > GESER_MIN) {
        ptr.moved = true;
        if (ptr.aksi === 'tunggu') {
            // Digeser sebelum ditahan: dianggap geser kamera, bukan rute
            clearTimeout(ptr.timer);
            ptr.aksi = 'pan';
            kapalDisorot = false;
        }
        if (ptr.aksi === 'pan') kameraBebas = true;
    }

    if (ptr.aksi === 'pan') {
        kamera.x -= dx / kamera.s;
        kamera.y -= dy / kamera.s;
    } else if (ptr.aksi === 'bidik') {
        setBidikDariLayar(p);
    } else if (ptr.aksi === 'rute' || ptr.aksi === 'sambung') {
        const w = { x: dariSX(p.x), y: dariSY(p.y) };
        const last = draftPts[draftPts.length - 1];
        if (Math.hypot(w.x - last.x, w.y - last.y) >= JALUR_STEP / kamera.s) draftPts.push(w);
    }
    ptr.lx = p.x; ptr.ly = p.y;
}));

canvas.addEventListener('pointerup', aman('pointerup', e => {
    sentuhan.delete(e.pointerId);
    // Saat cubit, jari yang tersisa tidak melakukan apa-apa sampai diangkat
    if (pinch) {
        if (sentuhan.size < 2) pinch = null;
        return;
    }
    if (!ptr || ptr.id !== e.pointerId) return;
    clearTimeout(ptr.timer);
    if (ptr.aksi === 'tunggu') {
        // Tap singkat di kapal: nyalakan atau matikan sorot
        if (!ptr.moved) {
            kapalDisorot = !kapalDisorot;
            tampilPesan(kapalDisorot ? 'Kapal disorot' : 'Sorotan dilepas');
        }
    } else if (ptr.aksi === 'rute' || ptr.aksi === 'sambung') {
        if (draftPts.length >= 2) kunciJalur();
    } else if (ptr.aksi === 'pan') {
        // Tap di area kosong: lepas sorot
        if (!ptr.moved) kapalDisorot = false;
    }
    draftPts = [];
    ptr = null;
}));

canvas.addEventListener('pointercancel', aman('pointercancel', e => {
    sentuhan.delete(e.pointerId);
    if (pinch) {
        if (sentuhan.size < 2) pinch = null;
        return;
    }
    if (ptr && ptr.id === e.pointerId) {
        clearTimeout(ptr.timer);
        ptr = null;
        draftPts = [];
    }
}));

canvas.addEventListener('wheel', e => {
    e.preventDefault();
    kamera.s = clamp(kamera.s * (e.deltaY < 0 ? ZOOM_LANGKAH : 1 / ZOOM_LANGKAH), ZOOM_MIN, ZOOM_MAKS);
}, { passive: false });

document.getElementById('btn-pilih').addEventListener('click', bukaPilihKapal);
document.getElementById('btn-berhenti').addEventListener('click', () => {
    resetGerak();
    tampilPesan('Berhenti');
});
document.getElementById('btn-pusat').addEventListener('click', pusatKamera);
document.getElementById('btn-zin').addEventListener('click', () => {
    kamera.s = clamp(kamera.s * ZOOM_LANGKAH, ZOOM_MIN, ZOOM_MAKS);
});
document.getElementById('btn-zout').addEventListener('click', () => {
    kamera.s = clamp(kamera.s / ZOOM_LANGKAH, ZOOM_MIN, ZOOM_MAKS);
});

// ==========================================
// 14. LOOP DAN MULAI
// ==========================================
let terakhir = performance.now();
function loop(now) {
    const dt = Math.min(0.05, (now - terakhir) / 1000);
    terakhir = now;
    if (fisika) for (let i = 0; i < SUB; i++) langkah(dt / SUB);
    if (!kameraBebas) {
        kamera.x = kapal.x;
        kamera.y = kapal.y;
    }
    if (fisika) updateMeriam(dt);
    gambar();
    try { updateSuara(); } catch (err) { tampilPesan('Error suara: ' + err.message); }
    requestAnimationFrame(loop);
}

// Pembantu error: tidak mengubah logika, hanya mencegah satu error menghentikan loop
function aman(lokasi, fn) {
    return e => { try { fn(e); } catch (err) { tampilPesan('Error ' + lokasi + ': ' + err.message); } };
}
function posisi(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
}

ukuranUlang();
window.addEventListener('resize', ukuranUlang);

muatAset().then(() => {
    for (const k of Object.keys(ASET)) {
        if (ASET_API.includes(k)) continue;
        bentuk[k] = bacaBentuk(gbr[k]);
    }
    const galatApi = [
        cekSheet(gbr.apiUtama, FRAME_W_UTAMA, FRAME_H_UTAMA, 'Sheet utama'),
        cekSheet(gbr.apiSamping, FRAME_W_SAMPING, FRAME_H_SAMPING, 'Sheet samping')
    ].filter(Boolean).join('; ');
    ambilDataSfx();
    tampilPesan(galatApi || 'Tekan Pilih Kapal');
    requestAnimationFrame(loop);
}).catch(err => {
    tampilPesan('Gagal memuat aset: ' + err.message);
    requestAnimationFrame(loop);
});
