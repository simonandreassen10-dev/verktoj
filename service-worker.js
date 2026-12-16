/* Cache only the public app, manifest and icons. */
const VERSION = 14;
const CACHE = 'vaerktojer-app-v'+VERSION;
const root = new URL('./', self.registration.scope);
const shell = root.href;
const entry = new Set(['./','index.html','overblik','overblik.html'].map(p=>new URL(p,root).pathname));
const manifest = new URL('manifest.json', root).href;
const icons = ['icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'];
const assets = new Set([manifest,...icons.map(name=>new URL(name+'?v='+VERSION,root).href)]);

async function remember(url, response, installing=false) {
  if (!response.ok || response.redirected || response.type!=='basic')return false;
  const type=response.headers.get('content-type')||'';
  if(url===shell) {
    if(!type.includes('text/html'))return false;
    const source=await response.clone().text();
    if(!source.includes('name="portfolio-shell"'))return false;
    if(installing&&!source.includes('name="portfolio-shell" content="'+VERSION+'"'))return false;
  } else if(url===manifest) {
    const data=await response.clone().json();
    if(data.id!=='./index.html'||!Array.isArray(data.icons))return false;
    if(installing&&data['x-app-version']!==VERSION)return false;
  } else if(!type.includes('image/png'))return false;
  const cache=await caches.open(CACHE);
  await cache.put(url,response.clone());
  return true;
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // Keep the installed version intact until every new public asset is available.
    await Promise.all([shell,...assets].map(async url=>{
      const response=await fetch(url,{cache:'no-store'});
      if(!await remember(url,response,true))throw Error('Incomplete app update');
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(k=>{
      const m=/^vaerktojer-app-v(\d+)$/.exec(k);
      return m&&Number(m[1])<VERSION;
    }).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==root.origin)return;
  const navigation=req.mode==='navigate'&&entry.has(url.pathname);
  if(!navigation&&!assets.has(url.href))return;
  const cacheKey=navigation?shell:url.href;
  event.respondWith((async()=>{
    try {
      const response=await fetch(req,{cache:'no-store'});
      if(response.status>=500)return (await caches.match(cacheKey,{cacheName:CACHE}))||response;
      if(!navigation||url.pathname===root.pathname||url.pathname===new URL('index.html',root).pathname){
        await remember(cacheKey,response).catch(()=>{});
      }
      return response;
    } catch {
      return (await caches.match(cacheKey,{cacheName:CACHE}))||Response.error();
    }
  })());
});
