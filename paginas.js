// PDF: unir, ordenar, girar, firmar, anotar
let pGroup = 'Firmar';
const P = { name: '', src: {}, pages: [] };
let selIt = null, inkOn = null, pHist = [], pT;
const copyPages = () => P.pages.map(p => ({ ...p, items: p.items.map(i => ({ ...i })) }));
let pFut = [], hlOn = false;
const mark = () => { pFut = []; pHist.push(copyPages()); if (pHist.length > 60) pHist.shift(); };
const pdfTitle = () => P.pages.length ? `${P.name || 'PDF'} · ${P.pages.length} ${P.pages.length === 1 ? 'página' : 'páginas'}` : 'PDF';
// Cada PDF abierto queda guardado en el dispositivo: los seis últimos
const pdfFlush = async () => {
  if (!pT) return; clearTimeout(pT); pT = null; if (!P.pages.length || !P.id) return;
  const used = new Set(P.pages.map(p => p.src)), rec = { name: P.name, src: Object.values(P.src).filter(s => used.has(s.id)).map(({ id, bytes, vals }) => ({ id, bytes, vals: { ...vals } })), pages: copyPages() }, id = P.id, meta = { id, name: P.name || 'PDF', n: P.pages.length, at: Date.now(), signed: P.pages.some(p => p.items.some(i => i.label === 'Firma')) };
  const used2 = [...new Set(P.pages.map(p => p.src))].map(k => P.src[k]).filter(Boolean); indexPdf(id, used2);
  await store.set('pdf:' + id, rec); const ix = [meta, ...(await store.get('pdfs') ?? []).filter(x => x.id !== id)]; for (const x of ix.splice(6)) { await store.del('pdf:' + x.id); await store.del('txt:' + x.id); } await store.set('pdfs', ix);
};
const pdfPersist = () => { clearTimeout(pT); pT = setTimeout(pdfFlush, 700); };
addEventListener('pagehide', pdfFlush); document.addEventListener('visibilitychange', () => document.hidden && pdfFlush());
const resetPdf = async name => { await pdfFlush(); P.id = uid(); P.name = name ?? ''; P.src = {}; P.pages = []; pHist = []; pFut = []; selIt = null; pLast = null; pGroup = 'Firmar'; P.told = P.taught = false; setZ(1); };
async function loadPdf(id) { const s = await store.get('pdf:' + id); if (!s?.pages?.length) throw new Error('Este PDF ya no está en el móvil. Ábrelo de nuevo desde tus archivos.'); await resetPdf(s.name); for (const x of s.src) await addSource(x.id, x.bytes, x.vals); P.id = id; P.pages = s.pages; }
async function addSource(id, raw, vals = {}) { const { js, bytes } = await readPdf(raw); P.src[id] = { id, bytes, js, vals, ann: {} }; return js; }
async function addPdf(bytes, name, at = P.pages.length) {
  const id = uid(), js = await addSource(id, bytes), ps = [];
  for (let i = 0; i < js.numPages; i++) { const g = await js.getPage(i + 1), v = g.getViewport({ scale: 1 }); ps.push({ id: uid(), src: id, i, rot: 0, base: g.rotate, w: v.width, h: v.height, items: [] }); }
  P.pages.splice(at, 0, ...ps); P.name ||= stem(name);
  let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); if (/\/ByteRange\s*\[/.test(s)) toast('Este PDF ya lleva una firma digital. Si guardas cambios, esa firma dejará de ser válida.');
}
async function imagesToPdf(files, margin = 20) {
  await lib('PDFLib'); const pdf = await PDFLib.PDFDocument.create();
  for (const [n, f] of files.entries()) { progress(`Añadiendo la imagen ${n + 1} de ${files.length}…`, n / files.length); const s = f.src ? f : await imgFile(f, 2200), im = s.src.startsWith('data:image/png') ? await pdf.embedPng(dataBytes(s.src)) : await pdf.embedJpg(dataBytes(s.src)), land = s.w > s.h, W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89, k = Math.min((W - 2 * margin) / s.w, (H - 2 * margin) / s.h), g = pdf.addPage([W, H]); g.drawImage(im, { x: (W - s.w * k) / 2, y: (H - s.h * k) / 2, width: s.w * k, height: s.h * k }); }
  return pdf.save();
}
async function filesToPages(files, at) {
  let imgs = []; const flush = async () => { if (imgs.length) { const b = await imagesToPdf(imgs), n = P.pages.length; await addPdf(b, imgs[0].name, at); if (at != null) at += P.pages.length - n; imgs = []; } };
  for (const f of files) {
    if (f.type.startsWith('image/')) { imgs.push(f); continue; }
    await flush(); progress('Abriendo ' + f.name + '…'); const x = ext(f.name), n = P.pages.length;
    if (x === 'pdf' || f.type === 'application/pdf') await addPdf(await bytesOf(f), f.name, at);
    else { const d = await openAsDoc(f), r = await withHtml(d.html, l => exportDoc(l, d.name, d.page, 'pdf')); await addPdf(r.bytes, f.name, at); if (d.warn.length) toast('Revisa el resultado: puede cambiar ' + d.warn.join('; ') + '.'); }
    if (at != null) at += P.pages.length - n;
  }
  await flush();
}
const PDF_ACCEPT = 'application/pdf,.pdf,image/*,.docx,.txt';
async function openPdfs(add) {
  const fs = await pick(PDF_ACCEPT, true); if (!fs.length) return;
  await busy('Abriendo…', async () => { if (!add) await resetPdf(); else mark(); await filesToPages(fs); });
  show('pdf'); drawPages(); pdfPersist(); return P.pages.length > 0;
}

const itemPt = p => p.w; // ancho visible de la página, en puntos
const io = new IntersectionObserver(es => es.forEach(e => { e.target._v = e.isIntersecting; e.isIntersecting ? paint(e.target) : release(e.target); }), { root: $('pages'), rootMargin: '900px 0px' });
const release = f => { const c = f.querySelector('canvas'); f._task?.cancel(); if (c && c.width > 1) { c.width = c.height = 1; f._done = ''; } };
async function paint(f) {
  const p = f._p, c = f.querySelector('canvas'), key = p.src + p.i + p.rot + f.clientWidth; if (f._done === key || !f.clientWidth) return; f._done = key;
  try {
    const g = await P.src[p.src].js.getPage(p.i + 1), s = Math.min(f.clientWidth / p.w * Math.min(2.5, devicePixelRatio || 1), Math.sqrt(9e6 / (p.w * p.h))), v = g.getViewport({ scale: s, rotation: (p.base + p.rot) % 360 });
    if (f._done !== key) return; f._task?.cancel(); const o = h('canvas', { width: Math.ceil(v.width), height: Math.ceil(v.height) }); f._task = g.render({ canvasContext: o.getContext('2d'), viewport: v, annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS }); await f._task.promise; if (f._v !== false && f._done === key) c.replaceWith(o);
  } catch (e) { if (e?.name !== 'RenderingCancelledException') console.error(e); f._done = ''; }
}
const facing = new Map();
const pageAct = (fn, msg) => { mark(); fn(); drawPages(); pdfPersist(); if (msg) toast(msg, 'Deshacer', pUndo); };
let pLast = null;
function drawPages() {
  selIt = null; inkOn = null; stopPlace(); itemBar(); if (view === 'pdf') show('pdf', true);
  const box = $('pages'), grid = pGroup === 'Páginas' && P.pages.length > 0, was = box.classList.contains('grid'), top = box.scrollTop;
  if (!P.pages.length) { io.disconnect(); facing.clear(); toolbar(); $('zoom').hidden = true; box.classList.remove('grid'); box.replaceChildren(h('div', { className: 'empty' }, h('h2', {}, 'Abre un PDF para firmarlo'), h('p', {}, 'También puedes elegir varios PDF, fotos o documentos de Word a la vez: se unen en uno solo, en ese orden.'), h('div', { className: 'seg' }, h('button', { className: 'btn main', id: 'pOpen', onclick: () => openPdfs(false) }, 'Elegir archivos'), h('button', { className: 'btn', id: 'pScan', onclick: scan }, 'Escanear un papel')))); return; }
  io.disconnect(); facing.clear(); box.classList.toggle('grid', grid);
  box.replaceChildren(...P.pages.map((p, n) => {
    const f = h('div', { className: 'pgface', style: `aspect-ratio:${p.w}/${p.h}` }, h('canvas', { width: 1, height: 1 })); f._p = p; facing.set(p.id, f);
    const el = h('div', { className: 'pg', id: 'pg-' + p.id }, f, grid ? h('button', { className: 'pgno', 'aria-pressed': String(!!p.on), 'aria-label': `Página ${n + 1}, seleccionar` }, n + 1) : h('div', { className: 'pgno' }, `${n + 1} de ${P.pages.length}`));
    el._p = p; if (grid) { el.classList.toggle('on', !!p.on); el.onclick = () => { if (el._skip) { el._skip = false; return; } p.on = !p.on; pLast = p.id; el.classList.toggle('on', p.on); el.querySelector('.pgno').setAttribute('aria-pressed', p.on); toolbar(); }; }
    p.items.forEach(i => f.append(itemEl(p, i))); if (!grid) fields(p, f); return el;
  }));
  facing.forEach(f => io.observe(f)); toolbar(); $('zoom').hidden = grid; if (was === grid) box.scrollTop = top; else if (!grid && pLast) $('pg-' + pLast)?.scrollIntoView(); else box.scrollTop = 0; pageNow();
}
// Casillas de formulario: se rellenan aquí y se escriben en el PDF al guardar
const annsOf = async p => { const s = P.src[p.src]; return s.ann[p.i] ??= (await (await s.js.getPage(p.i + 1)).getAnnotations()).filter(a => a.subtype === 'Widget' && a.fieldName && /^(Tx|Btn|Ch|Sig)$/.test(a.fieldType) && !a.pushButton && !a.hidden); };
async function fields(p, f) {
  const s = P.src[p.src]; let as; try { as = await annsOf(p); } catch { return; } if (!as.length || !f.isConnected) return;
  const R = (p.base + p.rot) % 360, v = (await s.js.getPage(p.i + 1)).getViewport({ scale: 1, rotation: R }), seen = {}; f.querySelectorAll('.ff').forEach(x => x.remove());
  const set = (n, x) => { s.vals[n] = x; document.querySelectorAll('.ff [data-f]').forEach(e => { if (e.dataset.f === n && e.dataset.s === p.src && e !== document.activeElement) sync(e, x); }); pdfPersist(); };
  const sync = (e, x) => { if (e.type === 'checkbox') e.checked = x; else if (e.type === 'radio') e.checked = +e.dataset.n === x.n; else e.value = x; };
  f.querySelectorAll('.sigf').forEach(x => x.remove());
  for (const a of as.filter(a => a.fieldType === 'Sig' && !a.fieldValue)) { const c = v.convertToViewportPoint((a.rect[0] + a.rect[2]) / 2, (a.rect[1] + a.rect[3]) / 2), t = R % 180, w = Math.abs(a.rect[2] - a.rect[0]), hh = Math.abs(a.rect[3] - a.rect[1]), W = t ? hh : w, H = t ? w : hh, cx = c[0] / p.w, cy = c[1] / p.h; if (W < 8 || H < 8 || p.items.some(i => i.label === 'Firma' && Math.abs(i.x + i.w / 2 - cx) < W / p.w / 2 && Math.abs(i.y + i.h / 2 - cy) < H / p.h / 2)) continue;
    f.prepend(h('button', { className: 'sigf', style: `left:${cx * 100}%;top:${cy * 100}%;width:${W / p.w * 100}%;height:${H / p.h * 100}%`, onclick: async () => { const g = await chooseSig(); if (!g) return; const k = Math.min(W * .95 / g.w, H * .95 / g.h), i = { id: uid(), type: 'img', src: g.src, label: 'Firma', w: g.w * k / p.w, h: g.h * k / p.h }; i.x = cx - i.w / 2; i.y = cy - i.h / 2; mark(); p.items.push(i); selIt = { p, i }; redrawItems(p); fields(p, f); itemBar(); toolbar(); pdfPersist(); buzz(); } }, 'Firmar aquí')); }
  f.prepend(...as.filter(a => a.fieldType !== 'Sig').map(a => {
    const [x0, y0, x1, y1] = a.rect, c = v.convertToViewportPoint((x0 + x1) / 2, (y0 + y1) / 2), w = x1 - x0, hh = y1 - y0, n = a.fieldName, k = seen[n] = (seen[n] ?? -1) + 1, label = a.alternativeText || n; let e, x = s.vals[n];
    const base = { 'data-f': n, 'data-s': p.src, 'aria-label': label, disabled: a.readOnly };
    if (a.checkBox) { e = h('input', { ...base, type: 'checkbox', checked: x ?? (a.fieldValue === a.exportValue && a.fieldValue !== 'Off'), onchange: () => set(n, e.checked) }); }
    else if (a.radioButton) { e = h('input', { ...base, type: 'radio', name: p.id + n, 'data-n': k, checked: x ? x.n === k : a.fieldValue === a.buttonValue && a.fieldValue != null, onchange: () => set(n, { n: k, v: a.buttonValue }) }); }
    else if (a.fieldType === 'Ch') { const val = x ?? [a.fieldValue].flat()[0] ?? '', o = a.options.find(o => o.exportValue === val || o.displayValue === val); e = h('select', { ...base, onchange: () => set(n, e.value) }, h('option', { value: '' }, ''), a.options.map(q => h('option', { value: q.displayValue, selected: q === o }, q.displayValue))); }
    else { e = h(a.multiLine ? 'textarea' : 'input', { ...base, value: x ?? [a.fieldValue].flat()[0] ?? '', oninput: () => set(n, e.value) }); if (a.maxLen) e.maxLength = a.maxLen; if (a.password) e.type = 'password'; }
    const size = a.defaultAppearanceData?.fontSize || Math.min(12, hh * .68); return h('div', { className: 'ff', style: `left:${c[0] / p.w * 100}%;top:${c[1] / p.h * 100}%;width:${w / p.w * 100}%;height:${hh / p.h * 100}%;transform:translate(-50%,-50%) rotate(${R}deg);font-size:${size / p.w * 100}cqw` }, e);
  }));
  if (as.some(a => a.fieldType !== 'Sig' && !a.readOnly) && !P.told && !s.told) { s.told = P.told = true; toast('Este PDF tiene casillas: toca las zonas azules para rellenarlas.'); }
}
async function fillForm(doc, s, out) {
  let form; try { form = doc.getForm(); for (const f of form.getFields()) if (f instanceof PDFLib.PDFSignature) { const refs = f.acroField.getWidgets().map(w => doc.context.getObjectRef(w.dict)); form.acroForm.removeField(f.acroField); for (const g of doc.getPages()) { const l = g.node.Annots(); if (l) for (let i = l.size() - 1; i >= 0; i--) if (refs.includes(l.get(i)) || l.lookup(i) === f.acroField.dict) l.remove(i); } } if (!form.getFields().length) return 0; } catch { return 0; } let bad = 0, big;
  const ok = new Set((await out.embedFont(PDFLib.StandardFonts.Helvetica)).getCharacterSet());
  const extra = async () => { if (!big) { doc.registerFontkit(await lib('fontkit')); big = await doc.embedFont(await extraFont(), { subset: true }); } return big; };
  for (const [n, x] of Object.entries(s.vals)) try {
    const f = form.getField(n), L = PDFLib;
    if (f instanceof L.PDFTextField) { f.setText(x || undefined); if ([...x].some(c => c !== '\n' && !ok.has(c.codePointAt(0)))) f.updateAppearances(await extra()); }
    else if (f instanceof L.PDFCheckBox) x ? f.check() : f.uncheck();
    else if (f instanceof L.PDFRadioGroup) { const o = f.getOptions(); f.select(o.includes(x.v) ? x.v : o[x.n]); }
    else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList) x ? f.select(x) : f.clear();
  } catch (e) { console.warn('casilla', n, e); bad++; }
  try { form.flatten(); } catch (e) { console.warn('formulario', e); if (Object.keys(s.vals).length) bad++; }
  for (const g of doc.getPages()) { const l = g.node.Annots(); if (l) for (let i = l.size() - 1; i >= 0; i--) if (!l.lookup(i)) l.remove(i); }
  return bad;
}
const rotate = p => { p.rot = (p.rot + 90) % 360; const W = p.w, H = p.h; p.w = H; p.h = W; for (const i of p.items) { const cx = i.x + i.w / 2, cy = i.y + i.h / 2, w = i.w * W / H, hh = i.h * H / W; i.x = 1 - cy - w / 2; i.y = cx - hh / 2; i.w = w; i.h = hh; } };
const place = (e, i) => { e.style.left = i.x * 100 + '%'; e.style.top = i.y * 100 + '%'; if (i.type !== 'text') { e.style.width = i.w * 100 + '%'; e.style.height = i.h * 100 + '%'; } };
const textStyle = (e, p, i) => { e.style.fontSize = i.size / p.w * 100 + 'cqw'; e.style.color = i.color; e.style.fontWeight = i.bold ? 700 : 400; e.firstChild.textContent = i.text; };
const textBox = i => { const c = h('canvas').getContext('2d'); c.font = `${i.bold ? 700 : 400} 100px Arial,"Liberation Sans",sans-serif`; const ls = i.text.split('\n'); return [Math.max(...ls.map(l => c.measureText(l).width)) * i.size / 100, ls.length * i.size * 1.2]; };
function itemEl(p, i) {
  const e = h('div', { className: 'it ' + i.type, tabIndex: 0, 'aria-label': i.type === 'text' ? 'Texto: ' + i.text : i.label ?? 'Elemento' }, i.type === 'img' ? h('img', { src: i.src, alt: '', draggable: false }) : h('span'), h('span', { className: 'h' }));
  place(e, i); if (i.type === 'text') { const [w, hh] = textBox(i); i.w = w / p.w; i.h = hh / p.h; textStyle(e, p, i); }
  if (selIt?.i === i) e.classList.add('sel'); if (pGroup === 'Páginas') { e.tabIndex = -1; return e; }
  let st = null;
  e.onpointerdown = ev => { if (inkOn || !ev.isPrimary) return; ev.preventDefault(); ev.stopPropagation(); selectItem(p, i, e); e.setPointerCapture(ev.pointerId); st = { x: ev.clientX, y: ev.clientY, o: { ...i }, size: ev.target.className === 'h', moved: false }; };
  e.onpointermove = ev => {
    if (!st) return; const b = facing.get(p.id).getBoundingClientRect(), dx = (ev.clientX - st.x) / b.width, dy = (ev.clientY - st.y) / b.height;
    if (!st.moved) { if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) < 4) return; mark(); st.moved = true; }
    if (st.size) { if (i.type === 'hl') { i.w = Math.max(.02, st.o.w + dx); i.h = Math.max(.008, st.o.h + dy); } else { const k = Math.max(.15, (st.o.w + dx) / st.o.w); if (i.type === 'text') { i.size = Math.max(5, Math.min(120, st.o.size * k)); textStyle(e, p, i); } i.w = st.o.w * k; i.h = st.o.h * k; } }
    else { i.x = Math.min(1 - Math.min(.03, i.w), Math.max(-i.w + .03, st.o.x + dx)); i.y = Math.min(.985, Math.max(-i.h + .015, st.o.y + dy)); snapTo(p, i, b); }
    place(e, i);
  };
  e.onpointerup = e.onpointercancel = () => { guides(); if (st?.moved) { pdfPersist(); toolbar(); } st = null; };
  e.ondblclick = () => i.type === 'text' && editText(p, i);
  e.onkeydown = ev => { const m = { ArrowLeft: [-.004, 0], ArrowRight: [.004, 0], ArrowUp: [0, -.003], ArrowDown: [0, .003] }[ev.key]; if (m) { ev.preventDefault(); if (!ev.repeat) mark(); i.x += m[0]; i.y += m[1]; place(e, i); pdfPersist(); } if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); delItem(); } if (ev.key === 'Enter' && i.type === 'text') editText(p, i); };
  e.onfocus = () => selectItem(p, i, e);
  return e;
}
const selectItem = (p, i, e) => { if (selIt?.i === i) return; document.querySelectorAll('.it.sel').forEach(x => x.classList.remove('sel')); selIt = i ? { p, i } : null; e?.classList.add('sel'); itemBar(); };
$('pages').addEventListener('pointerdown', e => { if (!e.target.closest('.it') && selIt) selectItem(null, null); });
const delItem = () => { if (!selIt) return; mark(); selIt.p.items.splice(selIt.p.items.indexOf(selIt.i), 1); redrawItems(selIt.p); selIt = null; itemBar(); toolbar(); pdfPersist(); };
const redrawItems = p => { const f = facing.get(p.id); if (!f) return; f.querySelectorAll('.it').forEach(x => x.remove()); p.items.forEach(i => f.append(itemEl(p, i))); };
const scaleItem = k => { const { p, i } = selIt; mark(); if (i.type === 'text') i.size = Math.max(5, Math.min(120, i.size * k)); else { const nw = Math.min(1.2, i.w * k), r = nw / i.w; i.x += (i.w - nw) / 2; i.y += i.h * (1 - r) / 2; i.w = nw; i.h *= r; } redrawItems(p); pdfPersist(); };
function itemBar() {
  const b = $('pbItem'); b.hidden = !selIt; document.body.classList.toggle('ctxon', !!selIt); if (!selIt) return; const { p, i } = selIt, t = (id, n, fn) => h('button', { className: 't', id: 'pi-' + id, onclick: fn }, n);
  b.replaceChildren(...[i.type === 'text' && t('edit', 'Editar', () => editText(p, i)), t('small', '− Menos', () => scaleItem(.85)), t('big', '+ Más', () => scaleItem(1.18)), t('del', 'Eliminar', delItem), i.label === 'Firma' && t('sd', 'Poner fecha debajo', () => { const d = { id: uid(), type: 'text', text: new Date().toLocaleDateString('es-ES'), size: 10, color: '#111111', bold: false }, [w, hh] = textBox(d); mark(); Object.assign(d, { w: w / p.w, h: hh / p.h, x: Math.max(0, i.x + i.w / 2 - w / p.w / 2), y: Math.min(.98 - hh / p.h, i.y + i.h + 4 / p.h) }); p.items.push(d); redrawItems(p); toolbar(); pdfPersist(); }), t('dup', 'Duplicar', () => { mark(); const n = { ...i, id: uid(), x: i.x + .03, y: i.y + .03 }; p.items.push(n); selIt = { p, i: n }; redrawItems(p); pdfPersist(); }), P.pages.length > 1 && t('all', 'En todas las páginas', () => { mark(); P.pages.forEach(q => { if (q !== p) { const w = i.w * p.w / q.w, hh = i.h * p.h / q.h; q.items.push({ ...i, id: uid(), w, h: hh }); redrawItems(q); } }); toast('Copiado en todas las páginas.'); pdfPersist(); })].filter(Boolean)); b.scrollLeft = 0;
}
const current = () => { const r = $('pages').getBoundingClientRect(), mid = r.top + r.height / 2; let best, d = 1e9; for (const p of P.pages) { const b = facing.get(p.id)?.getBoundingClientRect(); if (!b) continue; const x = b.top <= mid && b.bottom >= mid ? 0 : Math.min(Math.abs(b.top - mid), Math.abs(b.bottom - mid)); if (x < d) { d = x; best = p; } } return best; };
const textDialog = (i, title) => { const t = h('textarea', { id: 'txT', rows: 3, value: i.text }), s = h('input', { type: 'number', id: 'txS', min: 5, max: 120, value: Math.round(i.size) }), c = h('select', { id: 'txC' }, [['#111111', 'Negro'], ['#1238a8', 'Azul'], ['#b8301a', 'Rojo']].map(([v, n]) => h('option', { value: v, selected: v === i.color }, n))), b = h('input', { type: 'checkbox', id: 'txB', checked: !!i.bold }); return dialog(title, close => [h('label', { className: 'f' }, 'Texto', t), Object.keys(me).length ? h('div', { className: 'seg' }, MINE.filter(m => me[m[0]]).map(m => h('button', { className: 'btn', id: 'tc-' + m[0], onclick: () => { t.value += (t.value && !/\s$/.test(t.value) ? ' ' : '') + me[m[0]]; t.focus(); } }, m[1]))) : null, h('div', { className: 'two' }, h('label', { className: 'f' }, 'Tamaño', s), h('label', { className: 'f' }, 'Color', c)), h('label', { className: 'k' }, b, 'Negrita'), acts(close, 'Aceptar', () => t.value.trim() ? { text: t.value.replace(/\s+$/, ''), size: Math.max(5, Math.min(120, +s.value || 12)), color: c.value, bold: b.checked } : (toast('Escribe algún texto.'), undefined))]); };
const editText = async (p, i) => { const v = await textDialog(i, 'Editar texto'); if (v) { mark(); Object.assign(i, v); redrawItems(p); pdfPersist(); } };
const addText = async (text = '') => { const i = { type: 'text', text, size: 12, color: '#111111', bold: false }; const v = text ? i : await textDialog(i, 'Añadir texto'); if (v) { Object.assign(i, v); place1(i, ...textBox(i), text ? 'Toca donde va la fecha' : 'Toca donde va el texto'); } };
const CHECK = () => { const c = h('canvas', { width: 120, height: 120 }), x = c.getContext('2d'); x.lineWidth = 15; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#111'; x.beginPath(); x.moveTo(18, 66); x.lineTo(48, 96); x.lineTo(102, 26); x.stroke(); return { src: c.toDataURL(), w: 120, h: 120 }; };

function inkMode() { // escribir a mano sobre la página visible
  if (inkOn) return endInk(true);
  const p = current(), f = facing.get(p.id), c = h('canvas', { className: 'ink' }); selectItem(null, null); f.append(c); inkOn = { p, f, c, pd: pen(c, { c: '#1238a8', w: 2.2 }) }; inkOn.pd.redraw(); inkOn.pd.rescale(); toolbar(); f.scrollIntoView({ block: 'nearest' }); hint('Dibuja con un dedo. Con dos te mueves y acercas');
}
function endInk(keep) { hint(''); const { p, f, c, pd } = inkOn, W = c.clientWidth, H = c.clientHeight; inkOn = null; if (keep && pd.strokes.length) { const s = pd.image(); if (s) { const xs = pd.strokes.flatMap(q => q.p.map(a => a[0])), ys = pd.strokes.flatMap(q => q.p.map(a => a[1])), cx = (Math.min(...xs) + Math.max(...xs)) / 2 / W, cy = (Math.min(...ys) + Math.max(...ys)) / 2 / H, w = s.w / 3 / W, hh = s.h / 3 / H; mark(); const i = { id: uid(), type: 'img', src: s.src, label: 'Dibujo', w, h: hh, x: cx - w / 2, y: cy - hh / 2 }; p.items.push(i); selIt = { p, i }; } } c.remove(); redrawItems(p); itemBar(); toolbar(); pdfPersist(); }

const chosen = () => P.pages.filter(p => p.on);
const pUndo = () => { if (!pHist.length) return; pFut.push(copyPages()); P.pages = pHist.pop(); drawPages(); pdfPersist(); };
const pRedo = () => { if (!pFut.length) return; pHist.push(copyPages()); P.pages = pFut.pop(); drawPages(); pdfPersist(); };
function toolbar() {
  const b = $('pb'), gb = $('pg'); b.hidden = !P.pages.length; gb.hidden = b.hidden || !!inkOn || !!hlOn; requestAnimationFrame(measure); if (b.hidden) return; const left = b.scrollLeft, on = chosen(), n = on.length;
  const T = (id, ic, label, fn, txt = label) => h('button', { className: txt ? 't' : '', id: 'pt-' + id, title: label, 'aria-label': label, onclick: fn }, icon(ic), txt);
  if (inkOn) { b.replaceChildren(T('inkok', 'check', 'Terminar', () => endInk(true)), T('inkundo', 'undo', 'Deshacer trazo', () => { inkOn.pd.strokes.pop(); inkOn.pd.redraw(); }), T('inkno', 'x', 'Descartar', () => endInk(false))); return; }
  if (hlOn) { b.replaceChildren(T('hlok', 'check', 'Terminar', () => hlMode(false)), T('hlundo', 'undo', 'Deshacer', () => { pUndo(); hlMode(true); })); return; }
  gb.replaceChildren(T('undo', 'undo', 'Deshacer', pUndo, ''), T('redo', 'redo', 'Rehacer', pRedo, ''), ...tabsOf(gb, ['Firmar', 'Páginas'], g => { if (g === pGroup) return; if (g === 'Páginas') pLast = current()?.id; pGroup = g; b.scrollLeft = 0; drawPages(); })); $('pt-undo').disabled = !pHist.length; $('pt-redo').disabled = !pFut.length; [...gb.querySelectorAll('.g')].forEach(x => x.setAttribute('aria-pressed', x.textContent === pGroup));
  const shift = d => { const l = P.pages, idx = l.map((p, i) => p.on ? i : -1).filter(i => i >= 0); if (d < 0 ? idx[0] === 0 : idx.at(-1) === l.length - 1) return; pageAct(() => { for (const i of d < 0 ? idx : idx.reverse()) { const [p] = l.splice(i, 1); l.splice(i + d, 0, p); } }); };
  b.replaceChildren(...(pGroup === 'Firmar' ? [T('sign', 'pen', 'Firmar', () => signHere()), T('text', 'text', 'Texto', () => addText()), T('date', 'date', 'Fecha', () => addText(new Date().toLocaleDateString('es-ES'))), T('check', 'check', 'Marca', () => { const c = CHECK(); place1({ type: 'img', src: c.src, label: 'Marca' }, 16, 16, 'Toca donde va la marca', true); }), T('hl', 'hl', 'Resaltar', () => hlMode(true)), T('ink', 'ink', 'Dibujar', inkMode), T('img', 'img', 'Imagen', async () => { const [f] = await pick('image/*'); if (f) busy('Preparando la imagen…', async () => { const s = await imgFile(f, 1600); place1({ type: 'img', src: s.src, label: 'Imagen' }, 220, 220 * s.h / s.w, 'Toca donde va la imagen'); }); })]
    : n ? [T('rot', 'rot', 'Girar', () => pageAct(() => on.forEach(rotate))), T('delsel', 'del', 'Eliminar', () => pageAct(() => { P.pages = P.pages.filter(p => !p.on); }, n === 1 ? 'Página eliminada.' : `${n} páginas eliminadas.`)), T('ext', 'cut', `Extraer ${n}`, async () => { const r = await busy('Extrayendo…', () => buildPdf(on)); if (r) saveFile(cleanName((P.name || 'documento') + ' extracto') + '.pdf', r.data); }), T('dup', 'dup', 'Duplicar', () => pageAct(() => { for (const p of on) P.pages.splice(P.pages.indexOf(p) + 1, 0, { ...p, id: uid(), on: false, items: p.items.map(i => ({ ...i, id: uid() })) }); })), T('prev', 'left', 'Mover antes', () => shift(-1), ''), T('next', 'right', 'Mover después', () => shift(1), ''), T('nosel', 'x', 'Quitar selección', () => { P.pages.forEach(p => p.on = false); drawPages(); })]
      : [T('add', 'add', 'Añadir archivos', () => openPdfs(true)), T('scan', 'scan', 'Escanear', scan), T('blank', 'blank', 'Página en blanco', () => busy('Añadiendo…', async () => { await lib('PDFLib'); const c = P.pages.at(-1), d = await PDFLib.PDFDocument.create(); d.addPage([c.w, c.h]); const by = await d.save(); mark(); await addPdf(by, ''); drawPages(); pdfPersist(); $('pages').scrollTop = 1e6; })), T('sel', 'all', 'Seleccionar todas', () => { P.pages.forEach(p => p.on = true); drawPages(); }), P.pages.length > 1 && T('split', 'cut', 'Separar en páginas', splitPdf)]).filter(Boolean)); b.scrollLeft = left;
}
const pdfMenu = () => menu(P.name || 'PDF', [['find', 'Buscar en el PDF', () => findPdf(), null, 'pt-find'], ['small', 'Reducir tamaño', () => lighten(), 'Para enviarlo por correo o WhatsApp', 'pt-small'], ['lock', 'Guardar con contraseña', protect, null, 'pt-lock'], ['bill', 'Archivar como factura', () => billFromPdf(), 'Lee la fecha y los importes', 'pt-bill'], ['scan', 'Hacer buscable el texto', searchable, 'Para escaneos: podrás buscar y copiar', 'pt-ocr'], ['text', 'Cambiar nombre', renamePdf, null, 'pt-ren'], ['doc', 'Convertir en documento editable', pdfToDoc, 'Recupera el texto, las tablas y las imágenes', 'pt-todoc'], ['pdf', 'Abrir otro PDF', () => openPdfs(false), 'Este queda guardado en Inicio', 'pt-other']]);
async function renamePdf() { const i = h('input', { id: 'pdfN', value: P.name }); const v = await dialog('Nombre del archivo', close => [h('label', { className: 'f' }, 'Nombre', i), acts(close, 'Aceptar', () => i.value.trim() || undefined)]); if (v) { P.name = v; show('pdf', true); pdfPersist(); } }
async function pdfToDoc() { const r = await busy('Convirtiendo…', async () => pdfToHtml((await buildPdf(P.pages)).bytes), true); if (r) { await newDoc(P.name || 'Documento', r.html, r.page); toast('Revisa el documento: puede cambiar ' + r.warn.join('; ') + '.'); } }

async function buildPdf(pages) {
  await lib('PDFLib'); const { PDFDocument, degrees, BlendMode } = PDFLib, out = await PDFDocument.create(), F = await makeFonts(out), pics = {};
  await F.prepare(pages.flatMap(p => p.items).filter(i => i.type === 'text').map(i => ({ t: i.text, b: i.bold, font: 'sans' })));
  const made = new Map(), rounds = {}; let bad = 0;
  for (const p of pages) { const l = rounds[p.src] ??= []; let r = l.find(x => !x.some(q => q.i === p.i)); if (!r) l.push(r = []); r.push(p); }
  for (const [id, l] of Object.entries(rounds)) {
    let doc; try { doc = await PDFDocument.load(P.src[id].bytes); } catch (e) { if (/encrypt/i.test(e.message)) throw e; throw new Error('Una de las páginas viene de un PDF dañado y no se puede guardar.'); }
    bad += await fillForm(doc, P.src[id], out);
    for (const r of l) (await out.copyPages(doc, r.map(p => p.i))).forEach((c, n) => made.set(r[n], c));
  }
  for (const [n, p] of pages.entries()) {
    progress(`Guardando la página ${n + 1} de ${pages.length}…`, n / pages.length);
    const g = out.addPage(made.get(p)), R = (p.base + p.rot) % 360; g.setRotation(degrees(R));
    if (!p.items.length) continue;
    const v = (await P.src[p.src].js.getPage(p.i + 1)).getViewport({ scale: 1, rotation: R }), at = (x, y) => { const [a, b] = v.convertToPdfPoint(x, y); return { x: a, y: b, rotate: degrees(R) }; };
    for (const i of p.items) {
      const x = i.x * p.w, y = i.y * p.h, w = i.w * p.w, hh = i.h * p.h;
      if (i.type === 'img') { const m = pics[i.src] ??= i.src.startsWith('data:image/png') ? await out.embedPng(dataBytes(i.src)) : await out.embedJpg(dataBytes(i.src)); g.drawImage(m, { ...at(x, y + hh), width: w, height: hh }); }
      else if (i.type === 'hl') g.drawRectangle({ ...at(x, y + hh), width: w, height: hh, color: rgbOf('#ffe100'), blendMode: BlendMode.Multiply });
      else i.text.split('\n').forEach((l, k) => { let q = x; for (const s of F.split({ t: l, b: i.bold, font: 'sans' })) { g.drawText(s.t, { ...at(q, y + i.size * (1.2 * k + .9465)), size: i.size, font: s.f, color: rgbOf(i.color) }); q += s.f.widthOfTextAtSize(s.t, i.size); } });
    }
  }
  const bytes = await out.save(); return { bytes, data: new Blob([bytes], { type: 'application/pdf' }), lost: F.lost, bad };
}
async function savePdf() { if (inkOn) endInk(true); if (hlOn) hlMode(false); stopPlace(); const r = await busy('Preparando el PDF…', () => buildPdf(P.pages)); if (!r) return; const signed = P.pages.some(p => p.items.some(i => i.label === 'Firma')), n = cleanName((P.name || 'documento') + (signed && !/firmad/i.test(P.name) ? ' firmado' : '')) + '.pdf', w = [lostNote(r.lost).trim(), badNote(r.bad)].filter(Boolean).join(' '); if (await saveFile(n, r.data) && w && /no se|revisa/i.test(w)) toast(w); }
const badNote = n => n ? 'Alguna casilla no se ha podido rellenar: revisa el PDF antes de enviarlo.' : '';
async function splitPdf() { const r = await busy('Separando…', async () => { const Z = await lib('JSZip'), z = new Z(); for (const [n, p] of P.pages.entries()) z.file(`${cleanName(P.name || 'documento')} ${String(n + 1).padStart(2, '0')}.pdf`, (await buildPdf([p])).bytes); return z.generateAsync({ type: 'blob' }); }); if (r) offer([{ name: cleanName(P.name || 'documento') + ' por páginas.zip', data: r }], `Un ZIP con ${P.pages.length} archivos PDF.`); }

// Reducir tamaño: vuelve a comprimir las imágenes o, al máximo, convierte cada página en imagen
const LEVELS = [['suave', 'Equilibrada', 'Buena calidad para pantalla e impresión', 1700, .72], ['fuerte', 'Fuerte', 'Las fotos pierden algo de detalle', 1100, .55], ['max', 'Máxima', 'Cada página pasa a ser una imagen: el texto no se podrá seleccionar', 0, .5]];
const kb = n => n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1000)) + ' kB';
const unPredict = (d, par, w, n) => { const L = PDFLib, g = k => par?.lookup?.(L.PDFName.of(k)), pr = g('Predictor')?.asNumber?.() ?? 1; if (pr < 2) return d; if (pr === 2) return null; const row = w * n, out = new Uint8Array(d.length / (row + 1) * row | 0); for (let y = 0, i = 0; i + row < d.length + 1 && y * row < out.length; y++) { const t = d[i++], o = y * row; for (let x = 0; x < row; x++, i++) { const a = x >= n ? out[o + x - n] : 0, b = y ? out[o + x - row] : 0, c = y && x >= n ? out[o + x - row - n] : 0; let v = 0; if (t === 1) v = a; else if (t === 2) v = b; else if (t === 3) v = (a + b) >> 1; else if (t === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[o + x] = d[i] + v; } } return out; };
async function squeeze(bytes, [id, , , max, q]) {
  await lib('PDFLib'); const L = PDFLib, N = L.PDFName.of;
  if (id === 'max') { const js = await openPdf(bytes), pdf = await L.PDFDocument.create(); for (let n = 1; n <= js.numPages; n++) { progress(`Reduciendo la página ${n} de ${js.numPages}…`, (n - 1) / js.numPages); const g = await js.getPage(n), v = g.getViewport({ scale: 1 }), c = await renderPage(g, Math.min(1.8, 2200 / Math.max(v.width, v.height))), b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)), im = await pdf.embedJpg(await b.arrayBuffer()); pdf.addPage([v.width, v.height]).drawImage(im, { x: 0, y: 0, width: v.width, height: v.height }); c.width = 1; } return pdf.save(); }
  const pdf = await L.PDFDocument.load(bytes), ctx = pdf.context, all = ctx.enumerateIndirectObjects().filter(([, o]) => o instanceof L.PDFRawStream && o.dict.lookup(N('Subtype')) === N('Image'));
  const smasks = new Set(all.map(([, o]) => o.dict.get(N('SMask'))?.toString()).filter(Boolean));
  for (const [k, [ref, o]] of all.entries()) try {
    progress(`Reduciendo la imagen ${k + 1} de ${all.length}…`, k / all.length); const D = o.dict, w = D.lookup(N('Width')).asNumber(), hh = D.lookup(N('Height')).asNumber(); if (o.contents.length < 20000 || smasks.has(ref.toString()) || D.get(N('Decode')) || D.get(N('Mask')) || D.lookup(N('BitsPerComponent'))?.asNumber() !== 8) continue;
    const sm = D.lookup(N('SMask')); if (sm?.dict?.get(N('Matte'))) continue; let cs = D.lookup(N('ColorSpace')), n = cs === N('DeviceRGB') ? 3 : cs === N('DeviceGray') ? 1 : 0; if (cs instanceof L.PDFArray && cs.lookup(0) === N('ICCBased')) n = cs.lookup(1).dict.lookup(N('N')).asNumber(); if (n !== 1 && n !== 3) continue;
    let fl = D.lookup(N('Filter')), pr = D.lookup(N('DecodeParms')); if (fl instanceof L.PDFArray) { if (fl.size() !== 1) continue; fl = fl.lookup(0); if (pr instanceof L.PDFArray) pr = pr.lookup(0); }
    const c = h('canvas'), K = Math.min(1, max / Math.max(w, hh)); c.width = Math.max(1, Math.round(w * K)); c.height = Math.max(1, Math.round(hh * K)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; let im;
    if (fl === N('DCTDecode')) im = await createImageBitmap(new Blob([o.contents], { type: 'image/jpeg' }), { imageOrientation: 'none' }).catch(() => createImageBitmap(new Blob([o.contents], { type: 'image/jpeg' })));
    else if (fl === N('FlateDecode')) { const d = unPredict(L.decodePDFRawStream(o).decode(), pr, w, n); if (!d || d.length < w * hh * n) continue; const px = new ImageData(w, hh); for (let i = 0, j = 0; i < px.data.length; i += 4) { px.data[i] = d[j]; px.data[i + 1] = d[n === 3 ? j + 1 : j]; px.data[i + 2] = d[n === 3 ? j + 2 : j]; px.data[i + 3] = 255; j += n; } im = await createImageBitmap(px); } else continue;
    x.drawImage(im, 0, 0, c.width, c.height); im.close(); const b = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', q))).arrayBuffer()); if (b.length > o.contents.length * .9) continue;
    const nd = D.clone(ctx); nd.delete(N('DecodeParms')); for (const [a, v] of [['Width', c.width], ['Height', c.height], ['BitsPerComponent', 8], ['Length', b.length]]) nd.set(N(a), L.PDFNumber.of(v)); nd.set(N('Filter'), N('DCTDecode')); nd.set(N('ColorSpace'), N('DeviceRGB')); ctx.assign(ref, L.PDFRawStream.of(nd, b));
  } catch (e) { if (cancelled) throw e; console.warn('imagen', e); }
  return pdf.save();
}
async function lighten(bytes, name) {
  const v = await dialog('Reducir tamaño', close => [...LEVELS.map(l => h('button', { className: 'row', id: 'lv-' + l[0], style: 'background:var(--desk);margin-bottom:8px', onclick: () => close(l) }, h('span', { className: 'g' }, h('b', {}, l[1]), h('small', {}, l[2])))), h('div', { className: 'acts' }, h('button', { className: 'btn', onclick: () => close() }, 'Cancelar'))]); if (!v) return;
  const r = await busy('Reduciendo…', async () => { const a = bytes ?? (await buildPdf(P.pages)).bytes, b = await squeeze(a, v); return { a: a.length, b }; }, true); if (!r) return;
  if (r.b.length > r.a * .97) return toast(`Este PDF ya está muy ajustado (${kb(r.a)}). ${v[0] === 'max' ? 'No se puede reducir más.' : 'Prueba un nivel más fuerte.'}`);
  offer([{ name: cleanName(name ?? (P.name || 'documento')) + ' reducido.pdf', data: new Blob([r.b], { type: 'application/pdf' }) }], `Pasa de ${kb(r.a)} a ${kb(r.b.length)}.`);
}
async function protect() {
  const a = h('input', { type: 'password', id: 'lk1', autocomplete: 'new-password' }), b = h('input', { type: 'password', id: 'lk2', autocomplete: 'new-password' });
  const pw = await dialog('Guardar con contraseña', close => [h('p', {}, 'Hará falta para abrir el PDF. No se guarda en ningún sitio: si la olvidas, no se puede recuperar.'), h('label', { className: 'f' }, 'Contraseña', a), h('label', { className: 'f' }, 'Repítela', b), acts(close, 'Proteger', () => { if (a.value.length < 4) { toast('Usa al menos 4 caracteres.'); return; } if (a.value !== b.value) { toast('Las dos contraseñas no coinciden.'); return; } return a.value; })]); if (!pw) return;
  const r = await busy('Protegiendo el PDF…', async () => { const x = await buildPdf(P.pages), L = await getCrypt(), d = await L.PDFDocument.load(x.bytes); d.encrypt({ userPassword: pw, ownerPassword: pw }); const y = await d.save(), js = await (await getPdfjs()).getDocument({ data: y.slice(), password: pw, isEvalSupported: false }).promise; if (js.numPages !== P.pages.length) throw new Error('No se ha podido proteger el PDF.'); return { y, bad: x.bad }; });
  if (r) offer([{ name: cleanName(P.name || 'documento') + ' protegido.pdf', data: new Blob([r.y], { type: 'application/pdf' }) }], badNote(r.bad));
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => facing.forEach(f => f._v && paint(f)), 250); });
