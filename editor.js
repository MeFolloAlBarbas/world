// Editor de documentos
const ed = $('ed');
let D = { id: uid(), name: 'Documento nuevo', page: PAGE() }, range = null, hist = [], hpos = -1, hT, svT;
const saveRange = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
const focusEd = () => { ed.focus({ preventScroll: true }); if (range && ed.contains(range.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
const cmd = (c, v = null, css = true) => { focusEd(); document.execCommand('styleWithCSS', false, css); document.execCommand(c, false, v); unnest(); changed(); };
const unnest = () => { // el navegador a veces mete listas o tablas dentro de un párrafo
  const bad = [...ed.querySelectorAll('p')].filter(p => p.querySelector('ul,ol,table,p,h1,h2,h3,blockquote')); if (!bad.length) return;
  const s = getSelection(), a = s.anchorNode, o = s.anchorOffset, a2 = s.focusNode, o2 = s.focusOffset;
  bad.forEach(p => p.replaceWith(...p.childNodes)); if (a && ed.contains(a) && ed.contains(a2)) s.setBaseAndExtent(a, o, a2, o2);
};

// Historial propio: también deshace tablas, imágenes y reemplazos
const pos = () => { if (!range || !ed.contains(range.startContainer)) return null; const r = range.cloneRange(); r.selectNodeContents(ed); r.setEnd(range.startContainer, range.startOffset); return r.toString().length; };
const setPos = n => { if (n == null) return; const w = document.createTreeWalker(ed, 4); let t; while ((t = w.nextNode())) { if (n <= t.length) { range = document.createRange(); range.setStart(t, n); range.collapse(true); focusEd(); return; } n -= t.length; } };
const snap = () => { clearTimeout(hT); hT = null; refreshAuto(ed); const x = ed.innerHTML; if (hist[hpos]?.x === x) return; hist.length = hpos + 1; hist.push({ x, p: pos() }); let sum = 0, i = hist.length; while (i > 0 && (sum += hist[i - 1].x.length) < 3e7 && hist.length - i < 100) i--; hist.splice(0, Math.min(i, hist.length - 2 > 0 ? i : 0)); hpos = hist.length - 1; undoState(); };
const undoState = () => { $('b-undo').disabled = hpos <= 0 && !hT; $('b-redo').disabled = hpos >= hist.length - 1; };
const go = d => { if (d < 0) snap(); const n = hist[hpos + d]; if (!n) return; hpos += d; ed.innerHTML = n.x; pickImg(null); setPos(n.p); persist(); undoState(); count(); };
const changed = now => { saveRange(); clearTimeout(hT); if (now) snap(); else { hT = setTimeout(snap, 450); undoState(); } persist(); count(); };
const persist = () => { savedMark = false; clearTimeout(svT); svT = setTimeout(saveNow, 600); };
const saveNow = async () => {
  clearTimeout(svT); if (docEmpty()) return; const D0 = { ...D }, html = clean();
  await store.set('doc:' + D0.id, { ...D0, html }); await keepVersion(D0, html);
  const ix = (await store.get('docs') ?? []).filter(d => d.id !== D0.id); ix.unshift({ id: D0.id, name: D0.name, at: Date.now() }); await store.set('docs', ix); await store.set('last', D0.id); if (D0.id === D.id) savedMark = true, count();
};
addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => document.hidden && saveNow());
const autoName = () => { if (!D.auto) return; const l = ed.innerText.replace(/\u200b/g, '').split('\n').find(x => x.trim())?.trim() ?? ''; const n = l.length > 44 ? l.slice(0, 44).replace(/\s+\S*$/, '') : l; D.name = n || 'Documento nuevo'; $('docname').value = D.name; };
const count = () => { autoName(); const t = ed.innerText.replace(/\u200b/g, '').trim(); ed.classList.toggle('blank', !t && !ed.querySelector('img,table,li,hr')); $('count').textContent = t ? `${t.split(/\s+/).length} palabras · ${t.replace(/\n/g, '').length} caracteres${savedMark ? ' · Guardado en este móvil' : ''}` : ''; };
let savedMark = false;
const loadDoc = d => { D = { id: d.id ?? uid(), name: d.name, auto: !!d.auto, page: { ...PAGE(), ...d.page } }; ed.innerHTML = d.html || '<p><br></p>'; $('docname').value = D.name; range = null; hist = []; hpos = -1; clearTimeout(hT); hT = null; pickImg(null); $('tbTable').hidden = true; snap(); count(); $('docScroll').scrollTop = 0; };
const newDoc = async (name, html, page, blank) => { const old = saveNow(); loadDoc({ name, html, page, auto: blank }); show('doc'); if (blank) { range = document.createRange(); range.setStart(ed.firstChild, 0); range.collapse(true); focusEd(); } await old; persist(); };
$('docname').onfocus = () => $('docname').select();
$('docname').oninput = () => { D.auto = false; D.name = $('docname').value; persist(); };

const cur = () => { let n = range?.startContainer; if (n?.nodeType === 3) n = n.parentElement; return n && ed.contains(n) ? n : null; };
const blocksIn = () => { focusEd(); const r = range; if (!r) return []; const all = [...ed.querySelectorAll('p,h1,h2,h3,li,blockquote,div')].filter(b => r.intersectsNode(b) && !b.querySelector('p,h1,h2,h3,li,div')); return all; };
const insert = html => { focusEd(); if (!range) { ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); range = r; } document.execCommand('insertHTML', false, html); changed(true); };
// Bloques enteros (tabla, línea, salto) van detrás del párrafo actual
const insertBlock = nodes => { let b = cur(); while (b && b.parentElement !== ed) b = b.parentElement; const after = h('p', {}, h('br')); if (b && b !== ed) { b.after(...nodes, after); if (!b.textContent && !b.querySelector('img') && b.tagName === 'P') b.remove(); } else ed.append(...nodes, after); range = document.createRange(); range.setStart(nodes[0].tagName === 'TABLE' ? nodes[0].querySelector('td>p') : after, 0); range.collapse(true); focusEd(); changed(true); };

const css = (prop, val) => { // aplica un estilo exacto a la selección
  focusEd(); if (!range) return;
  if (range.collapsed) { const s = h('span', {}, '\u200b'); s.style[prop] = val; range.insertNode(s); range = document.createRange(); range.setStart(s.firstChild, 1); range.collapse(true); focusEd(); changed(true); return; }
  document.execCommand('styleWithCSS', false, false); document.execCommand('fontSize', false, '7');
  ed.querySelectorAll('font[size="7"]').forEach(f => { const s = h('span'); s.style[prop] = val; s.append(...f.childNodes); s.querySelectorAll('*').forEach(x => { if (x.style) x.style[prop] = ''; }); f.replaceWith(s); if (range) { range = document.createRange(); range.selectNodeContents(s); } });
  focusEd();
  changed(true);
};
const B = (id, ic, label, fn, txt) => { const b = h('button', { id: 'b-' + id, type: 'button', title: label, 'aria-label': label, className: txt ? 't' : '', onpointerdown: e => e.pointerType === 'mouse' && e.preventDefault(), onmousedown: e => e.preventDefault(), onclick: fn }, PATHS[ic] ? icon(ic) : h('span', { style: ic.style ?? '' }, ic.t ?? ic), txt); return b; };
const sel = (id, label, opts, fn) => { const s = h('select', { id: 's-' + id, 'aria-label': label, onchange: () => { fn(s.value); } }, opts.map(([v, t]) => h('option', { value: v }, t))); return s; };
const sep = () => h('i', { className: 's' });
const color = (id, label, letter, val, fn) => { const i = h('input', { type: 'color', id: 'c-' + id, value: val, 'aria-label': label }), l = h('label', { className: 'c', title: label, style: '--k:' + val }, h('span', {}, letter), i); i.onchange = () => { l.style.setProperty('--k', i.value); fn(i.value); }; return l; };
const align = a => cmd('justify' + a);

const GROUPS = {
  Letra: [B('b', { t: 'N', style: 'font-weight:700' }, 'Negrita', () => cmd('bold')), B('i', { t: 'K', style: 'font-style:italic' }, 'Cursiva', () => cmd('italic')), B('u', { t: 'S', style: 'text-decoration:underline' }, 'Subrayado', () => cmd('underline')),
    sel('size', 'Tamaño de letra', [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72].map(n => [n, n]), v => css('fontSize', v + 'pt')), color('fg', 'Color del texto', 'A', '#b8301a', v => cmd('foreColor', v)), color('bg', 'Color de resaltado', 'R', '#ffe100', v => cmd('hiliteColor', v)),
    sel('font', 'Tipo de letra', [['Arial, sans-serif', 'Arial'], ['Calibri, Arial, sans-serif', 'Calibri'], ['"Times New Roman", serif', 'Times'], ['Georgia, serif', 'Georgia'], ['"Courier New", monospace', 'Courier']], v => css('fontFamily', v)),
    B('s', { t: 'ab', style: 'text-decoration:line-through' }, 'Tachado', () => cmd('strikeThrough')), B('sub', { t: 'x₂' }, 'Subíndice', () => cmd('subscript', null, false)), B('sup', { t: 'x²' }, 'Superíndice', () => cmd('superscript', null, false)), B('clear', 'clear', 'Quitar formato', () => cmd('removeFormat'))],
  Párrafo: [sel('style', 'Estilo de párrafo', [['p', 'Normal'], ['h1', 'Título 1'], ['h2', 'Título 2'], ['h3', 'Título 3'], ['blockquote', 'Cita']], v => { focusEd(); if (cur()?.closest('blockquote') && v !== 'blockquote') document.execCommand('outdent'); cmd('formatBlock', v); if (v !== 'blockquote') blocksIn().forEach(b => b.querySelectorAll('[style*=font-size]').forEach(x => x.style.fontSize = '')); changed(true); }),
    B('ul', 'ul', 'Lista con viñetas', () => cmd('insertUnorderedList')), B('ol', 'ol', 'Lista numerada', () => cmd('insertOrderedList')), B('l', 'l', 'Alinear a la izquierda', () => align('Left')), B('c', 'c', 'Centrar', () => align('Center')), B('r', 'r', 'Alinear a la derecha', () => align('Right')), B('j', 'j', 'Justificar', () => align('Full')), B('out', 'out', 'Reducir sangría', () => cmd('outdent')), B('in', 'in', 'Aumentar sangría', () => cmd('indent')),
    sel('lh', 'Interlineado', [['', 'Interlineado'], ['1.17', 'Sencillo'], ['1.35', '1,15'], ['1.75', '1,5'], ['2.34', 'Doble']], v => { if (v) { blocksIn().forEach(b => b.style.lineHeight = v); $('s-lh').value = ''; changed(true); } })],
  Insertar: [B('sigd', 'pen', 'Insertar firma', async () => { const s = await chooseSig(); if (s) insert(`<img alt="Firma" src="${s.src}" style="width:${Math.min(200, Math.round(s.w / s.h * 70))}px">`); }, 'Firma'), B('img', 'img', 'Insertar imagen', async () => { const [f] = await pick('image/*'); if (f) busy('Preparando la imagen…', async () => { const s = await imgFile(f); insert(`<img alt="" src="${s.src}" style="width:${s.w < 400 ? s.w + 'px' : '100%'}">`); }); }, 'Imagen'), B('table', 'table', 'Insertar tabla', addTable, 'Tabla'), B('date', 'date', 'Insertar la fecha de hoy', () => insert(today()), 'Fecha'), B('link', 'link', 'Insertar enlace', addLink, 'Enlace'), B('note', 'note', 'Insertar nota al pie', () => addNote(), 'Nota al pie'), B('toc', 'toc', 'Insertar índice', () => { if (ed.querySelector('.toc')) return toast('El documento ya tiene índice. Se actualiza solo.'); insertBlock([h('div', { className: 'toc' })]); }, 'Índice'), B('hr', 'hr', 'Línea horizontal', () => insertBlock([h('hr')]), 'Línea'), B('pbk', 'pb', 'Salto de página', () => insertBlock([h('hr', { className: 'pb' })]), 'Salto de página')],
  _: [B('page', 'page', 'Página, encabezado y pie', pageDialog, 'Página y encabezado'), B('find', 'find', 'Buscar y reemplazar', () => { $('findBar').hidden = !$('findBar').hidden; if (!$('findBar').hidden) $('findQ').focus(); }, 'Buscar y cambiar')]
};
const tabsOf = (box, names, pickG) => names.map(n => h('button', { className: 'g', id: 'g-' + n.normalize('NFD').replace(/[^a-z]/gi, ''), onmousedown: e => e.preventDefault(), onclick: () => pickG(n) }, n));
const openGroup = n => { $('tb').scrollLeft = 0; for (const [k, v] of Object.entries(GROUPS)) v.forEach(b => b.hidden = k !== n); [...$('tg').querySelectorAll('.g')].forEach(b => b.setAttribute('aria-pressed', b.textContent === n)); };
$('tg').append(B('undo', 'undo', 'Deshacer', () => go(-1)), B('redo', 'redo', 'Rehacer', () => go(1)), ...tabsOf($('tg'), Object.keys(GROUPS).filter(k => k !== '_'), openGroup)); $('tb').append(...Object.values(GROUPS).flat()); openGroup('Letra');
async function addNote(old) {
  if (!old) saveRange(); const t = h('textarea', { id: 'fnT', rows: 3, value: old?.dataset.note ?? '' });
  const v = await dialog(old ? 'Nota al pie ' + old.textContent : 'Nota al pie', close => [h('label', { className: 'f' }, 'Texto de la nota', t), acts(close, 'Aceptar', () => t.value.trim().replace(/\s+/g, ' ') || undefined, old && h('button', { className: 'btn', onclick: () => close('\0') }, 'Eliminar'))]);
  if (!v) return; if (v === '\0') old.remove(); else if (old) old.dataset.note = v; else { focusEd(); const s = h('sup', { className: 'fn', 'data-note': v }, '1'); if (!range) { ed.lastElementChild?.append(s); } else { range.collapse(false); range.insertNode(s); } const sp = document.createTextNode('\u200b'); s.after(sp); range = document.createRange(); range.setStart(sp, 1); focusEd(); } changed(true);
}
async function addTable() {
  saveRange(); const r = h('input', { type: 'number', id: 'tR', min: 1, max: 60, value: 3 }), c = h('input', { type: 'number', id: 'tC', min: 1, max: 10, value: 3 });
  const v = await dialog('Insertar tabla', close => [h('div', { className: 'two' }, h('label', { className: 'f' }, 'Filas', r), h('label', { className: 'f' }, 'Columnas', c)), acts(close, 'Insertar', () => [Math.min(60, Math.max(1, +r.value || 1)), Math.min(10, Math.max(1, +c.value || 1))])]);
  if (v) insertBlock([h('table', {}, h('tbody', {}, Array.from({ length: v[0] }, () => h('tr', {}, Array.from({ length: v[1] }, () => newCell())))))]);
}
const newCell = () => h('td', {}, h('p', {}, h('br')));
async function addLink() {
  saveRange(); const has = range && !range.collapsed, u = h('input', { type: 'url', id: 'lU', placeholder: 'https://' }), t = h('input', { id: 'lT' });
  const v = await dialog('Insertar enlace', close => [h('label', { className: 'f' }, 'Dirección', u), !has && h('label', { className: 'f' }, 'Texto', t), acts(close, 'Insertar', () => { let x = u.value.trim(); if (!x) return; if (!/^(https?:|mailto:)/i.test(x)) x = (x.includes('@') && !x.includes('/') ? 'mailto:' : 'https://') + x; return { x, t: t.value.trim() || x }; })]);
  if (!v) return; if (has) cmd('createLink', v.x); else { const a = h('a', { href: v.x }, v.t); insert(a.outerHTML + ' '); }
}
async function pageDialog() {
  let logo = D.page.logo; const lb = h('div', { className: 'seg', style: 'align-items:center' }), drawLogo = () => lb.replaceChildren(logo ? h('img', { src: logo.src, alt: 'Logotipo', style: 'height:44px;max-width:120px;object-fit:contain;background:#fff;border-radius:6px' }) : '', h('button', { className: 'btn', id: 'pLogo', onclick: async () => { const [f] = await pick('image/*'); if (f) try { const s = await imgFile(f, 700); logo = { ...s, pt: 34 }; drawLogo(); } catch (e) { toast(friendly(e)); } } }, logo ? 'Cambiar logotipo' : 'Añadir logotipo'), logo ? h('button', { className: 'btn', onclick: () => { logo = null; drawLogo(); } }, 'Quitar') : ''); drawLogo();
  const p = D.page, size = h('select', { id: 'pS' }, ['A4', 'Carta', 'Legal', 'A5', ...(p.custom ? ['Original'] : [])].map(x => h('option', { selected: x === p.size }, x))), m = h('select', { id: 'pM' }, [...new Set([28, 57, 71, 85, Math.round(p.m)])].sort((a, b) => a - b).map(x => h('option', { value: x, selected: x === Math.round(p.m) }, (x / 28.35).toFixed(1).replace('.', ',') + ' cm'))), land = h('input', { type: 'checkbox', id: 'pL', checked: p.land }), head = h('input', { id: 'pH', value: p.header }), foot = h('input', { id: 'pF', value: p.footer }), nums = h('input', { type: 'checkbox', id: 'pN', checked: p.nums });
  const v = await dialog('Página', close => [h('div', { className: 'two' }, h('label', { className: 'f' }, 'Tamaño', size), h('label', { className: 'f' }, 'Márgenes', m)), h('label', { className: 'k' }, land, 'Horizontal'), h('label', { className: 'f' }, 'Encabezado', head), lb, h('label', { className: 'f' }, 'Pie de página', foot), h('label', { className: 'k' }, nums, 'Numerar las páginas'), h('p', {}, 'Se aplica al guardar en PDF o Word.'), acts(close, 'Aplicar', () => ({ ...p, logo, size: size.value, m: +m.value, land: land.checked, header: head.value.trim(), footer: foot.value.trim(), nums: nums.checked }))]);
  if (v) { D.page = v; persist(); }
}

// Barra de tabla
const cell = () => cur()?.closest('td,th');
const colOf = c => { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; return i; };
const cellAt = (tr, n) => { let i = 0; for (const c of tr.cells) { if (n < i + c.colSpan) return c; i += c.colSpan; } return null; };
const tbl = fn => () => { focusEd(); const c = cell(); if (!c) return; const t = c.closest('table'); fn(c, c.parentElement, t); if (t.isConnected && !t.rows.length) t.remove(); changed(true); tableBar(); };
const addCol = after => tbl((c, tr, t) => { const n = colOf(c) + (after ? c.colSpan - 1 : 0); t.querySelector('colgroup')?.remove(); for (const r of t.rows) { const x = cellAt(r, n); if (x) after ? x.after(newCell()) : x.before(newCell()); else r.append(newCell()); } });
$('tbTable').append(...[
  ['+ Fila', tbl((c, tr) => { const r = h('tr', {}, [...tr.cells].map(x => { const n = newCell(); n.colSpan = x.colSpan; return n; })); tr.after(r); })], ['+ Columna', addCol(true)],
  ['Quitar fila', tbl((c, tr, t) => { const next = tr.nextElementSibling ?? tr.previousElementSibling; tr.remove(); if (next) { range = document.createRange(); range.setStart(next.cells[0], 0); } else t.remove(); })],
  ['Quitar columna', tbl((c, tr, t) => { const n = colOf(c); t.querySelector('colgroup')?.remove(); for (const r of [...t.rows]) { const x = cellAt(r, n); if (x) x.colSpan > 1 ? x.colSpan-- : x.remove(); if (!r.cells.length) r.remove(); } })],
  ['Unir a la derecha', tbl(c => { const n = c.nextElementSibling; if (!n) return toast('No hay ninguna celda a la derecha.'); c.colSpan += n.colSpan; if (n.textContent.trim() || n.querySelector('img')) c.append(...n.childNodes); n.remove(); })],
  ['Color', tbl(c => { const k = ['', '#e7e4df', '#f7d9d1', '#fff2b3', '#d5e8f7'], i = k.findIndex(x => x && hex(getComputedStyle(c).backgroundColor) === x); c.style.backgroundColor = k[(Math.max(0, i) + 1) % k.length]; })],
  ['Bordes', tbl((c, tr, t) => t.classList.toggle('nb'))], ['Eliminar tabla', tbl((c, tr, t) => { const p = h('p', {}, h('br')); t.replaceWith(p); range = document.createRange(); range.setStart(p, 0); })]
].map(([t, fn], i) => h('button', { className: 't', id: 'tt' + i, onmousedown: e => e.preventDefault(), onclick: fn }, t)));
const tableBar = () => { $('tbTable').hidden = !cell(); colHandles(); };

// Barra de imagen
let img = null;
const pickImg = i => { img?.classList.remove('sel'); img = i; if (i) i.classList.add('sel'); $('tbImg').hidden = !i; };
const imgDo = fn => () => { if (img) { img.classList.remove('sel'); fn(img); const keep = img; if (!img.getAttribute('class')) img.removeAttribute('class'); changed(true); pickImg(keep.isConnected ? keep : null); } };
const blockOf = i => i.closest('p,h1,h2,h3,li,div:not(.paper),td') ?? i;
const imgW = k => imgDo(i => { i.style.width = Math.max(4, Math.min(100, Math.round(i.getBoundingClientRect().width / i.parentElement.closest('p,h1,h2,h3,li,td,div').getBoundingClientRect().width * 100 * k))) + '%'; });
$('tbImg').append(...[['Más pequeña', imgW(.8)], ['Más grande', imgW(1.25)], ['Ancho completo', imgDo(i => i.style.width = '100%')], ['Izquierda', imgDo(i => blockOf(i).style.textAlign = 'left')], ['Centro', imgDo(i => blockOf(i).style.textAlign = 'center')], ['Derecha', imgDo(i => blockOf(i).style.textAlign = 'right')], ['Eliminar', imgDo(i => i.remove())]].map(([t, fn], i) => h('button', { className: 't', id: 'ti' + i, onmousedown: e => e.preventDefault(), onclick: fn }, t)));

// Buscar y reemplazar
const fq = h('input', { id: 'findQ', placeholder: 'Buscar', 'aria-label': 'Buscar', style: 'flex:1 0 120px;height:40px;border:1px solid var(--line);border-radius:8px;background:none;padding:0 10px' }), fr = h('input', { id: 'findR', placeholder: 'Cambiar por', 'aria-label': 'Cambiar por', style: 'flex:1 0 120px;height:40px;border:1px solid var(--line);border-radius:8px;background:none;padding:0 10px;margin-left:6px' });
const matches = () => { const q = fq.value.toLocaleLowerCase(), out = []; if (!q) return out; const w = document.createTreeWalker(ed, 4), ts = []; let t, s = ''; const blk = n => n.parentElement.closest('p,h1,h2,h3,li,td,blockquote,div'); let last; while ((t = w.nextNode())) { if (last && blk(t) !== last) s += '\n'; last = blk(t); ts.push([s.length, t]); s += t.data; } const low = s.toLocaleLowerCase(); let i = -1; const at = (n, end) => { for (let k = ts.length - 1; k >= 0; k--) if (end ? ts[k][0] < n : ts[k][0] <= n) return [ts[k][1], n - ts[k][0]]; }; if (low.length !== s.length) return out; while ((i = low.indexOf(q, i + 1)) >= 0) { const r = document.createRange(); r.setStart(...at(i)); r.setEnd(...at(i + q.length, true)); out.push(r); i += q.length - 1; } return out; };
let fi = -1;
const findNext = () => { const m = matches(); if (!m.length) return toast(fq.value ? 'No aparece en el documento.' : 'Escribe qué quieres buscar.'); fi = (fi + 1) % m.length; range = m[fi]; focusEd(); const b = range.getBoundingClientRect(), s = $('docScroll'); s.scrollTop += b.top - s.getBoundingClientRect().top - 120; toast(`${fi + 1} de ${m.length}`); };
fq.oninput = () => fi = -1; fq.onkeydown = e => e.key === 'Enter' && findNext();
$('findBar').append(fq, fr, h('button', { className: 't', id: 'fN', onclick: findNext }, 'Siguiente'), h('button', { className: 't', id: 'fA', onclick: () => { const m = matches().reverse(); m.forEach(r => { r.deleteContents(); if (fr.value) r.insertNode(document.createTextNode(fr.value)); }); ed.normalize(); changed(true); toast(m.length ? `${m.length} ${m.length === 1 ? 'cambio hecho' : 'cambios hechos'}.` : 'No aparece en el documento.'); } }, 'Cambiar todo'));

ed.addEventListener('input', e => { if (!ed.firstChild || ed.innerHTML === '<br>') { ed.innerHTML = '<p><br></p>'; range = document.createRange(); range.setStart(ed.firstChild, 0); range.collapse(true); focusEd(); } if (/^insert/.test(e.inputType) && smartStart()) return; changed(); });
const smartStart = () => { // «- », «1. » y «# » al empezar un párrafo
  saveRange(); if (!range?.collapsed || range.startContainer.nodeType !== 3) return false; let b = cur(); while (b && b.parentElement !== ed) b = b.parentElement; if (!b || !/^(P|DIV)$/.test(b.tagName) || b.classList.contains('toc')) return false;
  const r = range.cloneRange(); r.setStart(b, 0); const t = r.toString().replace(/\u200b/g, ''), m = /^(?:([-*•])|(1[.)])|(#{1,3}))[\s\u00a0]$/.exec(t); if (!m) return false;
  snap(); r.deleteContents(); if (!b.textContent) b.replaceChildren(h('br')); range = document.createRange(); range.setStart(b, 0); range.collapse(true); focusEd(); m[3] ? cmd('formatBlock', 'h' + m[3].length) : cmd(m[1] ? 'insertUnorderedList' : 'insertOrderedList'); snap(); return true;
};
ed.addEventListener('click', e => { if (e.target.closest?.('.fn')) return addNote(e.target.closest('.fn')); pickImg(e.target.tagName === 'IMG' ? e.target : null); });
ed.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey) { const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); go(e.shiftKey ? 1 : -1); } if (k === 'y') { e.preventDefault(); go(1); } if (k === 's') { e.preventDefault(); saveDoc(); } if (k === 'f') { e.preventDefault(); $('b-find').click(); } }
  if (e.key === 'Tab') { e.preventDefault(); const c = cell(); if (c) { const all = [...c.closest('table').querySelectorAll('td,th')], n = all[all.indexOf(c) + (e.shiftKey ? -1 : 1)]; if (n) { range = document.createRange(); range.selectNodeContents(n); range.collapse(true); focusEd(); } } else if (cur()?.closest('li')) cmd(e.shiftKey ? 'outdent' : 'indent'); else cmd('insertText', '\t'); }
});
ed.addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo') { e.preventDefault(); go(-1); } if (e.inputType === 'historyRedo') { e.preventDefault(); go(1); } });
const CLEAN = { FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea', 'iframe', 'svg', 'math', 'video', 'audio'], FORBID_ATTR: ['id', 'contenteditable'] };
ed.addEventListener('paste', e => {
  const c = e.clipboardData, f = [...c.files].find(x => x.type.startsWith('image/')), t = c.getData('text/html');
  if (!t && f) { e.preventDefault(); saveRange(); imgFile(f).then(s => insert(`<img alt="" src="${s.src}" style="width:${s.w < 400 ? s.w + 'px' : '100%'}">`)).catch(x => toast(friendly(x))); return; }
  if (t && window.DOMPurify) { e.preventDefault(); saveRange(); const x = DOMPurify.sanitize(t.replace(/<!--(Start|End)Fragment-->/g, ''), { ...CLEAN, RETURN_DOM: true }); tidy(x); insert(x.innerHTML); }
});
const tidy = x => { x.querySelectorAll('[class]').forEach(e => { const k = [...e.classList].filter(c => ['fn', 'toc', 'pb', 'nb'].includes(c)); k.length ? e.className = k.join(' ') : e.removeAttribute('class'); }); x.querySelectorAll('img').forEach(i => /^data:image\/(png|jpe?g);/.test(i.getAttribute('src') ?? '') || i.remove()); const w = document.createTreeWalker(x, 4), del = []; let n; while ((n = w.nextNode())) { if (n.parentElement?.closest('pre')) continue; n.data = n.data.replace(/[ \n\r\t]+/g, ' '); if (n.data === ' ' && (!n.previousSibling || !n.nextSibling || /^(P|DIV|H\d|UL|OL|LI|TABLE|TR|TD|TBODY)$/.test(n.nextSibling.nodeName))) del.push(n); } del.forEach(d => d.remove()); x.querySelectorAll('*').forEach(e => { for (const p of ['position', 'width', 'height', 'white-space', 'float', 'display']) if (e.tagName !== 'IMG' && e.tagName !== 'COL') e.style.removeProperty(p); if (!e.getAttribute('style')) e.removeAttribute('style'); }); };
document.addEventListener('selectionchange', () => {
  const s = getSelection(); if (!s.rangeCount || !ed.contains(s.anchorNode)) return; saveRange(); tableBar();
  for (const [id, c] of [['b', 'bold'], ['i', 'italic'], ['u', 'underline'], ['s', 'strikeThrough'], ['ul', 'insertUnorderedList'], ['ol', 'insertOrderedList'], ['l', 'justifyLeft'], ['c', 'justifyCenter'], ['r', 'justifyRight'], ['j', 'justifyFull'], ['sub', 'subscript'], ['sup', 'superscript']]) $('b-' + id).setAttribute('aria-pressed', document.queryCommandState(c));
  const n = cur(); if (!n) return; const cs = getComputedStyle(n), z = Math.round(pt(cs.fontSize)), b = n.closest('h1,h2,h3,blockquote')?.localName ?? 'p';
  $('s-style').value = b; if (![...$('s-size').options].some(o => +o.value === z)) $('s-size').append(h('option', { value: z }, z)); $('s-size').value = z;
  const f = famOf(cs.fontFamily), o = [...$('s-font').options].find(o => famOf(o.value).ff === f.ff) ?? [...$('s-font').options].find(o => famOf(o.value).font === f.font); $('s-font').value = o.value;
});
document.execCommand('defaultParagraphSeparator', false, 'p');

// Archivos del editor
const lostNote = n => n ? ` ${n} ${n === 1 ? 'símbolo no se ha podido' : 'símbolos no se han podido'} pasar al PDF (los emojis, por ejemplo).` : '';
const FORMATS = [['pdf', 'PDF', 'Para enviar, imprimir o firmar'], ['docx', 'Word', 'Para seguir editando en Word'], ['html', 'Página web', 'HTML con el formato'], ['txt', 'Texto', 'Solo el texto, sin formato']];
const exportDoc = async (box, name, page, fmt) => {
  refreshAuto(box); const n = cleanName(name), model = readModel(box), fns = notesOf(model);
  if (fmt === 'pdf') { const r = await modelToPdf(model, page); return { name: n + '.pdf', data: new Blob([r.bytes], { type: 'application/pdf' }), bytes: r.bytes, note: `${r.count} ${r.count === 1 ? 'página' : 'páginas'}.${lostNote(r.lost)}` }; }
  if (fmt === 'docx') return { name: n + '.docx', data: await modelToDocx(model, page) };
  if (fmt === 'txt') return { name: n + '.txt', data: new Blob([modelToText(model)], { type: 'text/plain' }) };
  const t = h('title', {}, name).outerHTML; return { name: n + '.html', data: new Blob([`<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${t}<style>body{font:11pt/1.35 Arial,sans-serif;max-width:700px;margin:40px auto;padding:0 16px;white-space:pre-wrap}table{border-collapse:collapse;width:100%}td,th{border:1px solid #777;padding:5px;vertical-align:top}table.nb td{border:0}img{max-width:100%}hr.pb{border:0;break-after:page}</style><body>${box.innerHTML}${fns.length ? '<hr>' + fns.map(r => h('p', {}, `${r.n}. ${r.note}`).outerHTML).join('') : ''}</body></html>`], { type: 'text/html' }) };
};
const clean = () => { const c = ed.innerHTML.replace(/ class="sel"/g, ''); return c; };
const docEmpty = () => !ed.textContent.replace(/\u200b/g, '').trim() && !ed.querySelector('img,table');
let lastFmt; store.get('fmt').then(f => lastFmt = f);
const askFmt = () => dialog('Guardar como', close => [...FORMATS.map(([k, t, s]) => h('button', { className: 'row', id: 'as-' + k, style: 'background:var(--desk);margin-bottom:8px', onclick: () => close(k) }, h('span', { className: 'g' }, h('b', {}, t), h('small', {}, s)))), h('p', { style: 'font-size:14px;color:var(--soft);margin:6px 0 0' }, 'La próxima vez, Guardar usará este formato. Lo cambias en el menú de los tres puntos.')]);
async function saveDoc(again) { // guarda directamente en el último formato usado
  if (docEmpty()) return toast('El documento está vacío.');
  saveNow(); const f = !again && lastFmt || await askFmt(); if (!f) return; lastFmt = f; store.set('fmt', f);
  const r = await busy('Preparando el archivo…', () => withHtml(clean(), l => exportDoc(l, D.name || 'Documento', D.page, f))); if (!r) return;
  if (await saveFile(r.name, r.data) && r.note && /no se|revisa/i.test(r.note)) toast(r.note);
}
async function docToPdf() {
  if (docEmpty()) return toast('El documento está vacío.');
  saveNow(); const r = await busy('Pasando las páginas a PDF…', async () => { const r = await withHtml(clean(), l => exportDoc(l, D.name || 'Documento', D.page, 'pdf')); await resetPdf(D.name); await addPdf(r.bytes, r.name); return r; });
  if (r) { pGroup = 'Firmar'; show('pdf'); drawPages(); pdfPersist(); if (/símbolo/.test(r.note)) toast(r.note); }
}
const docMenu = () => menu(D.name || 'Documento', [['pen', 'Ver como PDF y firmar', docToPdf, null, 'mm-sign'], ['save', 'Guardar en otro formato', () => saveDoc(true), 'PDF, Word, web o texto', 'mm-as'], ['page', 'Página y encabezado', pageDialog, 'Tamaño, márgenes, logotipo y numeración', 'b-page2'], ['find', 'Buscar y cambiar', () => $('b-find').click(), null, 'mm-find'], ['dup', 'Duplicar documento', async () => { await saveNow(); loadDoc({ ...D, id: null, html: clean(), name: D.name + ' (copia)' }); persist(); toast('Estás en la copia.'); }], ['undo', 'Versiones anteriores', versions, null, 'mm-ver'], ['doc', 'Documento nuevo', () => newDoc('Documento nuevo', '', null, true)]]);
const mdToHtml = t => { const e = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); return t.split(/\r?\n/).map(l => `<p>${e(l) || '<br>'}</p>`).join(''); };
async function openAsDoc(f) { // Word, HTML, texto, PDF o imagen -> {name, html, page, warn}
  const x = ext(f.name), name = stem(f.name);
  if (x === 'docx') return { name, ...await readDocx(await bytesOf(f)) };
  if (x === 'doc') throw new Error('El formato .doc antiguo no se admite. Ábrelo en Word y guárdalo como .docx.');
  if (x === 'pdf' || f.type === 'application/pdf') return { name, ...await pdfToHtml(await bytesOf(f)) };
  if (f.type.startsWith('image/')) return { name, html: await ocrImage(f), page: PAGE(), warn: ['el texto se ha leído de una imagen: revísalo'] };
  const t = await f.text();
  if (/^html?$/.test(x)) { await lib('DOMPurify'); const b = DOMPurify.sanitize(t, { ...CLEAN, RETURN_DOM: true }); tidy(b); return { name, html: b.innerHTML, page: PAGE(), warn: [] }; }
  if (/^(txt|md|csv|log)$/.test(x) || f.type.startsWith('text/')) return { name, html: mdToHtml(t), page: PAGE(), warn: [] };
  throw new Error('Este tipo de archivo no se puede abrir. Prueba con Word, PDF, HTML, texto o imagen.');
}
const DOCS_ACCEPT = '.docx,.pdf,.html,.htm,.txt,.md,image/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/plain,text/html';
async function importDoc() { const [f] = await pick(DOCS_ACCEPT); if (!f) return; const r = await busy('Abriendo el documento…', () => openAsDoc(f), true); if (r) { await newDoc(r.name, r.html, r.page); if (r.warn?.length) toast('Revisa el documento: puede cambiar ' + r.warn.join('; ') + '.'); } }
