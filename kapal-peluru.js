// Ukuran peluru dalam meter dunia, jadi ikut zoom (ukuran layar = meter x zoom).
// kapal-peluru.js | versi 5 | Peluru: gerak dan umur, disimpan dalam array Float32Array (bukan objek per peluru).
// Satuan: 1 px = 1 m. Peluru ditembakkan oleh kapal-meriam.js dengan kecepatan kapal sudah ditambahkan.
// Tahap ini: peluru hanya terbang. Tabrakan dan penghentian peluru menunggu tahap berikutnya.
// Peluru bergerak lurus dan kecepatannya konstan, jadi jejak = kepala - arah * laju * min(usia, JEJAK_DETIK).
// Arah (pEX, pEY) dan laju (pKEC) dihitung sekali saat peluru dibuat, supaya frame tidak menghitung ulang.
// Urutan peluru tetap: peluru yang habis dipadatkan dengan menggeser ke depan, tanpa menukar urutan.

const PELURU_KECEPATAN = 800;   // px/s relatif moncong (belum termasuk kecepatan kapal)
const PELURU_UMUR = 3;          // detik
const JEJAK_DETIK = 0.25;       // panjang jejak dalam waktu (0,25 s = 200 px pada 800 px/s)
const PELURU_LEBAR_M = 4;       // m (lebar kepala peluru di dunia)
const PELURU_TINGGI_M = 10;     // m (panjang kepala peluru di dunia)
const JEJAK_LEBAR_M = 2;        // m (lebar jejak di dunia)

// Jumlah peluru aktif. Hanya indeks 0 sampai jumlahPeluru-1 yang dipakai.
let jumlahPeluru = 0;
let pX = new Float32Array(4096), pY = new Float32Array(4096);
let pVX = new Float32Array(4096), pVY = new Float32Array(4096);
let pUmur = new Float32Array(4096);
let pEX = new Float32Array(4096), pEY = new Float32Array(4096), pKEC = new Float32Array(4096);

function besarkanArray(a, n) {
    const b = new Float32Array(n);
    b.set(a);
    return b;
}

// Semua array punya panjang yang sama. Kapasitas dinaikkan dua kali lipat bila perlu.
function pastikanKapasitasStatePeluru(n) {
    if (pX.length >= n) return;
    let b = pX.length;
    while (b < n) b *= 2;
    pX = besarkanArray(pX, b); pY = besarkanArray(pY, b);
    pVX = besarkanArray(pVX, b); pVY = besarkanArray(pVY, b);
    pUmur = besarkanArray(pUmur, b);
    pEX = besarkanArray(pEX, b); pEY = besarkanArray(pEY, b); pKEC = besarkanArray(pKEC, b);
}

function tambahPeluru(x, y, vx, vy) {
    if (jumlahPeluru >= pX.length) pastikanKapasitasStatePeluru(jumlahPeluru + 1);
    const i = jumlahPeluru++;
    const kec = Math.sqrt(vx * vx + vy * vy);
    pX[i] = x; pY[i] = y;
    pVX[i] = vx; pVY[i] = vy;
    pUmur[i] = PELURU_UMUR;
    pKEC[i] = kec;
    pEX[i] = kec > 1e-9 ? -vx / kec : 0;
    pEY[i] = kec > 1e-9 ? -vy / kec : 1;
}

// Gerak dan buang peluru yang sudah habis umurnya. Urutan peluru yang tersisa tetap.
function updatePeluru(dt) {
    let n = 0;
    for (let i = 0; i < jumlahPeluru; i++) {
        const umur = pUmur[i] - dt;
        if (umur <= 0) continue;
        const nx = pX[i] + pVX[i] * dt;
        const ny = pY[i] + pVY[i] * dt;
        if (n !== i) {
            pVX[n] = pVX[i]; pVY[n] = pVY[i];
            pEX[n] = pEX[i]; pEY[n] = pEY[i]; pKEC[n] = pKEC[i];
        }
        pX[n] = nx; pY[n] = ny; pUmur[n] = umur;
        n++;
    }
    jumlahPeluru = n;
}
