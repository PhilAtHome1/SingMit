import ABCJS from 'abcjs';
import { EXAMPLE_SONGS } from './songs.js';
import { parseSong, makeSequence, locate, lineSyllables, groupWords, KEY_NAMES } from './song.js';
import { Follower } from './follower.js';
import { AudioInput } from './audio.js';
import { renderPerformance } from './perf.js';
import { importWithClaude, IMPORT_PROMPT, extractAbc } from './importer.js';
import { critter, critterFor, foundCritters, CRITTER_IDS } from './critters.js';

// ---------- Speicher (nur lokal auf diesem Gerät) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('singmit.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { localStorage.setItem('singmit.' + k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem('singmit.' + k); },
};
const settings = Object.assign({ apiKey: '', dots: false, upper: false, light: false, scale: 1, autoHide: false }, store.get('settings', {}));
const saveSettings = () => { store.set('settings', settings); applySettings(); };
function applySettings() {
  document.body.classList.toggle('light', !!settings.light);
  document.body.classList.toggle('dots', !!settings.dots);
  document.body.classList.toggle('upper', !!settings.upper);
  document.documentElement.style.setProperty('--lyric', (7.2 * settings.scale).toFixed(2) + 'vw');
}

function userSongs() { return store.get('songs', []); }
function allSongs() {
  const user = userSongs(), hidden = store.get('hidden', []);
  const byId = new Map(user.map(s => [s.id, s]));
  const list = EXAMPLE_SONGS.filter(s => !hidden.includes(s.id)).map(s => byId.get(s.id) ? { ...byId.get(s.id), builtin: true } : s);
  for (const s of user) if (!EXAMPLE_SONGS.some(e => e.id === s.id)) list.push(s);
  return list.map(s => { let title = s.title; try { title = /^T:(.*)$/m.exec(s.abc)[1].trim(); } catch (e) { } return { ...s, title }; });
}
function getSong(id) { return allSongs().find(s => s.id === id); }
function saveSong(entry) {
  const list = userSongs().filter(s => s.id !== entry.id);
  list.push({ id: entry.id, icon: entry.icon, abc: entry.abc, updated: Date.now() });
  store.set('songs', list);
}
function getPlaylists() { return store.get('playlists', []); }
function savePlaylists(list) { store.set('playlists', list); }
const prefsOf = id => Object.assign({ order: null, mode: 'listen', bpm: null, keyFix: null, lastT: null }, store.get('pref.' + id, {}));
const savePrefs = (id, p) => store.set('pref.' + id, p);

// ---------- kleine DOM-Hilfe ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
function toast(text, ms = 3000) {
  const t = h('div', { class: 'toast' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}
const keyName = (root, T) => KEY_NAMES[((root + T) % 12 + 12) % 12] + '-Dur';
const app = document.getElementById('app');
const audio = new AudioInput();
let current = null; // aktive Ansicht (hat destroy())
function mount(view) { if (current && current.destroy) current.destroy(); app.innerHTML = ''; current = view; app.append(view.el); }

function sheet(title, body, onClose) {
  const bg = h('div', { class: 'sheet-bg', onclick: e => { if (e.target === bg) close(); } });
  const close = () => { bg.remove(); onClose && onClose(); };
  const s = h('div', { class: 'sheet' }, h('h2', {}, title, h('button', { onclick: close, 'aria-label': 'Schließen' }, '✕')), body);
  bg.append(s);
  document.body.append(bg);
  return { close, el: s };
}

// ======================================================================
// Bibliothek
// ======================================================================
const ACCENTS = ['#ffb347', '#8fd3ff', '#7ee08a', '#b48cff', '#ff8fb1', '#ffd23f', '#5ee6c4', '#ff9f80'];
const accentFor = key => { let x = 0; for (const ch of String(key)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return ACCENTS[x % ACCENTS.length]; };

function Library() {
  const el = h('div', { class: 'lib' });
  const songs = allSongs();
  const playlists = getPlaylists();
  const search = h('input', { type: 'search', class: 'search', placeholder: '🔍 Lied suchen …', oninput: () => filter() });
  const songGrid = h('div', { class: 'grid' });
  const empty = h('p', { class: 'empty hidden' }, 'Kein Lied gefunden.');
  const cards = songs.map(s => {
    let meta = [];
    try { const p = parseSong(s.abc); meta = [`${p.verses} ${p.verses > 1 ? 'Strophen' : 'Strophe'}`, `${p.lines.length} Zeilen`]; } catch (e) { meta = ['⚠️ Fehler in den Noten']; }
    const card = h('div', { class: 'card', style: `--accent:${accentFor(s.id)}`, role: 'button', tabindex: 0, onclick: () => mount(Player(s.id)), onkeydown: e => { if (e.key === 'Enter') mount(Player(s.id)); } },
      h('div', { class: 'tile' }, s.icon || '🎵'),
      h('div', { class: 'body' },
        h('div', { class: 't' }, s.title),
        h('div', { class: 'badges' }, meta.map(m => h('span', { class: 'badge' }, m)))),
      h('button', { class: 'edit', title: 'Bearbeiten', 'aria-label': 'Bearbeiten', onclick: e => { e.stopPropagation(); mount(Editor(s.id)); } }, '✎'));
    card.dataset.q = s.title.toLowerCase();
    return card;
  });
  // Mümmel versteckt sich hinter einer Liedkarte
  if (cards.length) cards[Math.min(1, cards.length - 1)].append(critter('muemmel', 'peek-card'));
  songGrid.append(...cards);
  function filter() {
    const q = search.value.trim().toLowerCase();
    let n = 0;
    cards.forEach(c => { const ok = !q || c.dataset.q.includes(q); c.classList.toggle('hidden', !ok); if (ok) n++; });
    empty.classList.toggle('hidden', n > 0);
  }
  el.append(
    h('header', { class: 'lib-head' },
      h('div', { class: 'logo' }, h('div', { class: 'logo-mark' }, '♪'), h('div', {}, h('h1', {}, 'Sing', h('span', {}, 'Mit')), h('div', { class: 'tagline' }, 'Was singen wir heute?'))),
      h('button', { class: 'icon-btn', title: 'Einstellungen', 'aria-label': 'Einstellungen', onclick: () => GlobalSettings() }, '⚙️')),
    h('section', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('h2', {}, '🎶 Playlists'), h('button', { class: 'pill small', onclick: () => PlaylistEditor(null) }, '＋ Neue Playlist'), critter('gloeckli', 'peek-head')),
      playlists.length
        ? h('div', { class: 'pl-row' }, playlists.map(pl => {
          const valid = pl.ids.filter(i => getSong(i));
          return h('div', { class: 'pl-card', role: 'button', tabindex: 0, onclick: () => startPlaylist(pl) },
            h('div', { class: 'play' }, '▶'),
            h('div', { class: 'body' }, h('div', { class: 't' }, pl.name), h('div', { class: 'm' }, valid.length ? `${valid.length} Lieder · ` + valid.map(i => getSong(i).icon || '🎵').join(' ') : 'noch leer')),
            h('button', { class: 'edit', title: 'Bearbeiten', 'aria-label': 'Bearbeiten', onclick: e => { e.stopPropagation(); PlaylistEditor(pl.id); } }, '✎'));
        }))
        : h('p', { class: 'hint' }, 'Mit einer Playlist singt ihr mehrere Lieder hintereinander – ein Klick, und es geht zum nächsten Lied.')),
    h('section', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('h2', {}, '🎵 Lieder ', h('span', { class: 'count' }, songs.length)), songs.length > 6 ? search : null, h('button', { class: 'pill small', onclick: () => mount(Editor(null)) }, '＋ Lied hinzufügen')),
      songGrid, empty),
    critter('flocki', 'peek-corner'));
  return { el };
}

function startPlaylist(pl) {
  // alle Lieder vorab laden und prüfen
  const ids = pl.ids.filter(i => { const s = getSong(i); if (!s) return false; try { parseSong(s.abc); return true; } catch (e) { return false; } });
  if (!ids.length) { toast('Diese Playlist hat noch keine Lieder.'); PlaylistEditor(pl.id); return; }
  if (ids.length < pl.ids.length) toast(`${pl.ids.length - ids.length} Lied(er) fehlen oder sind fehlerhaft und werden übersprungen.`, 4000);
  mount(Player(ids[0], { id: pl.id, name: pl.name, ids, index: 0 }));
}

function PlaylistEditor(plId) {
  const lists = getPlaylists();
  const orig = lists.find(p => p.id === plId);
  const pl = orig ? { ...orig, ids: orig.ids.slice() } : { id: 'p' + Date.now().toString(36), name: 'Meine Playlist', ids: [] };
  const name = h('input', { type: 'text', value: pl.name, placeholder: 'Name, z.B. Morgenkreis' });
  const items = h('div', { class: 'pl-items' });
  const songs = allSongs();
  const draw = () => {
    items.innerHTML = '';
    if (!pl.ids.length) items.append(h('p', {}, 'Noch leer – unten Lieder antippen, um sie anzuhängen.'));
    pl.ids.forEach((sid, i) => {
      const s = getSong(sid);
      items.append(h('div', { class: 'pl-item' },
        h('span', { class: 'n' }, i + 1 + '.'),
        h('span', { class: 'name' }, s ? `${s.icon || '🎵'} ${s.title}` : '⚠️ (gelöscht)'),
        h('button', { class: 'chip', disabled: i === 0, onclick: () => { [pl.ids[i - 1], pl.ids[i]] = [pl.ids[i], pl.ids[i - 1]]; draw(); } }, '↑'),
        h('button', { class: 'chip', disabled: i === pl.ids.length - 1, onclick: () => { [pl.ids[i + 1], pl.ids[i]] = [pl.ids[i], pl.ids[i + 1]]; draw(); } }, '↓'),
        h('button', { class: 'chip', onclick: () => { pl.ids.splice(i, 1); draw(); } }, '✕')));
    });
  };
  const persist = () => {
    pl.name = name.value.trim() || 'Playlist';
    const l = getPlaylists().filter(p => p.id !== pl.id);
    const idx = lists.findIndex(p => p.id === pl.id);
    l.splice(idx >= 0 ? idx : l.length, 0, { id: pl.id, name: pl.name, ids: pl.ids });
    savePlaylists(l);
  };
  draw();
  const s = sheet(orig ? 'Playlist bearbeiten' : 'Neue Playlist', h('div', {},
    h('h3', {}, 'Name'), name,
    h('h3', {}, 'Reihenfolge'), items,
    h('h3', {}, 'Lied anhängen'),
    h('div', { class: 'row' }, songs.map(so => h('button', { class: 'chip', onclick: () => { pl.ids.push(so.id); draw(); } }, `+ ${so.icon || '🎵'} ${so.title}`))),
    h('div', { class: 'row', style: 'margin-top:22px' },
      h('button', { class: 'pill primary', onclick: () => { persist(); s.close(); mount(Library()); } }, '💾 Speichern'),
      h('button', { class: 'pill', onclick: () => { persist(); s.close(); startPlaylist(getPlaylists().find(p => p.id === pl.id)); } }, '▶ Speichern & starten'),
      orig ? h('button', { class: 'pill danger', onclick: () => { if (!confirm('Playlist löschen? (Die Lieder bleiben erhalten.)')) return; savePlaylists(getPlaylists().filter(p => p.id !== pl.id)); s.close(); mount(Library()); } }, '🗑 Löschen') : null)));
}

function GlobalSettings() {
  const key = h('input', { type: 'password', placeholder: 'sk-ant-…', value: settings.apiKey || '' });
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden', onchange: async () => {
    const f = fileIn.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.songs) throw new Error();
      const list = userSongs();
      let n = 0;
      for (const s of data.songs) { if (!s.abc) continue; const i = list.findIndex(x => x.id === s.id); if (i >= 0) list[i] = s; else list.push(s); n++; }
      store.set('songs', list);
      if (data.prefs) for (const [id, p] of Object.entries(data.prefs)) store.set('pref.' + id, p);
      if (data.playlists) { const pls = getPlaylists(); for (const pl of data.playlists) { const i = pls.findIndex(x => x.id === pl.id); if (i >= 0) pls[i] = pl; else pls.push(pl); } savePlaylists(pls); }
      toast(`${n} Lieder importiert ✔`);
      s.close(); mount(Library());
    } catch (e) { toast('Diese Datei ist kein SingMit-Liederbuch.'); }
  } });
  const s = sheet('Einstellungen', h('div', {},
    h('h3', {}, 'Liederbuch'),
    h('p', {}, 'Die Lieder sind nur auf diesem Gerät gespeichert. Für eine Vertretung oder ein zweites Gerät: Liederbuch als Datei sichern und dort öffnen (per USB-Stick, Mail oder Cloud).'),
    h('div', { class: 'row' },
      h('button', { class: 'pill primary', onclick: exportBook }, '⬇️ Liederbuch sichern'),
      h('button', { class: 'pill', onclick: () => fileIn.click() }, '⬆️ Liederbuch öffnen'), fileIn),
    store.get('hidden', []).length ? h('p', {}, h('button', { class: 'pill', onclick: () => { store.set('hidden', []); s.close(); mount(Library()); } }, 'Ausgeblendete Beispiellieder wieder zeigen')) : null,
    h('h3', {}, 'Anzeige'),
    h('div', { class: 'row' },
      toggleChip('Silben-Punkte', 'dots'), toggleChip('GROSSBUCHSTABEN', 'upper'), toggleChip('Helles Design', 'light')),
    h('h3', {}, 'Automatischer Import (optional)'),
    h('p', {}, 'Mit einem eigenen Claude-API-Schlüssel kann SingMit Notenblätter (PDF/Foto) selbst abschreiben. Kosten: wenige Cent pro Lied. Es werden nur die Notenblätter gesendet – nie Ton oder Daten von Kindern. Ohne Schlüssel geht es kostenlos über claude.ai (siehe „Lied hinzufügen“).'),
    key,
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'pill primary', onclick: () => { settings.apiKey = key.value.trim(); saveSettings(); toast('Gespeichert ✔'); } }, 'Schlüssel speichern')),
    h('h3', {}, '🔍 Versteckte Sing-Monster'),
    h('p', {}, `In SingMit verstecken sich ${CRITTER_IDS.length} kleine Sing-Monster. Gefunden: ${foundCritters().length} von ${CRITTER_IDS.length}. Tipp: Antippen!`),
    h('h3', {}, 'So funktioniert es'),
    h('ul', {},
      h('li', {}, 'Lied antippen → ▶ drücken. Das iPad hört über das Mikrofon zu.'),
      h('li', {}, 'Während des Vorspiels erkennt SingMit die Tonart. Wenn die Kinder anfangen zu singen: „Einsatz!“ tippen.'),
      h('li', {}, 'Ab dann läuft die Markierung automatisch mit. Mit ⏪ ⏩ oder der Zeilenliste ☰ kann man jederzeit springen.'),
      h('li', {}, 'Tastatur / Presenter: Leertaste = Start/Einsatz, ← → = Zeile, Esc = Stopp, F = Vollbild.'),
      h('li', {}, 'Datenschutz: Das Mikrofon wird nur auf dem Gerät ausgewertet. Es wird nichts aufgenommen, gespeichert oder verschickt.')),
  ));
  function toggleChip(label, k) {
    const b = h('button', { class: 'chip' + (settings[k] ? ' on' : ''), onclick: () => { settings[k] = !settings[k]; saveSettings(); b.classList.toggle('on', !!settings[k]); } }, label);
    return b;
  }
}

function exportBook() {
  const songs = userSongs();
  const prefs = {};
  for (const s of allSongs()) { const p = store.get('pref.' + s.id, null); if (p) prefs[s.id] = p; }
  const blob = new Blob([JSON.stringify({ app: 'SingMit', version: 1, exported: new Date().toISOString(), songs, prefs, playlists: getPlaylists() }, null, 1)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `SingMit-Liederbuch-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
}

// ======================================================================
// Player (Karaoke)
// ======================================================================
function Player(id, pl = null) {
  const entry = getSong(id);
  const song = parseSong(entry.abc);
  const prefs = prefsOf(id);
  let seq = makeSequence(song, prefs.order);
  const bpm = () => prefs.bpm || song.bpm;
  const nLines = song.lines.length;

  let state = 'idle'; // idle | prelude | countin | run | done
  let disp = 0, startPos = 0, follower = null, demo = null, backTimer = 0, rendered = null, lastNote = -1, countT = 0;
  let wakeLock = null, raf = 0, silentFor = 0;

  const el = h('div', { class: 'player' });
  const title = h('div', { class: 'title' }, `${entry.icon || '🎵'} ${song.title}`);
  const nextId = pl && pl.index < pl.ids.length - 1 ? pl.ids[pl.index + 1] : null;
  const nextEntry = nextId ? getSong(nextId) : null;
  const goSong = i => { stop(); mount(Player(pl.ids[i], { ...pl, index: i })); };
  const nextSong = () => { if (nextEntry) goSong(pl.index + 1); };
  const plBtn = pl ? h('button', { class: 'plchip', onclick: () => openPlaylist() }, `🎶 ${pl.index + 1}/${pl.ids.length}`) : null;
  const btnSong = nextEntry ? h('button', { class: 'pill next-song', title: 'Nächstes Lied', onclick: e => { e.stopPropagation(); nextSong(); } }, `⏭ ${nextEntry.icon || '🎵'} ${nextEntry.title}`) : null;
  const keyInfo = h('span', { class: 'key-badge hidden' });
  const topbar = h('div', { class: 'topbar' },
    h('button', { class: 'back', onclick: () => { stop(); mount(Library()); } }, '‹ Lieder'), plBtn, title, keyInfo,
    h('button', { class: 'icon-btn', title: 'Zeilen – direkt springen', onclick: () => openLines() }, '☰'),
    h('button', { class: 'icon-btn', title: 'Lied-Einstellungen', onclick: () => openSettings() }, '⚙️'),
    (document.fullscreenEnabled || document.webkitFullscreenEnabled) ? h('button', { class: 'icon-btn', title: 'Vollbild', onclick: toggleFs }, '⛶') : null);
  const progFill = h('div', { class: 'fill' });
  const progress = h('div', { class: 'progress' }, progFill);
  const verseTag = h('div', { class: 'verse-tag' });
  const statusTag = h('div', { class: 'status-tag' });
  const prevL = h('div', { class: 'line prev' }), curL = h('div', { class: 'line cur' }), nextL = h('div', { class: 'line next' });
  const msg = h('div', { class: 'big-msg hidden' });
  const ball = h('div', { class: 'ball hidden' });
  const buddy = critter(critterFor(id), 'peek-stage');
  const stage = h('div', { class: 'stage', onclick: () => controls.classList.remove('min') }, verseTag, statusTag, msg, prevL, curL, nextL, ball, buddy);
  const btnPrev = h('button', { class: 'c', title: 'Zeile zurück', onclick: () => stepLine(-1) }, h('span', { class: 'i' }, '⏪'), h('span', { class: 'l' }, 'Zeile'));
  const btnNext = h('button', { class: 'c', title: 'Zeile vor', onclick: () => stepLine(1) }, h('span', { class: 'i' }, '⏩'), h('span', { class: 'l' }, 'Zeile'));
  const btnMainI = h('span', { class: 'i' }, '▶'), btnMainL = h('span', { class: 'l' }, 'Start');
  const btnMain = h('button', { class: 'c main', onclick: () => mainAction() }, btnMainI, btnMainL);
  const btnStop = h('button', { class: 'c', title: 'Stopp', onclick: () => stop() }, h('span', { class: 'i' }, '⏹'), h('span', { class: 'l' }, 'Stopp'));
  const btnEinsatz = h('button', { class: 'einsatz hidden', onclick: () => einsatz() }, '🎤 Einsatz!');
  const btnDemo = h('button', { class: 'pill', onclick: () => startDemo() }, '🎧 Demo');
  const btnHide = h('button', { class: 'c', title: 'Steuerung ausblenden', onclick: e => { e.stopPropagation(); controls.classList.add('min'); } }, h('span', { class: 'i' }, '👁'), h('span', { class: 'l' }, 'Ausblenden'));
  const info = h('div', { class: 'info' });
  const controls = h('div', { class: 'controls' }, info, h('div', { class: 'spacer' }), btnStop, btnPrev, btnMain, btnEinsatz, btnNext, h('div', { class: 'spacer' }), btnSong, btnDemo, btnHide);
  el.append(topbar, progress, stage, controls);

  // ---------- Darstellung ----------
  function lineHtml(g, withSpans) {
    if (g < 0 || g >= seq.lineStarts.length) return '';
    const ls = seq.lineStarts[g];
    const syl = lineSyllables(song, ls.line, ls.verse);
    if (!syl.length) return '<span class="word">♪ ♪ ♪</span>';
    return groupWords(syl).map(w => '<span class="word">' + w.map(s => withSpans ? `<span class="syl" data-n="${s.note}">${esc(s.text)}</span>` : `<span class="syl">${esc(s.text)}</span>`).join('') + '</span>').join(' ');
  }
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function render() {
    const loc = locate(song, seq, disp);
    const g = loc.pass * nLines + loc.line;
    if (rendered !== g) {
      rendered = g; lastNote = -1;
      prevL.innerHTML = lineHtml(g - 1, false);
      curL.innerHTML = lineHtml(g, true);
      nextL.innerHTML = lineHtml(g + 1, false);
      fit(curL); fit(nextL); fit(prevL);
      const v = seq.lineStarts[g].verse;
      verseTag.innerHTML = seq.order.length > 1 ? seq.order.map((vv, k) => `<span class="vchip${k === loc.pass ? ' on' : k < loc.pass ? ' done' : ''}">${k === loc.pass ? 'Strophe ' : ''}${vv + 1}</span>`).join('') : '';
    }
    const highlight = state === 'run' || state === 'done' || (state === 'idle' && disp > startPos + 0.01);
    const noteIdx = highlight ? loc.noteIdx : -1;
    if (noteIdx !== lastNote) {
      lastNote = noteIdx;
      const spans = curL.querySelectorAll('.syl');
      let nowSpan = null;
      spans.forEach(s => { const n = +s.dataset.n; s.classList.remove('now'); s.classList.toggle('sung', noteIdx >= 0 && n <= noteIdx); if (noteIdx >= 0 && n <= noteIdx) nowSpan = s; });
      if (nowSpan && state === 'run') {
        nowSpan.classList.add('now'); nowSpan.classList.remove('sung');
        const r = nowSpan.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        ball.classList.remove('hidden', 'bounce');
        const bw = ball.offsetWidth;
        ball.style.left = (r.left - sr.left + r.width / 2 - bw / 2) + 'px';
        ball.style.top = (r.top - sr.top - bw * 1.25) + 'px';
        void ball.offsetWidth; ball.classList.add('bounce');
      } else ball.classList.add('hidden');
    }
  }

  // lange Zeilen verkleinern, bis sie in eine Zeile passen
  function fit(lineEl) {
    lineEl.style.fontSize = '';
    if (!lineEl.textContent) return;
    let size = parseFloat(getComputedStyle(lineEl).fontSize);
    const lh = () => parseFloat(getComputedStyle(lineEl).lineHeight) || size * 1.25;
    for (let i = 0; i < 12 && lineEl.offsetHeight > lh() * 1.4; i++) { size *= 0.9; lineEl.style.fontSize = size + 'px'; }
  }
  window.addEventListener('resize', () => { rendered = null; });

  function setMsg(html) { msg.innerHTML = html || ''; msg.classList.toggle('hidden', !html); }

  function updateUi() {
    const playing = !(state === 'idle' || state === 'done');
    btnMainI.textContent = playing ? '⏸' : '▶'; btnMainL.textContent = playing ? 'Pause' : 'Start';
    btnMain.classList.toggle('hidden', state === 'prelude');
    btnEinsatz.classList.toggle('hidden', state !== 'prelude' || !!demo);
    btnDemo.classList.toggle('hidden', state !== 'idle' && state !== 'done');
    if (btnSong) btnSong.classList.toggle('primary', state === 'done');
    const ord = seq.order.map(v => v + 1).join(' → ');
    info.innerHTML = `${prefs.mode === 'listen' ? '🎤 <b>Mithören</b>' : '⏱ <b>Tempo ' + Math.round(bpm()) + '</b>'}<br>${song.verses > 1 ? 'Strophen ' + ord : ''}`;
    if (state === 'idle') setMsg(disp <= 0.01 && startPos === 0 ? '' : '');
  }

  function statusUpdate() {
    if (prefs.mode !== 'listen' || state === 'idle' || state === 'done') { statusTag.innerHTML = ''; keyInfo.classList.add('hidden'); return; }
    const lvl = audio.level || 0;
    let cls = 'bad', txt = 'zu leise';
    if (follower && !follower.silent) { cls = state === 'run' ? (follower.confidence > 0.6 ? 'ok' : 'mid') : 'ok'; txt = state === 'run' ? '' : 'hört zu'; }
    if (lvl < 1e-4) txt = 'kein Ton';
    statusTag.innerHTML = `<span class="dot live ${cls}"></span>${txt}`;
    keyInfo.classList.toggle('hidden', !follower);
    if (follower) keyInfo.textContent = (prefs.keyFix != null ? '🔒 ' : '🎸 ') + keyName(song.keyRoot, follower.keyT);
  }

  // ---------- Ablauf ----------
  async function mainAction() {
    if (state === 'idle' || state === 'done') return start();
    if (state === 'run' || state === 'countin') return pause();
  }

  async function start() {
    buddy.classList.remove('party');
    if (state === 'done') { disp = startPos = 0; rendered = null; }
    disp = startPos;
    if (prefs.mode === 'listen') {
      try {
        await audio.startMic();
      } catch (e) {
        toast('🎤 Mikrofon nicht verfügbar: ' + (e.message || e.name) + ' – ich nutze den Tempo-Modus.', 5000);
        prefs.mode = 'tempo'; savePrefs(id, prefs);
        return start();
      }
      follower = new Follower(song, seq, { bpm: bpm(), fixedT: prefs.keyFix, preferT: prefs.lastT });
      audio.onFrame = (c, r, dt) => follower.step(c, r, dt);
      state = 'prelude';
      setMsg(`🎵 Vorspiel …<small>Tippe „Einsatz!“, wenn ihr anfangt zu singen</small>`);
    } else {
      state = 'countin'; countT = 0;
      setMsg('');
    }
    lockScreen();
    updateUi();
  }

  function einsatz() {
    if (state !== 'prelude') return;
    follower.start(startPos);
    disp = startPos;
    state = 'run'; setMsg(''); rendered = null; silentFor = 0;
    updateUi();
  }

  function pause() {
    // Pause = anhalten, Position behalten (Mikrofon aus)
    audio.stop();
    if (follower && follower.started && follower.confidence > 0.6 && prefs.keyFix == null) { prefs.lastT = follower.keyT; savePrefs(id, prefs); }
    startPos = lineStartBefore(disp);
    state = 'idle'; follower = null; demo = null;
    ball.classList.add('hidden'); lastNote = -2;
    updateUi(); unlockScreen();
  }

  function stop() {
    if (state !== 'idle') pause();
    disp = startPos = 0; rendered = null; setMsg('');
    updateUi();
  }

  function finish() {
    audio.stop();
    if (follower && follower.started && prefs.keyFix == null) { prefs.lastT = follower.keyT; savePrefs(id, prefs); }
    state = 'done'; follower = null; demo = null;
    if (nextEntry) setMsg(`🎉 Super gesungen!<small>Als Nächstes: ${nextEntry.icon || '🎵'} ${esc(nextEntry.title)} – tippe ⏭</small>`);
    else if (pl) setMsg('🎉 Super gesungen!<small>Das war das letzte Lied der Playlist.</small>');
    else setMsg('🎉 Super gesungen!');
    prevL.innerHTML = curL.innerHTML = nextL.innerHTML = ''; ball.classList.add('hidden'); verseTag.textContent = '';
    rendered = -1;
    buddy.classList.add('party');
    updateUi(); unlockScreen();
  }

  function lineStartBefore(pos) {
    let k = 0; while (k < seq.lineStarts.length - 1 && seq.lineStarts[k + 1].pos <= pos + 0.01) k++;
    return seq.lineStarts[k].pos;
  }
  function currentLineIdx() { let k = 0; while (k < seq.lineStarts.length - 1 && seq.lineStarts[k + 1].pos <= disp + 0.01) k++; return k; }

  function jumpTo(k) {
    k = Math.max(0, Math.min(seq.lineStarts.length - 1, k));
    const pos = seq.lineStarts[k].pos;
    if (state === 'done') { state = 'idle'; setMsg(''); }
    disp = pos; rendered = null; lastNote = -2;
    if (state === 'run' && follower) follower.jump(pos);
    if (state === 'idle' || state === 'prelude') startPos = pos;
    if (state === 'countin') startPos = pos;
    render();
  }
  function stepLine(d) {
    const k = currentLineIdx();
    // während des Singens: "zurück" am Zeilenanfang = vorige Zeile, sonst Anfang dieser Zeile
    if (d < 0 && state === 'run' && disp - seq.lineStarts[k].pos > 1) return jumpTo(k);
    jumpTo(k + d);
  }

  async function startDemo() {
    if (state !== 'idle' && state !== 'done') return;
    await audio.prepare(); // im Tipp aufrufen (iPad)
    const choices = [2, -3, 5, 0, 7, -2];
    const T = prefs.keyFix != null ? prefs.keyFix : choices[Math.floor(Math.random() * choices.length)];
    toast(`🎧 Demo wird vorbereitet … (Gitarre in ${keyName(song.keyRoot, T)})`, 2500);
    await new Promise(r => setTimeout(r, 60));
    startPos = 0; disp = 0; rendered = null;
    const perf = renderPerformance(song, seq, { T, tempoScale: (prefs.bpm || song.bpm) / song.bpm * (0.94 + Math.random() * 0.12), seed: Math.floor(Math.random() * 1e6) });
    demo = perf;
    follower = new Follower(song, seq, { bpm: bpm(), fixedT: prefs.keyFix, preferT: null });
    audio.onFrame = (c, r, dt) => follower.step(c, r, dt);
    audio.startBuffer(perf.audio, perf.sr, () => { if (demo === perf) finish(); });
    state = 'prelude';
    setMsg(`🎵 Vorspiel (Demo) …<small>Der Einsatz kommt in der Demo automatisch</small>`);
    lockScreen(); updateUi();
  }

  // ---------- Animationsschleife ----------
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (state === 'prelude' && demo && audio.bufferTime() >= demo.einsatzTime + 0.1) einsatz();
    if (state === 'countin') {
      countT += dt;
      const beatsDone = countT * bpm() / 60;
      const n = Math.floor(beatsDone) + 1;
      if (beatsDone >= song.beatsPerBar) { state = 'run'; setMsg(''); rendered = null; updateUi(); }
      else setMsg(`<div class="countin">${n}</div>`);
    } else if (state === 'run') {
      if (prefs.mode === 'listen' && follower) {
        const target = follower.estimate + 0.12 * bpm() * follower.tempo / 60;
        if (follower.silent) silentFor += dt; else silentFor = 0;
        if (target >= disp - 0.6) { backTimer = 0; if (target > disp) disp += (target - disp) * Math.min(1, dt * 7); }
        else { backTimer += dt; if (backTimer > 0.8) { disp = target; backTimer = 0; } }
        if (silentFor > 6 && disp > seq.total - song.beatsPerBar * 2) finish();
      } else if (prefs.mode !== 'listen') {
        disp += dt * bpm() / 60;
      }
      if (disp >= seq.total - 0.02) { if (!demo || prefs.mode !== 'listen') finish(); else disp = seq.total - 0.02; }
    }
    if (state !== 'done' && state !== 'countin') render();
    progFill.style.width = (state === 'done' ? 100 : Math.max(0, Math.min(100, 100 * disp / seq.total))) + '%';
    statusUpdate();
    raf = requestAnimationFrame(tick);
  }

  // ---------- Seitenleisten ----------
  function openLines() {
    const list = h('div', { class: 'linelist' });
    const cur = currentLineIdx();
    seq.lineStarts.forEach((ls, k) => {
      if (ls.line === 0 && song.verses > 1) list.append(h('div', { class: 'vh' }, `Strophe ${ls.verse + 1}`));
      const txt = lineSyllables(song, ls.line, ls.verse);
      const words = groupWords(txt).map(w => w.map(s => s.text).join('')).join(' ') || '♪ ♪ ♪';
      list.append(h('button', { class: k === cur ? 'cur' : '', onclick: () => { jumpTo(k); s.close(); } }, words));
    });
    const s = sheet('Springen zu …', list);
    const c = list.querySelector('.cur'); if (c) c.scrollIntoView({ block: 'center' });
  }

  function openPlaylist() {
    const list = h('div', { class: 'linelist' });
    pl.ids.forEach((sid, i) => {
      const s = getSong(sid);
      list.append(h('button', { class: i === pl.index ? 'cur' : '', onclick: () => { sh.close(); if (i !== pl.index) goSong(i); } }, `${i + 1}. ${s.icon || '🎵'} ${s.title}`));
    });
    const sh = sheet(`🎶 ${pl.name}`, list);
  }

  function openSettings() {
    const body = h('div', {});
    const draw = () => {
      body.innerHTML = '';
      if (song.verses > 1) {
        const ord = prefs.order || seq.order;
        body.append(h('h3', {}, 'Strophen & Reihenfolge'),
          h('p', {}, 'Tippe die Strophen in der Reihenfolge, in der gesungen wird.'),
          h('div', { class: 'row' }, ord.map((v, i) => h('button', { class: 'chip on', title: 'entfernen', onclick: () => { const o = ord.slice(); o.splice(i, 1); setOrder(o.length ? o : null); } }, `${v + 1} ✕`))),
          h('div', { class: 'row', style: 'margin-top:8px' },
            Array.from({ length: song.verses }, (_, v) => h('button', { class: 'chip', onclick: () => setOrder([...(prefs.order || []), v]) }, `+ ${v + 1}`)),
            h('button', { class: 'chip', onclick: () => setOrder(null) }, 'alle der Reihe nach'),
            h('button', { class: 'chip', onclick: () => setOrder([]) }, 'leeren')));
      }
      body.append(h('h3', {}, 'Modus'),
        h('div', { class: 'row' },
          h('button', { class: 'chip' + (prefs.mode === 'listen' ? ' on' : ''), onclick: () => { prefs.mode = 'listen'; commit(); } }, '🎤 Mithören'),
          h('button', { class: 'chip' + (prefs.mode === 'tempo' ? ' on' : ''), onclick: () => { prefs.mode = 'tempo'; commit(); } }, '⏱ Festes Tempo')),
        h('p', {}, prefs.mode === 'listen' ? 'SingMit hört über das Mikrofon zu und folgt den Musikern.' : 'Die Markierung läuft im eingestellten Tempo (ohne Mikrofon).'),
        h('h3', {}, 'Tempo (Schläge pro Minute)'),
        h('div', { class: 'row' },
          h('button', { class: 'chip', onclick: () => { prefs.bpm = Math.max(40, Math.round(bpm()) - 4); commit(); } }, '−'),
          h('span', { class: 'chip on' }, Math.round(bpm())),
          h('button', { class: 'chip', onclick: () => { prefs.bpm = Math.min(200, Math.round(bpm()) + 4); commit(); } }, '+'),
          h('button', { class: 'chip', onclick: () => { prefs.bpm = null; commit(); } }, `wie im Notenblatt (${Math.round(song.bpm)})`)),
        h('p', {}, 'Beim Mithören ist das nur der Startwert – SingMit passt sich dem echten Tempo an.'),
        h('h3', {}, 'Tonart der Musiker'),
        h('div', { class: 'row' },
          h('button', { class: 'chip' + (prefs.keyFix == null ? ' on' : ''), onclick: () => { prefs.keyFix = null; commit(); } }, '🎸 automatisch'),
          [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map(T => h('button', { class: 'chip' + (prefs.keyFix === T ? ' on' : ''), onclick: () => { prefs.keyFix = T; commit(); } }, keyName(song.keyRoot, T)))),
        h('p', {}, `Notenblatt: ${keyName(song.keyRoot, 0)}. ${prefs.lastT != null ? 'Zuletzt erkannt: ' + keyName(song.keyRoot, prefs.lastT) + '.' : ''} Wenn ihr das Lied immer gleich spielt, kann man die Tonart fest einstellen – dann ist die Erkennung noch sicherer.`),
        h('h3', {}, 'Schriftgröße'),
        h('div', { class: 'row' },
          h('button', { class: 'chip', onclick: () => { settings.scale = Math.max(0.6, settings.scale - 0.1); saveSettings(); rendered = null; } }, 'A−'),
          h('button', { class: 'chip', onclick: () => { settings.scale = Math.min(1.6, settings.scale + 0.1); saveSettings(); rendered = null; } }, 'A+'),
          h('button', { class: 'chip' + (settings.dots ? ' on' : ''), onclick: () => { settings.dots = !settings.dots; saveSettings(); draw(); } }, 'Silben-Punkte'),
          h('button', { class: 'chip' + (settings.upper ? ' on' : ''), onclick: () => { settings.upper = !settings.upper; saveSettings(); draw(); } }, 'GROSS'),
          h('button', { class: 'chip' + (settings.light ? ' on' : ''), onclick: () => { settings.light = !settings.light; saveSettings(); draw(); } }, 'Hell')));
    };
    const setOrder = o => { prefs.order = o; commit(); };
    const commit = () => {
      savePrefs(id, prefs);
      if (state !== 'idle' && state !== 'done') pause();
      seq = makeSequence(song, prefs.order);
      disp = startPos = 0; rendered = null; updateUi(); draw();
    };
    draw();
    sheet('Lied-Einstellungen', body);
  }

  // ---------- Bildschirm & Tastatur ----------
  async function lockScreen() { try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { } }
  function unlockScreen() { try { wakeLock && wakeLock.release(); } catch (e) { } wakeLock = null; }
  function toggleFs() {
    const d = document, e = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (e.requestFullscreen || e.webkitRequestFullscreen).call(e);
  }
  function onKey(e) {
    if (document.querySelector('.sheet-bg')) return;
    const k = e.key;
    if (state === 'done' && nextEntry && [' ', 'Enter', 'ArrowRight', 'PageDown', 'ArrowDown'].includes(k)) { e.preventDefault(); nextSong(); return; }
    if ((k === 'n' || k === 'N') && nextEntry) { nextSong(); return; }
    if (k === ' ' || k === 'Enter') { e.preventDefault(); if (state === 'prelude') einsatz(); else if (state === 'idle' || state === 'done') start(); }
    else if (k === 'ArrowRight' || k === 'PageDown' || k === 'ArrowDown') { e.preventDefault(); stepLine(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); stepLine(-1); }
    else if (k === 'Escape') stop();
    else if (k === 'f' || k === 'F') toggleFs();
    controls.classList.remove('min');
  }
  document.addEventListener('keydown', onKey);
  const onVis = () => { if (document.visibilityState === 'visible' && state !== 'idle' && state !== 'done') lockScreen(); };
  document.addEventListener('visibilitychange', onVis);

  updateUi();
  raf = requestAnimationFrame(tick);
  return {
    el,
    destroy() { cancelAnimationFrame(raf); audio.stop(); audio.onFrame = null; unlockScreen(); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis); },
  };
}

// ======================================================================
// Editor / Import
// ======================================================================
const TEMPLATE = `X:1
T:Neues Lied
M:4/4
L:1/4
Q:1/4=100
K:C
"C"C D E F | "G"G2 G2 |
w: Hier steht der Text,
"C"E E E E | C4 |]
w: Sil-be für Sil-be.
`;

function Editor(id) {
  const existing = id ? getSong(id) : null;
  const isBuiltin = existing && EXAMPLE_SONGS.some(s => s.id === existing.id);
  const el = h('div', { class: 'editor' });
  const icon = h('input', { type: 'text', value: existing ? (existing.icon || '🎵') : '🎵', style: 'width:70px;font-size:28px;text-align:center', maxlength: 4, title: 'Symbol (Emoji)' });
  const ta = h('textarea', { spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' });
  ta.value = existing ? existing.abc : TEMPLATE;
  const notation = h('div', { class: 'notation' });
  const check = h('div', {});
  const lyricsPrev = h('div', { class: 'preview-lines' });
  const fileIn = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, class: 'hidden', onchange: () => showFiles() });
  const thumbs = h('div', { class: 'thumbs' });
  const impStatus = h('div', {});
  let probe = null;

  el.append(
    h('header', {},
      h('button', { class: 'pill', onclick: () => mount(Library()) }, '‹ Zurück'),
      h('h1', {}, existing ? 'Lied bearbeiten' : 'Neues Lied'), icon,
      h('button', { class: 'pill', onclick: playProbe }, '🔊 Probe hören'),
      existing ? h('button', { class: 'pill danger', onclick: del }, isBuiltin ? 'Ausblenden' : '🗑 Löschen') : null,
      h('button', { class: 'pill primary', onclick: save }, '💾 Speichern')),
    h('div', { class: 'box' },
      h('h3', {}, '📄 Aus Notenblatt erkennen (PDF oder Foto)'),
      h('div', { class: 'row' },
        h('button', { class: 'pill', onclick: () => fileIn.click() }, '📷 Datei / Foto wählen'), fileIn,
        h('button', { class: 'pill primary', onclick: runImport }, '✨ Automatisch erkennen'),
        h('button', { class: 'pill', onclick: copyPrompt }, '🆓 Kostenlos über claude.ai')),
      thumbs, impStatus,
      h('p', { style: 'color:var(--muted);font-size:14px;margin:6px 0 0' }, 'Automatisch: braucht einen API-Schlüssel (Einstellungen), wenige Cent pro Lied. Kostenlos: Text kopieren, bei claude.ai zusammen mit dem Notenblatt einfügen und die Antwort unten ins Feld kopieren. Bitte das Ergebnis immer kurz prüfen (Vorschau rechts).')),
    h('div', { class: 'ed-cols' },
      h('div', {}, h('div', { class: 'box' }, h('h3', {}, 'Noten & Text (ABC-Notation)'), ta,
        h('p', { style: 'color:var(--muted);font-size:14px' }, 'Jede Notenzeile ist eine Karaoke-Zeile. Darunter steht pro Strophe eine Zeile „w:“ mit den Silben (Sil-ben mit Bin-de-strich). Akkorde für die Gitarre in Anführungszeichen, z.B. "G7".'))),
      h('div', {}, h('div', { class: 'box has-peek' }, critter('zirpi', 'peek-box'), h('h3', {}, 'Prüfung'), check),
        h('div', { class: 'box' }, h('h3', {}, 'Noten'), notation),
        h('div', { class: 'box' }, h('h3', {}, 'Text je Strophe'), lyricsPrev))));

  let timer = 0;
  ta.addEventListener('input', () => {
    if (/```/.test(ta.value)) { try { ta.value = extractAbc(ta.value); } catch (e) { } }
    clearTimeout(timer); timer = setTimeout(preview, 350);
  });
  setTimeout(preview, 0);

  function preview() {
    check.innerHTML = ''; lyricsPrev.innerHTML = '';
    let song;
    try { song = parseSong(ta.value); } catch (e) { check.append(h('div', { class: 'msg err' }, '⚠️ ' + e.message)); notation.innerHTML = ''; return null; }
    try { ABCJS.renderAbc(notation, ta.value, { responsive: 'resize', add_classes: true, staffwidth: 700 }); } catch (e) { }
    const probs = [];
    for (let v = 0; v < song.verses; v++) {
      const missing = song.lines.filter((l, li) => !lineSyllables(song, li, v).length).length;
      if (missing && v > 0) probs.push(`Strophe ${v + 1}: ${missing} Zeile(n) ohne eigenen Text (es wird der Text von Strophe 1 gezeigt).`);
    }
    if (!song.notes.some(n => n.chord)) probs.push('Keine Akkorde angegeben – das Mithören klappt mit Akkorden deutlich besser.');
    const meter = song.beatsPerBar;
    check.append(h('div', { class: 'msg ok' }, `✔ „${song.title}“ · ${song.lines.length} Zeilen · ${song.verses} Strophe(n) · ${keyName(song.keyRoot, 0)} · ${Math.round(song.bpm)} bpm · ${meter} Schläge/Takt`));
    probs.forEach(p => check.append(h('div', { class: 'msg info' }, 'ℹ️ ' + p)));
    for (let v = 0; v < song.verses; v++) {
      lyricsPrev.append(h('div', { class: 'v' }, `Strophe ${v + 1}`));
      song.lines.forEach((l, li) => lyricsPrev.append(h('div', {}, groupWords(lineSyllables(song, li, v)).map(w => w.map(s => s.text).join('·')).join(' ') || '♪')));
    }
    return song;
  }

  function showFiles() {
    thumbs.innerHTML = '';
    for (const f of fileIn.files) {
      if (f.type.startsWith('image/')) thumbs.append(h('img', { src: URL.createObjectURL(f), alt: f.name }));
      else thumbs.append(h('div', { class: 'pdf' }, '📄 ' + f.name));
    }
  }

  async function runImport() {
    if (!fileIn.files.length) { fileIn.click(); return; }
    if (!settings.apiKey) { toast('Für die automatische Erkennung bitte zuerst einen API-Schlüssel in den Einstellungen eintragen – oder den kostenlosen Weg über claude.ai nutzen.', 6000); return; }
    impStatus.innerHTML = '';
    const st = h('div', { class: 'msg info' }, h('span', { class: 'spinner' }), ' ', h('span', {}, 'Starte …'));
    impStatus.append(st);
    try {
      const abc = await importWithClaude([...fileIn.files], settings.apiKey, t => { st.lastChild.textContent = t; });
      ta.value = abc;
      preview();
      impStatus.innerHTML = '';
      impStatus.append(h('div', { class: 'msg ok' }, '✔ Erkannt! Bitte Text und Noten in der Vorschau prüfen und dann speichern.'));
    } catch (e) {
      impStatus.innerHTML = '';
      impStatus.append(h('div', { class: 'msg err' }, '⚠️ ' + (e.message || e)));
    }
  }

  async function copyPrompt() {
    try { await navigator.clipboard.writeText(IMPORT_PROMPT); toast('Text kopiert ✔ Jetzt claude.ai öffnen, Notenblatt anhängen, Text einfügen und senden. Die Antwort hier ins Notenfeld einfügen.', 7000); }
    catch (e) { sheet('Text für claude.ai', h('div', {}, h('p', {}, 'Diesen Text zusammen mit dem Notenblatt bei claude.ai senden:'), h('textarea', { style: 'min-height:300px' }, IMPORT_PROMPT))); }
  }

  async function playProbe() {
    if (probe) { try { probe.stop(); } catch (e) { } probe = null; return; }
    const song = preview(); if (!song) return;
    const perf = renderPerformance(song, makeSequence(song, [0]), { kids: false, prelude: 'none', noise: 0, tempoWobble: 0, countIn: 0 });
    probe = await audio.play(perf.audio, perf.sr);
    probe.onended = () => { probe = null; };
  }

  function save() {
    const song = preview();
    if (!song) { toast('Bitte zuerst die Fehler in den Noten beheben.'); return; }
    const sid = existing ? existing.id : 'u' + Date.now().toString(36);
    saveSong({ id: sid, icon: icon.value.trim() || '🎵', abc: ta.value });
    toast('Gespeichert ✔');
    mount(Library());
  }

  function del() {
    if (!confirm(isBuiltin ? 'Beispiellied ausblenden?' : 'Lied wirklich löschen?')) return;
    store.set('songs', userSongs().filter(s => s.id !== existing.id));
    if (isBuiltin) store.set('hidden', [...store.get('hidden', []), existing.id]);
    store.del('pref.' + existing.id);
    mount(Library());
  }

  return { el, destroy() { if (probe) try { probe.stop(); } catch (e) { } } };
}

// ---------- Start ----------
applySettings();
mount(Library());
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
