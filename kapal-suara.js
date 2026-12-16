// kapal-suara.js | versi 1 | Suara pendorong
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 11. SUARA PENDORONG (Web Audio API)
// ==========================================
// Dua klip dijadwalkan lebih dulu dengan waktu audio yang presisi.
// Setiap klip punya amplop: naik di awal, turun di akhir. Klip berikutnya mulai sebelum klip sekarang selesai,
// jadi jumlah gainnya selalu 1 dan tidak ada jeda. Pergantian tidak bergantung pada frame gambar.
// Volume utama (gVol) mengikuti daya pendorong dan jarak, dengan pelunakan.

// Berkas mp3 dimuat saat halaman dibuka (tidak perlu sentuhan)
function ambilDataSfx() {
    fetch(SFX_SRC, { cache: 'force-cache' })
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(b => { sfxData = b; })
        .catch(err => tampilPesan('Suara gagal dimuat: ' + err.message));
}

// Dipanggil saat sentuhan pertama. AudioContext hanya boleh dibuka lewat gestur pengguna.
function siapAudio() {
    if (actx) {
        if (actx.state === 'suspended') actx.resume();
        return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { tampilPesan('Browser ini tidak mendukung Web Audio'); return; }
    actx = new AC();
    gVol = actx.createGain();
    gVol.gain.value = 0;
    gVol.connect(actx.destination);
    if (actx.state === 'suspended') actx.resume();
}

// Decode dilakukan sekali, setelah AudioContext dan berkas tersedia
function pastikanBuffer() {
    if (sfxBuf || sfxDekodeMulai || !actx || !sfxData) return;
    sfxDekodeMulai = true;
    actx.decodeAudioData(sfxData.slice(0))
        .then(b => {
            sfxBuf = b;
            sfxJadwal = actx.currentTime + 0.05;
        })
        .catch(err => tampilPesan('Suara gagal didekode: ' + err.message));
}

// Jadwalkan klip berikutnya sampai SFX_JEDA_TULIS ke depan
function jadwalkanKlip() {
    const D = sfxBuf.duration;
    const F = Math.min(SFX_FADE_DETIK, D / 3);
    // Kalau tertinggal (tab sempat tidak aktif), mulai ulang dari sekarang
    if (sfxJadwal < actx.currentTime) sfxJadwal = actx.currentTime + 0.05;

    while (sfxJadwal < actx.currentTime + SFX_JEDA_TULIS) {
        const s = sfxJadwal;
        const src = actx.createBufferSource();
        src.buffer = sfxBuf;
        const g = actx.createGain();
        g.gain.setValueAtTime(0, s);
        g.gain.linearRampToValueAtTime(1, s + F);
        g.gain.setValueAtTime(1, s + D - F);
        g.gain.linearRampToValueAtTime(0, s + D);
        src.connect(g);
        g.connect(gVol);
        src.start(s);
        src.stop(s + D + 0.05);
        src.onended = () => { src.disconnect(); g.disconnect(); };
        sfxJadwal = s + D - F;
    }
}

// ==========================================
// 11b. SUARA TEMBAKAN (satu klip, dimainkan tiap laras menembak)
// ==========================================
const SFX_TEMBAK_SRC = 'tembakan.mp3';
const SFX_TEMBAK_VOLUME = 0.8;
const SFX_TEMBAK_JEDA = 0.08;   // detik, batas minimum antar bunyi tembakan
let sfxTembakData = null, sfxTembakBuf = null, sfxTembakDekode = false, sfxTembakTerakhir = -1;

function ambilDataTembak() {
    fetch(SFX_TEMBAK_SRC, { cache: 'force-cache' })
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(b => { sfxTembakData = b; })
        .catch(err => tampilPesan('Suara tembakan gagal dimuat: ' + err.message));
}

function pastikanBufferTembak() {
    if (sfxTembakBuf || sfxTembakDekode || !actx || !sfxTembakData) return;
    sfxTembakDekode = true;
    actx.decodeAudioData(sfxTembakData.slice(0))
        .then(b => { sfxTembakBuf = b; })
        .catch(err => tampilPesan('Suara tembakan gagal didekode: ' + err.message));
}

// Dipanggil dari tembak(): klip langsung ke speaker, tidak lewat volume pendorong
function mainkanTembak() {
    if (!actx || !sfxTembakBuf) return;
    const sekarang = actx.currentTime;
    if (sekarang - sfxTembakTerakhir < SFX_TEMBAK_JEDA) return;
    sfxTembakTerakhir = sekarang;
    const src = actx.createBufferSource();
    src.buffer = sfxTembakBuf;
    const g = actx.createGain();
    g.gain.value = SFX_TEMBAK_VOLUME;
    src.connect(g);
    g.connect(actx.destination);
    src.start();
    src.onended = () => { src.disconnect(); g.disconnect(); };
}

ambilDataTembak();

function updateSuara() {
    pastikanBufferTembak();
    // Fraksi daya: gaya yang benar-benar dipakai dibagi total gaya maksimum semua pendorong
    let fraksiDaya = 0;
    if (fisika && fisika.totalFmax > 0) {
        fraksiDaya = clamp(fisika.th.reduce((s, t) => s + t.t * t.fmax, 0) / fisika.totalFmax, 0, 1);
    }
    const bisaBunyi = sudahSentuh && actx && fisika && fraksiDaya > SFX_DAYA_MIN;

    if (!actx || !gVol) { kapal.volSfx = 0; return; }
    pastikanBuffer();
    if (!sfxBuf) { kapal.volSfx = 0; return; }

    // Jarak dari kamera (sama seperti file 2)
    const ukuranMaks = LEBAR_PITA;
    const jarakMulai = ukuranMaks * FAKTOR_JARAK;
    const jarakDekat = ukuranMaks * 0.5;
    const jarakDunia = Math.hypot(kapal.x - kamera.x, kapal.y - kamera.y);
    const jarakLayar = jarakDunia * kamera.s;
    const faktorJarak = 1 - clamp((jarakLayar - jarakDekat) / (jarakMulai - jarakDekat), 0, 1);

    // Ukuran kapal di layar: mengikuti zoom dan ukuran jenis kapal (AREA)
    const ukuranKapalLayar = AREA * C * kamera.s;
    const rasio = ukuranKapalLayar / Math.min(W, H);
    const faktorUkuran = clamp((rasio - SFX_UKURAN_SENYAP) / (SFX_UKURAN_PENUH - SFX_UKURAN_SENYAP), 0, 1);

    const pengaliBelok = kapal.belok ? SFX_VOLUME_SAAT_BELOK : 1;

    const volTarget = bisaBunyi
        ? clamp(SFX_VOLUME_DASAR * fraksiDaya * faktorJarak * faktorUkuran * pengaliBelok, 0, 1)
        : 0;
    kapal.volSfx = volTarget;

    // Volume utama dilunakkan agar perubahan daya tidak terdengar patah
    gVol.gain.setTargetAtTime(volTarget, actx.currentTime, SFX_GAIN_WAKTU);

    jadwalkanKlip();
}

