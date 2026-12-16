/* Only cache the public HTML shell, manifest and application icons. */
const CACHE = 'vaerktojer-app-v13';
const root = new URL('./', self.registration.scope);
const shell = new URL('./',root).href;
const entry = new Set(['./','index.html','overblik','overblik.html'].map(p=>new URL(p,root).pathname));
const assets = new Set(['manifest.json','icon-192.png','icon-512.png'].map(p=>new URL(p,root).href));

async function remember(url, response) {
  if (!response.ok || response.redirected || response.type !== 'basic') return;
  if (url === shell && (!(response.headers.get('content-type')||'').includes('text/html') ||
      !(await response.clone().text()).includes('name="portfolio-shell"'))) return;
  const cache=await caches.open(CACHE);
  await cache.put(url, response.clone());
}

self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    await Promise.allSettled([shell,...assets].map(async url=>{
      const response=await fetch(url,{cache:'no-store'});
      await remember(url,response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event=>{
  event.waitUntil((async()=>{
    // Leave other sites' caches, browser storage and Firebase sessions untouched.
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>/^vaerktojer-app-v(?:[1-9]|10|11|12)$/.test(k)).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event=>{
  const req=event.request, url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==root.origin)return;
  const navigation=req.mode==='navigate'&&entry.has(url.pathname);
  if(!navigation&&!assets.has(url.href))return;
  const cacheKey=navigation?shell:url.href;
  event.respondWith((async()=>{
    try {
      const response=await fetch(req,{cache:'no-store'});
      // Let the browser handle canonical redirects. Never cache an error page or a redirect as the home page.
      if(response.status>=500) return (await caches.match(cacheKey,{cacheName:CACHE}))||response;
      if(!navigation||url.pathname===root.pathname||url.pathname===new URL('index.html',root).pathname){
        await remember(cacheKey,response).catch(()=>{});
      }
      return response;
    } catch {
      return (await caches.match(cacheKey,{cacheName:CACHE}))||Response.error();
    }
  })());
});
