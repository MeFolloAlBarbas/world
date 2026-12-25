// Escáner: recorta el papel, lo endereza y limpia el fondo
const findPaper = (px, w, hh) => { // zona clara más grande y sus cuatro esquinas
  const n = w * hh, g = new Uint8Array(n), hist = new Array(256).fill(0); for (let i = 0; i < n; i++) { g[i] = .3 * px[i * 4] + .59 * px[i * 4 + 1] + .11 * px[i * 4 + 2]; hist[g[i]]++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let wb = 0, sb = 0, best = 0, th = 128; for (let t = 0; t < 256; t++) { wb += hist[t]; if (!wb || wb === n) continue; sb += t * hist[t]; const d = sb / wb - (sum - sb) / (n - wb), v = wb * (n - wb) * d * d; if (v > best) { best = v; th = t; } }
  const seen = new Uint8Array(n), q = new Int32Array(n); let top = null;
  for (let s = 0; s < n; s++) { if (seen[s] || g[s] <= th) continue; let a = 0, b = 1; q[0] = s; seen[s] = 1; const c = [[1e9], [-1e9], [1e9], [-1e9]]; while (a < b) { const i = q[a++], x = i % w, y = i / w | 0, p = x + y, m = x - y; if (p < c[0][0]) c[0] = [p, x, y]; if (p > c[1][0]) c[1] = [p, x, y]; if (m < c[2][0]) c[2] = [m, x, y]; if (m > c[3][0]) c[3] = [m, x, y]; for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < hh - 1]]) if (ok && !seen[j] && g[j] > th) { seen[j] = 1; q[b++] = j; } } if (!top || b > top.n) top = { n: b, c }; }
  if (!top) return null; const P = [top.c[0], top.c[3], top.c[1], top.c[2]].map(c => [c[1] / w, c[2] / hh]); let ar = 0; for (let i = 0; i < 4; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % 4]; ar += a * d - c * b; } return Math.abs(ar) / 2 > .15 ? P.map(([x, y]) => { const cx = P.reduce((s, p) => s + p[0], 0) / 4, cy = P.reduce((s, p) => s + p[1], 0) / 4; return [x + (cx - x) * .014, y + (cy - y) * .014]; }) : null;
};
const solveH = (P, W, H) => { // del rectángulo de salida a la foto
  const S = [[0, 0], [W, 0], [W, H], [0, H]], A = []; S.forEach(([x, y], i) => { const [u, v] = P[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; if (Math.abs(A[c][c]) < 1e-9) return null; for (let r = 0; r < 8; r++) if (r !== c) { const k = A[r][c] / A[c][c]; for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j]; } } return A.map((r, i) => r[8] / r[i]);
};
const isA4 = r => (r > .54 && r < .97) || (r > 1.03 && r < 1.85);
function straighten(src, P, mode, a4) {
  const w = src.width, hh = src.height, Q = P.map(([x, y]) => [x * w, y * hh]), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let W = Math.max(D(Q[0], Q[1]), D(Q[3], Q[2])), H = Math.max(D(Q[0], Q[3]), D(Q[1], Q[2])); if (a4 && isA4(W / H)) { const s = Math.sqrt(W * H); if (W < H) { H = s * 1.1892; W = H / 1.41421; } else { W = s * 1.1892; H = W / 1.41421; } } const k = Math.min(1, 2200 / Math.max(W, H)); W = Math.max(20, Math.round(W * k)); H = Math.max(20, Math.round(H * k));
  const m = solveH(Q, W, H); if (!m) throw new Error('Las esquinas no forman una hoja. Colócalas de nuevo.');
  const S = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, hh).data, c = h('canvas', { width: W, height: H }), x = c.getContext('2d'), im = x.createImageData(W, H), O = im.data;
  for (let y = 0, o = 0; y < H; y++) for (let q = 0; q < W; q++, o += 4) { const z = m[6] * q + m[7] * y + 1, u = Math.max(0, Math.min(w - 1.001, (m[0] * q + m[1] * y + m[2]) / z)), v = Math.max(0, Math.min(hh - 1.001, (m[3] * q + m[4] * y + m[5]) / z)), a = u | 0, b = v | 0, fx = u - a, fy = v - b, i = (b * w + a) * 4, r = w > a + 1 ? 4 : 0, d = hh > b + 1 ? w * 4 : 0; for (let e = 0; e < 3; e++) O[o + e] = (S[i + e] * (1 - fx) + S[i + r + e] * fx) * (1 - fy) + (S[i + d + e] * (1 - fx) + S[i + d + r + e] * fx) * fy; O[o + 3] = 255; }
  if (mode !== 'foto') {
    const N = Math.max(16, Math.round(Math.max(W, H) / 32)), gw = Math.ceil(W / N) + 1, gh = Math.ceil(H / N) + 1, bg = [0, 1, 2].map(() => new Float32Array(gw * gh));
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) for (let e = 0; e < 3; e++) { const l = []; for (let y = Math.max(0, gy * N - N); y < Math.min(H, gy * N + N); y += 4) for (let q = Math.max(0, gx * N - N); q < Math.min(W, gx * N + N); q += 4) l.push(O[(y * W + q) * 4 + e]); l.sort((a, b) => a - b); bg[e][gy * gw + gx] = Math.max(50, l[l.length * .9 | 0] ?? 255); }
    for (let y = 0, o = 0; y < H; y++) { const gy = y / N | 0, fy = y / N - gy; for (let q = 0; q < W; q++, o += 4) { const gx = q / N | 0, fx = q / N - gx, i = gy * gw + gx, j = Math.min(gh - 1, gy + 1) * gw + gx, r = gx + 1 < gw ? 1 : 0; for (let e = 0; e < 3; e++) { const B = bg[e], v = (B[i] * (1 - fx) + B[i + r] * fx) * (1 - fy) + (B[j] * (1 - fx) + B[j + r] * fx) * fy, t = O[o + e] / v; O[o + e] = Math.max(0, Math.min(255, (t - .18) / .74 * 255)); } if (mode !== 'color') { let l = .3 * O[o] + .59 * O[o + 1] + .11 * O[o + 2]; if (mode === 'bn') l = l > 175 ? 255 : l < 120 ? 0 : (l - 120) / 55 * 255; O[o] = O[o + 1] = O[o + 2] = l; } } }
  }
  x.putImageData(im, 0, 0); return c;
}
async function scanDialog(f, n, of) {
  const s = await imgFile(f, 2600), im = await loadImg(s.src); let src = h('canvas', { width: s.w, height: s.h }); src.getContext('2d').drawImage(im, 0, 0);
  const detect = () => { const k = Math.min(1, 320 / Math.max(src.width, src.height)), c = h('canvas', { width: Math.round(src.width * k), height: Math.round(src.height * k) }), x = c.getContext('2d'); x.filter = 'blur(1px)'; x.drawImage(src, 0, 0, c.width, c.height); return findPaper(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height) ?? [[.04, .04], [.96, .04], [.96, .96], [.04, .96]]; };
  let P = detect(), mode = 'color', a4 = true, step = 0, out;
  return dialog(of > 1 ? `Escanear ${n} de ${of}` : 'Escanear', close => {
    const box = h('div'), foot = h('div', { className: 'acts' });
    const draw = () => {
      if (!step) {
        const wrap = h('div', { style: `position:relative;margin:0 auto 10px;touch-action:none;max-width:calc(54dvh * ${src.width / src.height});aspect-ratio:${src.width}/${src.height}` }), v = h('canvas', { width: src.width, height: src.height, style: 'width:100%;height:100%;display:block' }); v.getContext('2d').drawImage(src, 0, 0);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none'); svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; const pl = document.createElementNS(svg.namespaceURI, 'polygon'); pl.setAttribute('style', 'fill:#b8301a33;stroke:#b8301a;stroke-width:3px;vector-effect:non-scaling-stroke'); svg.append(pl);
        const hs = P.map((p, i) => { const b = h('button', { 'aria-label': 'Esquina ' + (i + 1), id: 'sc' + i, style: 'position:absolute;width:44px;height:44px;margin:-22px;border:0;border-radius:50%;background:radial-gradient(circle,#b8301a 8px,#fff 9px,#fff 12px,#0000 13px);touch-action:none' }); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.onpointermove = q => { const r = wrap.getBoundingClientRect(); p[0] = Math.max(0, Math.min(1, (q.clientX - r.left) / r.width)); p[1] = Math.max(0, Math.min(1, (q.clientY - r.top) / r.height)); put(); }; }; b.onpointerup = b.onpointercancel = () => b.onpointermove = null; b.onkeydown = e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); p[0] = Math.max(0, Math.min(1, p[0] + m[0] * .005)); p[1] = Math.max(0, Math.min(1, p[1] + m[1] * .005)); put(); } }; return b; });
        const put = () => { hs.forEach((b, i) => { b.style.left = P[i][0] * 100 + '%'; b.style.top = P[i][1] * 100 + '%'; }); pl.setAttribute('points', P.map(p => p.join()).join(' ')); }; put(); wrap.append(v, svg, ...hs);
        box.replaceChildren(h('p', {}, 'Ajusta las esquinas al borde del papel.'), wrap, h('div', { className: 'seg' }, h('button', { className: 'btn', id: 'scRot', onclick: () => { const c = h('canvas', { width: src.height, height: src.width }), x = c.getContext('2d'); x.translate(src.height, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); src = c; P = detect(); draw(); } }, 'Girar'), h('button', { className: 'btn', id: 'scAll', onclick: () => { P = [[0, 0], [1, 0], [1, 1], [0, 1]]; draw(); } }, 'Foto entera')));
        foot.replaceChildren(h('button', { className: 'btn', onclick: () => close() }, 'Cancelar'), h('button', { className: 'btn main', id: 'scNext', onclick: () => { step = 1; draw(); } }, 'Enderezar'));
      } else {
        try { out = straighten(src, P, mode, a4); } catch (e) { toast(friendly(e)); step = 0; return draw(); } out.style.cssText = 'display:block;max-width:100%;max-height:52dvh;margin:0 auto 10px;border:1px solid var(--line)'; out.id = 'scOut';
        box.replaceChildren(out, h('div', { className: 'seg' }, [['color', 'Color'], ['gris', 'Gris'], ['bn', 'Blanco y negro'], ['foto', 'Foto']].map(([m, t]) => h('button', { className: 'btn', id: 'sf-' + m, 'aria-pressed': String(m === mode), onclick: () => { mode = m; draw(); } }, t))), h('label', { className: 'k' }, h('input', { type: 'checkbox', id: 'scA4', checked: a4, onchange: e => { a4 = e.target.checked; draw(); } }), 'Es una hoja A4 (corrige las proporciones)'));
        foot.replaceChildren(h('button', { className: 'btn', onclick: () => { step = 0; draw(); } }, 'Volver'), h('button', { className: 'btn main', id: 'scOk', onclick: () => close({ src: out.toDataURL('image/jpeg', .85), w: out.width, h: out.height }) }, n < of ? 'Siguiente' : 'Listo'));
      }
    }; draw(); return [box, foot];
  });
}
async function scan() {
  const fs = await pick('image/*', true); if (!fs.length) return; const done = [];
  for (const [i, f] of fs.entries()) { let r; try { r = await scanDialog(f, i + 1, fs.length); } catch (e) { toast(friendly(e)); continue; } if (!r) { if (!done.length) return; break; } done.push(r); }
  if (!done.length) return; const add = view === 'pdf' && P.pages.length ? 'add' : '';
  const ok = await busy('Creando el PDF…', async () => { const b = await imagesToPdf(done, 0); if (add === 'add') mark(); else await resetPdf('Escaneo ' + new Date().toLocaleDateString('es-ES').replace(/\//g, '-')); await addPdf(b, 'Escaneo'); return true; }); if (ok) { show('pdf'); drawPages(); pdfPersist(); }
}
