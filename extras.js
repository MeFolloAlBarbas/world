// Convertir empezando por el archivo, buscar en el PDF, versiones anteriores y zoom del texto
async function convertAny() {
  const fs = await pick('application/pdf,.pdf,.docx,.txt,.md,.html,.htm,image/*', true); if (!fs.length) return;
  const f = fs[0], x = ext(f.name), kind = f.type.startsWith('image/') ? 'img' : x === 'pdf' || f.type === 'application/pdf' ? 'pdf' : x === 'docx' ? 'word' : 'txt', c = id => CONV.find(q => q[0] === id)[4];
  if (fs.length > 1 && kind !== 'img') return openAny(fs);
  const by = { img: [['pdf', 'PDF', () => runConv(c('i2p'), fs), fs.length > 1 ? `Las ${fs.length} fotos en un solo PDF` : 'La foto en una página'], fs.length === 1 && ['doc', 'Word con el texto', () => runConv(c('i2w'), fs), 'Lee lo que pone en la foto']], pdf: [['doc', 'Word', () => runConv(c('p2w'), fs), 'Texto, tablas e imágenes editables'], ['img', 'Fotos', () => runConv(c('p2i'), fs), 'Cada página en JPG'], ['text', 'Texto', () => runConv(c('p2t'), fs), 'Sin formato'], ['small', 'PDF más ligero', async () => { const b = await busy('Abriendo…', async () => (await readPdf(await bytesOf(f))).bytes); if (b) lighten(b, stem(f.name)); }, 'El mismo PDF ocupando menos']], word: [['pdf', 'PDF', () => runConv(c('w2p'), fs), 'Para enviar o firmar'], ['text', 'Texto', () => runConv(c('w2t'), fs), 'Sin formato']], txt: [['pdf', 'PDF', () => runConv(c('t2p'), fs)], ['doc', 'Word', () => runConv(toFmt('docx'), fs)]] };
  menu(`Convertir «${stem(f.name).slice(0, 40)}» en…`, by[kind].filter(Boolean).map((m, i) => [m[0], m[1], m[2], m[3], 'ca' + i]));
}

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let fQ = '', fL = [], fN = -1;
async function findPdf(given) {
  const i = h('input', { id: 'pfQ', type: 'search', value: fQ, enterKeyHint: 'search' }), v = typeof given === 'string' ? given : await dialog('Buscar en el PDF', close => [h('form', { onsubmit: e => { e.preventDefault(); if (i.value.trim()) close(i.value.trim()); } }, h('label', { className: 'f' }, 'Palabra o frase', i)), acts(close, 'Buscar', () => i.value.trim() || undefined)]); if (!v) return; fQ = v;
  const r = await busy('Buscando…', async () => { const q = plain(v), out = []; let any = false; for (const [n, p] of P.pages.entries()) { progress(`Buscando en la página ${n + 1} de ${P.pages.length}…`, n / P.pages.length); const g = await P.src[p.src].js.getPage(p.i + 1), w = g.getViewport({ scale: 1, rotation: (p.base + p.rot) % 360 }), tc = await g.getTextContent(); let s = ''; const at = []; for (const t of tc.items) { if (t.str) any = true; at.push([s.length, t]); s += plain(t.str) + (t.hasEOL ? ' ' : ''); } let k = -1; while ((k = s.indexOf(q, k + 1)) >= 0) { const [o, t] = at.findLast(a => a[0] <= k && a[1].str), L = Math.max(1, t.str.length), a = (k - o) / L, b = Math.min(1, (k - o + q.length) / L), [A, B, C, E, X, Y] = t.transform, m = Math.hypot(A, B) || 1, ux = A / m * t.width, uy = B / m * t.width, c = [[a, 0], [b, 0], [a, 1], [b, 1]].map(([z, y]) => w.convertToViewportPoint(X + ux * z + C * y * .9, Y + uy * z + E * y * .9)); const xs = c.map(z => z[0]), ys = c.map(z => z[1]); out.push({ id: p.id, x: Math.min(...xs) / p.w, y: Math.min(...ys) / p.h, w: (Math.max(...xs) - Math.min(...xs)) / p.w, h: (Math.max(...ys) - Math.min(...ys)) / p.h }); } } return { out, any }; }, true);
  if (!r) return; if (!r.out.length) return toast(r.any ? `«${v}» no aparece en este PDF.` : 'Este PDF es un escaneo. En el menú, usa «Hacer buscable el texto» y vuelve a buscar.');
  if (pGroup === 'Páginas') { pGroup = 'Firmar'; drawPages(); } fL = r.out; fN = -1; findGo(1);
}
const findEnd = () => { document.querySelectorAll('.flash').forEach(e => e.remove()); fL = []; hint(''); };
async function findGo(d) {
  fN = (fN + d + fL.length) % fL.length; const m = fL[fN], f = facing.get(m.id); if (!f) return findEnd(); document.querySelectorAll('.flash').forEach(e => e.remove()); f.append(h('div', { className: 'flash', style: `left:${m.x * 100}%;top:${m.y * 100}%;width:${m.w * 100}%;height:${m.h * 100}%` }));
  hint(`${fN + 1} de ${fL.length}`, h('button', { className: 't', id: 'pfPrev', onclick: () => findGo(-1) }, 'Anterior'), h('button', { className: 't', id: 'pfNext', onclick: () => findGo(1) }, 'Siguiente'), h('button', { className: 't', id: 'pfEnd', onclick: findEnd }, 'Cerrar'));
  const b = pagesBox.getBoundingClientRect(), a = { f, u: m.x + m.w / 2, v: m.y + m.h / 2 }; pin(a, b.left + b.width / 2, b.top + b.height * .35); settle();
}

// Versiones: una cada diez minutos de trabajo, las seis últimas
const keepVersion = async (d, html) => { const l = await store.get('ver:' + d.id) ?? []; if (l[0]?.html === html || Date.now() - (l[0]?.at ?? 0) < 6e5) return; await store.set('ver:' + d.id, [{ at: Date.now(), html, name: d.name, page: d.page }, ...l].slice(0, 6)); };
async function versions() {
  await saveNow(); const l = await store.get('ver:' + D.id) ?? []; if (!l.length) return toast('Todavía no hay versiones anteriores.');
  const words = x => { const e = document.createElement('template'); e.innerHTML = x; return e.content.textContent.trim().split(/\s+/).filter(Boolean).length; };
  menu('Versiones anteriores', l.map((v, i) => ['undo', when(v.at), () => { snap(); ed.innerHTML = v.html; range = null; pickImg(null); changed(true); toast('Has vuelto a una versión anterior.', 'Deshacer', () => go(-1)); }, `${words(v.html)} palabras`, 'vr' + i]));
}

// Pellizco en el documento: agranda la letra en pantalla, no en el archivo
let dz = 1, dp = null; const setDz = z => { dz = Math.max(.7, Math.min(2.4, Math.abs(z - 1) < .05 ? 1 : z)); ed.style.zoom = dz === 1 ? '' : dz; }; store.get('dz').then(z => z && setDz(z));
$('docScroll').addEventListener('touchstart', e => { if (e.touches.length === 2) { e.preventDefault(); dp = { d: Math.max(20, two(e.touches).d), z: dz }; } }, { passive: false });
$('docScroll').addEventListener('touchmove', e => { if (!dp || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); setDz(dp.z * two(e.touches).d / dp.d); }, { passive: false });
$('docScroll').addEventListener('touchend', e => { if (dp && e.touches.length < 2) { dp = null; store.set('dz', dz); toast(`Letra en pantalla al ${Math.round(dz * 100)} %. El archivo no cambia.`); } });
$('docScroll').style.touchAction = 'pan-x pan-y';

// Pide al navegador que no borre los datos para hacer sitio
addEventListener('pointerup', () => { navigator.storage?.persist?.().catch(() => {}); }, { once: true });

// Al arrastrar, se alinea solo con el centro de la página y con lo que ya hay puesto
let lastSnap = ''; const guides = (f, x, y) => { document.querySelectorAll('.guide').forEach(e => e.remove()); if (!f) { lastSnap = ''; return; } if (x != null) f.append(h('div', { className: 'guide', style: `left:${x * 100}%;top:0;bottom:0;width:1px` })); if (y != null) f.append(h('div', { className: 'guide', style: `top:${y * 100}%;left:0;right:0;height:1px` })); };
function snapTo(p, i, b) {
  const near = (vals, own, size) => { let best = null, d = 5 / size; for (const v of vals) for (const o of own) if (Math.abs(v - o.at) < d) { d = Math.abs(v - o.at); best = { v, off: o.off }; } return best; }, others = p.items.filter(x => x !== i);
  const X = near([.5, ...others.flatMap(o => [o.x, o.x + o.w / 2])], [{ at: i.x, off: 0 }, { at: i.x + i.w / 2, off: i.w / 2 }], b.width), Y = near(others.flatMap(o => [o.y, o.y + o.h]), [{ at: i.y, off: 0 }, { at: i.y + i.h, off: i.h }], b.height);
  if (X) i.x = X.v - X.off; if (Y) i.y = Y.v - Y.off; guides(facing.get(p.id), X?.v, Y?.v); const k = `${X?.v},${Y?.v}`; if (k !== lastSnap && (X || Y)) buzz(); lastSnap = k;
}

// Ancho de las columnas de una tabla: se arrastran las divisiones
const colsOf = t => { const n = Math.max(...[...t.rows].map(r => [...r.cells].reduce((s, c) => s + c.colSpan, 0))); let g = t.querySelector(':scope>colgroup'); if (!g || g.children.length !== n || [...g.children].some(c => !(parseFloat(c.style.width) > 0))) { g?.remove(); g = h('colgroup', {}, Array.from({ length: n }, () => h('col', { style: `width:${(100 / n).toFixed(2)}%` }))); t.prepend(g); } return [...g.children]; };
let colT = null; const colHandles = () => {
  const box = $('docScroll'), t = cell()?.closest('table'), old = box.querySelectorAll('.colh'); if (!t) { old.forEach(e => e.remove()); colT = null; return; } if (colT?.drag) return;
  const w = [...(t.querySelector(':scope>colgroup')?.children ?? [])].map(c => parseFloat(c.style.width)), n = Math.max(...[...t.rows].map(r => [...r.cells].reduce((s, c) => s + c.colSpan, 0))), ws = w.length === n && w.every(x => x > 0) ? w : Array(n).fill(100 / n), sum = ws.reduce((a, b) => a + b, 0), r = t.getBoundingClientRect(), b = box.getBoundingClientRect(); const keep = colT?.t === t && old.length === n - 1; if (!keep) old.forEach(e => e.remove()); colT = { t }; let x = 0;
  ws.slice(0, -1).forEach((q, i) => { x += q; if (keep) { old[i].style.left = r.left - b.left + box.scrollLeft + r.width * x / sum + 'px'; old[i].style.top = r.top - b.top + box.scrollTop + 'px'; old[i].style.height = r.height + 'px'; return; } const e = h('button', { className: 'colh', id: 'colh' + i, tabIndex: -1, 'aria-label': `Ancho de la columna ${i + 1}`, style: `left:${r.left - b.left + box.scrollLeft + r.width * x / sum}px;top:${r.top - b.top + box.scrollTop}px;height:${r.height}px`, onmousedown: q => q.preventDefault() });
    e.onpointerdown = ev => { ev.preventDefault(); e.setPointerCapture(ev.pointerId); const c = colsOf(t), W = c.map(k => parseFloat(k.style.width)), S = W.reduce((a, b) => a + b, 0), x0 = ev.clientX, left = parseFloat(e.style.left), tw = t.getBoundingClientRect().width; colT.drag = true; e.onpointermove = m => { const lim = Math.min(8, S / n / 2), d = Math.max(lim - W[i], Math.min(W[i + 1] - lim, (m.clientX - x0) / tw * S)); c[i].style.width = (W[i] + d).toFixed(2) + '%'; c[i + 1].style.width = (W[i + 1] - d).toFixed(2) + '%'; e.style.left = left + d / S * tw + 'px'; }; e.onpointerup = e.onpointercancel = () => { e.onpointermove = e.onpointerup = null; colT.drag = false; changed(true); colHandles(); }; };
    box.append(e); });
};
new ResizeObserver(() => { if (colT) colHandles(); }).observe(ed);
