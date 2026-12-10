// オフラインでも開けるようにするための仕組み
const VER = "kumoiro-v1";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "cards.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VER && k !== "kumoiro-cards").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // アプリ本体とカードリスト：まずネット、つながらなければ保存したもの
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request).then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(VER).then(c => c.put(e.request, copy)); }
        return r;
      }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html")))
    );
    return;
  }

  // アイカツのカード画像：一度見たら保存しておく
  if (url.hostname === "dcd.aikatsu.com" && url.pathname.includes("/cardlist/card/")) {
    e.respondWith(
      caches.open("kumoiro-cards").then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        if (r.ok || r.type === "opaque") c.put(e.request, r.clone());
        return r;
      })))
    );
  }
  // それ以外（配信情報など）はいつもどおりネットから
});
