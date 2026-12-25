// Modelo del documento: HTML -> bloques -> PDF / Word / texto
const PAGE = () => ({ size: 'A4', land: false, m: 57, header: '', footer: '', nums: false, logo: null });
const refreshAuto = box => { // numera las notas y rehace el índice
  box.querySelectorAll('sup.fn').forEach((n, i) => { if (n.textContent !== String(i + 1)) n.textContent = i + 1; n.contentEditable = 'false'; });
  for (const t of box.querySelectorAll('div.toc')) { const txt = x => { const c = x.cloneNode(true); c.querySelectorAll('.fn').forEach(n => n.remove()); return c.textContent.replace(/\u200b/g, '').trim(); }, hs = [...box.querySelectorAll('h1,h2,h3')].filter(x => txt(x) && !x.closest('table')), n = h('div', {}, h('p', {}, h('b', {}, 'Índice')), hs.length ? hs.map(x => h('p', { className: 't' + x.tagName[1] }, txt(x))) : h('p', {}, 'Aparecerán aquí los títulos del documento.')); if (t.innerHTML !== n.innerHTML) t.replaceChildren(...n.childNodes); t.contentEditable = 'false'; }
};
const pageSize = p => { const s = { A4: [595.28, 841.89], Carta: [612, 792], Legal: [612, 1008], A5: [419.53, 595.28] }[p.size] ?? p.custom ?? [595.28, 841.89]; return p.land ? [s[1], s[0]] : s; };
const famOf = f => { const a = f.split(',')[0].replace(/["']/g, '').trim(); return { ff: a, font: /mono|courier|consolas/i.test(a) ? 'mono' : !/sans/i.test(a) && /serif|times|georgia|cambria|garamond|palatino|roman|bookman/i.test(a) ? 'serif' : 'sans' }; };
const hex = c => { const m = c.match(/[\d.]+/g); return !m || (m.length > 3 && +m[3] === 0) ? null : '#' + m.slice(0, 3).map(x => (+x | 0).toString(16).padStart(2, '0')).join(''); };
const pt = v => (parseFloat(v) || 0) * .75;

function readModel(root) {
  const read = (box, out, top) => {
    let cur = null;
    const open = (el, ctx, implicit) => {
      const cs = getComputedStyle(el), size = pt(cs.fontSize), a = cs.textAlign;
      const tag = /^H[1-6]$/.test(el.tagName) ? Math.min(3, +el.tagName[1]) : 0;
      cur = { type: 'p', runs: [], implicit, size, align: { center: 'center', right: 'right', end: 'right', justify: 'justify', '-webkit-center': 'center', '-webkit-right': 'right' }[a] ?? 'left', head: tag, lh: cs.lineHeight === 'normal' ? 1.2 : pt(cs.lineHeight) / size, ind: ctx.ind, first: pt(cs.textIndent), before: implicit ? 0 : pt(cs.marginTop), after: implicit ? 0 : pt(cs.marginBottom) };
      if (ctx.list && !ctx.list.used) { cur.list = { ord: ctx.list.ord, level: ctx.list.level, n: ctx.list.n, id: ctx.list.id, fmt: ctx.list.fmt }; ctx.list.used = true; }
      else if (ctx.list) cur.cont = ctx.list.level;
    };
    const flush = () => {
      if (!cur) return;
      if (cur.runs.at(-1)?.br) cur.runs.pop();
      if (cur.runs.length || !cur.implicit || cur.list) out.push(cur);
      cur = null;
    };
    const walk = (el, ctx) => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) {
          let t = n.data.replace(/[\u200b\ufeff]/g, '');
          if (!t || (!cur && !t.trim())) continue;
          if (!cur) open(ctx.host, ctx, true);
          const cs = getComputedStyle(n.parentElement);
          const st = { ...famOf(cs.fontFamily), size: pt(cs.fontSize), b: +cs.fontWeight >= 600, i: cs.fontStyle !== 'normal', color: hex(cs.color) ?? '#111111', u: ctx.u, s: ctx.s, va: ctx.va, bg: ctx.bg, link: ctx.link };
          t.split('\n').forEach((x, i) => { if (i) cur.runs.push({ br: true }); if (x) cur.runs.push({ t: x, ...st }); });
          continue;
        }
        if (n.nodeType !== 1) continue;
        const tag = n.tagName;
        if (tag === 'BR') { if (!cur) open(ctx.host, ctx, false); cur.runs.push({ br: true }); continue; }
        if (tag === 'IMG') {
          if (!/^data:image\/(png|jpe?g)/.test(n.src)) continue;
          if (!cur) open(ctx.host, ctx, true);
          const w = n.style.width, nat = (n.naturalWidth || 200) * .75, ratio = (n.naturalHeight || 1) / (n.naturalWidth || 1);
          cur.runs.push({ img: n.src, pct: w.endsWith('%') ? parseFloat(w) / 100 : 0, w: w.endsWith('px') ? pt(w) : w.endsWith('pt') ? parseFloat(w) : nat, ratio });
          continue;
        }
        if (tag === 'HR') { flush(); out.push({ type: n.classList.contains('pb') ? 'pb' : 'hr' }); continue; }
        if (tag === 'STYLE' || tag === 'SCRIPT') continue;
        if (tag === 'TABLE') {
          flush();
          const rows = [...n.rows].map(r => [...r.cells].map(c => { const b = []; read(c, b); return { blocks: b, span: c.colSpan || 1, bg: hex(getComputedStyle(c).backgroundColor) }; }));
          const cols = Math.max(1, ...rows.map(r => r.reduce((s, c) => s + c.span, 0)));
          let ws = [...n.querySelectorAll(':scope>colgroup>col')].map(c => parseFloat(c.style.width) || 0);
          if (ws.length !== cols || ws.some(x => !x)) ws = Array(cols).fill(1);
          const s = ws.reduce((a, b) => a + b, 0);
          if (rows.length) out.push({ type: 'table', rows, cols: ws.map(x => x / s), border: !n.classList.contains('nb') });
          continue;
        }
        if (n.classList.contains('toc')) { flush(); out.push({ type: 'toc' }); continue; }
        const cs = getComputedStyle(n);
        if (n.classList.contains('fn')) { if (!cur) open(ctx.host, ctx, true); const p = getComputedStyle(n.parentElement); cur.runs.push({ t: '1', ...famOf(p.fontFamily), size: pt(p.fontSize) * .65, color: hex(p.color) ?? '#111111', va: 'super', note: n.dataset.note ?? '' }); continue; }
        if (tag === 'UL' || tag === 'OL') {
          flush();
          const level = ctx.list ? ctx.list.level + 1 : 0, id = uid(); let k = n.start || 1;
          for (const li of n.children) {
            if (/^(UL|OL)$/.test(li.tagName)) { walk({ childNodes: [li] }, { ...ctx, list: ctx.list ?? { level, used: true } }); flush(); continue; }
            const c = { ...ctx, host: li, list: { ord: tag === 'OL', level, id, n: li.value > 0 && tag === 'OL' ? (k = li.value) : k, fmt: getComputedStyle(li).listStyleType, used: false } };
            k++;
            if (!li.firstChild || !/^(P|DIV|H\d)$/.test(li.firstElementChild?.tagName ?? '') || li.firstChild.nodeType === 3 && li.firstChild.data.trim()) open(li, c, false);
            walk(li, c); flush();
          }
          if (!ctx.list && out.at(-1)?.type === 'p') out.at(-1).after = pt(cs.marginBottom);
          continue;
        }
        const d = cs.textDecorationLine, sub = { ...ctx, u: ctx.u || d.includes('underline'), s: ctx.s || d.includes('line-through'), va: tag === 'SUB' || cs.verticalAlign === 'sub' ? 'sub' : tag === 'SUP' || cs.verticalAlign === 'super' ? 'super' : ctx.va, link: tag === 'A' && /^(https?:|mailto:)/i.test(n.href) ? n.href : ctx.link };
        if (/^(block|flow-root|list-item|flex|grid|table)/.test(cs.display)) {
          flush();
          sub.host = n; sub.ind = ctx.ind + pt(cs.marginLeft) + pt(cs.paddingLeft);
          const hasBlock = [...n.children].some(c => /^(P|DIV|H\d|UL|OL|TABLE|BLOCKQUOTE|HR|SECTION|ARTICLE)$/.test(c.tagName));
          if (!hasBlock) open(n, sub, false);
          walk(n, sub); flush();
        } else { sub.bg = hex(cs.backgroundColor) ?? ctx.bg; walk(n, sub); }
      }
    };
    walk(box, { host: box, ind: 0 }); flush();
    return out;
  };
  const m = read(root, [], true); let k = 0; const walkN = bs => bs.forEach(b => b.type === 'p' ? b.runs.forEach(r => { if (r.note != null) { r.t = String(++k); r.n = k; } }) : b.type === 'table' && b.rows.forEach(r => r.forEach(c => walkN(c.blocks)))); walkN(m);
  m.heads = m.filter(b => b.head && b.runs.some(r => r.t?.trim())); m.heads.forEach((b, i) => b.hid = i); return m;
}
const withHtml = async (html, fn) => { const l = $('lab'); l.innerHTML = html; try { await Promise.all([...l.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); return await fn(l); } finally { l.replaceChildren(); } };

const roman = n => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, '');
const alpha = n => { let s = ''; while (n > 0) { s = String.fromCharCode(97 + (n - 1) % 26) + s; n = (n - 1) / 26 | 0; } return s; };
const marker = l => !l.ord ? '•' : (/roman/.test(l.fmt) ? (/upper/.test(l.fmt) ? roman(l.n).toUpperCase() : roman(l.n)) : /alpha|latin/.test(l.fmt) ? (/upper/.test(l.fmt) ? alpha(l.n).toUpperCase() : alpha(l.n)) : l.n) + '.';

// Letras: las 12 estándar y, para otros alfabetos y símbolos, una de reserva
const extraFont = once(async () => { const r = await fetch('lib/extra.ttf'); if (!r.ok) throw new Error('No se ha podido cargar el tipo de letra.'); return new Uint8Array(await r.arrayBuffer()); });
async function makeFonts(pdf) {
  const { StandardFonts: S } = PDFLib, map = { sans: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'], serif: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'], mono: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'] };
  const cache = {}, F = { lost: 0 };
  const std = async (f, b, i) => cache[f + b + i] ??= await pdf.embedFont(S[map[f][(b ? 1 : 0) + (i ? 2 : 0)]]);
  const base = new Set((await std('sans', false, false)).getCharacterSet());
  let ex, exSet;
  // Prepara los tipos necesarios antes de medir
  F.prepare = async runs => {
    for (const r of runs) {
      await std(r.font ?? 'sans', !!r.b, !!r.i);
      if (!ex && [...r.t].some(c => !base.has(c.codePointAt(0)) && c !== '\t')) { pdf.registerFontkit(await lib('fontkit')); ex = await pdf.embedFont(await extraFont(), { subset: true }); exSet = new Set(ex.getCharacterSet()); }
    }
  };
  F.split = r => {
    const main = cache[(r.font ?? 'sans') + !!r.b + !!r.i], out = [];
    for (const ch of r.t.normalize('NFC')) {
      const c = ch.codePointAt(0), f = base.has(c) ? main : exSet?.has(c) ? ex : null;
      if (!f) { if (!/[\ufe0f\u200d\u00ad]/.test(ch)) F.lost++; continue; }
      if (out.at(-1)?.f === f) out.at(-1).t += ch; else out.push({ f, t: ch });
    }
    return out;
  };
  return F;
}
const rgbOf = c => { const n = parseInt(c.slice(1), 16); return PDFLib.rgb((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

async function modelToPdf(model, page) { // con índice hacen falta dos pasadas: la primera averigua en qué página cae cada título
  if (!model.some(b => b.type === 'toc')) return passPdf(model, page, []);
  const a = await passPdf(model, page, []); return passPdf(model, page, a.heads);
}
async function passPdf(model, page, tocPages) {
  await lib('PDFLib');
  const { PDFDocument, PDFName, PDFString } = PDFLib, pdf = await PDFDocument.create(), F = await makeFonts(pdf);
  const [W, H] = pageSize(page), M = page.m, runs = [], imgs = {}, heads = [], jumps = [];
  const gather = bs => bs.forEach(b => b.type === 'p' ? (runs.push(...b.runs, ...b.runs.filter(r => r.note).map(r => ({ t: r.note }))), b.list && runs.push({ t: marker(b.list) })) : b.type === 'table' && b.rows.forEach(r => r.forEach(c => gather(c.blocks))));
  gather(model);
  await F.prepare([...runs.filter(r => r.t), { t: page.header + page.footer + 'x' }]);
  for (const r of runs) if (r.img && !imgs[r.img]) imgs[r.img] = r.img.startsWith('data:image/png') ? await pdf.embedPng(dataBytes(r.img)) : await pdf.embedJpg(dataBytes(r.img));

  const logo = page.logo ? (page.logo.src.startsWith('data:image/png') ? await pdf.embedPng(dataBytes(page.logo.src)) : await pdf.embedJpg(dataBytes(page.logo.src))) : null;
  const seg = (r, t) => F.split({ ...r, t }).map(s => ({ r, t: s.t, f: s.f, w: s.f.widthOfTextAtSize(s.t, r.size) }));
  const lines = (p, width) => {
    const out = []; let L = { it: [], w: 0, h: 0 }, avail = width - p.first;
    const push = end => { while (L.it.at(-1)?.sp) L.w -= L.it.pop().w; L.end = end; L.av = avail; out.push(L); L = { it: [], w: 0, h: 0 }; avail = width; };
    const put = x => {
      if (x.sp && !L.it.length && out.length && !out.at(-1).end) return;
      if (L.w + x.w > avail + .01 && L.it.length && !x.sp) push(false);
      if (x.w > avail && x.segs) { // palabra más larga que la línea
        for (const s of x.segs) for (const ch of s.t) { const w = s.f.widthOfTextAtSize(ch, s.r.size); if (L.w + w > avail && L.it.length) push(false); const l = L.it.at(-1); if (l?.segs?.[0].r === s.r && l.segs[0].f === s.f) { l.segs[0].t += ch; l.segs[0].w += w; l.w += w; } else L.it.push({ segs: [{ ...s, t: ch, w }], w }); L.w += w; }
        return;
      }
      L.it.push(x); L.w += x.w;
    };
    let word = null; const endWord = () => { if (word) put(word); word = null; };
    for (const r of p.runs) {
      if (r.br) { endWord(); push(true); continue; }
      if (r.img) { endWord(); let w = Math.min(width, r.pct ? r.pct * width : r.w), hh = w * r.ratio; const max = H - 2 * M - 30; if (hh > max) { hh = max; w = hh / r.ratio; } put({ img: r.img, w, h: hh }); continue; }
      for (const part of r.t.split(/( +|\t)/)) {
        if (!part) continue;
        if (part === '\t') { endWord(); const s = 36 - (L.w % 36); put({ tab: true, sp: false, w: s }); }
        else if (part[0] === ' ') { endWord(); const s = seg(r, part); put({ sp: true, segs: s, w: s.reduce((a, x) => a + x.w, 0) }); }
        else { const s = seg(r, part); word ??= { segs: [], w: 0 }; word.segs.push(...s); word.w += s.reduce((a, x) => a + x.w, 0); }
      }
    }
    endWord(); push(true);
    for (const l of out) { const sz = Math.max(...l.it.flatMap(x => (x.segs ?? []).map(s => s.r.size)), l.it.length ? 0 : p.size), ih = Math.max(0, ...l.it.map(x => x.h ?? 0)); l.h = Math.max(sz * p.lh, ih + (ih ? sz * .3 : 0)); l.base = ih > sz ? l.h - sz * .28 : sz * p.lh / 2 + sz * .35; }
    return out;
  };
  let pg, y;
  let notes = [];
  const noteCache = new Map(), noteLay = r => { let n = noteCache.get(r); if (!n) { const ls = lines({ runs: [{ t: r.n + '. ' + r.note, size: 9, font: 'sans', color: '#333333' }], size: 9, lh: 1.25, first: 0 }, W - 2 * M); noteCache.set(r, n = { ls, h: ls.reduce((a, l) => a + l.h, 0) }); } return n; };
  const notesH = l => l.length ? 10 + l.reduce((a, r) => a + noteLay(r).h, 0) : 0, floor = () => M + notesH(notes);
  const drawNotes = () => { if (!notes.length) return; let q = floor() - 4; pg.drawLine({ start: { x: M, y: q }, end: { x: M + 120, y: q }, thickness: .6, color: rgbOf('#777777') }); q -= 6; for (const r of notes) for (const l of noteLay(r).ls) { drawLine(l, { align: 'left' }, M, q); q -= l.h; } notes = []; };
  const newPage = () => { drawNotes(); pg = pdf.addPage([W, H]); y = H - M; };
  const notesIn = l => l.it.flatMap(x => (x.segs ?? []).map(s => s.r)).filter((r, i, a) => r.note && a.indexOf(r) === i);
  const drawLine = (l, p, x0, top) => {
    const words = l.it.filter(x => x.sp).length, free = l.av - l.w, gap = p.align === 'justify' && !l.end && words ? free / words : 0;
    let x = x0 + (p.align === 'right' ? free : p.align === 'center' ? free / 2 : 0); const by = top - l.base;
    for (const it of l.it) {
      if (it.img) pg.drawImage(imgs[it.img], { x, y: by, width: it.w, height: it.h });
      const g = it.sp ? gap : 0; let sx = x;
      for (const s of it.segs ?? []) {
        const r = s.r, w = s.w + g, yy = by + (r.va === 'super' ? r.size * .4 : r.va === 'sub' ? -r.size * .18 : 0), color = rgbOf(r.color);
        if (r.bg && r.bg !== '#ffffff') pg.drawRectangle({ x: sx, y: by - r.size * .25, width: w, height: r.size * 1.2, color: rgbOf(r.bg) });
        pg.drawText(s.t, { x: sx, y: yy, size: r.size, font: s.f, color });
        const t = Math.max(.5, r.size / 16);
        if (r.u) pg.drawLine({ start: { x: sx, y: yy - r.size * .12 }, end: { x: sx + w, y: yy - r.size * .12 }, thickness: t, color });
        if (r.s) pg.drawLine({ start: { x: sx, y: yy + r.size * .28 }, end: { x: sx + w, y: yy + r.size * .28 }, thickness: t, color });
        if (r.link) { const a = pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [sx, by - 2, sx + w, by + r.size], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(encodeURI(decodeURI(r.link))) } })); pg.node.addAnnot(a); }
        sx += w;
      }
      x += it.w + g;
    }
  };
  // Cada bloque se convierte en trozos {h, draw}: así una fila o un párrafo pasa de página sin cortarse
  const pieces = (blocks, width) => {
    const out = [];
    blocks.forEach((b, bi) => {
      const prev = blocks[bi - 1];
      if (b.type === 'p') {
        const li = b.list ? (b.list.level + 1) * 20 : b.cont != null ? (b.cont + 1) * 20 : 0, ind = b.ind + li, ls = lines({ ...b, runs: b.runs.filter(r => !r.t || r.t) }, Math.max(30, width - ind));
        const before = prev?.type === 'p' ? Math.max(0, b.before - prev.after) : b.before;
        if (before && bi) out.push({ h: before, gap: true });
        ls.forEach((l, i) => out.push({ h: l.h, hid: i ? null : b.hid, notes: notesIn(l), keep: (b.head && i === ls.length - 1) || (i === 0 && ls.length > 2), draw: (x, top) => {
          if (!i && b.list) { const r = b.runs.find(r => r.t) ?? { size: b.size, color: '#111111', font: 'sans' }, m = seg({ ...r, bg: null, u: 0, s: 0, va: null, link: null }, marker(b.list)), w = m.reduce((a, s) => a + s.w, 0); let mx = x + ind - 6 - w; for (const s of m) { pg.drawText(s.t, { x: mx, y: top - l.base, size: r.size, font: s.f, color: rgbOf(r.color) }); mx += s.w; } }
          drawLine(l, b, x + ind + (i ? 0 : b.first), top);
        } }));
        if (b.after) out.push({ h: b.after, gap: true });
      } else if (b.type === 'toc') {
        const row = (t, lv, n, i, bold) => { const x0 = lv * 14, ls = lines({ runs: [{ t, size: 11, font: 'sans', b: bold, color: '#111111' }], size: 11, lh: 1.45, first: 0 }, width - x0 - 40); ls.forEach((l, k) => out.push({ h: l.h, keep: bold, draw: (x, top) => { drawLine(l, { align: 'left' }, x + x0, top); if (n && k === ls.length - 1) { const s = seg({ size: 11, font: 'sans' }, String(n)), w = s[0].w, d = seg({ size: 11, font: 'sans' }, '.')[0], a = x + x0 + l.w + 6, z = x + width - w - 6; if (z > a) pg.drawText('.'.repeat(Math.floor((z - a) / d.w)), { x: a, y: top - l.base, size: 11, font: d.f, color: rgbOf('#999999') }); pg.drawText(s[0].t, { x: x + width - w, y: top - l.base, size: 11, font: s[0].f, color: rgbOf('#111111') }); jumps.push({ pg, r: [x + x0, top - l.h, x + width, top], i }); } } })); };
        row('Índice', 0, null, null, true); (model.heads ?? []).forEach((q, i) => row(q.runs.filter(r => !r.note).map(r => r.t ?? ' ').join('').trim(), q.head - 1, tocPages[i]?.n ?? '00', i)); out.push({ h: 10, gap: true });
      } else if (b.type === 'hr') out.push({ h: 18, draw: (x, top) => pg.drawLine({ start: { x, y: top - 9 }, end: { x: x + width, y: top - 9 }, thickness: .75, color: rgbOf('#777777') }) });
      else if (b.type === 'pb') out.push({ brk: true, h: 0 });
      else if (b.type === 'table') { out.push(...tableRows(b, width)); out.push({ h: 8, gap: true }); }
    });
    return out;
  };
  const tableRows = (t, width) => t.rows.map(row => {
    let c = 0; const cells = row.map(cell => { const x = t.cols.slice(0, c).reduce((a, b) => a + b, 0) * width, w = t.cols.slice(c, c += cell.span).reduce((a, b) => a + b, 0) * width; const ps = pieces(cell.blocks, Math.max(20, w - 10)).filter(p => !p.brk); while (ps.at(-1)?.gap) ps.pop(); return { x, w, bg: cell.bg, ps }; });
    let h = Math.max(20, ...cells.map(c => c.ps.reduce((a, p) => a + p.h, 0) + 9));
    const box = (part, x0, top, hh) => { for (const cl of part) { if ((cl.bg && cl.bg !== '#ffffff') || t.border) pg.drawRectangle({ x: x0 + cl.x, y: top - hh, width: cl.w, height: hh, ...(cl.bg && cl.bg !== '#ffffff' ? { color: rgbOf(cl.bg) } : {}), ...(t.border ? { borderColor: rgbOf('#777777'), borderWidth: .6 } : {}) }); let yy = top - 4; for (const p of cl.ps) { p.draw?.(x0 + cl.x + 5, yy); yy -= p.h; } } };
    return { h, notes: cells.flatMap(c => c.ps.flatMap(p => p.notes ?? [])), draw: (x, top) => box(cells, x, top, h), split: room => { // fila más alta que la página
      const a = [], b = []; for (const cl of cells) { let u = 9, i = 0; while (i < cl.ps.length && u + cl.ps[i].h <= room) u += cl.ps[i++].h; a.push({ ...cl, ps: cl.ps.slice(0, i) }); b.push({ ...cl, ps: cl.ps.slice(i) }); }
      if (a.every(c => !c.ps.length)) return null;
      return [{ h: room, draw: (x, top) => box(a, x, top, room) }, b];
    }, rebuild: b => { cells.splice(0, cells.length, ...b); return h = Math.max(20, ...cells.map(c => c.ps.reduce((q, p) => q + p.h, 0) + 9)); } };
  });
  newPage();
  const ps = pieces(model, W - 2 * M);
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p.brk) { newPage(); continue; }
    if (p.gap) { if (y < H - M) y -= p.h; continue; }
    let need = p.h; if (p.keep) { let j = i + 1; while (ps[j]?.gap) need += ps[j++].h; if (ps[j] && !ps[j].brk && ps[j].h < 200) need += ps[j].h; }
    const more = p.notes?.length ? notesH([...notes, ...p.notes]) - notesH(notes) : 0;
    if (y - need - more < floor() && y < H - M) { if (!(p.split && p.h > H - 2 * M)) newPage(); }
    if (p.split && p.h > y - floor()) {
      for (;;) { const room = y - floor(), s = p.h > room ? p.split(room) : null; if (!s) { if (p.h > room && y < H - M) { newPage(); continue; } break; } s[0].draw(M, y); newPage(); p.h = p.rebuild(s[1]); }
    }
    if (p.hid != null) heads[p.hid] = { n: pdf.getPageCount(), ref: pg.ref, y };
    if (p.notes?.length) notes.push(...p.notes);
    p.draw(M, y); y -= p.h;
  }
  drawNotes();
  for (const j of jumps) { const t = heads[j.i]; if (t) j.pg.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: j.r, Border: [0, 0, 0], Dest: [t.ref, 'XYZ', null, t.y + 6, null] }))); }
  let lx = 0; if (logo) { const lh = Math.min(page.logo.pt ?? 34, M - 12), lw = Math.min(W - 2 * M, lh * logo.width / logo.height), hh = lw * logo.height / logo.width; lx = lw + 8; pdf.getPages().forEach(q => q.drawImage(logo, { x: M, y: H - M / 2 - hh / 2, width: lw, height: hh })); }
  const all = pdf.getPages();
  for (const [t, top] of [[page.header, true], [page.footer, false]]) if (t) all.forEach(q => { let x = M + (top ? lx : 0); for (const s of seg({ size: 9, font: 'sans' }, t)) { q.drawText(s.t, { x, y: top ? H - M / 2 - 3 : M / 2 - 3, size: 9, font: s.f, color: rgbOf('#555555') }); x += s.w; } });
  if (page.nums) all.forEach((q, i) => { const s = seg({ size: 9, font: 'sans' }, `${i + 1} / ${all.length}`), w = s.reduce((a, b) => a + b.w, 0); q.drawText(s[0].t, { x: W - M - w, y: M / 2 - 3, size: 9, font: s[0].f, color: rgbOf('#555555') }); });
  return { bytes: await pdf.save(), lost: F.lost, count: all.length, heads };
}

async function modelToDocx(model, page) {
  const heads = model.some(b => b.type === 'toc') ? (await modelToPdf(model, page)).heads : [], foot = {};
  const D = await lib('docx'), tw = v => Math.round(v * 20), [W, H] = pageSize({ ...page, land: false }), full = (page.land ? H : W) - 2 * page.m, nums = [];
  const AL = { left: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED };
  const HD = [undefined, D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3];
  const run = (r, width) => {
    if (r.br) return new D.TextRun({ break: 1 });
    if (r.note != null) { foot[r.n] = { children: [new D.Paragraph({ children: [new D.TextRun({ text: ' ' + r.note, size: 18, font: 'Arial' })] })] }; return new D.FootnoteReferenceRun(r.n); }
    if (r.img) { const w = Math.min(width, r.pct ? r.pct * width : r.w) / .75; return new D.ImageRun({ data: dataBytes(r.img), transformation: { width: Math.round(w), height: Math.round(w * r.ratio) } }); }
    const kids = r.t.split('\t').flatMap((x, i) => i ? [new D.Tab(), x] : [x]).filter(x => x !== '');
    const o = { children: kids, bold: r.b, italics: r.i, strike: r.s, underline: r.u ? {} : undefined, size: Math.round(r.size * 2), color: r.color.slice(1), font: r.ff === 'sans-serif' || r.ff === 'system-ui' ? 'Arial' : r.ff === 'serif' ? 'Times New Roman' : r.ff === 'monospace' ? 'Courier New' : r.ff, subScript: r.va === 'sub', superScript: r.va === 'super', shading: r.bg && r.bg !== '#ffffff' ? { type: D.ShadingType.CLEAR, fill: r.bg.slice(1), color: 'auto' } : undefined };
    return r.link ? new D.ExternalHyperlink({ link: r.link, children: [new D.TextRun(o)] }) : new D.TextRun(o);
  };
  const blocks = (bs, width) => {
    const out = []; let brk = false;
    for (const b of bs) {
      if (b.type === 'pb') { if (brk) out.push(new D.Paragraph({ pageBreakBefore: true })); brk = true; continue; }
      if (b.type === 'p') {
        let numbering;
        if (b.list) {
          let ref = nums.find(n => n.id === b.list.id);
          if (!ref) nums.push(ref = { id: b.list.id, l: b.list });
          numbering = { reference: 'l' + ref.id, level: b.list.level };
        }
        out.push(new D.Paragraph({ children: b.hid != null ? [new D.Bookmark({ id: 'titulo' + b.hid, children: b.runs.map(r => run(r, width)) })] : b.runs.map(r => run(r, width)), alignment: AL[b.align], heading: HD[b.head], numbering, pageBreakBefore: brk || undefined, spacing: { before: tw(b.before), after: tw(b.after), line: Math.round(b.lh / 1.15 * 240), lineRule: D.LineRuleType.AUTO }, indent: b.list ? undefined : { left: tw(b.ind + (b.cont != null ? (b.cont + 1) * 20 : 0)), firstLine: tw(Math.max(0, b.first)) } }));
        brk = false; continue;
      }
      if (brk) { out.push(new D.Paragraph({ pageBreakBefore: true, spacing: { after: 0 } })); brk = false; }
      if (b.type === 'toc') { const R = { font: 'Arial', size: 22 }; out.push(new D.Paragraph({ children: [new D.TextRun({ ...R, text: 'Índice', bold: true })], spacing: { after: 80 } })); (model.heads ?? []).forEach((q, i) => out.push(new D.Paragraph({ indent: { left: (q.head - 1) * 280 }, spacing: { after: 40 }, tabStops: [{ type: D.TabStopType.RIGHT, position: tw(full), leader: D.LeaderType.DOT }], children: [new D.InternalHyperlink({ anchor: 'titulo' + i, children: [new D.TextRun({ ...R, text: q.runs.filter(r => !r.note).map(r => r.t ?? ' ').join('').trim() })] }), new D.TextRun({ ...R, children: [new D.Tab()] }), new D.SimpleField(` PAGEREF titulo${i} \\h `, String(heads[i]?.n ?? ''))] }))); out.push(new D.Paragraph({})); }
      if (b.type === 'hr') out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: '777777', space: 1 } } }));
      if (b.type === 'table') {
        const line = b.border ? { style: D.BorderStyle.SINGLE, size: 4, color: '777777' } : { style: D.BorderStyle.NONE, size: 0, color: 'auto' };
        out.push(new D.Table({ columnWidths: b.cols.map(c => tw(c * width)), width: { size: tw(width), type: D.WidthType.DXA }, borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
          rows: b.rows.filter(r => r.length).map(r => { let c = 0; return new D.TableRow({ children: r.map(x => { const w = b.cols.slice(c, c += x.span).reduce((p, q) => p + q, 0) * width, k = blocks(x.blocks, w - 11); return new D.TableCell({ columnSpan: x.span, width: { size: tw(w), type: D.WidthType.DXA }, shading: x.bg && x.bg !== '#ffffff' ? { type: D.ShadingType.CLEAR, fill: x.bg.slice(1), color: 'auto' } : undefined, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: k.length && k.at(-1) instanceof D.Paragraph ? k : [...k, new D.Paragraph({})] }); }) }); }) }));
        out.push(new D.Paragraph({ spacing: { after: 0, line: 160 } }));
      }
    }
    if (brk) out.push(new D.Paragraph({ pageBreakBefore: true }));
    return out;
  };
  const kids = blocks(model, full);
  const fmt = l => !l.ord ? D.LevelFormat.BULLET : /roman/.test(l.fmt) ? (/upper/.test(l.fmt) ? D.LevelFormat.UPPER_ROMAN : D.LevelFormat.LOWER_ROMAN) : /alpha|latin/.test(l.fmt) ? (/upper/.test(l.fmt) ? D.LevelFormat.UPPER_LETTER : D.LevelFormat.LOWER_LETTER) : D.LevelFormat.DECIMAL;
  const config = nums.map(n => ({ reference: 'l' + n.id, levels: Array.from({ length: 9 }, (_, i) => ({ level: i, format: fmt(n.l), start: n.l.level === i ? n.l.n : 1, text: n.l.ord ? `%${i + 1}.` : '•', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: (i + 1) * 400, hanging: 300 } } } })) }));
  const small = (t, extra = []) => new D.Paragraph({ tabStops: [{ type: D.TabStopType.RIGHT, position: tw(full) }], children: [new D.TextRun({ text: t, size: 18, color: '555555', font: 'Arial' }), ...extra] });
  const pn = page.nums ? [new D.TextRun({ size: 18, color: '555555', font: 'Arial', children: [new D.Tab(), D.PageNumber.CURRENT, ' / ', D.PageNumber.TOTAL_PAGES] })] : [];
  const logoP = () => { if (!page.logo) return small(page.header); const l = page.logo, hh = Math.min(l.pt ?? 34, page.m - 12) / .75; return new D.Paragraph({ children: [new D.ImageRun({ data: dataBytes(l.src), transformation: { width: Math.round(hh * l.w / l.h), height: Math.round(hh) } }), new D.TextRun({ text: page.header ? '   ' + page.header : '', size: 18, color: '555555', font: 'Arial' })] }); };
  const doc = new D.Document({ creator: 'World', styles: { default: { document: { run: { font: 'Arial', size: 22 } } } }, numbering: { config }, footnotes: foot, sections: [{ properties: { page: { size: { width: tw(W), height: tw(H), orientation: page.land ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT }, margin: { top: tw(page.m), bottom: tw(page.m), left: tw(page.m), right: tw(page.m), ...(page.logo ? { header: tw(Math.max(6, (page.m - Math.min(page.logo.pt ?? 34, page.m - 12)) / 2)) } : {}) } } }, headers: page.header || page.logo ? { default: new D.Header({ children: [logoP()] }) } : undefined, footers: page.footer || page.nums ? { default: new D.Footer({ children: [small(page.footer, pn)] }) } : undefined, children: kids.length ? kids : [new D.Paragraph({})] }] });
  return D.Packer.toBlob(doc);
}

const notesOf = m => m.flatMap(b => b.type === 'p' ? b.runs.filter(r => r.note != null) : b.type === 'table' ? b.rows.flatMap(r => r.flatMap(c => notesOf(c.blocks))) : []);
const modelToText = m => bodyText(m) + (notesOf(m).length ? '\n\n' + notesOf(m).map(r => `[${r.n}] ${r.note}`).join('\n') : '');
const bodyText = m => m.map(b => b.type === 'p' ? '  '.repeat(b.list?.level ?? 0) + (b.list ? marker(b.list) + ' ' : '') + b.runs.map(r => r.br ? '\n' : r.note != null ? `[${r.n}]` : r.t ?? '').join('') : b.type === 'table' ? b.rows.map(r => r.map(c => bodyText(c.blocks).replace(/\s+/g, ' ')).join('\t')).join('\n') : b.type === 'hr' ? '----------' : '').join('\n');
