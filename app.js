// Instalación, uso sin conexión y archivos que llegan desde otras apps
let askInstall = null; const installed = () => matchMedia('(display-mode: standalone)').matches;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); askInstall = e; if (view === 'home') drawHome(); });
addEventListener('appinstalled', () => { askInstall = null; drawHome(); });
const installBox = () => installed() || !askInstall ? '' : h('button', { className: 'btn', id: 'hInstall', style: 'width:100%;margin-top:10px', onclick: async () => { const e = askInstall; askInstall = null; await e.prompt(); drawHome(); } }, 'Instalar en este móvil');
async function takeShared() {
  if (!new URLSearchParams(location.search).has('compartido')) return; history.replaceState(null, '', location.pathname);
  try { const c = await caches.open('papeles-recibido'), fs = []; for (const k of await c.keys()) { const r = await c.match(k); fs.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-nombre') || 'archivo'), { type: r.headers.get('content-type') || '' })); await c.delete(k); } if (fs.length) await openAny(fs); else toast('No ha llegado ningún archivo.'); } catch (e) { console.error(e); toast('No se ha podido abrir el archivo compartido.'); }
}
if ('launchQueue' in window) launchQueue.setConsumer(async q => { const fs = await Promise.all((q.files ?? []).map(f => f.getFile())); if (fs.length) openAny(fs); });
if ('serviceWorker' in navigator) addEventListener('load', async () => {
  try { const had = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; r.active?.postMessage('todo'); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && had) toast('Hay una versión nueva de World.', 'Actualizar', async () => { await saveNow(); await pdfFlush(); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('ya'); }); }); }); } catch (e) { console.warn('sin modo sin conexión', e); }
});
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'completo') store.get('avisoSin').then(x => { if (!x) { store.set('avisoSin', 1); toast('Listo: World ya funciona sin conexión.'); } }); });
