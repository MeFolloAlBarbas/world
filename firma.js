// Firmas: dibujar, escribir o usar una foto
const trim = c => { const x = c.getContext('2d'), { data } = x.getImageData(0, 0, c.width, c.height); let a = c.width, b = c.height, r = -1, d = -1; for (let i = 3, n = 0; i < data.length; i += 4, n++) if (data[i] > 12) { const px = n % c.width, py = n / c.width | 0; if (px < a) a = px; if (px > r) r = px; if (py < b) b = py; if (py > d) d = py; } if (r < 0) return null; const m = 6, w = r - a + 1 + 2 * m, hh = d - b + 1 + 2 * m, o = h('canvas', { width: w, height: hh }); o.getContext('2d').drawImage(c, m - a, m - b); return { src: o.toDataURL('image/png'), w, h: hh }; };
const drawStrokes = (x, strokes, k) => { x.lineCap = x.lineJoin = 'round'; for (const s of strokes) { x.strokeStyle = x.fillStyle = s.c; x.lineWidth = s.w * k; const p = s.p.map(q => [q[0] * k, q[1] * k]); x.beginPath(); if (p.length < 3) { x.arc(p[0][0], p[0][1], s.w * k * .6, 0, 7); x.fill(); continue; } x.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); x.lineTo(...p.at(-1)); x.stroke(); } };
const pen = (canvas, opt, onEnd) => { // dibuja en un canvas; devuelve los trazos en px de pantalla
  const strokes = []; let s; const k = Math.min(3, devicePixelRatio || 1);
  const redraw = () => { canvas.width = canvas.clientWidth * k; canvas.height = canvas.clientHeight * k; drawStrokes(canvas.getContext('2d'), strokes, k); };
  const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.onpointerdown = e => { if (s || !e.isPrimary) return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); s = { c: opt.c, w: opt.w, p: [at(e)] }; strokes.push(s); redraw(); };
  canvas.onpointermove = e => { if (!s || !e.isPrimary) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) s.p.push(at(q)); redraw(); };
  canvas.onpointerup = canvas.onpointercancel = () => { if (s) { s = null; onEnd?.(); } };
  let base = canvas.clientWidth; const rescale = () => { const q = canvas.clientWidth / base; base = canvas.clientWidth; for (const t of strokes) { t.w *= q; t.p = t.p.map(a => [a[0] * q, a[1] * q]); } redraw(); }, cancel = () => { if (s) { strokes.pop(); s = null; redraw(); } };
  return { strokes, rescale, cancel, redraw, image: () => { const K = 3, c = h('canvas', { width: canvas.clientWidth * K, height: canvas.clientHeight * K }); drawStrokes(c.getContext('2d'), strokes, K); return trim(c); } };
};
const INKS = [['#111111', 'Negro'], ['#1238a8', 'Azul']];
const FACES = ['Dancing Script', 'Caveat', 'Homemade Apple'];
async function photoSig(f, col) { // quita el papel y deja solo el trazo
  const s = await imgFile(f, 1200), i = await loadImg(s.src), c = h('canvas', { width: s.w, height: s.h }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, s.w, s.h); x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, s.w, s.h), p = d.data, N = 32, gw = Math.ceil(s.w / N), gh = Math.ceil(s.h / N), bg = new Float32Array(gw * gh), lum = new Float32Array(s.w * s.h);
  for (let n = 0; n < lum.length; n++) lum[n] = .3 * p[n * 4] + .59 * p[n * 4 + 1] + .11 * p[n * 4 + 2];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) { const v = []; for (let y = gy * N; y < Math.min(s.h, gy * N + N); y += 2) for (let q = gx * N; q < Math.min(s.w, gx * N + N); q += 2) v.push(lum[y * s.w + q]); v.sort((a, b) => a - b); bg[gy * gw + gx] = v[v.length * .85 | 0]; }
  const n = parseInt(col.slice(1), 16);
  for (let k = 0; k < lum.length; k++) { const y = k / s.w | 0, q = k % s.w, dif = 1 - lum[k] / Math.max(40, bg[(y / N | 0) * gw + (q / N | 0)]), a = Math.max(0, Math.min(1, (dif - .22) / .25)); p[k * 4] = n >> 16; p[k * 4 + 1] = n >> 8 & 255; p[k * 4 + 2] = n & 255; p[k * 4 + 3] = a * 255; }
  x.putImageData(d, 0, 0); return trim(c);
}
const createSig = () => {
  let mode = 'draw', col = INKS[0][0], photo = null, file = null, face = 0, pd; const opt = { c: col, w: 2.6 };
  return dialog('Nueva firma', close => {
    const body = h('div'), keep = h('input', { type: 'checkbox', id: 'sigKeep', checked: true }), name = h('input', { id: 'sigName', placeholder: 'Tu nombre', autocomplete: 'name' }), prev = h('canvas', { id: 'sigPrev', width: 900, height: 240, style: 'width:100%;background:#fff;border:1px solid var(--line);border-radius:8px;display:block' });
    const typed = () => { const x = prev.getContext('2d'); x.clearRect(0, 0, 900, 240); let z = 130; x.fillStyle = col; do { x.font = `${z}px "${FACES[face]}"`; z -= 6; } while (x.measureText(name.value).width > 840 && z > 20); x.textBaseline = 'middle'; x.fillText(name.value, 30, 120); };
    const typedLoad = async () => { await document.fonts.load(`60px "${FACES[face]}"`).catch(() => {}); typed(); };
    const tabs = h('div', { className: 'seg' }, [['draw', 'Dibujar'], ['type', 'Escribir'], ['photo', 'Foto']].map(([m, t]) => h('button', { className: 'btn', id: 'sm-' + m, onclick: () => { mode = m; draw(); } }, t)));
    const inks = h('div', { className: 'seg' }, INKS.map(([c, t]) => h('button', { className: 'btn', id: 'ink' + c.slice(1), onclick: async () => { col = opt.c = c; if (pd) { pd.strokes.forEach(s => s.c = c); pd.redraw(); } if (mode === 'type') typed(); if (file) { photo = await photoSig(file, col).catch(() => null); draw(); return; } mark(); } }, t)));
    const mark = () => { for (const b of tabs.children) b.setAttribute('aria-pressed', b.id === 'sm-' + mode); for (const b of inks.children) b.setAttribute('aria-pressed', b.id === 'ink' + col.slice(1)); };
    const draw = () => {
      mark(); pd = mode === 'draw' ? pd : null;
      if (mode === 'draw') { const c = h('canvas', { id: 'pad', 'aria-label': 'Zona para firmar' }); const old = pd?.strokes ?? []; body.replaceChildren(c, h('div', { className: 'seg', style: 'margin-top:8px' }, h('button', { className: 'btn', id: 'padUndo', onclick: () => { pd.strokes.pop(); pd.redraw(); } }, 'Deshacer trazo'), h('button', { className: 'btn', id: 'padClear', onclick: () => { pd.strokes.length = 0; pd.redraw(); } }, 'Borrar'), h('button', { className: 'btn', id: 'padW', onclick: e => { opt.w = opt.w === 2.6 ? 4 : 2.6; e.target.textContent = opt.w === 2.6 ? 'Trazo grueso' : 'Trazo fino'; } }, 'Trazo grueso'))); pd = pen(c, opt); pd.strokes.push(...old); requestAnimationFrame(pd.redraw); }
      if (mode === 'type') { name.oninput = typed; body.replaceChildren(h('label', { className: 'f' }, 'Nombre', name), prev, h('div', { className: 'seg', style: 'margin-top:8px' }, FACES.map((f, i) => h('button', { className: 'btn', style: `font-family:"${f}",cursive`, onclick: () => { face = i; typedLoad(); } }, 'Letra ' + (i + 1))))); typedLoad(); }
      if (mode === 'photo') body.replaceChildren(h('p', {}, 'Firma en un papel blanco con bolígrafo oscuro, hazle una foto de cerca y elígela. Se quita el fondo.'), h('button', { className: 'btn', id: 'sigPhoto', onclick: async () => { const [f] = await pick('image/*'); if (!f) return; try { file = f; photo = await photoSig(f, col); if (!photo) toast('No se distingue la firma. Prueba con más luz.'); } catch (e) { toast(friendly(e)); } draw(); } }, photo ? 'Elegir otra foto' : 'Elegir foto'), photo ? h('img', { src: photo.src, alt: 'Firma sin fondo', style: 'display:block;max-width:100%;max-height:200px;background:#fff;margin-top:10px;border-radius:8px' }) : '');
    };
    draw();
    return [tabs, body, h('div', { style: 'margin-top:8px' }, inks), h('label', { className: 'k' }, keep, 'Guardarla en este móvil para la próxima vez'), acts(close, 'Usar firma', () => { const s = mode === 'draw' ? pd.image() : mode === 'type' ? (name.value.trim() ? trim(prev) : null) : photo; if (!s) { toast('Todavía no hay ninguna firma.'); return; } return { ...s, id: uid(), keep: keep.checked }; })];
  });
};
const newSig = async () => { const s = await createSig(); if (s?.keep) { await store.set('sigs', [...(await store.get('sigs') ?? []), { id: s.id, src: s.src, w: s.w, h: s.h }]); drawSigs(); } return s; };
const chooseSig = async always => {
  saveRange(); const all = await store.get('sigs') ?? []; if (!all.length) return newSig(); if (all.length === 1 && !always) return { ...all[0], only: true };
  const v = await dialog('Elige una firma', close => [...all.map((s, i) => h('button', { className: 'sig', id: 'pickSig' + i, style: 'width:100%;margin-bottom:8px;border:1px solid var(--line)', 'aria-label': 'Usar firma ' + (i + 1), onclick: () => close(s) }, h('img', { src: s.src, alt: '' }))), acts(close, 'Nueva firma', () => 'new')]);
  return v === 'new' ? newSig() : v;
};
async function drawSigs() {
  const all = await store.get('sigs') ?? [];
  $('sigList').replaceChildren(h('h2', {}, all.length ? 'Tus firmas' : 'Crea tu firma'), h('p', {}, all.length ? 'Solo están en este móvil. Aparecen al pulsar Firma en un documento o PDF.' : 'Dibújala con el dedo, escríbela o sácala de una foto. Se guarda solo en este móvil.'),
    ...all.map((s, i) => h('div', { className: 'sig' }, h('img', { src: s.src, alt: 'Firma ' + (i + 1) }), h('button', { className: 'btn', onclick: () => saveFile(`firma ${i + 1}.png`, new Blob([dataBytes(s.src)], { type: 'image/png' })) }, 'Guardar'), h('button', { className: 'btn', onclick: async () => { await store.set('sigs', all.filter(x => x.id !== s.id)); drawSigs(); toast('Firma borrada.', 'Deshacer', async () => { const l = await store.get('sigs') ?? []; l.splice(i, 0, s); await store.set('sigs', l); drawSigs(); }); } }, 'Borrar'))),
    h('button', { className: 'btn main', id: 'sigNew', style: 'justify-self:start', onclick: newSig }, 'Nueva firma'), h('p', { style: 'margin-top:14px;font-size:15px' }, 'Es una firma dibujada. No equivale a firmar con certificado digital, DNI electrónico o Cl@ve, que es lo que suelen pedir los trámites oficiales.'));
}
drawSigs();
