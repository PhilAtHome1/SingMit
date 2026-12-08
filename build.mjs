// Baut die App nach dist/ (das ist der Ordner, der veröffentlicht wird)
import * as esbuild from 'esbuild';
import { cpSync, rmSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
await esbuild.build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: 'dist/app.js', legalComments: 'external' });

// Service Worker: alle Dateien für den Offline-Betrieb
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p.slice(5)); } })('dist');
const version = new Date().toISOString();
writeFileSync('dist/sw.js', `// SingMit Offline-Cache, Version ${version}
const CACHE = 'singmit-${version}';
const FILES = ${JSON.stringify(['./', ...files.filter(f => !f.endsWith('.LEGAL.txt'))])};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // erst Netz (aktuellste Version), bei fehlendem WLAN aus dem Speicher
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
`);
console.log('dist/ gebaut:', files.length + 1, 'Dateien');
