// Ukuran peluru dalam meter dunia, jadi ikut zoom (ukuran layar = meter x zoom).
// kapal-peluru.js | versi 6 | Peluru: data tembak dan umur. Posisi dihitung di GPU (kapal-gl.js).
// Satuan: 1 px = 1 m. Peluru ditembakkan oleh kapal-meriam.js dengan kecepatan kapal sudah ditambahkan.
// Tahap ini: peluru hanya terbang. Tabrakan dan penghentian peluru menunggu tahap berikutnya.
// Peluru bergerak lurus, kecepatan konstan: posisi = posisi awal + kecepatan * (waktuPeluru - waktu tembak).
// Semua peluru berumur sama, jadi yang paling lama ditembakkan selalu habis duluan (antrean melingkar).

const PELURU_KECEPATAN = 800;   // px/s relatif moncong (belum termasuk kecepatan kapal)
const PELURU_UMUR = 3;          // detik
const JEJAK_DETIK = 0.25;       // panjang jejak dalam waktu (0,25 s = 200 px pada 800 px/s)
const PELURU_LEBAR_M = 4;       // m (lebar kepala peluru di dunia)
const PELURU_TINGGI_M = 10;     // m (panjang kepala peluru di dunia)
const JEJAK_LEBAR_M = 2;        // m (lebar jejak di dunia)

// Per peluru 5 angka: x0, y0, vx, vy, waktu tembak
const FLOAT_PELURU = 5;
// Jumlah peluru aktif. Boleh diisi 0 untuk membersihkan semua peluru.
let jumlahPeluru = 0;
// Nomor urut peluru berikutnya. Peluru bernomor s disimpan di slot s % kapPeluru.
// Yang aktif: nomor nomorPeluru - jumlahPeluru sampai nomorPeluru - 1.
let nomorPeluru = 0;
let kapPeluru = 4096;
let dataPeluru = new Float32Array(kapPeluru * FLOAT_PELURU);
let waktuPeluru = 0;   // jam simulasi peluru (detik); kembali ke 0 saat tidak ada peluru

// Kapasitas dinaikkan dua kali lipat bila perlu; peluru aktif dipindah ke slot barunya.
function pastikanKapasitasStatePeluru(n) {
    if (kapPeluru >= n) return;
    let b = kapPeluru;
    while (b < n) b *= 2;
    const d = new Float32Array(b * FLOAT_PELURU);
    for (let s = nomorPeluru - jumlahPeluru; s < nomorPeluru; s++) {
        const o = (s % kapPeluru) * FLOAT_PELURU;
        d.set(dataPeluru.subarray(o, o + FLOAT_PELURU), (s % b) * FLOAT_PELURU);
    }
    dataPeluru = d;
    kapPeluru = b;
}

function tambahPeluru(x, y, vx, vy) {
    if (jumlahPeluru >= kapPeluru) pastikanKapasitasStatePeluru(jumlahPeluru + 1);
    const o = (nomorPeluru % kapPeluru) * FLOAT_PELURU;
    dataPeluru[o] = x; dataPeluru[o + 1] = y;
    dataPeluru[o + 2] = vx; dataPeluru[o + 3] = vy;
    dataPeluru[o + 4] = waktuPeluru;
    nomorPeluru++;
    jumlahPeluru++;
}

// Majukan jam peluru, lalu buang peluru tertua yang sudah habis umurnya.
function updatePeluru(dt) {
    if (jumlahPeluru === 0) { waktuPeluru = 0; return; }
    waktuPeluru += dt;
    while (jumlahPeluru > 0) {
        const o = ((nomorPeluru - jumlahPeluru) % kapPeluru) * FLOAT_PELURU;
        if (waktuPeluru - dataPeluru[o + 4] < PELURU_UMUR - 1e-4) break;
        jumlahPeluru--;
    }
}
