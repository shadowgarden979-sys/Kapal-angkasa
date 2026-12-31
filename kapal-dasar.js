// kapal-dasar.js | versi 1 | Konfigurasi dan status
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 1. KONFIGURASI
// ==========================================
const C = 16;                          // 1 sel = 16 px = 16 m
const AREA_DEF = 70;
const KG_SEL = 256000;                  // 1 sel = 256 ton (1 px = 1 m, sel 16x16 m = 256 m2 x 1 ton/m2)
const HAMBAT = 0.01;                   // hambatan linear, per detik
const HAMBAT_PUTAR = 0.01;             // hambatan putar, per detik
const V_E = 3000;                      // kecepatan semburan, m/s
const DAYA_SEL = 5.12e11;               // daya per sel inti, W (256 x 2e9, ikut skala massa)
const GAYA_UTAMA = 2.56e8;              // N per pendorong utama (256 x 1e6, ikut skala massa)
const GAYA_SAMPING = 42752000;          // N per pendorong samping (256 x 167000, ikut skala massa)
const KV = 0.2;                        // gain kecepatan saat jalan
const KV_REM = 1.0;                    // gain kecepatan saat mengerem (lebih kuat)
const KV_AKHIR = 1.0;                  // gain kecepatan di dekat titik henti
const KD = 1.5;                        // gain laju putar (torsi = I x KD x selisih laju putar)
const KPOS = 0.2;                      // kecepatan maks per px jarak ke titik henti (dekat titik)
const ZONA_AKHIR = 40;                 // px: di bawah jarak ini kendali berbasis jarak ke bayangan
const FAKTOR_REM = 0.8;                // pengaman untuk perlambatan teori (gerak lurus)
const FAKTOR_REM_PUTAR = 0.8;          // pengaman untuk perlambatan putar (rem sudut)
const SKALA_REM_AWAL = 0.6;            // perlambatan awal = 60% teori, sebelum diukur
const SKALA_REM_MIN = 0.2;             // perlambatan terukur tidak turun di bawah 20% teori
const ALPHA_UKUR = 0.1;                // kehalusan pengukuran perlambatan (0..1)
const MARGIN_REM = 1.1;                // jarak rem ditambah 10% sebagai margin
const LEWAT_V = 1.0;                   // m/s: di bawah ini kapal boleh berputar menuju bayangan setelah lewat tujuan
const TOL_RADIUS_PERSEN = 0.04;        // radius berhenti = 4% dari ukuran kotak kapal (AREA x C)
const TOL_SUDUT = 5 * Math.PI / 180;   // selisih arah maks saat berhenti (5 derajat)
const TOL_V = 0.2;                     // m/s: toleransi kecepatan saat dianggap diam
const TOL_W = 0.01;                    // rad/s: laju putar maks saat dianggap diam
const ROT_FAKTOR = 1;                  // pengali torsi, untuk mengatur putaran
const LOOK = 300;                      // jarak pandang pita, px dunia
const SEG_WINDOW = 8;
const JALUR_STEP = 6;
const SUB = 4;                         // substep fisika per frame
const ZOOM_MIN = 0.05, ZOOM_MAKS = 3, ZOOM_LANGKAH = 1.25;
const FILE_DAFTAR = 'daftar-kapal.json';
const ID_UTAMA = 'pendorong32x48';
const ID_SAMPING = 'samping16x16';
const NOZZLE_DEFAULT_PX = 16;          // lebar nozzle cadangan kalau pengukuran gagal (1 sel = 16 m)
const PROFIL_WINDOW = 150;             // px: jendela panjang lintasan untuk menghitung kelengkungan (profil kecepatan)
const API_SISI = 1;                    // px: api lebih sempit dari nozzle sebesar ini di tiap sisi (total 2 px)

// Animasi api: dihaluskan sesuai respons gaya dorong
const API_NAIK_DETIK = 0.04;           // waktu naik (detik) saat gaya bertambah
const API_TURUN_DETIK = 0.12;          // waktu turun (detik) saat gaya berkurang, api memendek cepat tapi tidak langsung hilang
const API_PANJANG_MIN = 0.3;           // panjang api saat intensitas nol (sebelum benar-benar padam), fraksi dari panjang penuh
const API_PUDAR_BATAS = 0.15;          // di bawah intensitas ini api mulai memudar
const API_AMBANG = 0.01;               // di bawah intensitas ini api tidak digambar

// Sheet api: 8 frame berjejer ke samping. Frame dipilih berdasarkan waktu, tiap pendorong beda fase.
const JUMLAH_FRAME = 8;
const API_FPS = 10;                    // frame per detik untuk animasi api
const FILE_API_UTAMA = 'animasiapipendorong.png';
const FRAME_W_UTAMA = 272;             // 2176 / 8
const FRAME_H_UTAMA = 724;
const FILE_API_SAMPING = 'animasiapipendorongsamping.png';
const FRAME_W_SAMPING = 128;           // 1024 / 8
const FRAME_H_SAMPING = 340;

// Suara pendorong: crossfade terjadwal dengan Web Audio API
const SFX_SRC = 'suara-pendorong.mp3';
const SFX_VOLUME_DASAR = 0.4;
const SFX_FADE_DETIK = 0.4;            // lama crossfade antara dua klip
const SFX_JEDA_TULIS = 0.3;            // jadwal klip berikutnya sejauh ini ke depan (detik)
const SFX_GAIN_WAKTU = 0.05;           // kehalusan perubahan volume (detik)
const FAKTOR_JARAK = 2;
const SFX_VOLUME_SAAT_BELOK = 0.85;
const SFX_DAYA_MIN = 0.02;             // di bawah fraksi daya ini suara diam
const SFX_UKURAN_PENUH = 0.6;          // ukuran kapal di layar (rasio terhadap sisi layar terpendek) saat volume penuh
const SFX_UKURAN_SENYAP = 0.1;         // di bawah rasio ini volume nol

// Sentuhan
const RADIUS_SENTUH_KAPAL = 80;        // px layar, sentuh di sini = kapal
const UJUNG_SENTUH = 90;               // px layar, sentuh di ujung rute = sambung
const GESER_MIN = 6;                   // px layar, lebih dari ini dianggap geser
const HOLD_MS = 250;                   // ms ditahan di kapal sebelum mode rute aktif

// Penanda tepi layar: panah ke arah kapal saat kapal di luar layar
const PENANDA_MARGIN = 36;             // px layar, jarak panah dari tepi layar
const PENANDA_UKURAN = 12;             // px layar, panjang panah

// Pita, bayangan, dan garis tepi
const LEBAR_PITA = AREA_DEF * C;       // 70 sel x 16 px = 1120 px, sesuai kanvas kruiser
const PITA_ALPHA = 0.22;
const BAYANGAN_ALPHA = 0.35;
const BAYANGAN_JARAK_DEKAT = 16;       // di bawah jarak ini bayangan tidak tampil
const BAYANGAN_JARAK_JAUH = 160;       // di atas jarak ini bayangan tampil penuh
const TEBAL_TEPI = 8;                  // px dunia, tebal garis tepi saat disorot

// Rute: pelebaran tikungan
const A_LATERAL = 2;                   // m/s², percepatan lateral maksimum saat belok
const AMBANG_BELOK = 0.3;              // rad (sekitar 17°), di bawah ini tidak dilengkungkan (tetap tajam)
const BUSUR_LANGKAH = 0.1;             // rad per titik busur
const FAKTOR_SUDUT = [
    { maks: 0.30, f: 0.9 },
    { maks: 0.79, f: 0.6 },
    { maks: Infinity, f: 0.45 }
];
// Ambang pita: sudut belok rute di bawah nilai ini dibuang (rute dianggap lurus).
// Nilai = fraksi lebar pita x lebar pita / jarak pandang. Lihat ambangPitaRad().
const AMBANG_PITA_FRAK = 0.02;         // 2% dari lebar pita = simpangan maks akibat sudut yang dibuang

// Batas jalur: lunak = mulai koreksi, keras = tepi pita
const KOREKSI_TEPI = 0.5;              // bagian dari setengah pita untuk batas lunak

// Laju putar desain maksimum kapal (rad/s). Batas ini dipakai bersama oleh kendali putar dan geometri belok.
// Kendali tidak akan berputar lebih cepat dari ini, dan pita serta profil tikungan dihitung dengan angka yang sama.
const JENIS_AKTIF = { omega: 0.05 };

const ASET = {
    kerangka: 'kerangkakruiser-384x528px.png',
    inti: 'intikruiser-384x528px.png',
    sel16x16: 'sel-16x16px.png',
    sel16x48: 'sel-16x48px.png',
    miringkiri16x48: 'selmiringkiri-16x48px.png',
    miringkanan16x48: 'selmiringkanan-16x48px.png',
    miringkiri32x96: 'selmiringkiri-32x96px.png',
    miringkanan32x96: 'selmiringkanan-32x96px.png',
    pendorong32x48: 'pendorong-32x48px.png',
    pendorong16x32: 'pendorong-16x32px.png',
    samping16x16: 'pendorongsamping-16x16px.png',
    alas96x96: 'alas-96x96px.png',
    rumah96x96: 'rumahlaras-96x96px.png',
    laras96x144: 'laras-96x144px.png',
    apiUtama: FILE_API_UTAMA,
    apiSamping: FILE_API_SAMPING
};
// Aset api tidak dipotong menjadi bentuk sel, jadi dilewati saat membaca bentuk
const ASET_API = ['apiUtama', 'apiSamping'];

// Meriam: alas adalah bagian sungguhan, rumah dan laras hanya tampilan (sama dengan tes build).
// dx, dy: posisi dalam sel relatif terhadap alas.
const MERIAM_ID = 'alas96x96';
const TAMPILAN_MERIAM = [
    { id: 'rumah96x96', dx: 0, dy: 0 },
    { id: 'laras96x144', dx: 0, dy: -3 }
];

// ==========================================
// 2. STATUS
// ==========================================
const canvas = document.getElementById('kanvas');
const ctx = canvas.getContext('2d');
let W = 0, H = 0;
const kamera = { x: 0, y: 0, s: 0.6 };
let kameraBebas = false;    // false: kamera mengikuti kapal. true: digeser pengguna
let kapalDisorot = false;   // garis tepi kapal dipertebal (diatur lewat tap)
let garisTepi = null;       // { img, x, y }: garis tepi kapal, dibuat sekali saat kapal dimuat
const gbr = {};
const bentuk = {};          // nama -> { rot[4], flip[4], fw, fh, minI, minJ }
let AREA = AREA_DEF;
let comps = [];             // { id, ox, oy, rot, flip, permanen }
let fisika = null;          // { m (kg), I, cmx, cmy, nInti, th[], remMax, dorongMaju, totalFmax, n, nzUtama, nzSamping, tauSamping, aPutar, omegaFisika }
// Batas laju putar yang dipakai kendali dan geometri belok:
// nilai terkecil antara laju putar tunak dari fisika kapal dan laju putar desain (JENIS_AKTIF.omega).
let OMEGA_KENDALI = JENIS_AKTIF.omega;
const kapal = {
    x: 0, y: 0, vx: 0, vy: 0, th: 0, w: 0,
    rute: [], seg: 0, target: null,
    namaDesain: '', Fx: 0, Fy: 0, pDem: 0, pAv: 0,
    sim: 0,                 // simpangan dari garis rute, px dunia (positif = kiri rute)
    belok: false,           // true saat sudut ke titik depan di atas AMBANG_BELOK
    mengerem: false,        // true saat fase rem aktif
    remPenuh: false,        // true saat rem penuh (kecepatan harus turun ke nol)
    mode: 'diam',           // 'diam' | 'jalan' | 'akhir' | 'rem' | 'tahan' | 'lewat'
    vPuncak: 0,             // laju puncak profil untuk rute ini (m/s)
    vFisik: 0,              // batas dari hambatan dan gaya dorong maju (m/s)
    profil: null,           // { vs[], s[], L, ... } profil kecepatan per titik rute
    aRemTeori: 0,           // perlambatan teori dari gaya rem terpasang (m/s²)
    aRemUkur: 0,            // perlambatan yang diukur dari kapal sebenarnya (m/s²), diperbarui saat rem
    aRemPakai: 0,           // perlambatan yang dipakai untuk rencana, dibatasi antara SKALA_REM_MIN dan teori
    jarakRem: 0,            // jarak rem rencana dari tujuan (px)
    titikMulaiRem: null,    // titik di pita tempat rem mulai, dihitung saat tujuan dipasang
    volSfx: 0               // volume suara yang sedang diminta, 0..1 (untuk HUD)
};
// Satu jari aktif. aksi: 'pan' | 'tunggu' (di kapal, belum ditahan) | 'rute' | 'sambung'
let ptr = null;
let draftPts = [];
let pesan = '', pesanSampai = 0;

// Semua jari yang sedang menyentuh layar: id -> posisi layar
const sentuhan = new Map();
// Status cubit zoom dua jari. null kalau tidak sedang cubit.
let pinch = null;

// Suara: Web Audio API. Dua klip saling menimpa dengan gain terjadwal, tanpa elemen <audio>.
let actx = null;            // AudioContext, dibuat saat sentuhan pertama
let gVol = null;            // gain utama suara, diatur dari daya pendorong dan jarak
let sfxData = null;         // berkas mp3 mentah (ArrayBuffer), dimuat saat halaman dibuka
let sfxBuf = null;          // hasil decode (AudioBuffer)
let sfxDekodeMulai = false; // agar decode hanya dipanggil sekali
let sfxJadwal = 0;          // waktu audio (detik) untuk mulai klip berikutnya
let sudahSentuh = false;    // suara hanya boleh mulai setelah ada sentuhan pertama

const kunci = (i, j) => i + ',' + j;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function sudutSelisih(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
}
// Arah hadap kapal: (sin th, -cos th), sama dengan canvas rotate(th)
function arahKe(dx, dy) { return Math.atan2(dx, -dy); }
function tampilPesan(t) { pesan = t; pesanSampai = performance.now() + 2500; }

// Radius berhenti: persentase dari ukuran kotak kapal, jadi ikut jenis kapal (AREA)
function tolRadius() {
    return AREA * C * TOL_RADIUS_PERSEN;
}

// Ambang pita dalam radian: sudut belok yang simpangannya di ujung jarak pandang masih di bawah AMBANG_PITA_FRAK lebar pita.
// Rumus: theta = f x W / L. Untuk kruiser: 0,02 x 1120 / 300 = 0,0747 rad (sekitar 4,3°).
function ambangPitaRad() {
    return AMBANG_PITA_FRAK * AREA * C / LOOK;
}

// Toleransi penyederhanaan jalur: 2% lebar pita (22 px untuk kruiser).
// Titik yang simpangannya dari garis penghubung di bawah nilai ini dibuang.
function tolSederhana() {
    return AMBANG_PITA_FRAK * AREA * C;
}

function ukuranUlang() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
}
const sx = x => (x - kamera.x) * kamera.s + W / 2;
const sy = y => (y - kamera.y) * kamera.s + H / 2;
const dariSX = v => (v - W / 2) / kamera.s + kamera.x;
const dariSY = v => (v - H / 2) / kamera.s + kamera.y;

