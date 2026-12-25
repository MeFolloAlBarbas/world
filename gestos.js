// Zoom, colocar con un toque, resaltar arrastrando, ordenar páginas y pasar de casilla en casilla
let Z = 1; const pagesBox = $('pages'), calm = matchMedia('(prefers-reduced-motion:reduce)');
const faces = () => [...pagesBox.querySelectorAll('.pgface')];
const anchorAt = (x, y) => { let best, d = 1e9; for (const f of faces()) { const r = f.getBoundingClientRect(), q = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; if (q < d) { d = q; best = [f, r]; } if (!q) break; } if (!best) return null; const [f, r] = best; return { f, u: (x - r.left) / r.width, v: (y - r.top) / r.height }; };
const pin = (a, x, y) => { const r = a.f.getBoundingClientRect(); pagesBox.scrollLeft += r.left + a.u * r.width - x; pagesBox.scrollTop += r.top + a.v * r.height - y; };
const setZ = (z, a, x, y) => { const k = Math.max(1, Math.min(5, z)), old = Z; Z = k; pagesBox.style.setProperty('--z', k); if (a) pin(a, x, y); if (inkOn && k !== old) inkOn.pd.rescale(); $('zN').textContent = Math.round(k * 100) + ' %'; };
let sT; const settle = () => { clearTimeout(sT); sT = setTimeout(() => facing.forEach(f => f._v && paint(f)), 120); };
const glide = (z, a, x, y, x2 = x, y2 = y) => new Promise(ok => { const z0 = Z, t0 = performance.now(), T = calm.matches ? 0 : 200, step = t => { const k = T ? Math.min(1, (t - t0) / T) : 1, e = 1 - (1 - k) ** 3; setZ(z0 + (z - z0) * e, a, x + (x2 - x) * e, y + (y2 - y) * e); if (k < 1) requestAnimationFrame(step); else { settle(); ok(); } }; step(performance.now()); });
$('zoom').append(h('button', { id: 'zOut', 'aria-label': 'Alejar', onclick: () => zoomBy(1 / 1.5) }, '−'), h('button', { id: 'zN', title: 'Ajustar al ancho', onclick: () => zoomBy(0) }, '100 %'), h('button', { id: 'zIn', 'aria-label': 'Acercar', onclick: () => zoomBy(1.5) }, '+'), h('button', { id: 'zPage', 'aria-label': 'Ir a una página', onclick: () => goPage() }, ''));
const zoomBy = k => { const r = pagesBox.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; glide(k ? Math.max(1, Math.min(5, Z * k)) : 1, anchorAt(x, y), x, y); };
const pageNow = () => { const p = P.pages.length && current(), n = P.pages.indexOf(p) + 1; $('zPage').hidden = P.pages.length < 2; $('zPage').textContent = `${n}/${P.pages.length}`; };
async function goPage() { const i = h('input', { type: 'number', id: 'gpN', inputMode: 'numeric', min: 1, max: P.pages.length }), v = await dialog('Ir a la página', close => [h('form', { onsubmit: e => { e.preventDefault(); if (+i.value) close(+i.value); } }, h('label', { className: 'f' }, `De 1 a ${P.pages.length}`, i)), acts(close, 'Ir', () => +i.value || undefined)]); if (v) $('pg-' + P.pages[Math.max(1, Math.min(P.pages.length, v)) - 1].id).scrollIntoView(); }
let sc; pagesBox.addEventListener('scroll', () => { if (!sc) sc = setTimeout(() => { sc = null; pageNow(); keepPlace(); }, 150); }, { passive: true });

// Pellizco: el punto entre los dedos se queda bajo los dedos
let pinch = null; const two = t => { const [a, b] = t; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }; };
pagesBox.addEventListener('touchstart', e => { if (e.touches.length !== 2 || pGroup === 'Páginas' || !P.pages.length) return; e.preventDefault(); const t = two(e.touches); pinch = { d: Math.max(20, t.d), z: Z, a: anchorAt(t.x, t.y) }; inkOn?.pd.cancel(); hlDrag?.el.remove(); hlDrag = null; }, { passive: false });
pagesBox.addEventListener('touchmove', e => { if (!pinch || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); const t = two(e.touches); if (pinch.raf) return; pinch.raf = requestAnimationFrame(() => { if (!pinch) return; pinch.raf = 0; if (pinch.a) setZ(pinch.z * t.d / pinch.d, pinch.a, t.x, t.y); }); }, { passive: false });
const endPinch = e => { if (pinch && e.touches.length < 2) { pinch = null; if (Z < 1.06) setZ(1); settle(); } }; pagesBox.addEventListener('touchend', endPinch); pagesBox.addEventListener('touchcancel', endPinch);
pagesBox.addEventListener('wheel', e => { if (!e.ctrlKey || pGroup === 'Páginas' || !P.pages.length) return; e.preventDefault(); setZ(Z * Math.exp(-e.deltaY / 200), anchorAt(e.clientX, e.clientY), e.clientX, e.clientY); settle(); }, { passive: false });
let tap = null;
pagesBox.addEventListener('click', e => {
  if (placing) { const f = e.target.closest('.pgface'); if (f) { e.preventDefault(); e.stopPropagation(); drop(f, e.clientX, e.clientY); } return; }
  if (pGroup === 'Páginas' || inkOn || hlOn || e.target.closest('.it,.ff,.sigf') || !e.target.closest('.pgface')) return;
  const n = e.timeStamp; if (tap && n - tap.t < 320 && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 30) { tap = null; const a = anchorAt(e.clientX, e.clientY); glide(Z > 1.2 ? 1 : 2.4, a, e.clientX, e.clientY); } else tap = { t: n, x: e.clientX, y: e.clientY };
}, true);

// Colocar: primero se elige qué, luego se toca dónde
let placing = null;
const hint = (t, ...b) => { $('hint').hidden = !t; if (t) $('hint').replaceChildren(h('span', {}, t), ...b); };
const place1 = (item, w, hh, text, again) => { selectItem(null, null); placing = { item, w, h: hh, again }; pagesBox.classList.add('placing'); hint(text, item.label === 'Firma' ? h('button', { className: 't', id: 'hOther', onclick: async () => { const s = await chooseSig(true); if (s) placeSig(s); } }, 'Otra firma') : '', h('button', { className: 't', id: 'hCancel', onclick: () => stopPlace() }, again ? 'Terminar' : 'Cancelar')); };
const stopPlace = () => { placing = null; pagesBox.classList.remove('placing'); hint(''); };
function drop(f, x, y) {
  const p = f._p, { item, w, h: hh, again } = placing, r = f.getBoundingClientRect(), i = { ...item, id: uid(), w: w / p.w, h: hh / p.h }, over = i.w > .9 ? .9 / i.w : 1; if (i.type !== 'text') { i.w *= over; i.h *= over; }
  i.x = Math.max(0, Math.min(Math.max(0, 1 - i.w), (x - r.left) / r.width - i.w / 2)); i.y = Math.max(0, Math.min(1 - i.h, (y - r.top) / r.height - i.h / 2));
  mark(); p.items.push(i); if (!again) { selIt = { p, i }; stopPlace(); } redrawItems(p); itemBar(); toolbar(); pdfPersist(); buzz();
  if (i.label === 'Firma' && !P.taught) { P.taught = true; toast('Arrástrala para ajustarla. Cuando esté bien, pulsa Guardar.'); }
}
const placeSig = s => { const w = Math.min(170, s.w / s.h * 60); place1({ type: 'img', src: s.src, label: 'Firma' }, w, w * s.h / s.w, 'Toca donde va la firma'); };
const signHere = async () => { const s = await chooseSig(); if (s) placeSig(s); };
async function signFlow() { // Inicio > Firmar un PDF
  if (!await openPdfs(false)) return; for (const p of P.pages.slice(0, 30)) if ((await annsOf(p).catch(() => [])).some(a => a.fieldType === 'Sig' && !a.fieldValue)) { $('pg-' + p.id).scrollIntoView(); return toast('El PDF ya marca dónde firmar: toca «Firmar aquí».'); }
  signHere();
}

// Resaltar: se pasa el dedo por encima
let hlDrag = null;
const hlMode = on => { hlOn = on; stopPlace(); selectItem(null, null); pagesBox.classList.toggle('hling', on); hint(on ? 'Pasa el dedo sobre lo que quieras resaltar' : ''); toolbar(); };
pagesBox.addEventListener('pointerdown', e => { const f = hlOn && e.isPrimary && e.target.closest('.pgface'); if (!f) return; e.preventDefault(); const r = f.getBoundingClientRect(), el = h('div', { className: 'it hl' }); f.append(el); f.setPointerCapture(e.pointerId); hlDrag = { f, r, el, x: e.clientX, y: e.clientY }; });
pagesBox.addEventListener('pointermove', e => { const d = hlDrag; if (!d || !e.isPrimary) return; const th = 13 / d.f._p.h; let x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY); const c = v => Math.max(0, Math.min(1, v)); let a = c((x0 - d.r.left) / d.r.width), b = c((x1 - d.r.left) / d.r.width), t = (y0 - d.r.top) / d.r.height, z = (y1 - d.r.top) / d.r.height; if (z - t < th * 1.6) { const m = (d.y - d.r.top) / d.r.height; t = m - th / 2; z = m + th / 2; } d.i = { x: a, y: c(t), w: b - a, h: c(z) - c(t) }; place(d.el, { type: 'hl', ...d.i }); });
const endHl = () => { const d = hlDrag; hlDrag = null; if (!d) return; d.el.remove(); if (!d.i || d.i.w < .012) return; mark(); d.f._p.items.push({ id: uid(), type: 'hl', label: 'Resaltado', ...d.i }); redrawItems(d.f._p); toolbar(); pdfPersist(); }; pagesBox.addEventListener('pointerup', endHl); pagesBox.addEventListener('pointercancel', () => { hlDrag?.el.remove(); hlDrag = null; });

// Ordenar páginas: mantener pulsada una miniatura y moverla
let dg = null;
const cardAt = (x, y) => document.elementsFromPoint(x, y).map(e => e.closest?.('.pg')).find(Boolean);
pagesBox.addEventListener('pointerdown', e => { const el = pGroup === 'Páginas' && e.isPrimary && !e.button && e.target.closest('.pg'); if (!el) return; dg = { el, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, mouse: e.pointerType === 'mouse' }; dg.t = setTimeout(() => dg && lift(), dg.mouse ? 1e6 : 260); });
const lift = () => { const { el } = dg, f = el.querySelector('.pgface'), r = f.getBoundingClientRect(), g = h('canvas', { className: 'ghost', width: 200, height: Math.round(200 * r.height / r.width), style: `width:${r.width}px;height:${r.height}px;left:${r.left}px;top:${r.top}px` }); try { g.getContext('2d').drawImage(f.querySelector('canvas'), 0, 0, g.width, g.height); } catch { } document.body.append(g); Object.assign(dg, { on: true, g, ox: r.left - dg.x, oy: r.top - dg.y, order: [...pagesBox.children].map(c => c._p.id).join() }); el.classList.add('drag'); buzz(); scrollEdge(); };
const flip = fn => { const all = [...pagesBox.children], a = all.map(e => [e.offsetLeft, e.offsetTop]); fn(); if (calm.matches) return; all.forEach((e, i) => { const dx = a[i][0] - e.offsetLeft, dy = a[i][1] - e.offsetTop; if (dx || dy) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }); }); };
const dragTo = (x, y) => { dg.g.style.left = x + dg.ox + 'px'; dg.g.style.top = y + dg.oy + 'px'; const c = cardAt(x, y); if (!c || c === dg.el || c.getAnimations().length) return; const l = [...pagesBox.children]; flip(() => l.indexOf(c) > l.indexOf(dg.el) ? c.after(dg.el) : c.before(dg.el)); };
const scrollEdge = () => { if (!dg?.on) return; const r = pagesBox.getBoundingClientRect(), k = dg.ly < r.top + 60 ? -8 : dg.ly > r.bottom - 60 ? 8 : 0; if (k) { pagesBox.scrollTop += k; dragTo(dg.lx, dg.ly); } requestAnimationFrame(scrollEdge); };
addEventListener('pointermove', e => { if (!dg || e.pointerId !== dg.id) return; dg.lx = e.clientX; dg.ly = e.clientY; const far = Math.hypot(e.clientX - dg.x, e.clientY - dg.y) > 8; if (!dg.on) { if (far) { if (dg.mouse) lift(); else { clearTimeout(dg.t); dg = null; } } return; } dragTo(e.clientX, e.clientY); });
pagesBox.addEventListener('touchmove', e => { if (dg?.on && e.cancelable) e.preventDefault(); }, { passive: false });
pagesBox.addEventListener('contextmenu', e => { if (pGroup === 'Páginas') e.preventDefault(); });
const endDrag = () => { if (!dg) return; clearTimeout(dg.t); const d = dg; dg = null; if (!d.on) return; d.g.remove(); d.el.classList.remove('drag'); d.el._skip = true; setTimeout(() => d.el._skip = false, 60); const ids = [...pagesBox.children].map(c => c._p); if (ids.map(p => p.id).join() === d.order) return; mark(); P.pages = ids; [...pagesBox.children].forEach((c, i) => c.querySelector('.pgno').textContent = i + 1); toolbar(); pdfPersist(); };
addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);

// Casillas: acercar, anterior y siguiente, y rellenar con Mis datos
const steps = () => { const seen = new Set(); return [...pagesBox.querySelectorAll('.ff>:not([disabled])')].map(e => { const r = e.getBoundingClientRect(); return { e, y: r.top + r.height / 2, x: r.left, h: r.height }; }).sort((a, b) => Math.abs(a.y - b.y) < Math.min(a.h, b.h) * .6 ? a.x - b.x : a.y - b.y).map(o => o.e).filter(e => { if (e.type !== 'radio') return true; const k = e.dataset.s + e.dataset.f; return !seen.has(k) && seen.add(k); }); };
const stepAt = (l, e) => { const i = l.indexOf(e); return i >= 0 ? i : l.findIndex(x => x.dataset.f === e.dataset.f && x.dataset.s === e.dataset.s); };
const goField = e => { e.focus({ preventScroll: true }); };
function formBar(e) {
  const b = $('formBar'); b.hidden = !e; if (!e) return; const l = steps(), i = stepAt(l, e), t = (id, n, fn, off) => h('button', { className: 't', id, disabled: off, style: off ? 'opacity:.45' : '', onmousedown: q => q.preventDefault(), onclick: fn }, n);
  const text = /^(text|)$/.test(e.type ?? '') || e.tagName === 'TEXTAREA', chips = text ? [...MINE.filter(m => me[m[0]]).map(m => [m[1], me[m[0]]]), ['Hoy', new Date().toLocaleDateString('es-ES')]] : [];
  b.replaceChildren(t('fbPrev', '‹ Anterior', () => goField(l[i - 1]), i <= 0), t('fbNext', i < l.length - 1 ? 'Siguiente ›' : 'Listo', () => i < l.length - 1 ? goField(l[i + 1]) : e.blur()), h('span', { style: 'flex:none;font-size:14px;padding:0 6px' }, `${i + 1} de ${l.length}`), ...chips.map(([n, v], k) => t('fbc' + k, n, () => { e.value = e.maxLength > 0 ? v.slice(0, e.maxLength) : v; e.dispatchEvent(new Event('input', { bubbles: true })); if (i < l.length - 1) goField(l[i + 1]); }))); b.scrollLeft = 0;
}
pagesBox.addEventListener('focusin', e => { const f = e.target.closest('.ff'); if (!f) return; formBar(e.target); const go = () => { if (document.activeElement !== e.target) return; const r = f.getBoundingClientRect(), b = pagesBox.getBoundingClientRect(), px = parseFloat(getComputedStyle(f).fontSize), z = matchMedia('(pointer:coarse)').matches ? Math.max(Z, Math.min(3.4, Z * 15 / px)) : Z, k = z / Z, w = r.width * k, x0 = r.left + Math.min(r.width / 2, 40), y0 = r.top + r.height / 2; glide(z, anchorAt(x0, y0), x0, y0, b.left + Math.max(12, Math.min(b.width * .3, b.width - w - 14)) + (x0 - r.left) * k, b.top + b.height * .32); }; go(); });
pagesBox.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.closest?.('.ff')) formBar(null); }, 60));
pagesBox.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.ff') && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); const l = steps(), i = stepAt(l, e.target); l[i + 1] ? goField(l[i + 1]) : e.target.blur(); } });

// Si el teclado tapa la parte de abajo, las herramientas suben
let tallest = innerHeight, wide = innerWidth, kT; const typingNow = () => { const a = document.activeElement; return a === ed || !!a?.closest?.('.ff') || a === fq || a === fr; };
const kbd = () => { if (innerWidth !== wide) { wide = innerWidth; tallest = innerHeight; } tallest = Math.max(tallest, innerHeight); const shrunk = innerHeight < tallest * .85, vv = window.visualViewport, hidden = vv && vv.height * vv.scale < innerHeight * .85; document.body.classList.toggle('kbd', typingNow() && shrunk && innerHeight < 560); document.body.classList.toggle('bartop', typingNow() && matchMedia('(pointer:coarse)').matches && (!shrunk || hidden)); measure(); };
document.addEventListener('focusin', () => { clearTimeout(kT); kT = setTimeout(kbd, 380); }); document.addEventListener('focusout', () => { clearTimeout(kT); kT = setTimeout(kbd, 120); }); addEventListener('resize', kbd); window.visualViewport?.addEventListener('resize', kbd);
