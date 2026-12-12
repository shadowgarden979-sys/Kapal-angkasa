// logika-kapal.js
// Versi 1: tahap 1, peta sel per kapal dan transformasi lokal ke dunia.
// Satuan: 1 px = 1 m, 1 sel = 16 px.
// Koordinat lokal kapal: (0,0) berada di tengah gambar, sumbu y ke bawah (seperti layar).

const VERSI_LOGIKA = 1;
const SEL_PX = 16;
const SEL_ISI = SEL_PX * SEL_PX;

let urutanKapal = 0;

// Membuat kapal dari gambar. Setiap sel 16x16 menyimpan warna RGBA piksel-pikselnya.
// Pemilik (owner) disimpan agar peluru nanti bisa membedakan kapal A dan B.
function buatKapalDariGambar(img, owner) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const tc = tmp.getContext('2d', { willReadFrequently: true });
  tc.drawImage(img, 0, 0);
  const data = tc.getImageData(0, 0, w, h).data;

  const cells = new Map();
  let minI = Infinity, maxI = -Infinity, minJ = Infinity, maxJ = -Infinity;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const a = data[s + 3];
      if (a === 0) continue;

      const i = Math.floor(x / SEL_PX);
      const j = Math.floor(y / SEL_PX);
      const kunci = i + ',' + j;
      let sel = cells.get(kunci);
      if (!sel) {
        sel = { i, j, rgba: new Uint8ClampedArray(SEL_ISI * 4), hidup: 0 };
        cells.set(kunci, sel);
        if (i < minI) minI = i;
        if (i > maxI) maxI = i;
        if (j < minJ) minJ = j;
        if (j > maxJ) maxJ = j;
      }

      const p = ((y - j * SEL_PX) * SEL_PX + (x - i * SEL_PX)) * 4;
      sel.rgba[p] = data[s];
      sel.rgba[p + 1] = data[s + 1];
      sel.rgba[p + 2] = data[s + 2];
      sel.rgba[p + 3] = a;
      sel.hidup++;
    }
  }

  if (cells.size === 0) return null;

  urutanKapal++;
  return {
    id: urutanKapal,
    owner,
    w,
    h,
    cells,
    bbox: { minI, maxI, minJ, maxJ },
    x: 0,          // posisi dunia dari titik tengah gambar (px)
    y: 0,
    sudut: 0,      // rad, searah jarum jam di layar
    kanvas: null,  // hasil gambar peta lokal, dibuat ulang saat kotor
    kotor: true,
  };
}

// Mengubah peta sel menjadi satu kanvas lokal. Hanya dijalankan saat ada perubahan.
function renderKapal(k) {
  if (!k.kotor) return;
  const b = k.bbox;
  const cols = (b.maxI - b.minI + 1) * SEL_PX;
  const rows = (b.maxJ - b.minJ + 1) * SEL_PX;

  if (!k.kanvas) k.kanvas = document.createElement('canvas');
  k.kanvas.width = cols;
  k.kanvas.height = rows;
  const kc = k.kanvas.getContext('2d');
  const out = kc.createImageData(cols, rows);
  const d = out.data;

  for (const sel of k.cells.values()) {
    if (sel.hidup === 0) continue;
    const ox = (sel.i - b.minI) * SEL_PX;
    const oy = (sel.j - b.minJ) * SEL_PX;
    for (let py = 0; py < SEL_PX; py++) {
      for (let px = 0; px < SEL_PX; px++) {
        const s = (py * SEL_PX + px) * 4;
        if (sel.rgba[s + 3] === 0) continue;
        const t = ((oy + py) * cols + (ox + px)) * 4;
        d[t] = sel.rgba[s];
        d[t + 1] = sel.rgba[s + 1];
        d[t + 2] = sel.rgba[s + 2];
        d[t + 3] = sel.rgba[s + 3];
      }
    }
  }

  kc.putImageData(out, 0, 0);
  k.kotor = false;
}

// Koordinat lokal -> dunia (rotasi lalu geser).
function lokalKeDunia(k, lx, ly) {
  const c = Math.cos(k.sudut), s = Math.sin(k.sudut);
  return { x: k.x + lx * c - ly * s, y: k.y + lx * s + ly * c };
}

// Dunia -> koordinat lokal (kebalikan dari lokalKeDunia).
function duniaKeLokal(k, wx, wy) {
  const c = Math.cos(k.sudut), s = Math.sin(k.sudut);
  const dx = wx - k.x, dy = wy - k.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

// Mencari piksel di koordinat lokal. Mengembalikan null kalau di luar gambar.
function pikselLokal(k, lx, ly) {
  const px = lx + k.w / 2;
  const py = ly + k.h / 2;
  if (px < 0 || py < 0 || px >= k.w || py >= k.h) return null;
  const xi = Math.floor(px), yi = Math.floor(py);
  const i = Math.floor(xi / SEL_PX), j = Math.floor(yi / SEL_PX);
  const sel = k.cells.get(i + ',' + j);
  if (!sel) return null;
  const p = ((yi - j * SEL_PX) * SEL_PX + (xi - i * SEL_PX)) * 4;
  return { sel, p };
}

// Apakah titik dunia ini mengenai piksel hidup kapal?
function kenaDunia(k, wx, wy) {
  const l = duniaKeLokal(k, wx, wy);
  const r = pikselLokal(k, l.x, l.y);
  return r !== null && r.sel.rgba[r.p + 3] > 0;
}

// Membuat lubang lingkaran di koordinat lokal. Mengembalikan jumlah piksel yang dihapus.
function lubangiLokal(k, lx, ly, radius) {
  const cx = lx + k.w / 2;
  const cy = ly + k.h / 2;
  const r2 = radius * radius;
  let hapus = 0;

  for (let yy = Math.floor(cy - radius); yy <= Math.ceil(cy + radius); yy++) {
    for (let xx = Math.floor(cx - radius); xx <= Math.ceil(cx + radius); xx++) {
      if (xx < 0 || yy < 0 || xx >= k.w || yy >= k.h) continue;
      const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy;
      if (dx * dx + dy * dy > r2) continue;
      const i = Math.floor(xx / SEL_PX), j = Math.floor(yy / SEL_PX);
      const sel = k.cells.get(i + ',' + j);
      if (!sel) continue;
      const p = ((yy - j * SEL_PX) * SEL_PX + (xx - i * SEL_PX)) * 4 + 3;
      if (sel.rgba[p] === 0) continue;
      sel.rgba[p] = 0;
      sel.hidup--;
      hapus++;
    }
  }

  if (hapus > 0) k.kotor = true;
  return hapus;
}

// Menggambar kapal dengan transformasi posisi dan sudut.
// ctx sudah berisi transformasi kamera dari pemanggil.
function gambarKapal(ctx, k) {
  renderKapal(k);
  const b = k.bbox;
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.rotate(k.sudut);
  ctx.drawImage(k.kanvas, b.minI * SEL_PX - k.w / 2, b.minJ * SEL_PX - k.h / 2);
  ctx.restore();
}
