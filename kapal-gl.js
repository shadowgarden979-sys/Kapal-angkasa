// kapal-gl.js | versi 1 | Render WebGL: latar, grid, jalur, bayangan, kapal, meriam, peluru, kilatan
// Canvas WebGL (#kanvas-gl) ada di bawah. Canvas 2D (#kanvas) ada di atas, untuk tanda rem, bidikan,
// penanda tepi, dan HUD. Pointer hanya ditangani canvas 2D.
// Urutan layer mengikuti versi Canvas 2D. Perbedaan yang diketahui:
//  - peluru: satu program shader per peluru (jejak dan sprite dihitung di shader, tanpa PNG)
//  - jalur: diisi opaque ke FBO lalu dikomposit sekali dengan PITA_ALPHA (tanpa alpha ganda di sambungan)
//  - jejak peluru tanpa ujung bulat
// Satuan: piksel layar (CSS px, DPR 1, sama dengan canvas 2D).

const glCanvas = document.getElementById('kanvas-gl');
let gl = null, prog = null, uLokasiRes = null, bufGL = null;
let progPeluru = null, uLokasiResPeluru = null;
let glHilang = false;
let skalaGL = 1;   // skala resolusi kanvas GL (tes: 1 atau 0,5). Ukuran layar tetap, buffer yang berubah.
let peluruWaktu = { flush: 0, tulis: 0, unggah: 0, gambar: 0, prog: 0, bnd: 0, sub: 0, atr: 0 };   // ms, frame terakhir
let texCache = new WeakMap();
// Diagnostik: waktu pekerjaan saat startup dan saat pertama kali dipakai (dibaca panel di tes7)
window.diagStartup = [];
let frameDiag = 0;   // jumlah frame yang sudah digambar (diagnostik hanya untuk 3 frame pertama)
// Mengukur satu lapisan gambar. Hanya untuk 3 frame pertama, setelah itu tidak ada biaya tambahan.
function ukurLapisan(nama, fn) {
    if (frameDiag >= 3) return fn();
    const t = performance.now();
    fn();
    catatDiag('lapisan ' + nama, performance.now() - t, 'frame ' + frameDiag);
}
function catatDiag(nama, ms, info) { window.diagStartup.push({ nama, ms, t: performance.now(), info: info || '' }); }
let texPutih = null, texFbo = null, fbo = null, fboUkuran = [0, 0];

const VS = `
attribute vec2 aPos;
attribute vec2 aUV;
attribute vec4 aCol;
uniform vec2 uRes;
varying vec2 vUV;
varying vec4 vCol;
void main() {
    vUV = aUV;
    vCol = aCol;
    gl_Position = vec4(aPos.x / uRes.x * 2.0 - 1.0, 1.0 - aPos.y / uRes.y * 2.0, 0.0, 1.0);
}`;
const FS = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUV;
varying vec4 vCol;
void main() {
    gl_FragColor = texture2D(uTex, vUV) * vCol;
}`;

// Peluru: untuk tiap vertex, aUV = (a, b) dalam px dari kepala (a ke arah ekor, b ke samping),
// aCol = (panjang jejak, setengah lebar jejak, lebar sprite, tinggi sprite).
const FS_PELURU = `
precision mediump float;
varying vec2 vUV;
varying vec4 vCol;
void main() {
    float L = vCol.x, hw = vCol.y, lw = vCol.z, lh = vCol.w;
    float a = vUV.x, b = vUV.y;
    // Jejak: gradasi premultiplied 0 -> 0,35 -> 1, sama dengan Canvas 2D lama
    vec4 P0 = vec4(0.95, 0.95 * 200.0 / 255.0, 0.95 * 110.0 / 255.0, 0.95);
    vec4 P1 = vec4(0.5, 0.5 * 140.0 / 255.0, 0.5 * 40.0 / 255.0, 0.5);
    vec4 P2 = vec4(0.0);
    vec4 jej = vec4(0.0);
    if (L > 0.0 && a >= 0.0 && a <= L) {
        float s = a / L;
        vec4 jc = s < 0.35 ? mix(P0, P1, s / 0.35) : mix(P1, P2, (s - 0.35) / 0.65);
        jej = jc * clamp(hw - abs(b) + 0.5, 0.0, 1.0);
    }
    // Sprite peluru: persegi panjang terang di kepala
    float sp = clamp(lw * 0.5 - abs(b) + 0.5, 0.0, 1.0) * clamp(lh * 0.5 - abs(a) + 0.5, 0.0, 1.0);
    vec3 sc = vec3(253.0, 230.0, 138.0) / 255.0;
    gl_FragColor = vec4(sc * sp, sp) + jej * (1.0 - sp);
}`;

// Peluru instancing (WebGL2): satu instance per peluru, posisi dan sudut quad dihitung di shader.
// aSudut.x = 0 di kepala, 1 di ujung ekor jejak; aSudut.y = -1 atau 1 (samping).
// aGerak = (x0, y0, vx, vy) di dunia; aT0 = waktu tembak. uUkuran = (lw, lh, hw, bw).
// uKam = (kamera x, kamera y, zoom); uWaktu = jam peluru; uJejak = panjang jejak dalam detik.
const VS_PELURU_INST = `
attribute vec2 aSudut;
attribute vec4 aGerak;
attribute float aT0;
uniform vec2 uRes;
uniform vec4 uUkuran;
uniform vec3 uKam;
uniform float uWaktu;
uniform float uJejak;
varying vec2 vUV;
varying vec4 vCol;
void main() {
    float lw = uUkuran.x, lh = uUkuran.y, hw = uUkuran.z, bw = uUkuran.w;
    float usia = uWaktu - aT0;
    float laju = length(aGerak.zw);
    vec2 e = laju > 1e-9 ? -aGerak.zw / laju : vec2(0.0, 1.0);
    vec2 kepala = (aGerak.xy + aGerak.zw * usia - uKam.xy) * uKam.z + uRes * 0.5;
    float aL = laju * uKam.z * clamp(usia, 0.0, uJejak);
    float a0 = -lh * 0.5 - 1.0;
    float a1 = max(aL, lh * 0.5) + 1.0;
    float a = mix(a0, a1, aSudut.x);
    float b = aSudut.y * bw;
    vec2 p = vec2(-e.y, e.x);
    vec2 pos = kepala + e * a + p * b;
    vUV = vec2(a, b);
    vCol = vec4(aL, hw, lw, lh);
    gl_Position = vec4(pos.x / uRes.x * 2.0 - 1.0, 1.0 - pos.y / uRes.y * 2.0, 0.0, 1.0);
}`;

// ---------- Matriks 2D: [a, b, c, d, e, f], sama dengan canvas ----------
const ID = [1, 0, 0, 1, 0, 0];
function translasi(tx, ty) { return [1, 0, 0, 1, tx, ty]; }
function skala(s) { return [s, 0, 0, s, 0, 0]; }
function rotasi(t) { const c = Math.cos(t), s = Math.sin(t); return [c, s, -s, c, 0, 0]; }
// Hasil = A lalu B diterapkan dulu (sama dengan ctx.transform berurutan)
function kali(A, B) {
    return [
        A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
        A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
        A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]
    ];
}
function terapkan(M, x, y) { return [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]; }

// Warna premultiplied: rgb sudah dikali alpha
function warna(r, g, b, a) { return [r / 255 * a, g / 255 * a, b / 255 * a, a]; }

// ---------- Inisialisasi ----------
function buatShader(tipe, sumber) {
    const s = gl.createShader(tipe);
    gl.shaderSource(s, sumber);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
}

function inisialisasiGL() {
    const tDiag0 = performance.now();
    gl = glCanvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true })
        || glCanvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: true });
    if (!gl) throw new Error('WebGL tidak tersedia di browser ini');
    const p = gl.createProgram();
    gl.attachShader(p, buatShader(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, buatShader(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aUV');
    gl.bindAttribLocation(p, 2, 'aCol');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    prog = p;
    gl.useProgram(p);
    uLokasiRes = gl.getUniformLocation(p, 'uRes');
    gl.uniform1i(gl.getUniformLocation(p, 'uTex'), 0);

    bufGL = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufGL);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enableVertexAttribArray(2);

    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const pp = gl.createProgram();
    gl.attachShader(pp, buatShader(gl.VERTEX_SHADER, VS));
    gl.attachShader(pp, buatShader(gl.FRAGMENT_SHADER, FS_PELURU));
    gl.bindAttribLocation(pp, 0, 'aPos');
    gl.bindAttribLocation(pp, 1, 'aUV');
    gl.bindAttribLocation(pp, 2, 'aCol');
    gl.linkProgram(pp);
    if (!gl.getProgramParameter(pp, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pp));
    progPeluru = pp;
    uLokasiResPeluru = gl.getUniformLocation(pp, 'uRes');

    texPutih = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texPutih);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    aturParameterTekstur(gl.NEAREST);
    fbo = null; texFbo = null; fboUkuran = [0, 0];
    texCache = new WeakMap();
    siapkanPeluruInstancing();
    catatDiag('inisialisasiGL', performance.now() - tDiag0, '');
}

function aturParameterTekstur(filter) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// Tekstur dari sumber (canvas atau gambar). Dibuat sekali, disimpan di cache.
function teksturUntuk(sumber, linear) {
    let t = texCache.get(sumber);
    if (t) return t;
    if (sumber instanceof HTMLImageElement && (!sumber.complete || sumber.naturalWidth === 0)) return null;
    t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    aturParameterTekstur(linear ? gl.LINEAR : gl.NEAREST);
    const tTex = performance.now();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sumber);
    catatDiag('texImage2D', performance.now() - tTex, (sumber.width || 0) + 'x' + (sumber.height || 0) + (sumber.src ? ' ' + sumber.src.split('/').pop() : ''));
    texCache.set(sumber, t);
    return t;
}

function pastikanFBO() {
    if (fbo && fboUkuran[0] === W && fboUkuran[1] === H) return;
    if (!fbo) { fbo = gl.createFramebuffer(); texFbo = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, texFbo);
    aturParameterTekstur(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texFbo, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    fboUkuran = [W, H];
}

// ---------- Batch titik ----------
// Setiap titik: x, y, u, v, r, g, b, a (8 angka, 32 byte). Batch diputus saat tekstur berganti,
// jadi urutan gambar tetap sama dengan Canvas 2D.
let buf = new Float32Array(1 << 16), nBuf = 0, curTex = null;

function tulis(a) {
    if (nBuf + a.length > buf.length) {
        const b = new Float32Array(buf.length * 2);
        b.set(buf);
        buf = b;
    }
    buf.set(a, nBuf);
    nBuf += a.length;
}

function flush() {
    if (nBuf === 0 || !curTex) { nBuf = 0; return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufGL);
    gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, nBuf), gl.STREAM_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 8);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindTexture(gl.TEXTURE_2D, curTex);
    const tDraw = frameDiag < 3 ? performance.now() : 0;
    gl.drawArrays(gl.TRIANGLES, 0, nBuf / 8);
    if (frameDiag < 3) catatDiag('drawArrays', performance.now() - tDraw, 'frame ' + frameDiag + ' n ' + (nBuf / 8));
    nBuf = 0;
}

function pakai(tex) {
    if (tex !== curTex) { flush(); curTex = tex; }
}

function vert(x, y, u, v, c) { return [x, y, u, v, c[0], c[1], c[2], c[3]]; }
function segitiga(a, b, c) { tulis(a); tulis(b); tulis(c); }

// Persegi panjang lokal (x, y, w, h) dikali matriks M. uv: sudut kiri-atas dan kanan-bawah.
function kuadMatriks(M, x, y, w, h, u0, v0, u1, v1, c) {
    const p0 = terapkan(M, x, y), p1 = terapkan(M, x + w, y);
    const p2 = terapkan(M, x + w, y + h), p3 = terapkan(M, x, y + h);
    const a = vert(p0[0], p0[1], u0, v0, c);
    const b = vert(p1[0], p1[1], u1, v0, c);
    const d = vert(p2[0], p2[1], u1, v1, c);
    const e = vert(p3[0], p3[1], u0, v1, c);
    segitiga(a, b, d);
    segitiga(a, d, e);
}

// Sprite dengan tekstur. alpha dikali ke warna (premultiplied).
function kuadSprite(src, M, x, y, w, h, alpha, linear, uv) {
    const tex = teksturUntuk(src, linear);
    if (!tex) return;
    pakai(tex);
    const u = uv || [0, 0, 1, 1];
    kuadMatriks(M, x, y, w, h, u[0], u[1], u[2], u[3], [alpha, alpha, alpha, alpha]);
}

// Persegi berwarna di layar (tanpa tekstur)
function kotakWarna(x, y, w, h, c) {
    pakai(texPutih);
    kuadMatriks(ID, x, y, w, h, 0, 0, 0, 0, c);
}

// Segmen garis tebal dengan warna di tiap ujung (warna diinterpolasi)
function segmenGL(ax, ay, bx, by, hw, ca, cb) {
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    if (L < 1e-9) return;
    const nx = -dy / L * hw, ny = dx / L * hw;
    const A = vert(ax + nx, ay + ny, 0, 0, ca);
    const B = vert(ax - nx, ay - ny, 0, 0, ca);
    const C2 = vert(bx - nx, by - ny, 0, 0, cb);
    const D = vert(bx + nx, by + ny, 0, 0, cb);
    segitiga(A, B, C2);
    segitiga(A, C2, D);
}

// Lingkaran untuk sambungan dan ujung bulat pada jalur
function lingkaranGL(x, y, r, c) {
    // Jumlah segmen mengikuti jari-jari supaya lingkaran besar tidak terlihat bersegi
    const N = Math.min(160, Math.max(16, Math.ceil(r * 0.75)));
    let px = x + r, py = y;
    for (let k = 1; k <= N; k++) {
        const a = k / N * Math.PI * 2;
        const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r;
        segitiga(vert(x, y, 0, 0, c), vert(px, py, 0, 0, c), vert(nx, ny, 0, 0, c));
        px = nx; py = ny;
    }
}

// ---------- Layer ----------
function glGrid() {
    const step = 160;
    const x0 = Math.floor(dariSX(0) / step) * step, x1 = dariSX(W);
    const y0 = Math.floor(dariSY(0) / step) * step, y1 = dariSY(H);
    const c = warna(120, 130, 160, 0.10);
    for (let x = x0; x <= x1; x += step) kotakWarna(sx(x) - 0.5, 0, 1, H, c);
    for (let y = y0; y <= y1; y += step) kotakWarna(0, sy(y) - 0.5, W, 1, c);
}

// Jalur: diisi opaque ke FBO, lalu dikomposit sekali dengan PITA_ALPHA
function jalurGL(list, rgb) {
    if (!list || list.length < 2) return;
    const hw = LEBAR_PITA * kamera.s / 2;
    const pts = list.map(p => [sx(p.x), sy(p.y)]);
    const opak = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1];

    flush();
    if (!fbo) { const tFbo = performance.now(); pastikanFBO(); catatDiag('buat FBO jalur', performance.now() - tFbo, W + 'x' + H); }
    else pastikanFBO();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    pakai(texPutih);
    for (let i = 0; i < pts.length - 1; i++) segmenGL(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], hw, opak, opak);
    for (const p of pts) lingkaranGL(p[0], p[1], hw, opak);
    flush();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    // Tekstur FBO: baris atas layar = v 1
    pakai(texFbo);
    const a = [PITA_ALPHA, PITA_ALPHA, PITA_ALPHA, PITA_ALPHA];
    kuadMatriks(ID, 0, 0, W, H, 0, 1, 1, 0, a);
}

function glJalur() {
    if (!fisika) return;
    if (ptr && (ptr.aksi === 'rute' || ptr.aksi === 'sambung') && draftPts.length > 1) {
        jalurGL(previewList(), [147, 197, 253]);
        return;
    }
    if (kapal.target && kapal.rute.length >= 2) jalurGL(sisaRuteDepan(), [253, 224, 71]);
}

// Atlas: semua sprite sel kapal digabung ke satu canvas. Dibangun ulang hanya saat comps berganti.
let atlasKomp = null, atlasCanvas = null, atlasPeta = null;
function pastikanAtlas() {
    if (atlasKomp === comps && atlasCanvas) return;
    const tAtlas = performance.now();
    const peta = new Map(), daftar = [];
    let lebarMaks = 2048;
    for (const c of comps) {
        if (c.visual) continue;
        const cv = sh(c).canvas;
        if (!peta.has(cv)) { peta.set(cv, null); daftar.push(cv); lebarMaks = Math.max(lebarMaks, cv.width); }
    }
    daftar.sort((a, b) => b.height - a.height);
    let x = 0, y = 0, rowH = 0;
    for (const cv of daftar) {
        if (x + cv.width > lebarMaks) { x = 0; y += rowH; rowH = 0; }
        peta.set(cv, { x, y, w: cv.width, h: cv.height });
        x += cv.width;
        rowH = Math.max(rowH, cv.height);
    }
    const cnv = document.createElement('canvas');
    cnv.width = lebarMaks;
    cnv.height = Math.max(1, y + rowH);
    const c2 = cnv.getContext('2d');
    c2.imageSmoothingEnabled = false;
    for (const [cv, r] of peta) c2.drawImage(cv, r.x, r.y);
    atlasCanvas = cnv;
    atlasPeta = peta;
    atlasKomp = comps;
    catatDiag('pastikanAtlas', performance.now() - tAtlas, atlasCanvas.width + 'x' + atlasCanvas.height + ' sel ' + daftar.length);
}

// Meriam: rumah dan tiga laras, di dalam bingkai kapal
function glMeriam(f, M, alpha) {
    for (const c of daftarAlas()) {
        const t = turretDari(c);
        const p = pusatPutar(c);
        const mundurRumah = mundurMeriam(t.rumahT, MERIAM_RECOIL_RUMAH);
        const Mt = kali(kali(M, translasi(p.x, p.y)), rotasi(t.sudut));
        const r = gbr.rumah96x96;
        if (r) kuadSprite(r, Mt, -48, -48 + mundurRumah, r.naturalWidth, r.naturalHeight, alpha, false);
        const geser = [-MERIAM_JARAK_LARAS, 0, MERIAM_JARAK_LARAS];
        const L = gbr.laras96x144;
        for (let i = 0; i < 3; i++) {
            if (!L) break;
            const mundur = mundurRumah + mundurMeriam(t.recoilT[i], MERIAM_RECOIL_LARAS);
            kuadSprite(L, Mt, -48 + geser[i], MERIAM_UJUNG_LARAS_Y + mundur, L.naturalWidth, L.naturalHeight, alpha, false);
        }
    }
}

// Api pendorong: frame dari sheet, dipotong seperti di Canvas 2D lama
function glApi(f, waktu, M, alpha) {
    f.th.forEach(t => {
        const intensitas = clamp(t.api, 0, 1);
        if (intensitas < API_AMBANG) return;
        const utama = t.tipe === 'utama';
        const img = gbr[utama ? 'apiUtama' : 'apiSamping'];
        const fw = utama ? FRAME_W_UTAMA : FRAME_W_SAMPING;
        const fh = utama ? FRAME_H_UTAMA : FRAME_H_SAMPING;
        if (!img || img.naturalWidth !== fw * JUMLAH_FRAME) return;

        const frame = (Math.floor(waktu / 1000 * API_FPS) + t.fase) % JUMLAH_FRAME;
        const fraksi = API_PANJANG_MIN + (1 - API_PANJANG_MIN) * intensitas;
        const goyang = Math.sin(waktu * 0.008 + t.fase * 0.5) * 0.3;
        const rot = Math.sin(waktu * 0.01 + t.fase) * (0.5 * Math.PI / 180);
        const pudar = clamp(intensitas / API_PUDAR_BATAS, 0, 1);

        const lebarTampil = Math.max(4, (t.nw || NOZZLE_DEFAULT_PX) - API_SISI * 2);
        const skala_ = lebarTampil / fw;
        const srcY = fh * (1 - fraksi);
        const srcH = fh * fraksi;
        const tinggiTampil = srcH * skala_;

        const Mt = kali(kali(M, translasi(t.ax, t.ay)), rotasi(Math.atan2(-t.ex, t.ey) + rot));
        const uv = [
            frame * fw / img.naturalWidth, srcY / img.naturalHeight,
            (frame * fw + fw) / img.naturalWidth, (srcY + srcH) / img.naturalHeight
        ];
        kuadSprite(img, Mt, -lebarTampil / 2 + goyang, 0, lebarTampil, tinggiTampil, alpha * 0.9 * pudar, false, uv);
    });
}

// Kapal di (x, y) = COM dengan rotasi th. Dipakai untuk kapal asli dan bayangan.
function glKapalPada(x, y, th, alpha, sorot, efek) {
    if (!fisika) return;
    const f = fisika;
    const M = kali(kali(translasi(sx(x), sy(y)), skala(kamera.s)), rotasi(th));
    // Semua sprite sel ada di satu atlas: satu tekstur, satu batch, urutan tetap sama
    pastikanAtlas();
    const tAtlas = teksturUntuk(atlasCanvas, false);
    if (tAtlas) {
        pakai(tAtlas);
        const AW = atlasCanvas.width, AH = atlasCanvas.height;
        const al = [alpha, alpha, alpha, alpha];
        for (const c of comps) {
            if (c.visual) continue;   // rumah dan laras digambar oleh meriam
            const s = sh(c);
            const r = atlasPeta.get(s.canvas);
            kuadMatriks(M, c.ox * C - f.cmx, c.oy * C - f.cmy, s.w * C, s.h * C,
                r.x / AW, r.y / AH, (r.x + r.w) / AW, (r.y + r.h) / AH, al);
        }
    }
    glMeriam(f, M, alpha);
    if (sorot && garisTepi) {
        kuadSprite(garisTepi.img, M, garisTepi.x, garisTepi.y, garisTepi.img.width, garisTepi.img.height, alpha, false);
    }
    if (efek) glApi(f, performance.now(), M, alpha);
}

function glBayangan() {
    if (!fisika) return;
    if (ptr && (ptr.aksi === 'rute' || ptr.aksi === 'sambung') && draftPts.length > 1) {
        const list = previewList();
        const last = list[list.length - 1];
        const prev = list[list.length - 2];
        const jauhDariPrev = dist(last, prev) > 0.5;
        const th = jauhDariPrev ? arahKe(last.x - prev.x, last.y - prev.y) : kapal.th;
        glKapalPada(last.x, last.y, th, BAYANGAN_ALPHA, false, false);
    }
    if (kapal.target) {
        glKapalPada(kapal.target.x, kapal.target.y, kapal.target.th, alphaBayangan(), false, false);
    }
}

function glKapal() {
    if (!fisika) return;
    const sorot = kapalDisorot || (ptr && ptr.aksi === 'tunggu');
    glKapalPada(kapal.x, kapal.y, kapal.th, 1, sorot, true);
}

// Peluru: satu quad per peluru, dihitung di CPU dan diberi bentuk di shader
let peluruDigambar = 0;
// Buffer peluru: CPU dialokasikan sekali lalu dipakai ulang, GPU punya buffer sendiri
let peluruCpu = new Float32Array(48 * 4096);   // 6 vertex x 8 float per peluru
// Ring buffer GPU: tiga buffer dipakai bergantian, supaya tidak menulis ke buffer yang masih dipakai GPU
const PELURU_RING = 3;
const peluruRing = [];
let peluruRingIdx = 0;
// Saat konteks WebGL dipulihkan, buffer lama tidak valid: ring dibuat ulang
glCanvas.addEventListener('webglcontextrestored', () => { peluruRing.length = 0; peluruRingIdx = 0; });
let peluruUpload = 0;   // byte yang diunggah frame terakhir (untuk panel)

function pastikanKapasitasPeluru(nFloat) {
    if (peluruCpu.length >= nFloat) return;
    let b = peluruCpu.length;
    while (b < nFloat) b *= 2;
    peluruCpu = new Float32Array(b);
}

// Menulis satu vertex langsung ke buffer CPU. Mengembalikan indeks vertex berikutnya.
function tulisVertPeluru(k, x, y, u, v, L, hw, lw, lh) {
    const o = k * 8;
    peluruCpu[o] = x; peluruCpu[o + 1] = y;
    peluruCpu[o + 2] = u; peluruCpu[o + 3] = v;
    peluruCpu[o + 4] = L; peluruCpu[o + 5] = hw;
    peluruCpu[o + 6] = lw; peluruCpu[o + 7] = lh;
    return k + 1;
}

// ---------- Peluru instancing (WebGL2) ----------
// Data peluru hanya diunggah sekali (saat baru). Tiap slot ring mengingat sampai nomor mana ia sudah terisi.
let progPeluruInst = null, uInst = null, bufSudut = null;

// Program dan buffer sudut statis. Kalau gagal atau WebGL1, progPeluruInst tetap null dan jalur lama dipakai.
function siapkanPeluruInstancing() {
    progPeluruInst = null;
    if (typeof gl.createVertexArray !== 'function' || typeof gl.vertexAttribDivisor !== 'function') return;
    try {
        const p = gl.createProgram();
        gl.attachShader(p, buatShader(gl.VERTEX_SHADER, VS_PELURU_INST));
        gl.attachShader(p, buatShader(gl.FRAGMENT_SHADER, FS_PELURU));
        gl.bindAttribLocation(p, 0, 'aSudut');
        gl.bindAttribLocation(p, 1, 'aGerak');
        gl.bindAttribLocation(p, 2, 'aT0');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        progPeluruInst = p;
        uInst = {};
        for (const n of ['uRes', 'uUkuran', 'uKam', 'uWaktu', 'uJejak']) uInst[n] = gl.getUniformLocation(p, n);
        bufSudut = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, bufSudut);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);   // strip 4 sudut
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    } catch (err) {
        console.warn('Instancing peluru dimatikan, memakai jalur lama:', err.message);
        progPeluruInst = null;
    }
}

// Satu slot ring: VAO berisi buffer sudut (statis) dan buffer data peluru
function buatSlotInst() {
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufSudut);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    return { vao, buf, kap: 0, sudah: 0 };
}

// Menyalin peluru bernomor dari..sampai-1 ke buffer GPU yang sedang di-bind (maksimal dua potongan)
function unggahPeluru(dari, sampai) {
    let s = dari;
    while (s < sampai) {
        const i = s % kapPeluru;
        const n = Math.min(sampai - s, kapPeluru - i);
        gl.bufferSubData(gl.ARRAY_BUFFER, i * FLOAT_PELURU * 4, dataPeluru.subarray(i * FLOAT_PELURU, (i + n) * FLOAT_PELURU));
        peluruUpload += n * FLOAT_PELURU * 4;
        s += n;
    }
}

// Menggambar n peluru mulai dari slot i (buffer dan VAO sudah di-bind)
function gambarPotongan(i, n) {
    const o = i * FLOAT_PELURU * 4;
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, FLOAT_PELURU * 4, o);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, FLOAT_PELURU * 4, o + 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
}

function glPeluruInst() {
    peluruDigambar = 0;
    peluruUpload = 0;
    const lh = PELURU_TINGGI_M * kamera.s;
    // semua peluru ukurannya sama: kalau tidak kelihatan, tidak digambar
    if (jumlahPeluru === 0 || lh < 1) { peluruWaktu = { flush: 0, tulis: 0, unggah: 0, gambar: 0, prog: 0, bnd: 0, sub: 0, atr: 0 }; return; }
    const tA = performance.now();
    flush();
    const tB = performance.now();
    gl.useProgram(progPeluruInst);
    const lw = PELURU_LEBAR_M * kamera.s;
    const hw = JEJAK_LEBAR_M * kamera.s / 2;
    const bw = Math.max(hw, lw / 2) + 1;
    gl.uniform2f(uInst.uRes, W, H);
    gl.uniform4f(uInst.uUkuran, lw, lh, hw, bw);
    gl.uniform3f(uInst.uKam, kamera.x, kamera.y, kamera.s);
    gl.uniform1f(uInst.uWaktu, waktuPeluru);
    gl.uniform1f(uInst.uJejak, window.jejakMati ? 0 : JEJAK_DETIK);   // saklar diagnosis
    nBuf = 0;
    const tP = performance.now();

    peluruRingIdx = (peluruRingIdx + 1) % PELURU_RING;
    let slot = peluruRing[peluruRingIdx];
    if (!slot) { slot = buatSlotInst(); peluruRing[peluruRingIdx] = slot; }
    gl.bindVertexArray(slot.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, slot.buf);
    const awal = nomorPeluru - jumlahPeluru;
    let dari = Math.max(awal, slot.sudah);
    if (slot.kap !== kapPeluru) {   // baru, atau kapasitas naik: alokasi ulang dan isi semua yang aktif
        gl.bufferData(gl.ARRAY_BUFFER, kapPeluru * FLOAT_PELURU * 4, gl.DYNAMIC_DRAW);
        slot.kap = kapPeluru;
        dari = awal;
    }
    const tBnd = performance.now();
    unggahPeluru(dari, nomorPeluru);
    slot.sudah = nomorPeluru;
    const tSub = performance.now();

    // Urutan gambar: peluru tertua dulu, sama seperti sebelumnya
    const i = awal % kapPeluru;
    const n = Math.min(jumlahPeluru, kapPeluru - i);
    gambarPotongan(i, n);
    if (jumlahPeluru > n) gambarPotongan(0, jumlahPeluru - n);
    gl.bindVertexArray(null);
    peluruDigambar = jumlahPeluru;   // yang di luar layar dipotong oleh GPU
    const tAtr = performance.now();

    peluruWaktu = {
        flush: tB - tA,
        tulis: 0,
        unggah: tSub - tP,
        gambar: tAtr - tSub,
        prog: tP - tB,
        bnd: tBnd - tP,
        sub: tSub - tBnd,
        atr: tAtr - tSub,
    };

    gl.useProgram(prog);
    curTex = null;
}

// Pemilih jalur: instancing bila tersedia, jalur lama bila tidak
function glPeluru() {
    if (progPeluruInst) glPeluruInst();
    else glPeluruLama();
}

function glPeluruLama() {
    peluruDigambar = 0;
    peluruUpload = 0;
    if (jumlahPeluru === 0) { peluruWaktu = { flush: 0, tulis: 0, unggah: 0, gambar: 0, prog: 0, bnd: 0, sub: 0, atr: 0 }; return; }
    const tA = performance.now();
    flush();
    const tB = performance.now();
    gl.useProgram(progPeluru);
    gl.uniform2f(uLokasiResPeluru, W, H);
    const tP = performance.now();
    nBuf = 0;

    // Ukuran dalam meter dunia, diubah ke piksel layar dengan zoom (ukuran = meter x zoom)
    const skala = kamera.s;
    const lw = PELURU_LEBAR_M * skala;
    const lh = PELURU_TINGGI_M * skala;
    const hw = JEJAK_LEBAR_M * skala / 2;
    const bw = Math.max(hw, lw / 2) + 1;

    let k = 0;   // jumlah vertex yang sudah ditulis
    if (lh >= 1) {   // semua peluru ukurannya sama: kalau tidak kelihatan, tidak digambar
        pastikanKapasitasPeluru(jumlahPeluru * 48);
        for (let s = nomorPeluru - jumlahPeluru; s < nomorPeluru; s++) {
            const d = (s % kapPeluru) * FLOAT_PELURU;
            const vx = dataPeluru[d + 2], vy = dataPeluru[d + 3];
            const umur = waktuPeluru - dataPeluru[d + 4];
            const hx = sx(dataPeluru[d] + vx * umur), hy = sy(dataPeluru[d + 1] + vy * umur);
            const laju = Math.sqrt(vx * vx + vy * vy);
            const kec = laju * kamera.s;
            // e: arah dari kepala ke ekor; p: tegak lurus e
            const ex = laju > 1e-9 ? -vx / laju : 0, ey = laju > 1e-9 ? -vy / laju : 1;
            const px = -ey, py = ex;
            const usia = Math.min(umur, JEJAK_DETIK);
            const L = window.jejakMati ? 0 : kec * Math.max(0, usia);   // saklar diagnosis
            // Culling: peluru yang seluruh jejak dan spritenya di luar layar tidak digambar
            const m = bw + lh + 2;
            const tx = hx + ex * L, ty = hy + ey * L;
            if (Math.max(hx, tx) + m < 0 || Math.min(hx, tx) - m > W ||
                Math.max(hy, ty) + m < 0 || Math.min(hy, ty) - m > H) continue;
            peluruDigambar++;

            const a0 = -lh / 2 - 1, a1 = Math.max(L, lh / 2) + 1;
            const ax0 = hx + ex * a0, ay0 = hy + ey * a0;
            const ax1 = hx + ex * a1, ay1 = hy + ey * a1;
            const dx = px * bw, dy = py * bw;
            // Dua segitiga membentuk satu quad
            k = tulisVertPeluru(k, ax0 - dx, ay0 - dy, a0, -bw, L, hw, lw, lh);
            k = tulisVertPeluru(k, ax1 - dx, ay1 - dy, a1, -bw, L, hw, lw, lh);
            k = tulisVertPeluru(k, ax1 + dx, ay1 + dy, a1, bw, L, hw, lw, lh);
            k = tulisVertPeluru(k, ax0 - dx, ay0 - dy, a0, -bw, L, hw, lw, lh);
            k = tulisVertPeluru(k, ax1 + dx, ay1 + dy, a1, bw, L, hw, lw, lh);
            k = tulisVertPeluru(k, ax0 + dx, ay0 + dy, a0, bw, L, hw, lw, lh);
        }
    }

    const tC = performance.now();
    let tBnd = tC, tSub = tC, tAtr = tC;
    if (k > 0) {
        const nFloat = k * 8;
        // Pindah ke buffer berikutnya dalam rotasi: buffer ini tidak dipakai frame sebelumnya
        peluruRingIdx = (peluruRingIdx + 1) % PELURU_RING;
        let slot = peluruRing[peluruRingIdx];
        // gl.isBuffer dihapus dari jalur per frame: dialah dugaan penyebab stall di bnd
        if (!slot) { slot = { buf: gl.createBuffer(), cap: 0 }; peluruRing[peluruRingIdx] = slot; }
        gl.bindBuffer(gl.ARRAY_BUFFER, slot.buf);
        tBnd = performance.now();
        // Buffer hanya dialokasi ulang saat kapasitas CPU bertambah
        if (slot.cap < peluruCpu.byteLength) {
            gl.bufferData(gl.ARRAY_BUFFER, peluruCpu.byteLength, gl.DYNAMIC_DRAW);
            slot.cap = peluruCpu.byteLength;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, peluruCpu.subarray(0, nFloat));
        tSub = performance.now();
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 8);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
        gl.drawArrays(gl.TRIANGLES, 0, k);
        peluruUpload = nFloat * 4;
        tAtr = performance.now();
    }
    peluruWaktu = {
        flush: tB - tA,
        tulis: tC - tP,
        unggah: (tSub - tBnd) + (tBnd - tC),
        gambar: tAtr - tSub,
        prog: tP - tB,
        bnd: tBnd - tC,
        sub: tSub - tBnd,
        atr: tAtr - tSub,
    };

    gl.useProgram(prog);
    curTex = null;
}

// Kilatan moncong dalam koordinat layar, seperti di Canvas 2D lama
function glKilatan() {
    for (const f of efekKilatan) {
        if (!f.img.complete || f.img.naturalWidth === 0) continue;
        const X = sx(f.x), Y = sy(f.y);
        const maju = f.img.naturalHeight * KILATAN_SKALA * KILATAN_MAJU * kamera.s;
        const w = Math.max(f.img.naturalWidth * KILATAN_SKALA * kamera.s, 3);
        const h = Math.max(f.img.naturalHeight * KILATAN_SKALA * kamera.s, 4);
        const M = kali(translasi(X + Math.cos(f.ang) * maju, Y + Math.sin(f.ang) * maju), rotasi(f.ang + Math.PI / 2));
        kuadSprite(f.img, M, -w / 2, -h / 2, w, h, Math.max(0, f.life / KILATAN_DURASI), true);
    }
}

// Pemanasan sebelum loop pertama: ukuran kanvas GL, clear, dan unggah tekstur sprite (gbr).
// Sprite kilatan (gbrKilatan) tidak disentuh karena dipakai dengan filter linear.
function pemanasanGL() {
    if (!gl || glHilang) return;
    const tPem = performance.now();
    const GLW = Math.max(1, Math.round(W * skalaGL)), GLH = Math.max(1, Math.round(H * skalaGL));
    if (glCanvas.width !== GLW || glCanvas.height !== GLH) {
        glCanvas.width = GLW;
        glCanvas.height = GLH;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, GLW, GLH);
    gl.clearColor(7 / 255, 8 / 255, 13 / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const k of Object.keys(gbr)) {
        const im = gbr[k];
        if (im && im.complete && im.naturalWidth > 0) teksturUntuk(im, false);
    }
    if (typeof comps !== 'undefined' && comps && comps.length) { pastikanAtlas(); teksturUntuk(atlasCanvas, false); }
    catatDiag('pemanasan GL', performance.now() - tPem, GLW + 'x' + GLH);
}

// Satu frame penuh di WebGL
function gambarGL() {
    if (!gl || glHilang) return;
    const GLW = Math.max(1, Math.round(W * skalaGL)), GLH = Math.max(1, Math.round(H * skalaGL));
    if (glCanvas.width !== GLW || glCanvas.height !== GLH) {
        const tResize = performance.now();
        glCanvas.width = GLW;
        glCanvas.height = GLH;
        if (frameDiag < 3) catatDiag('resize kanvas GL', performance.now() - tResize, GLW + 'x' + GLH + ' frame ' + frameDiag);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, GLW, GLH);
    gl.clearColor(7 / 255, 8 / 255, 13 / 255, 1);
    const tClr = performance.now();
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (frameDiag < 3) catatDiag('clear GL', performance.now() - tClr, 'frame ' + frameDiag);
    gl.useProgram(prog);
    gl.uniform2f(uLokasiRes, W, H);
    nBuf = 0;
    curTex = null;

    if (!window.gridMati) ukurLapisan('grid', glGrid);   // saklar diagnosis
    ukurLapisan('jalur', glJalur);
    if (fisika) {
        ukurLapisan('bayangan', glBayangan);
        ukurLapisan('kapal', glKapal);
    }
    ukurLapisan('peluru', glPeluru);
    ukurLapisan('kilatan', glKilatan);
    const tFlushAkhir = frameDiag < 3 ? performance.now() : 0;
    flush();
    if (frameDiag < 3) catatDiag('flush akhir GL', performance.now() - tFlushAkhir, 'frame ' + frameDiag);
    frameDiag++;
}

// ---------- Konteks hilang dan kembali ----------
glCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); glHilang = true; });
glCanvas.addEventListener('webglcontextrestored', () => {
    try { inisialisasiGL(); glHilang = false; }
    catch (err) { tampilPesan('WebGL gagal dipulihkan: ' + err.message); }
});

try {
    inisialisasiGL();
} catch (err) {
    gl = null;
    glCanvas.style.display = 'none';
    // Pesan ditampilkan setelah aset dimuat (tampilPesan belum tentu siap saat skrip ini dimuat)
    window.addEventListener('load', () => tampilPesan('Tidak bisa memulai WebGL: ' + err.message));
}

// Diagnostik: catat saat tab disembunyikan atau dimunculkan lagi
document.addEventListener('visibilitychange', () => catatDiag('tab ' + document.visibilityState, 0, ''));
