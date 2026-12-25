// Lectura de Word (.docx): párrafos, estilos, listas, tablas, imágenes, encabezado y pie
async function readDocx(bytes) {
  const Z = await lib('JSZip');
  let zip; try { zip = await Z.loadAsync(bytes); } catch { throw new Error('Este archivo no es un Word .docx. Si es un .doc antiguo, guárdalo antes como .docx.'); }
  if (!zip.file('word/document.xml')) throw new Error('Este archivo no es un documento de Word .docx.');
  const xml = async p => { const f = zip.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
  const kids = (e, n) => e ? [...e.children].filter(c => c.localName === n) : [], kid = (e, n) => kids(e, n)[0];
  const at = (e, n) => e ? e.getAttribute('w:' + n) ?? [...e.attributes].find(a => a.localName === n)?.value ?? null : null;
  const on = e => e ? !/^(0|false|none|off)$/.test(at(e, 'val') ?? '1') : undefined;
  const doc = await xml('word/document.xml'), sty = await xml('word/styles.xml'), num = await xml('word/numbering.xml');
  const relsOf = async p => Object.fromEntries([...((await xml(p))?.getElementsByTagName('Relationship') ?? [])].map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const rels = await relsOf('word/_rels/document.xml.rels');
  const warn = new Set(), noteText = {};
  for (const [f, k] of [['footnotes', 'footnote'], ['endnotes', 'endnote']]) for (const n of kids((await xml(`word/${f}.xml`))?.documentElement, k)) noteText[k + at(n, 'id')] = kids(n, 'p').map(p => [...p.getElementsByTagName('*')].filter(t => t.localName === 't').map(t => t.textContent).join('')).join(' ').trim();

  const rp = e => {
    const o = {}; if (!e) return o;
    const f = kid(e, 'rFonts'), u = kid(e, 'u'), c = at(kid(e, 'color'), 'val'), sz = at(kid(e, 'sz'), 'val'), sh = at(kid(e, 'shd'), 'fill'), hl = at(kid(e, 'highlight'), 'val'), va = at(kid(e, 'vertAlign'), 'val');
    for (const [k, n] of [['b', 'b'], ['i', 'i'], ['s', 'strike'], ['caps', 'caps'], ['hide', 'vanish']]) { const v = on(kid(e, n)); if (v !== undefined) o[k] = v; }
    if (f) { const n = at(f, 'ascii') ?? at(f, 'hAnsi'); if (n) o.ff = n; }
    if (u) o.u = at(u, 'val') !== 'none';
    if (/^[0-9a-f]{6}$/i.test(c ?? '')) o.color = '#' + c; else if (c === 'auto') o.color = '#111111';
    if (sz) o.size = sz / 2;
    if (/^[0-9a-f]{6}$/i.test(sh ?? '')) o.bg = '#' + sh;
    if (hl && hl !== 'none') o.bg = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', lightGray: '#c0c0c0', red: '#ff0000', blue: '#0000ff' }[hl] ?? '#ffff00';
    if (va) o.va = va;
    return o;
  };
  const pp = e => {
    const o = {}; if (!e) return o;
    const j = at(kid(e, 'jc'), 'val'), sp = kid(e, 'spacing'), ind = kid(e, 'ind'), n = kid(e, 'numPr'), ol = at(kid(e, 'outlineLvl'), 'val');
    if (j) o.jc = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' }[j] ?? 'left';
    if (sp) { for (const k of ['before', 'after']) if (at(sp, k) != null) o[k] = at(sp, k) / 20; if (at(sp, 'line')) o.line = /exact|atLeast/.test(at(sp, 'lineRule')) ? null : at(sp, 'line') / 240; }
    if (ind) { const l = at(ind, 'left') ?? at(ind, 'start'), f = at(ind, 'firstLine'), hg = at(ind, 'hanging'); if (l != null) o.left = l / 20; if (f != null) o.first = f / 20; if (hg != null) o.first = -hg / 20; }
    if (n) { o.num = at(kid(n, 'numId'), 'val') ?? o.num; o.lvl = +(at(kid(n, 'ilvl'), 'val') ?? 0); }
    if (ol != null) o.ol = +ol;
    if (on(kid(e, 'pageBreakBefore'))) o.pb = true;
    if (kid(e, 'pBdr') && kid(kid(e, 'pBdr'), 'bottom')) o.rule = true;
    return o;
  };
  const styles = {}; let defP = 'Normal', dr = {}, dp = {};
  if (sty) {
    const dd = kid(sty.documentElement, 'docDefaults'); dr = rp(kid(kid(dd, 'rPrDefault'), 'rPr')); dp = pp(kid(kid(dd, 'pPrDefault'), 'pPr'));
    for (const s of kids(sty.documentElement, 'style')) { const id = at(s, 'styleId'); styles[id] = { base: at(kid(s, 'basedOn'), 'val'), name: at(kid(s, 'name'), 'val') ?? '', r: rp(kid(s, 'rPr')), p: pp(kid(s, 'pPr')), tb: !!kid(kid(s, 'tblPr'), 'tblBorders') }; if (at(s, 'type') === 'paragraph' && at(s, 'default') === '1') defP = id; }
  }
  const chain = id => { const o = []; let g = 0; while (id && styles[id] && g++ < 20) { o.unshift(styles[id]); id = styles[id].base; } return o; };
  const absMap = {}, numMap = {};
  if (num) {
    for (const a of kids(num.documentElement, 'abstractNum')) absMap[at(a, 'abstractNumId')] = kids(a, 'lvl').map(l => ({ fmt: at(kid(l, 'numFmt'), 'val'), start: +(at(kid(l, 'start'), 'val') ?? 1) }));
    for (const n of kids(num.documentElement, 'num')) numMap[at(n, 'numId')] = { abs: at(kid(n, 'abstractNumId'), 'val'), over: Object.fromEntries(kids(n, 'lvlOverride').map(o => [at(o, 'ilvl'), +(at(kid(o, 'startOverride'), 'val') ?? 0)])) };
  }
  const counters = {}, used = {};
  const image = async (id, w, r) => {
    const t = r[id]; if (!t) return null;
    const f = zip.file(t.startsWith('/') ? t.slice(1) : 'word/' + t), mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }[ext(t)];
    if (!f || !mime) { warn.add('alguna imagen en un formato que no se admite'); return null; }
    try { const b = new Blob([await f.async('uint8array')], { type: mime }), s = await imgFile(b); return h('img', { src: s.src, alt: '', style: `width:${Math.round(w || s.w * .75)}pt` }); } catch { warn.add('alguna imagen dañada'); return null; }
  };
  const FMT = { lowerLetter: 'lower-alpha', upperLetter: 'upper-alpha', lowerRoman: 'lower-roman', upperRoman: 'upper-roman' };

  async function para(p, r, after) {
    const ppr = kid(p, 'pPr'), sid = at(kid(ppr, 'pStyle'), 'val') ?? defP, ch = chain(sid), P = Object.assign({}, dp, ...ch.map(s => s.p), pp(ppr)), base = Object.assign({ size: 10, ff: 'Times New Roman' }, dr, ...ch.map(s => s.r));
    if (!dr.ff && !ch.some(s => s.r.ff)) base.ff = 'Calibri';
    const nm = ch.map(s => s.name.toLowerCase()).reverse().find(n => /^(heading|título|titulo) ?[1-9]|^title$|^título$/.test(n)), hl = nm ? /title|^título$/.test(nm) ? 1 : +nm.match(/\d/)[0] : P.ol != null && P.ol < 9 ? P.ol + 1 : 0;
    const e = h(hl ? 'h' + Math.min(3, hl) : 'p');
    let brkAfter = 0, field = 0, instr = false;
    const put = (n, o, link) => {
      const s = [`font-size:${o.size}pt`, `font-family:"${o.ff.replace(/["\\;<>]/g, '')}",${famOf(o.ff).font === 'serif' ? 'serif' : famOf(o.ff).font === 'mono' ? 'monospace' : 'Arial,sans-serif'}`, `font-weight:${o.b ? 700 : 400}`, `font-style:${o.i ? 'italic' : 'normal'}`];
      if (o.color) s.push('color:' + o.color); if (o.bg) s.push('background-color:' + o.bg);
      const d = [o.u && 'underline', o.s && 'line-through'].filter(Boolean); if (d.length) s.push('text-decoration:' + d.join(' '));
      let x = h('span', { style: s.join(';') }, n);
      if (o.va === 'subscript' || o.va === 'superscript') x = h(o.va === 'subscript' ? 'sub' : 'sup', {}, x);
      if (link) x = h('a', { href: link }, x);
      e.append(x);
    };
    const runs = async (box, link) => {
      for (const c of box.children) {
        const n = c.localName;
        if (n === 'hyperlink') { const t = r[c.getAttribute('r:id')]; await runs(c, /^(https?:|mailto:)/i.test(t ?? '') ? t : null); }
        else if (/^(ins|smartTag|sdt|sdtContent|fldSimple|customXml|dir|bdo)$/.test(n)) await runs(c, link);
        else if (n === 'oMath' || n === 'oMathPara') { warn.add('las fórmulas, que pasan como texto simple'); put(c.textContent, base, link); }
        else if (n === 'r') {
          const rpr = kid(c, 'rPr'), o = Object.assign({}, base, ...chain(at(kid(rpr, 'rStyle'), 'val')).map(s => s.r), rp(rpr));
          if (o.hide) continue;
          if (link && !o.color) o.color = '#0b4fb3';
          for (const t of c.children) {
            const k = t.localName;
            if (k === 'fldChar') { const y = at(t, 'fldCharType'); if (y === 'begin') { field++; instr = true; } else if (y === 'separate') instr = false; else { field--; instr = false; } }
            else if (instr) continue;
            else if (k === 't') put(o.caps ? t.textContent.toUpperCase() : t.textContent, o, link);
            else if (k === 'tab') put('\t', o); else if (k === 'noBreakHyphen') put('‑', o);
            else if (k === 'cr' || k === 'br') { if (at(t, 'type') === 'page') { if (e.textContent) brkAfter++; else after.unshift('pb'); } else e.append(h('br')); }
            else if (k === 'sym') { const s = { F0FC: '✓', F0A8: '☐', F0FE: '☒', F0B7: '•', F0E0: '→' }[at(t, 'char')?.toUpperCase()]; if (s) put(s, o); }
            else if (/^(drawing|pict|AlternateContent|object)$/.test(k)) {
              const src = k === 'AlternateContent' ? kid(t, 'Choice') ?? t : t, all = [...src.getElementsByTagName('*')];
              for (const b of all.filter(x => x.localName === 'blip')) { let q = b; while (q && !/^(inline|anchor)$/.test(q.localName)) q = q.parentElement; const w = +(kid(q, 'extent')?.getAttribute('cx') ?? 0) / 12700, i = await image(b.getAttribute('r:embed'), w, r); if (i) e.append(i); }
              for (const b of all.filter(x => x.localName === 'imagedata')) { const w = parseFloat(b.parentElement.getAttribute('style')?.match(/width:([\d.]+)pt/)?.[1]), i = await image(b.getAttribute('r:id'), w, r); if (i) e.append(i); }
              for (const b of all.filter(x => x.localName === 'txbxContent')) { warn.add('los cuadros de texto, que quedan debajo de su párrafo'); after.push(...await body(b, r)); }
            }
            else if (k === 'footnoteReference' || k === 'endnoteReference') { const id = k.replace('Reference', '') + at(t, 'id'); e.append(h('sup', { className: 'fn', 'data-note': noteText[id] ?? '' }, '1')); }
          }
        }
      }
    };
    await runs(p);
    e.style.cssText = [`text-align:${P.jc ?? 'left'}`, `margin-top:${P.before ?? 0}pt`, `margin-bottom:${P.after ?? 0}pt`, P.line ? `line-height:${(P.line * 1.17).toFixed(2)}` : 'line-height:1.17', !P.num && P.left ? `margin-left:${P.left}pt` : '', !P.num && P.first > 0 ? `text-indent:${P.first}pt` : '', `font-size:${base.size}pt`].filter(Boolean).join(';');
    if (!e.childNodes.length) e.append(h('br'));
    for (let i = 0; i < brkAfter; i++) after.push('pb');
    if (P.rule) after.push(h('hr'));
    const nid = P.num && P.num !== '0' && numMap[P.num] ? P.num : null;
    return { e, pb: P.pb, num: nid, lvl: P.lvl ?? 0 };
  }
  async function table(t, r) {
    const pr = kid(t, 'tblPr'), g = kids(kid(t, 'tblGrid'), 'gridCol').map(c => +at(c, 'w') || 0), st = chain(at(kid(pr, 'tblStyle'), 'val'));
    const bd = kid(pr, 'tblBorders'), some = b => b && [...b.children].some(x => !/^(nil|none)$/.test(at(x, 'val') ?? 'none'));
    const cellB = [...t.getElementsByTagName('*')].some(x => x.localName === 'tcBorders' && some(x));
    const el = h('table', { className: some(bd) || cellB || (!bd && st.some(s => s.tb)) ? '' : 'nb' }), sum = g.reduce((a, b) => a + b, 0), tb = h('tbody');
    if (sum) el.append(h('colgroup', {}, g.map(w => h('col', { style: `width:${(w / sum * 100).toFixed(2)}%` }))));
    el.append(tb);
    const rows = []; const find = e => { for (const c of e.children) if (c.localName === 'tr') rows.push(c); else if (/^sdt/.test(c.localName)) find(c); }; find(t);
    for (const tr of rows) {
      const row = h('tr'), cs = []; const fc = e => { for (const c of e.children) if (c.localName === 'tc') cs.push(c); else if (/^sdt/.test(c.localName)) fc(c); }; fc(tr);
      const gb = +(at(kid(kid(tr, 'trPr'), 'gridBefore'), 'val') ?? 0); if (gb) row.append(h('td', { colSpan: gb }));
      for (const tc of cs) { const q = kid(tc, 'tcPr'), vm = kid(q, 'vMerge'), fill = at(kid(q, 'shd'), 'fill'); row.append(h('td', { colSpan: +(at(kid(q, 'gridSpan'), 'val') ?? 1), style: /^[0-9a-f]{6}$/i.test(fill ?? '') ? 'background-color:#' + fill : '' }, vm && at(vm, 'val') !== 'restart' ? h('p', {}, h('br')) : await body(tc, r))); }
      tb.append(row);
    }
    return el;
  }
  async function body(box, r) {
    const out = []; let stack = [], key = null;
    const add = x => out.push(x === 'pb' ? h('hr', { className: 'pb' }) : x);
    for (const c of box.children) {
      const n = c.localName;
      if (n === 'sdt' && [...c.getElementsByTagName('*')].some(x => x.localName === 'docPartGallery' && /table of contents/i.test(at(x, 'val')))) { stack = []; out.push(h('div', { className: 'toc' })); continue; }
      if (/^(sdt|sdtContent|ins|customXml)$/.test(n)) { stack = []; for (const x of await body(n === 'sdt' ? kid(c, 'sdtContent') ?? c : c, r)) out.push(x); continue; }
      if (n === 'tbl') { stack = []; out.push(await table(c, r)); continue; }
      if (n !== 'p') continue;
      const after = [], q = await para(c, r, after);
      if (q.pb) { stack = []; add('pb'); }
      while (after[0] === 'pb' && !q.e.textContent) { stack = []; add(after.shift()); if (q.e.innerHTML === '<br>' && !after.length) q.skip = true; }
      const lv = q.num && (absMap[numMap[q.num].abs]?.[q.lvl] ?? { fmt: 'bullet', start: 1 });
      if (lv && lv.fmt !== 'none') {
        const k = numMap[q.num].abs, cn = counters[k] ??= []; if (!used[q.num] && numMap[q.num].over[q.lvl]) cn.length = q.lvl; used[q.num] = 1;
        cn[q.lvl] = cn[q.lvl] == null ? numMap[q.num].over[q.lvl] || lv.start : cn[q.lvl] + 1; cn.length = q.lvl + 1;
        const tag = lv.fmt === 'bullet' ? 'ul' : 'ol';
        if (key !== k) stack = []; key = k;
        stack.length = Math.min(stack.length, q.lvl + 1);
        if (stack[q.lvl] && stack[q.lvl].localName !== tag) stack.length = q.lvl;
        while (stack.length <= q.lvl) { const last = stack.length === q.lvl, l = h(last ? tag : 'ul'); if (last && tag === 'ol') { l.start = cn[q.lvl]; if (FMT[lv.fmt]) l.style.listStyleType = FMT[lv.fmt]; } const up = stack.at(-1); if (up) { if (!up.lastElementChild) up.append(h('li')); up.lastElementChild.append(l); } else out.push(l); stack.push(l); }
        const li = h('li', { style: q.e.style.cssText.replace(/margin[^;]*;?/g, '') }); li.append(...q.e.childNodes); stack[q.lvl].append(li);
      } else { stack = []; if (!q.skip) out.push(q.e); }
      if (after.length) { stack = []; after.forEach(add); }
    }
    return out;
  }
  const root = h('div', {}, await body(kid(doc.documentElement, 'body'), rels));
  const page = PAGE(), sec = [...doc.getElementsByTagName('*')].filter(e => e.localName === 'sectPr').at(-1);
  if (sec) {
    const s = kid(sec, 'pgSz'), m = kid(sec, 'pgMar');
    if (s) { let w = at(s, 'w') / 20, hh = at(s, 'h') / 20; page.land = w > hh; if (page.land) [w, hh] = [hh, w]; const near = Object.entries({ A4: [595, 842], Carta: [612, 792], Legal: [612, 1008], A5: [420, 595] }).find(([, [a, b]]) => Math.abs(a - w) < 4 && Math.abs(b - hh) < 4); if (near) page.size = near[0]; else { page.size = 'Original'; page.custom = [w, hh]; } }
    if (m) page.m = Math.max(20, Math.min(110, Math.round((+at(m, 'left') + +at(m, 'right')) / 40)));
    for (const [tag, k] of [['headerReference', 'header'], ['footerReference', 'footer']]) {
      const ref = kids(sec, tag).find(x => at(x, 'type') === 'default'), f = ref && rels[ref.getAttribute('r:id')]; if (!f) continue;
      const x = await xml('word/' + f.replace(/^\/?word\//, '')); if (!x) continue;
      const all = [...x.getElementsByTagName('*')], isN = all.some(e => (e.localName === 'instrText' && /\bPAGE\b/.test(e.textContent)) || (e.localName === 'fldSimple' && /\bPAGE\b/.test(at(e, 'instr') ?? '')));
      if (isN) page.nums = true;
      const bl = all.find(e => e.localName === 'blip'); if (bl) { const i = k === 'header' && await image(bl.getAttribute('r:embed'), 0, await relsOf('word/_rels/' + f.replace(/^\/?word\//, '') + '.rels')); if (i) { const s = await loadImg(i.src), q = [...all].find(e => e.localName === 'extent'); page.logo = { src: i.src, w: s.naturalWidth, h: s.naturalHeight, pt: Math.max(14, Math.min(80, +(q?.getAttribute('cy') ?? 432000) / 12700)) }; } else warn.add('las imágenes del pie'); }
      page[k] = isN ? '' : all.filter(e => e.localName === 'p').map(e => [...e.getElementsByTagName('*')].filter(t => t.localName === 't').map(t => t.textContent).join('')).filter(Boolean).join(' · ');
      if (isN && all.filter(e => e.localName === 't').map(e => e.textContent).join('').replace(/[\d\s/]|de|página/gi, '')) warn.add('el texto que acompaña al número de página');
    }
  }
  return { html: root.innerHTML, page, warn: [...warn] };
}
