// Hält die App im Gerät vor: Sie startet aus dem Vorrat, sofort und auch ohne Netz.
// Neue Fassungen kommen trotzdem an: Der Browser prüft diese Datei bei jedem Öffnen. Ist sie anders, legt der neue Helfer
// im Hintergrund seinen eigenen Vorrat an und gilt ab dem nächsten Start; die App selbst bietet „Aktualisieren“ an (ui/update.js).
const OWN = 'habit-tracker-';
const CACHE = 'habit-tracker-1034b2d951';
// Übungsbilder: werden nach dem Start im Hintergrund vorgehalten; fehlt eines, startet die App trotzdem.
const IMAGES = ["img/arnold-press.webp","img/aufrechtes-rudern.webp","img/aufrechtes-rudern-vorgebeugt.webp","img/ausfallschritte.webp","img/ausfallschritte-stelle.webp","img/bankdruecken.webp","img/bizeps-curls.webp","img/bulgarian-split-squats.webp","img/cardio-crosstrainer.webp","img/cardio-laufband-gehen.webp","img/cardio-radfahren.webp","img/cardio-rudern.webp","img/crunch-gewicht.webp","img/crunches.webp","img/curls-liegend.webp","img/curls-supination.webp","img/enges-bankdruecken.webp","img/farmers-walk.webp","img/fliegende.webp","img/frontheben.webp","img/glute-bridge.webp","img/goblet-squats.webp","img/good-mornings.webp","img/hammer-curls.webp","img/hip-thrust.webp","img/kickbacks.webp","img/kniebeugen-koerpergewicht.webp","img/kniebeugen-kurzhanteln.webp","img/konzentrations-curls.webp","img/liegestuetze.webp","img/reverse-flys.webp","img/rudern-einarmig.webp","img/rudern-ellbogen-aussen.webp","img/rudern-hoch.webp","img/rudern-schraegbank.webp","img/rudern-vorgebeugt.webp","img/rumaenisches-kreuzheben.webp","img/russian-twist.webp","img/schraegbank-curls.webp","img/schraegbank-fliegende.webp","img/schraegbankdruecken.webp","img/schulterdruecken.webp","img/seitbeugen.webp","img/seitheben.webp","img/seitheben-pause.webp","img/shrugs.webp","img/situps-gestreckt.webp","img/situps-langsam.webp","img/split-squats.webp","img/step-ups.webp","img/stirndruecken.webp","img/sumo-kniebeugen.webp","img/sumo-kreuzheben.webp","img/sumo-rumaenisches-kreuzheben.webp","img/trizeps-ueber-kopf.webp","img/ueberzuege.webp","img/wadenheben.webp"];
// Nährstofftabelle (Bundeslebensmittelschlüssel): wie die Bilder im Hintergrund, damit sie auch ohne Netz da ist.
const EXTRAS = ['bls.json'];
// Beim Server nachfragen statt eine vielleicht veraltete Kopie des Browsers zu nehmen.
const fresh = (path) => new Request(path, { cache: 'no-cache' });
const STAMP = '1034b2d951';
const STAMPED = ['./', 'index.html', 'app.js', 'seed.js']; // tragen die Kennung ihrer Fassung in sich (build.mjs)
const SHELL = ['./', 'index.html', 'app.js', 'seed.js', 'boot.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

// Was nicht im Vorrat liegt, kommt aus dem Netz, höchstens nach WAIT_MS: Eine hängende Schrift hält den Start nicht auf.
const WAIT_MS = 6000;
function patient(request) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  return fetch(request, { signal: stop.signal }).finally(() => clearTimeout(timer));
}

// Der Vorrat gilt nur, wenn alle Dateien zu dieser Fassung gehören. Kurz nach dem Hochladen kann das Netz noch alte liefern:
// Dann scheitert das Einrichten, die bisherige Fassung läuft weiter, und der Browser versucht es beim nächsten Öffnen wieder.
async function fill() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map(fresh));
  for (const path of STAMPED) {
    const text = await (await cache.match(path))?.text();
    if (!text?.includes(STAMP)) { await caches.delete(CACHE); throw new Error(`${path} gehört zu einer anderen Fassung`); }
  }
  Promise.allSettled([...IMAGES, ...EXTRAS].map((path) => cache.add(path))); // im Hintergrund, hält nichts auf
}
self.addEventListener('install', (event) => { event.waitUntil(fill().then(() => self.skipWaiting())); });

// Die Schriften ziehen vom alten Vorrat in den neuen um. Sonst wartete der erste Start nach jedem Update auf einen fremden Server.
const isFont = (url) => /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(new URL(url).hostname);
async function keepFonts(from) {
  const [old, now] = await Promise.all([caches.open(from), caches.open(CACHE)]);
  for (const request of await old.keys()) if (isFont(request.url) && !(await now.match(request))) await now.put(request, await old.match(request));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    // Nur eigene alte Vorräte löschen. Unter derselben Adresse liegen andere Apps (Vorrats-App), deren Vorräte bleiben.
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(OWN) && k !== CACHE).map((k) => keepFonts(k).catch(() => {}).then(() => caches.delete(k))))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Fremde Server (Garmin) gehen den Vorrat nichts an: Ihre Antworten werden nie aufgehoben. Ausnahme: die Schriften.
  if (url.origin !== self.location.origin && !isFont(url)) return;
  if (url.pathname.endsWith('/version.json')) return; // immer frisch aus dem Netz, nie aus dem Vorrat
  if (url.searchParams.has('frisch')) return; // Dateien einer neuen Version (ui/update.js): nie die alte Kopie aus dem Vorrat
  // Die Antwort geht an die Seite, eine Kopie in den Vorrat. waitUntil hält den Helfer wach, bis die Kopie abgelegt ist:
  // Wird er vorher beendet (etwa weil gerade eine neue Fassung übernimmt), bliebe die Antwort an die Seite sonst stecken.
  const keep = (response) => {
    if (response.ok || response.type === 'opaque') event.waitUntil(caches.open(CACHE).then((c) => c.put(request, response.clone())).catch(() => {}));
    return response;
  };
  if (request.mode === 'navigate' || request.destination === 'script') {
    // Nur aus dem eigenen Vorrat: Seite und Programm derselben Fassung. Fehlt er (vom System geräumt), frisch aus dem Netz
    // ("no-cache": der Browser nimmt keine eigene, vielleicht veraltete Kopie) und ohne Netz aus irgendeinem Vorrat.
    const own = caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: request.mode === 'navigate' })).catch(() => undefined);
    const net = () => patient(new Request(request, { cache: 'no-cache' })).then(keep).catch(() => caches.match(request).then((hit) => hit ?? caches.match('index.html')));
    event.respondWith(own.then((hit) => hit ?? net()));
    return;
  }
  // Schriften, Symbole und anderes: erst der Vorrat, sonst das Netz.
  event.respondWith(caches.match(request).then((hit) => hit ?? patient(request).then(keep)));
});
