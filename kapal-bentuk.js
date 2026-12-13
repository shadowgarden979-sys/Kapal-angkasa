// kapal-bentuk.js | versi 1 | Bentuk dari gambar dan muat desain
// Dipecah mekanis dari tes-kapal4.html. Isi kode tidak diubah.

// ==========================================
// 3. BENTUK DARI GAMBAR (sama dengan build)
// ==========================================
function bacaBentuk(img) {
    const SW = img.naturalWidth, SH = img.naturalHeight;
    const full = document.createElement('canvas');
    full.width = SW; full.height = SH;
    const gf = full.getContext('2d');
    gf.imageSmoothingEnabled = false;
    gf.drawImage(img, 0, 0);
    const d = gf.getImageData(0, 0, SW, SH).data;

    const kotak = new Set();
    let minI = Infinity, minJ = Infinity, maksI = -1, maksJ = -1;
    for (let j = 0; j < SH; j++) {
        for (let i = 0; i < SW; i++) {
            if (d[(j * SW + i) * 4 + 3] > 0) {
                const ci = i >> 4, cj = j >> 4;
                kotak.add(ci + ',' + cj);
                if (ci < minI) minI = ci;
                if (cj < minJ) minJ = cj;
                if (ci > maksI) maksI = ci;
                if (cj > maksJ) maksJ = cj;
            }
        }
    }
    if (kotak.size === 0) throw new Error('gambar kosong');

    const w = maksI - minI + 1, h = maksJ - minJ + 1;
    const crop = document.createElement('canvas');
    crop.width = w * C; crop.height = h * C;
    const gc = crop.getContext('2d');
    gc.imageSmoothingEnabled = false;
    gc.drawImage(full, -minI * C, -minJ * C);

    const cells = [...kotak].map(k => {
        const [i, j] = k.split(',').map(Number);
        return [i - minI, j - minJ];
    });

    const rot = [];
    let cur = { w, h, cells, canvas: crop };
    for (let r = 0; r < 4; r++) { rot.push(cur); cur = putarCanvas(cur); }
    const flip = rot.map(flipCanvas);
    return { rot, flip, fw: Math.ceil(SW / C), fh: Math.ceil(SH / C), minI, minJ };
}

// Putar 90 derajat searah jarum jam
function putarCanvas(s) {
    const c = document.createElement('canvas');
    c.width = s.h * C; c.height = s.w * C;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.setTransform(0, 1, -1, 0, s.h * C, 0);
    g.drawImage(s.canvas, 0, 0);
    return { w: s.h, h: s.w, cells: s.cells.map(([i, j]) => [s.h - 1 - j, i]), canvas: c };
}

// Cermin horizontal
function flipCanvas(s) {
    const c = document.createElement('canvas');
    c.width = s.w * C; c.height = s.h * C;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.translate(c.width, 0);
    g.scale(-1, 1);
    g.drawImage(s.canvas, 0, 0);
    return { w: s.w, h: s.h, cells: s.cells.map(([x, y]) => [s.w - 1 - x, y]), canvas: c };
}

// Cek ukuran sheet api. Kalau tidak sesuai, animasi bisa salah potong.
function cekSheet(img, fw, fh, nama) {
    if (!img || img.naturalWidth !== fw * JUMLAH_FRAME || img.naturalHeight !== fh) {
        return nama + ' ' + (img ? img.naturalWidth + 'x' + img.naturalHeight : '?') +
               ' tidak sesuai, harus ' + (fw * JUMLAH_FRAME) + 'x' + fh;
    }
    return '';
}

function muatAset() {
    return Promise.all(Object.entries(ASET).map(([k, f]) => new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => { gbr[k] = im; res(); };
        im.onerror = () => rej(new Error('Gagal memuat ' + f));
        im.src = f;
    })));
}

function sh(c) {
    const b = bentuk[c.id];
    return c.flip ? b.flip[c.rot] : b.rot[c.rot];
}
function cellAbs(c) {
    if (c.visual) return [];   // tampilan saja (rumah dan laras meriam) tidak menempati sel
    return sh(c).cells.map(([x, y]) => [c.ox + x, c.oy + y]);
}
function sameSet(a, b) {
    if (a.length !== b.length) return false;
    const s = new Set(a.map(([i, j]) => kunci(i, j)));
    return b.every(([i, j]) => s.has(kunci(i, j)));
}

// ==========================================
// 4. MUAT DESAIN DARI DAFTAR
// ==========================================
function urai(teks) {
    if (typeof teks !== 'string') return null;
    const hasil = new Array(AREA).fill(false);
    let i = 0;
    for (const raw of teks.split(',')) {
        const t = raw.trim();
        if (t === '') continue;
        if (t === '.') { if (i >= AREA) return null; i++; continue; }
        const m = /^(sel|kosong) x(\d+)$/.exec(t);
        if (!m) return null;
        const n = parseInt(m[2], 10);
        if (n < 1 || i + n > AREA) return null;
        if (m[1] === 'sel') for (let q = 0; q < n; q++) hasil[i + q] = true;
        i += n;
    }
    return i === AREA ? hasil : null;
}

// Kerangka dan inti dipasang di tengah, sama seperti build
function pasangPermanen() {
    const k = bentuk.kerangka, n = bentuk.inti;
    const fx = Math.round(AREA / 2 - k.fw / 2);
    const fy = Math.round(AREA / 2 - k.fh / 2);
    return [
        { id: 'kerangka', ox: fx + k.minI, oy: fy + k.minJ, rot: 0, flip: false, permanen: true },
        { id: 'inti', ox: fx + n.minI, oy: fy + n.minJ, rot: 0, flip: false, permanen: true }
    ];
}

// Rumah dan laras untuk satu alas meriam. Hanya tampilan: tidak menempati sel dan tidak ikut massa.
function tampilanMeriam(alas) {
    return TAMPILAN_MERIAM.map(t => ({
        id: t.id,
        ox: alas.ox + t.dx + bentuk[t.id].minI,
        oy: alas.oy + t.dy + bentuk[t.id].minJ,
        rot: 0,
        flip: alas.flip,
        permanen: false,
        visual: true
    }));
}

function bentukDariDesain(d) {
    AREA = d.area || AREA_DEF;
    const list = pasangPermanen();
    const occ = new Set();
    for (const c of list) for (const [i, j] of cellAbs(c)) occ.add(kunci(i, j));
    let galat = 0;
    const tambah = c => {
        const cs = cellAbs(c);
        if (cs.some(([i, j]) => occ.has(kunci(i, j)))) return false;
        cs.forEach(([i, j]) => occ.add(kunci(i, j)));
        list.push(c);
        return true;
    };

    for (const e of d.bentuk || []) {
        if (!e || !bentuk[e.id] || e.id === 'kerangka' || e.id === 'inti' ||
            TAMPILAN_MERIAM.some(t => t.id === e.id) ||   // rumah dan laras hanya lahir dari alas
            !Number.isInteger(e.x) || !Number.isInteger(e.y)) { galat++; continue; }
        // Alas meriam tidak diputar (sama dengan tes build)
        const rot = e.id === MERIAM_ID ? 0 : ((e.rot || 0) % 4 + 4) % 4;
        const a = { id: e.id, ox: e.x, oy: e.y, rot, flip: false, permanen: false };
        if (!tambah(a)) { galat++; continue; }
        if (e.id === MERIAM_ID) list.push(...tampilanMeriam(a));
        if (e.cermin === true) {
            const s = sh(a);
            const b = { id: e.id, ox: AREA - e.x - s.w, oy: e.y, rot, flip: true, permanen: false };
            if (sameSet(cellAbs(a), cellAbs(b))) continue;
            if (!tambah(b)) galat++;
            else if (e.id === MERIAM_ID) list.push(...tampilanMeriam(b));
        }
    }

    if (Array.isArray(d.baris) && d.baris.length === AREA) {
        for (let j = 0; j < AREA; j++) {
            const baris = urai(d.baris[j]);
            if (!baris) { galat++; continue; }
            for (let i = 0; i < AREA; i++) {
                if (baris[i] && !occ.has(kunci(i, j))) {
                    tambah({ id: 'sel16x16', ox: i, oy: j, rot: 0, flip: false, permanen: false });
                }
            }
        }
    }
    return { list, galat };
}

