// Utilidades: librerías, almacenamiento en el dispositivo, diálogos y guardado de archivos
const $ = id => document.getElementById(id);
const CDN = 'lib/';
const LIBS = {"PDFLib": "pdf-lib.js", "fontkit": "fontkit.js", "pdfjsLib": "pdf.js", "docx": "docx.js", "PDFCrypt": "pdf-cifrado.js", "JSZip": "jszip.js", "Tesseract": "tesseract.js", "DOMPurify": "purify.js"};
const loading = {};
const lib = name => loading[name] ??= new Promise((ok, bad) => {
  const s = document.createElement('script');
  s.src = CDN + LIBS[name];
  s.onload = () => ok(window[name]);
  s.onerror = () => { delete loading[name]; bad(new Error('No se ha podido cargar una parte de la página. Comprueba tu conexión.')); };
  document.head.append(s);
});
const once = fn => { let p; return () => p ??= fn().catch(e => { p = null; throw e; }); };
const blobUrl = async path => {
  const r = await fetch(path);
  if (!r.ok) throw new Error('No se ha podido cargar una parte de la página.');
  return URL.createObjectURL(new Blob([await r.text()], { type: 'text/javascript' }));
};
const getPdfjs = once(async () => {
  const p = await lib('pdfjsLib');
  p.GlobalWorkerOptions.workerSrc = await blobUrl('lib/pdf.worker.js');
  return p;
});
// Abrir PDF protegidos y ponerles contraseña necesita una variante de pdf-lib con cifrado
const getCrypt = once(async () => { const keep = await lib('PDFLib'); await lib('PDFCrypt'); const c = window.PDFLib; window.PDFLib = keep; return c; });
async function readPdf(bytes, forText) {
  const js0 = await getPdfjs(), task = js0.getDocument({ data: bytes.slice(), isEvalSupported: false }); let pw = '', stop; const stopped = new Promise((_, no) => stop = no);
  task.onPassword = async (go, why) => { const i = h('input', { type: 'password', id: 'pdfPw', autocomplete: 'off' }), v = await dialog('PDF con contraseña', close => [h('p', {}, why === 2 ? 'Esa contraseña no es correcta. Prueba otra vez.' : 'Escribe la contraseña del PDF. No se guarda.'), h('label', { className: 'f' }, 'Contraseña', i), acts(close, 'Abrir', () => i.value || undefined)]); if (v == null) stop(new Error('No se ha abierto el PDF protegido.')); else { pw = v; go(v); } };
  const js = await Promise.race([task.promise, stopped]), perm = await js.getPermissions();
  if (!perm) return { bytes, js };
  if (forText ? !perm.includes(16) : ![8, 32, 256].some(x => perm.includes(x))) throw new Error(forText ? 'El autor de este PDF no permite copiar su contenido.' : 'El autor de este PDF no permite modificarlo ni firmarlo.');
  const L = await getCrypt(), out = await (await L.PDFDocument.load(bytes, { password: pw })).save();
  return { bytes: out, js: await openPdf(out) };
}
const openPdf = async bytes => (await getPdfjs()).getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;

// Datos guardados solo en este dispositivo
const idb = new Promise(ok => {
  try {
    const r = indexedDB.open('papeles', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
  } catch { ok(null); }
});
const mem = new Map();
const kv = (mode, fn) => idb.then(db => db && new Promise(ok => {
  try { const t = db.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok({ v: r.result }); t.onerror = t.onabort = () => ok(null); } catch { ok(null); }
}));
let warned = false;
const store = {
  async get(k) { const r = await kv('readonly', s => s.get(k)); return r?.v ?? mem.get(k); },
  async set(k, v) { mem.set(k, v); const r = await kv('readwrite', s => s.put(v, k)); if (!r && !warned) { warned = true; toast('Este navegador no deja guardar el trabajo. Descarga el archivo antes de salir.'); } return !!r; },
  async del(k) { mem.delete(k); await kv('readwrite', s => s.delete(k)); }
};

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v; else if (k === 'style') e.style.cssText = v; else if (k in e && !k.startsWith('aria') && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
};
const PATHS = {
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', dots: 'M12 5h.01M12 12h.01M12 19h.01', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-5 4-7 8-7s7 2 8 7', save: 'M12 3v12M7 10l5 5 5-5M4 20h16', left: 'M20 12H5M11 6l-6 6 6 6', right: 'M4 12h15M13 6l6 6-6 6',
  doc: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7', pdf: 'M8 3h12v14H8zM8 7H4v14h12v-4', pen: 'M3 20c3-6 5-12 8-12s-1 9 2 9 2-4 4-4 1 3 4 2M3 21h18', conv: 'M4 8h15l-4-4M20 16H5l4 4',
  undo: 'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 11h-3', redo: 'm15 5 5 5-5 5M20 10H10a6 6 0 0 0 0 11h3', l: 'M4 6h16M4 11h10M4 16h16M4 21h10', c: 'M4 6h16M7 11h10M4 16h16M7 21h10', r: 'M4 6h16M10 11h10M4 16h16M10 21h10', j: 'M4 6h16M4 11h16M4 16h16M4 21h16',
  ul: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01', ol: 'M10 6h11M10 12h11M10 18h11M4 4v4M3 11h3l-3 4h3M3 18h3v3H3', in: 'M4 5h16M11 10h9M11 14h9M4 19h16M4 9l3 3-3 3', out: 'M4 5h16M11 10h9M11 14h9M4 19h16M7 9l-3 3 3 3',
  table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14', img: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15 9h.01', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', hr: 'M3 12h18', pb: 'M5 9V3h14v6M5 15v6h14v-6M2 12h4M10 12h4M18 12h4',
  find: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21', note: 'M4 5h11M4 10h9M4 19h16M18 4v6M16 5l2-1', toc: 'M4 6h10M18 6h2M4 12h8M18 12h2M4 18h10M18 18h2', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16', small: 'M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6', lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3', clear: 'M5 5h13M11 5 8 19M14 14l6 6M20 14l-6 6', page: 'M6 3h12v18H6zM9 7h6v10H9z', up: 'M12 20V5M6 11l6-6 6 6', down: 'M12 4v15M6 13l6 6 6-6', rot: 'M20 11a8 8 0 1 0-2 6M20 4v7h-7', del: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6', dup: 'M8 8h12v12H8zM16 8V4H4v12h4',
  add: 'M12 5v14M5 12h14', text: 'M5 7V5h14v2M12 5v14M9 19h6', date: 'M4 6h16v15H4zM4 11h16M8 3v4M16 3v4', check: 'm4 13 5 5L20 6', x: 'M6 6l12 12M18 6 6 18', hl: 'm5 15 9-9 5 5-9 9H5zM3 21h18', ink: 'm4 20 1-5L16 4l4 4L9 19z', blank: 'M6 3h12v18H6z', cut: 'M6 3h9l4 4v5M6 3v18h6M15 18h7M19 15l3 3-3 3', all: 'M8 8h12v12H8zM16 8V4H4v12h4M11 14l2 2 4-4'
};
const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[n]); s.append(p); return s; };

let toastT;
const hideToast = () => { $('toast').hidden = true; };
const toast = (msg, act, fn) => { $('toast').replaceChildren(h('span', {}, msg), act ? h('button', { id: 'toastDo', onclick: () => { hideToast(); fn(); } }, act) : ''); $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, Math.max(act ? 6000 : 3500, msg.length * 65)); };
let cancelled = false;
const progress = (msg, v) => { if (cancelled) throw new Error('Cancelado.'); $('busyT').textContent = msg; if (v == null) $('busyP').removeAttribute('value'); else $('busyP').value = v; };
let busyNow = false;
const busy = async (msg, fn, canCancel) => {
  if (busyNow) return;
  busyNow = true; cancelled = false; $('busy').hidden = false; $('busyX').hidden = !canCancel; progress(msg);
  await new Promise(r => setTimeout(r, 30));
  try { return await fn(); }
  catch (e) { console.error(e); toast(friendly(e)); }
  finally { busyNow = false; $('busy').hidden = true; }
};
$('busyX').onclick = () => { cancelled = true; $('busyT').textContent = 'Cancelando…'; };
const friendly = e => e?.name === 'PasswordException' || /encrypted/i.test(e?.message) ? 'Este PDF está protegido con contraseña. Guarda antes una copia sin protección y vuelve a abrirla.'
  : e?.name === 'InvalidPDFException' ? 'Este archivo está dañado o no es un PDF.' : e?.message && /[áéíóúñ¿.]/.test(e.message) && !/[{}]|undefined|not a /i.test(e.message) ? e.message : 'No se ha podido completar. El archivo puede estar dañado o tener un formato que no se admite.';

addEventListener('pointerdown', e => { if (!e.target.closest?.('#toast') && !$('toast').hidden && !$('toastDo')) hideToast(); });
const dialog = (title, build) => new Promise(done => {
  const d = $('dlg'); let out;
  const close = v => { out = v; d.close(); };
  d.replaceChildren(h('h2', {}, title), ...[build(close)].flat().filter(Boolean));
  const typing = !!d.querySelector('input:not([type=checkbox]):not([type=color]),textarea'); d.className = 'sheet' + (typing ? ' typing' : '');
  d.onclick = e => { if (e.target === d && !typing && !d.querySelector('canvas')) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } };
  d.onclose = () => { d.replaceChildren(); done(out); };
  d.showModal();
});
const acts = (close, okText, get, extra) => h('div', { className: 'acts' }, extra, h('button', { className: 'btn', onclick: () => close() }, 'Cancelar'), h('button', { className: 'btn main', onclick: () => { const v = get(); if (v !== undefined) close(v); } }, okText));
const ask = (title, text, okText) => dialog(title, close => [h('p', {}, text), acts(close, okText, () => true)]);

const pick = (accept, multiple) => new Promise(ok => {
  const f = $('file'); f.accept = accept; f.multiple = !!multiple; f.value = '';
  f.onchange = () => ok([...f.files]); f.oncancel = () => ok([]); f.click();
});
const bytesOf = async f => new Uint8Array(await f.arrayBuffer());
const ext = n => (n.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase();
const stem = n => n.replace(/\.[^.]+$/, '');
const cleanName = n => n.replace(/[\\/:*?"<>|#&]+/g, ' ').replace(/\s+/g, ' ').trim() || 'documento';

// Guardar: descarga normal del navegador y, si el móvil lo permite, compartir
const TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain', html: 'text/html', png: 'image/png', jpg: 'image/jpeg', zip: 'application/zip', json: 'application/json' };
const saveFile = async (filename, data) => {
  const type = TYPES[ext(filename)] ?? 'application/octet-stream', b = new Blob([data], { type }), u = URL.createObjectURL(b), a = h('a', { href: u, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
  const f = new File([b], filename, { type }); let can = false; try { can = !!navigator.canShare?.({ files: [f] }); } catch { }
  toast('Guardado en Descargas: ' + filename, can ? 'Compartir' : null, () => navigator.share({ files: [f], title: filename }).catch(e => { if (e?.name !== 'AbortError') toast('No se ha podido compartir. Está en Descargas.'); })); return true;
};
// Un segundo toque asegura que el guardado nace de una pulsación
const offer = (files, note) => dialog('Listo para guardar', close => [note && h('p', {}, note),
  ...files.map(f => h('div', { className: 'dl' }, h('span', { style: 'flex:1;overflow-wrap:anywhere' }, f.name), h('button', { className: 'btn main', onclick: () => saveFile(f.name, f.data) }, 'Guardar'))),
  h('div', { className: 'acts' }, h('button', { className: 'btn', onclick: () => close() }, 'Cerrar'))]);

const loadImg = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('No se ha podido leer la imagen. Prueba con JPG o PNG.')); i.src = src; });
const shrink = async (src, max = 1600) => { // JPG o PNG de tamaño razonable, como data:
  const i = await loadImg(src), k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = h('canvas', { width: Math.max(1, Math.round(i.naturalWidth * k)), height: Math.max(1, Math.round(i.naturalHeight * k)) }), x = c.getContext('2d');
  x.drawImage(i, 0, 0, c.width, c.height);
  let clear = false; const px = x.getImageData(0, 0, c.width, c.height).data;
  for (let n = 3; n < px.length; n += 4 * 7) if (px[n] < 250) { clear = true; break; }
  return { src: c.toDataURL(clear ? 'image/png' : 'image/jpeg', .88), w: c.width, h: c.height };
};
const imgFile = async (f, max) => { const u = URL.createObjectURL(f); try { return await shrink(u, max); } finally { URL.revokeObjectURL(u); } };
const dataBytes = src => { const b = atob(src.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

const VIEWS = [['home', 'home', 'Inicio', 'inicio'], ['doc', 'doc', 'Escribir', 'escribir'], ['pdf', 'pdf', 'PDF', 'pdf'], ['sig', 'pen', 'Firmas', 'firmas'], ['conv', 'conv', 'Convertir', 'convertir'], ['fac', 'bill', 'Facturas', 'facturas', true]];
let view = '';
const show = (v, silent) => {
  const old = view; view = v; if (old !== v) hideToast();
  for (const [id] of VIEWS) { if ($('v-' + id).hidden !== (id !== v)) $('v-' + id).hidden = id !== v; $('n-' + id).setAttribute('aria-current', id === v); }
  $('docname').hidden = v !== 'doc'; $('title').hidden = v === 'doc';
  $('title').textContent = v === 'pdf' ? pdfTitle() : v === 'sig' ? 'Mis firmas' : v === 'home' ? 'World' : v === 'fac' ? 'Facturas' : 'Convertir';
  $('saveBtn').hidden = $('moreBtn').hidden = !(v === 'doc' || (v === 'pdf' && P.pages.length));
  // Con esto el gesto de volver del móvil regresa a la pantalla anterior
  const tag = '#' + VIEWS.find(x => x[0] === v)[3]; if (!silent && old && location.hash !== tag) try { location.hash = tag; } catch { }
  if (v === 'home' && old !== v) drawHome(); if (v === 'fac' && old !== v) drawBills(); requestAnimationFrame(measure); keepPlace();
};
addEventListener('hashchange', () => { const v = VIEWS.find(x => '#' + x[3] === location.hash)?.[0] ?? 'home'; if (v !== view) show(v, true); });
const measure = () => { const v = $('v-' + view); if (!v?.classList.contains('tools')) return; v.style.setProperty('--tools', [...v.querySelectorAll(':scope>.bar:not(.ctx):not(#findBar):not([hidden])')].reduce((s, b) => s + b.offsetHeight, 0) + 'px'); };
addEventListener('resize', measure);
VIEWS.forEach(([id, ic, t, , off]) => $('nav').append(h('button', { id: 'n-' + id, hidden: off, onclick: () => show(id) }, icon(ic), t)));
$('moreBtn').append(icon('dots'));
$('saveBtn').onclick = () => view === 'doc' ? saveDoc() : savePdf();
$('moreBtn').onclick = () => view === 'doc' ? docMenu() : pdfMenu();
// Menú que sube desde abajo: [icono, texto, acción, detalle]
const menu = async (title, items) => { const fn = await dialog(title, close => items.filter(Boolean).map(([ic, t, f, s, id]) => h('button', { className: 'mi', id, onclick: () => close(f) }, icon(ic), h('span', {}, t, s && h('small', { style: 'display:block;color:var(--soft);font-weight:400' }, s))))); if (fn) return fn(); };
const buzz = () => { try { navigator.vibrate?.(12); } catch { } };
