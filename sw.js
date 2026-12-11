/* Final (semester-8) service worker — makes the app installable and usable offline. */
const VERSION = "v1";
const CACHE = "final-" + VERSION;

/* App shell: cached during install, so the app opens with no connection. */
const SHELL = [
  "./", "index.html", "manifest.webmanifest", "dict.json.js", "icon-192.png", "icon-512.png",
  "icon-maskable-512.png", "apple-touch-icon.png", "favicon-32.png"
];

/* Lecture content and figures: downloaded in the background after install,
   then kept in the same cache. A lecture opened before its files arrive is
   cached on first view. */
const ASSETS = [
  "d_mi1.js", "d_mi10.js", "d_mi2.js", "d_mi3.js", "d_mi4.js", "d_mi5.js", "d_mi6.js", "d_mi7.js",
  "d_mi8.js", "d_mi9.js", "d_nm1.js", "d_nm2.js", "d_nm3.js", "d_nm4.js", "d_nm5.js", "d_nm6.js",
  "d_nm7.js", "d_nm8.js", "d_nm9.js", "d_path1.js", "d_path2.js", "d_path3.js", "d_path4.js",
  "d_path5.js", "d_path6.js", "d_path7.js", "d_path8.js", "fig_mi10_1.js", "fig_mi10_2.js",
  "fig_mi1_1.js", "fig_mi1_2.js", "fig_mi1_3.js", "fig_mi1_4.js", "fig_mi1_5.js", "fig_mi2_1.js",
  "fig_mi2_10.js", "fig_mi2_11.js", "fig_mi2_12.js", "fig_mi2_13.js", "fig_mi2_2.js",
  "fig_mi2_3.js", "fig_mi2_4.js", "fig_mi2_5.js", "fig_mi2_6.js", "fig_mi2_7.js", "fig_mi2_8.js",
  "fig_mi2_9.js", "fig_mi4_1.js", "fig_mi4_2.js", "fig_mi4_3.js", "fig_mi4_4.js", "fig_mi4_5.js",
  "fig_mi5_1.js", "fig_mi5_2.js", "fig_mi6_1.js", "fig_mi6_2.js", "fig_mi8_1.js", "fig_mi8_2.js",
  "fig_nm1_1.js", "fig_nm1_2.js", "fig_nm1_3.js", "fig_nm1_4.js", "fig_nm1_5.js", "fig_nm3_1.js",
  "fig_nm4_1.js", "fig_nm6_1.js", "fig_nm7_1.js", "fig_nm7_2.js", "fig_nm7_3.js", "fig_nm8_1.js",
  "fig_nm8_2.js", "fig_nm8_3.js", "fig_nm8_4.js", "fig_nm8_5.js", "fig_nm8_6.js", "fig_nm8_7.js",
  "fig_nm9_1.js", "fig_nm9_2.js", "fig_nm9_3.js", "fig_nm9_4.js", "fig_path1_1.js",
  "fig_path1_2.js", "fig_path2_1.js", "fig_path2_2.js", "fig_path2_3.js", "fig_path2_4.js",
  "fig_path2_5.js", "fig_path2_6.js", "fig_path3_1.js", "fig_path3_2.js", "fig_path3_3.js",
  "fig_path4_1.js", "fig_path4_2.js", "fig_path4_3.js", "fig_path4_4.js", "fig_path4_5.js",
  "fig_path4_6.js", "fig_path5_1.js", "fig_path5_2.js", "fig_path5_3.js", "fig_path5_4.js",
  "fig_path6_1.js", "fig_path6_2.js", "fig_path6_3.js", "fig_path6_4.js", "fig_path6_5.js",
  "fig_path6_6.js", "fig_path6_7.js", "fig_path6_8.js", "fig_path6_9.js", "fig_path7_2.js",
  "fig_path7_3.js", "fig_path7_4.js", "fig_path7_5.js", "fig_path7_6.js", "fig_path7_7.js",
  "fig_path7_8.js", "fig_path8_1.js", "fig_path8_2.js", "fig_path8_3.js", "fig_path8_4.js"
];

const CONCURRENCY = 4;

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map((a) => c.add(new Request(a, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k.startsWith("final-") && k !== CACHE).map((k) => caches.delete(k))
    );
    await self.clients.claim();
    fill(); // background download of every lecture + figure, not awaited
  })());
});

let filling = null;
let progress = { done: 0, total: ASSETS.length };

function notify(msg) {
  self.clients.matchAll({ includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage(msg)));
}

function fill() {
  if (filling) return filling;
  filling = (async () => {
    const c = await caches.open(CACHE);
    const queue = ASSETS.slice();
    let done = 0;
    const worker = async () => {
      while (queue.length) {
        const a = queue.shift();
        try {
          if (!(await c.match(a))) {
            const r = await fetch(new Request(a, { cache: "reload" }));
            if (r && r.ok) await c.put(a, r.clone());
          }
        } catch (_) {}
        done++;
        progress = { done, total: ASSETS.length };
        if (done % 5 === 0 || done === ASSETS.length) notify({ type: "offline-progress", ...progress });
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    const cached = (await Promise.all(ASSETS.map((a) => c.match(a)))).filter(Boolean).length;
    notify({ type: "offline-ready", done: cached, total: ASSETS.length });
    if (cached < ASSETS.length) {
      // something failed (dropped connection); try the rest again later
      setTimeout(() => { filling = null; fill(); }, 60000);
    }
  })();
  return filling;
}

function timeout(ms) {
  return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
}

async function navFetch(req) {
  const c = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(req), timeout(7000)]);
    if (res && res.ok) {
      c.put("index.html", res.clone()).catch(() => {});
    }
    return res;
  } catch (_) {
    return (await c.match("index.html")) || (await c.match("./")) || Response.error();
  }
}

/* Serve from cache immediately, refresh the copy in the background. */
async function assetFetch(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) {
    fetch(req, { cache: "reload" }).then((r) => { if (r && r.ok) c.put(req, r.clone()); }).catch(() => {});
    return hit;
  }
  try {
    const res = await fetch(req);
    if (res && res.ok) c.put(req, res.clone()).catch(() => {});
    return res;
  } catch (_) {
    return Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never answer a foreign request from this cache
  if (req.mode === "navigate") {
    e.respondWith(navFetch(req));
    return;
  }
  e.respondWith(assetFetch(req));
});

self.addEventListener("message", (e) => {
  if (e.data !== "final-status") return;
  const reply = (msg) => { if (e.source) e.source.postMessage(msg); };
  if (filling) {
    reply({ type: "offline-progress", ...progress });
    return;
  }
  caches.open(CACHE).then(async (c) => {
    const cached = (await Promise.all(ASSETS.map((a) => c.match(a)))).filter(Boolean).length;
    reply({ type: cached === ASSETS.length ? "offline-ready" : "offline-progress", done: cached, total: ASSETS.length });
  }).catch(() => {});
});
