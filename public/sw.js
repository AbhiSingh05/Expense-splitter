// Opens the app without internet. Pages: network first. Built files and fonts: cache first.
const CACHE = "hisaab-2";

self.addEventListener("install", (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const html = await (await fetch("./", { cache: "no-store" })).text();
  const files = [...html.matchAll(/(?:src|href)="((?:\.?\/)?assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(["./", "manifest.webmanifest", "favicon.svg", "icon-192.png", ...files]);
  await self.skipWaiting();
})()));

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith("hisaab-") && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (request.method !== "GET" || (url.origin !== location.origin && !font)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === "navigate") {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put("./", fresh.clone());
        return fresh;
      } catch {
        return (await cache.match("./")) ?? Response.error();
      }
    }
    // Hosts often send "Vary: Origin", which would hide files saved during install.
    const hit = await cache.match(request, { ignoreVary: true });
    if (hit) return hit;
    const fresh = await fetch(request);
    if ((fresh.ok || fresh.type === "opaque") && (font || url.pathname.includes("/assets/"))) await cache.put(request, fresh.clone());
    return fresh;
  })());
});
