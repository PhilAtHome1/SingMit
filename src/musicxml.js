// MusicXML (.musicxml / .xml / .mxl) -> ABC-Notation für SingMit
// Läuft komplett im Browser (keine Daten verlassen das Gerät).
// Übernommen werden: Melodie (eine Stimme), Text aller Strophen, Akkordsymbole, Tonart, Takt, Tempo,
// Zeilenumbrüche des Notenblatts. Wiederholungen werden ausgeschrieben.

// ---------- Datei lesen (.mxl ist ein ZIP-Archiv) ----------
export async function readMusicXmlFile(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0x50 && buf[1] === 0x4b) return unzipMusicXml(buf);
  return new TextDecoder().decode(buf);
}

export const isMusicXmlName = name => /\.(musicxml|mxl|xml)$/i.test(name || '');

async function inflateRaw(data) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([data]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function unzipMusicXml(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // Ende des zentralen Verzeichnisses suchen
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Die .mxl-Datei ist beschädigt.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = {};
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
    entries[name] = { method, csize, local };
    p += 46 + nlen + xlen + clen;
  }
  const read = async name => {
    const e = entries[name];
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const data = buf.subarray(start, start + e.csize);
    return dec.decode(e.method === 0 ? data : await inflateRaw(data));
  };
  let target = null;
  if (entries['META-INF/container.xml']) {
    const m = /full-path="([^"]+)"/.exec(await read('META-INF/container.xml'));
    if (m && entries[m[1]]) target = m[1];
  }
  if (!target) target = Object.keys(entries).find(n => !n.startsWith('META-INF') && /\.(musicxml|xml)$/i.test(n));
  if (!target) throw new Error('In der .mxl-Datei wurden keine Noten gefunden.');
  return read(target);
}

// ---------- kleine XML-Helfer (funktionieren mit DOMParser im Browser und xmldom in Node) ----------
const kids = (el, name) => { const out = []; if (!el) return out; for (let c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (!name || c.tagName === name)) out.push(c); return out; };
const kid = (el, name) => kids(el, name)[0] || null;
const txt = (el, name) => { const k = name ? kid(el, name) : el; return k ? k.textContent.trim() : ''; };
const all = (el, name) => el ? Array.from(el.getElementsByTagName(name)) : [];

const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
const KEYS_MAJ = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const KEYS_MIN = ['Abm', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m'];
const SHARP_ORDER = 'FCGDAEB', FLAT_ORDER = 'BEADGCF';
const KIND = {
  major: '', minor: 'm', augmented: 'aug', diminished: 'dim', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7',
  'diminished-seventh': 'dim7', 'augmented-seventh': 'aug7', 'half-diminished': 'm7b5', 'major-minor': 'm(maj7)', 'major-sixth': '6',
  'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'm9', 'suspended-second': 'sus2',
  'suspended-fourth': 'sus4', power: '5', none: '',
};
const accName = a => (a > 0 ? '#'.repeat(a) : 'b'.repeat(-a));

function harmonyName(h) {
  const root = kid(h, 'root');
  if (!root) return null;
  let name = txt(root, 'root-step') + accName(Math.round(+txt(root, 'root-alter') || 0));
  const kindEl = kid(h, 'kind');
  const kind = kindEl ? kindEl.textContent.trim() : 'major';
  name += KIND[kind] != null ? KIND[kind] : (kindEl && kindEl.getAttribute('text')) || '';
  const bass = kid(h, 'bass');
  if (bass) name += '/' + txt(bass, 'bass-step') + accName(Math.round(+txt(bass, 'bass-alter') || 0));
  return name;
}

// Dauer in Vierteln -> ABC-Längenangabe (L:1/4)
function abcLen(num, den) {
  const g = gcd(num, den); num /= g; den /= g;
  if (den === 1) return num === 1 ? '' : String(num);
  return (num === 1 ? '' : String(num)) + '/' + den;
}

function abcPitch(step, octave) {
  if (octave >= 5) return step.toLowerCase() + "'".repeat(octave - 5);
  return step + ','.repeat(Math.max(0, 4 - octave));
}

function lyricToken(s) {
  return s.replace(/\s+/g, '~').replace(/-/g, '\\-').replace(/[_*|]/g, '');
}

// ---------- Umwandlung ----------
export function musicXmlToAbc(doc) {
  const root = doc.documentElement;
  if (!root || root.tagName !== 'score-partwise') {
    if (root && root.tagName === 'score-timewise') throw new Error('Diese MusicXML-Variante (timewise) wird nicht unterstützt – bitte als normales MusicXML exportieren.');
    throw new Error('Das ist keine MusicXML-Datei.');
  }
  // Titel und Komponist
  let title = txt(kid(root, 'work'), 'work-title') || txt(root, 'movement-title');
  if (!title) { const cw = all(root, 'credit-words').map(e => e.textContent.trim()).filter(Boolean); title = cw[0] || 'Neues Lied'; }
  const composer = all(kid(root, 'identification'), 'creator').filter(c => c.getAttribute('type') === 'composer').map(c => c.textContent.trim()).join(', ');

  // Stimme mit dem meisten Text wählen
  const parts = kids(root, 'part');
  if (!parts.length) throw new Error('Die Datei enthält keine Noten.');
  let best = null;
  for (const part of parts) {
    const byVoice = {};
    for (const n of all(part, 'note')) {
      if (kid(n, 'chord') || kid(n, 'grace')) continue;
      const v = txt(n, 'voice') || '1';
      byVoice[v] = byVoice[v] || { lyr: 0, notes: 0 };
      byVoice[v].notes++;
      if (kid(n, 'lyric')) byVoice[v].lyr++;
    }
    for (const [v, c] of Object.entries(byVoice)) {
      const score = c.lyr * 1000 + c.notes;
      if (!best || score > best.score) best = { part, voice: v, score };
    }
  }
  if (!best) throw new Error('Die Datei enthält keine Noten.');
  const { part, voice } = best;

  // Takte einlesen
  let divisions = 1, fifths = null, mode = 'major', beats = null, beatType = null, tempo = null;
  const measures = [];
  let curEnding = null, anyPrint = false;
  for (const m of kids(part, 'measure')) {
    const meas = { events: [], newSystem: false, forward: false, backward: false, times: 2, ending: null };
    let pendingChord = null, pendingEndingStop = false;
    for (const el of kids(m)) {
      switch (el.tagName) {
        case 'attributes': {
          if (kid(el, 'divisions')) divisions = +txt(el, 'divisions') || divisions;
          const key = kid(el, 'key');
          if (key && fifths == null && kid(key, 'fifths')) { fifths = +txt(key, 'fifths'); mode = txt(key, 'mode') || 'major'; }
          const time = kid(el, 'time');
          if (time && beats == null && kid(time, 'beats')) { beats = txt(time, 'beats'); beatType = txt(time, 'beat-type'); }
          break;
        }
        case 'print':
          if (el.getAttribute('new-system') === 'yes' || el.getAttribute('new-page') === 'yes') { meas.newSystem = true; anyPrint = true; }
          break;
        case 'direction': {
          const snd = all(el, 'sound').find(s => s.getAttribute('tempo'));
          if (snd && tempo == null) tempo = +snd.getAttribute('tempo');
          if (tempo == null) {
            const mt = all(el, 'metronome')[0];
            if (mt && kid(mt, 'per-minute')) {
              const unit = { whole: 4, half: 2, quarter: 1, eighth: 0.5 }[txt(mt, 'beat-unit')] || 1;
              tempo = (+txt(mt, 'per-minute') || 0) * unit * (kid(mt, 'beat-unit-dot') ? 1.5 : 1);
            }
          }
          break;
        }
        case 'sound':
          if (el.getAttribute('tempo') && tempo == null) tempo = +el.getAttribute('tempo');
          break;
        case 'harmony': {
          const name = harmonyName(el);
          if (name) pendingChord = name;
          break;
        }
        case 'barline': {
          const rep = kid(el, 'repeat');
          if (rep && rep.getAttribute('direction') === 'forward') meas.forward = true;
          if (rep && rep.getAttribute('direction') === 'backward') { meas.backward = true; meas.times = +rep.getAttribute('times') || 2; }
          const end = kid(el, 'ending');
          if (end) {
            const type = end.getAttribute('type');
            if (type === 'start') curEnding = (end.getAttribute('number') || '1').split(/[,\s]+/).map(Number).filter(Boolean);
            else pendingEndingStop = true;
          }
          break;
        }
        case 'note': {
          if (kid(el, 'chord') || kid(el, 'grace') || kid(el, 'cue')) break;
          if ((txt(el, 'voice') || '1') !== voice) break;
          const dur = +txt(el, 'duration') || 0;
          if (!dur) break;
          const ev = { dur, rest: !!kid(el, 'rest'), chord: pendingChord, lyrics: {} };
          pendingChord = null;
          if (!ev.rest) {
            const p = kid(el, 'pitch');
            ev.step = txt(p, 'step'); ev.octave = +txt(p, 'octave'); ev.alter = Math.round(+txt(p, 'alter') || 0);
            const ties = kids(el, 'tie').map(t => t.getAttribute('type'));
            ev.tieStart = ties.includes('start'); ev.tieStop = ties.includes('stop');
          }
          for (const l of kids(el, 'lyric')) {
            const texts = kids(l, 'text').map(t => t.textContent);
            if (!texts.length) continue;
            const num = l.getAttribute('number') || '1';
            ev.lyrics[num] = { text: texts.join(' '), syllabic: txt(l, 'syllabic') || 'single' };
          }
          meas.events.push(ev);
          break;
        }
      }
    }
    if (curEnding) meas.ending = curEnding;
    if (pendingEndingStop) curEnding = null;
    meas.divisions = divisions;
    // Akkord ohne folgende Note im Takt: an die letzte Note hängen ist falsch – auf den nächsten Takt übertragen
    meas.trailingChord = pendingChord;
    measures.push(meas);
  }
  if (!measures.some(m => m.events.some(e => !e.rest))) throw new Error('In der Datei wurde keine Melodie gefunden.');

  // Strophennummern sortieren
  const lyricNums = [...new Set(measures.flatMap(m => m.events.flatMap(e => Object.keys(e.lyrics))))]
    .sort((a, b) => (parseInt(a) || 99) - (parseInt(b) || 99) || a.localeCompare(b));
  // Wiederholungen ausschreiben
  const hasRepeat = measures.some(m => m.backward);
  const seq = [];
  {
    let i = 0, start = 0, pass = 1, guard = 0;
    while (i < measures.length && guard++ < 5000) {
      const m = measures[i];
      if (m.forward && i !== start) { start = i; pass = 1; }
      if (m.ending && !m.ending.includes(pass)) { i++; continue; }
      seq.push({ m, pass, idx: i, inRepeat: false });
      if (m.backward && pass < m.times) { for (let k = seq.length - 1; k >= 0 && seq[k].idx >= start; k--) seq[k].inRepeat = true; pass++; i = start; seq.push(null); continue; }
      if (m.backward) { for (let k = seq.length - 1; k >= 0 && seq[k] && seq[k].idx >= start; k--) seq[k].inRepeat = true; pass = 1; start = i + 1; }
      i++;
    }
  }
  // Text unter Wiederholungen: Stehen außerhalb nur Text 1 und innerhalb 1, 2 …,
  // dann ist das fortlaufender Text (1. Durchgang = Text 1, 2. Durchgang = Text 2).
  const outsideNums = new Set(seq.filter(s => s && !s.inRepeat).flatMap(s => s.m.events.flatMap(e => Object.keys(e.lyrics))));
  const sequential = hasRepeat && lyricNums.length > 1 && outsideNums.size <= 1;
  const verseNums = sequential ? [lyricNums[0]] : lyricNums;

  // Zeilen bilden
  const qPerMeasure = beats && beatType ? (+beats.split('+').reduce((a, b) => a + +b, 0)) * 4 / +beatType : 4;
  const perLine = qPerMeasure >= 4 ? 2 : 4;
  const lines = [];
  let curLine = null;
  seq.forEach(s => {
    if (!s) { curLine = null; return; } // nach Rücksprung neue Zeile
    const breakHere = !curLine || (anyPrint ? s.m.newSystem || curLine.length >= 4 : curLine.length >= perLine);
    if (breakHere) { curLine = []; lines.push(curLine); }
    curLine.push(s);
  });

  // Tonart-Vorzeichen
  const f = fifths || 0;
  const keyAlter = {};
  for (let k = 0; k < Math.abs(f); k++) keyAlter[f > 0 ? SHARP_ORDER[k] : FLAT_ORDER[k]] = f > 0 ? 1 : -1;

  const out = ['X:1', `T:${title.replace(/\s+/g, ' ')}`];
  if (composer) out.push(`C:${composer}`);
  out.push(`M:${beats && beatType ? beats + '/' + beatType : '4/4'}`, 'L:1/4', `Q:1/4=${Math.round(tempo || 100)}`,
    `K:${(mode === 'minor' ? KEYS_MIN : KEYS_MAJ)[Math.max(-7, Math.min(7, f)) + 7]}`);
  if (!tempo) out.push('% Tempo stand nicht in der Datei – bitte bei Bedarf anpassen (Q:)');

  let carryChord = null;
  lines.forEach((line, li) => {
    let music = '';
    const verseTok = verseNums.map(() => []);
    line.forEach((s, mi) => {
      const m = s.m;
      const state = {};
      for (const ev of m.events) {
        const chord = ev.chord || carryChord; carryChord = null;
        const g = gcd(ev.dur, m.divisions * 1);
        let tok = chord ? `"${chord}"` : '';
        const len = abcLen(ev.dur / g, (m.divisions) / g);
        if (ev.rest) { music += tok + 'z' + len + ' '; continue; }
        const k = ev.step + ev.octave;
        const expected = k in state ? state[k] : (keyAlter[ev.step] || 0);
        if (ev.alter !== expected) { tok += ev.alter === 0 ? '=' : ev.alter > 0 ? '^'.repeat(ev.alter) : '_'.repeat(-ev.alter); state[k] = ev.alter; }
        tok += abcPitch(ev.step, ev.octave) + len + (ev.tieStart ? '-' : '');
        music += tok + ' ';
        verseNums.forEach((num, vi) => {
          const lyr = ev.lyrics[sequential ? lyricNums[Math.min(s.pass, lyricNums.length) - 1] : num];
          let t;
          if (ev.tieStop) t = '_';
          else if (lyr && lyr.text.trim()) {
            const cont = lyr.syllabic === 'begin' || lyr.syllabic === 'middle';
            t = lyricToken(lyr.text.trim()) + (cont ? '-' : '');
          } else t = verseTok[vi].length ? '_' : '*';
          verseTok[vi].push(t);
        });
      }
      if (m.trailingChord) carryChord = m.trailingChord;
      const last = li === lines.length - 1 && mi === line.length - 1;
      music += last ? '|]' : '| ';
    });
    out.push(music.trim());
    // Zeile ohne jeden Text (Vor-/Zwischenspiel): keine w:-Zeilen; sonst für jede Strophe eine (leere mit *)
    const hasText = toks => toks.some(t => t !== '_' && t !== '*');
    if (verseTok.some(hasText)) verseTok.forEach(toks => {
      if (!hasText(toks)) { out.push('w: ' + toks.map(() => '*').join(' ')); return; }
      // "Sil-" + "ben" ohne Leerzeichen dazwischen
      out.push('w: ' + toks.map(t => t.endsWith('-') ? t : t + ' ').join('').trim());
    });
  });
  return out.join('\n') + '\n';
}

export function parseMusicXml(xmlText, DOMParserImpl = globalThis.DOMParser) {
  const doc = new DOMParserImpl().parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Die MusicXML-Datei ist beschädigt.');
  return musicXmlToAbc(doc);
}
