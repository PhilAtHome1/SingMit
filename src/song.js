// Lied-Modell: ABC-Notation (Melodie + Akkorde + Strophen) -> Noten, Silben, Zeilen
import ABCJS from 'abcjs';

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };
export const KEY_NAMES = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];

// Akkordsymbol ("G7", "Am", "F#m", "Bb") -> Tonklassen
export function parseChord(name) {
  const m = /^([A-H])([#b]?)(.*)$/.exec((name || '').trim());
  if (!m) return null;
  let root = NOTE_PC[m[1]];
  if (m[2] === '#') root += 1;
  if (m[2] === 'b') root -= 1;
  root = (root + 12) % 12;
  const q = m[3].split('/')[0];
  let iv;
  if (/^(m|min|-)(?!aj)/.test(q)) iv = [0, 3, 7];
  else if (/^dim/.test(q)) iv = [0, 3, 6];
  else if (/^aug|^\+/.test(q)) iv = [0, 4, 8];
  else if (/^sus4/.test(q)) iv = [0, 5, 7];
  else if (/^sus2/.test(q)) iv = [0, 2, 7];
  else iv = [0, 4, 7];
  const ext = [];
  if (/maj7|M7/.test(q)) ext.push(11);
  else if (/7/.test(q)) ext.push(10);
  if (/6/.test(q)) ext.push(9);
  return { name, root, pcs: iv.map(i => (root + i) % 12), ext: ext.map(i => (root + i) % 12) };
}

// Leerzeilen (bzw. Zeilen nur mit Leerzeichen) entfernen: in ABC beenden sie sonst das Lied
export function cleanAbc(abc) {
  return String(abc || '').replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim()).join('\n') + '\n';
}

export function parseSong(abc) {
  abc = cleanAbc(abc);
  const tunes = ABCJS.parseOnly(abc);
  if (!tunes.length || !tunes[0].lines.length) throw new Error('Keine Noten gefunden');
  const tune = tunes[0];
  try { tune.setUpAudio({}); } catch (e) { /* midiPitches optional */ }
  const meta = tune.metaText || {};
  const title = (meta.title || 'Ohne Titel').trim();
  let bpm = 100;
  if (meta.tempo && meta.tempo.bpm) {
    const unit = (meta.tempo.duration || [0.25]).reduce((a, b) => a + b, 0);
    bpm = meta.tempo.bpm * (unit / 0.25);
  }
  const mf = tune.getMeterFraction ? tune.getMeterFraction() : { num: 4, den: 4 };
  const beatsPerBar = (mf.num || 4) * 4 / (mf.den || 4);

  const notes = [];
  const lines = [];
  let t = 0, chord = null, lastMidi = null, verses = 1, keyRoot = 0;
  let tripMul = 1, tripLeft = 0; // Triolen
  for (const l of tune.lines) {
    if (!l.staff || !l.staff[0]) continue;
    const st = l.staff[0];
    if (st.key && st.key.root && lines.length === 0) {
      keyRoot = (NOTE_PC[st.key.root] + (st.key.acc === 'sharp' ? 1 : st.key.acc === 'flat' ? -1 : 0) + 12) % 12;
      if (st.key.mode === 'm' || st.key.mode === 'min') keyRoot = (keyRoot + 3) % 12; // parallele Dur-Tonart
    }
    const voice = st.voices[0];
    const line = { index: lines.length, start: t, first: notes.length };
    for (const e of voice) {
      if (e.el_type !== 'note') continue;
      if (e.startTriplet) { tripMul = e.tripletMultiplier || 2 / 3; tripLeft = e.tripletR || e.startTriplet; }
      let d = (e.duration || 0) * 4; // in Vierteln
      if (tripLeft > 0 && d > 0) { d *= tripMul; tripLeft--; }
      if (d <= 0) continue; // Vorschlagsnoten
      if (e.chord) {
        for (const c of e.chord) {
          if (c.position && c.position !== 'default') continue;
          const pc = parseChord(c.name);
          if (pc) chord = pc;
        }
      }
      let midi = null;
      if (!e.rest) {
        midi = e.midiPitches && e.midiPitches.length ? e.midiPitches[0].pitch : lastMidi;
        lastMidi = midi;
      }
      const lyric = (e.lyric || []).map(s => {
        const txt = (s.syllable || '').trim();
        return (txt === '' || txt === '_' || txt === '*') ? null : { text: txt.replace(/~/g, ' '), hyphen: s.divider === '-' };
      });
      verses = Math.max(verses, lyric.length);
      notes.push({ t, d, midi, rest: !!e.rest, chord, line: line.index, lyric });
      t += d;
    }
    line.end = t;
    line.last = notes.length - 1;
    if (line.last >= line.first) lines.push(line);
  }
  // Zeilen ohne Text (Zwischenspiel) bleiben erhalten, werden aber als "♪" angezeigt
  const song = { title, abc, bpm, beatsPerBar, notes, lines, verses, total: t, keyRoot };
  song.profile = songProfile(song);
  return song;
}

// Silben einer Zeile für eine Strophe (fällt auf Strophe 1 zurück, wenn die Zeile dort keinen Text hat)
export function lineSyllables(song, lineIdx, verse) {
  const line = song.lines[lineIdx];
  const pick = v => {
    const out = [];
    for (let i = line.first; i <= line.last; i++) {
      const s = song.notes[i].lyric[v];
      if (s) out.push({ note: i, text: s.text, hyphen: s.hyphen });
    }
    return out;
  };
  let syl = pick(verse);
  if (!syl.length && verse > 0) syl = pick(0);
  return syl;
}

// Wörter aus Silben (Silben mit Bindestrich gehören zum nächsten)
export function groupWords(syl) {
  const words = [];
  let cur = [];
  for (const s of syl) {
    cur.push(s);
    if (!s.hyphen) { words.push(cur); cur = []; }
  }
  if (cur.length) words.push(cur);
  return words;
}

// Vorlage (Chroma-Erwartung) pro Raster-Zelle
export const CELL = 0.25; // Beats pro Zelle
export function buildTemplates(song) {
  const n = Math.ceil(song.total / CELL) + 1;
  const tpl = new Float32Array(n * 12);
  let ni = 0;
  for (let c = 0; c < n; c++) {
    const beat = c * CELL + 0.01;
    while (ni < song.notes.length - 1 && song.notes[ni + 1].t <= beat) ni++;
    const note = song.notes[Math.min(ni, song.notes.length - 1)];
    const v = new Float32Array(12);
    if (note.chord) {
      const ch = note.chord;
      v[ch.root] += 0.75;
      for (const p of ch.pcs) v[p] += 0.55;
      for (const p of ch.ext) v[p] += 0.3;
      v[(ch.root + 7) % 12] += 0.1;
    }
    if (note.midi != null && !note.rest) {
      const pc = note.midi % 12;
      v[pc] += 1.0;
      v[(pc + 7) % 12] += 0.15;
    } else if (ni > 0 && note.rest) {
      const prev = song.notes[ni - 1];
      if (prev && prev.midi != null) v[prev.midi % 12] += 0.3;
    }
    // zentrieren + normieren (für Korrelation)
    let m = 0; for (let i = 0; i < 12; i++) m += v[i]; m /= 12;
    let s = 0; for (let i = 0; i < 12; i++) { v[i] -= m; s += v[i] * v[i]; }
    s = Math.sqrt(s) || 1;
    for (let i = 0; i < 12; i++) tpl[c * 12 + i] = v[i] / s;
  }
  return { n, tpl };
}

// Tonklassen-Profil des ganzen Liedes (für die Tonart-Erkennung im Vorspiel)
export function songProfile(song) {
  const p = new Float32Array(12);
  for (const n of song.notes) {
    if (n.chord) {
      p[n.chord.root] += n.d * 1.0;
      for (const c of n.chord.pcs) p[c] += n.d * 0.7;
    }
    if (n.midi != null && !n.rest) p[n.midi % 12] += n.d * 0.6;
  }
  return p;
}

// Ablauf: gewählte Strophenreihenfolge -> globale Positionen
export function makeSequence(song, order) {
  const ord = (order && order.length ? order : Array.from({ length: song.verses }, (_, i) => i))
    .filter(v => v >= 0 && v < Math.max(1, song.verses));
  const seq = ord.length ? ord : [0];
  const lineStarts = [];
  seq.forEach((v, k) => song.lines.forEach((l, li) => lineStarts.push({ pos: k * song.total + l.start, pass: k, verse: v, line: li })));
  return { order: seq, total: seq.length * song.total, lineStarts };
}

// globale Position -> {pass, verse, local, noteIdx, line}
export function locate(song, seq, pos) {
  const p = Math.max(0, Math.min(pos, seq.total - 1e-6));
  const pass = Math.min(seq.order.length - 1, Math.floor(p / song.total));
  const local = p - pass * song.total;
  let lo = 0, hi = song.notes.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (song.notes[mid].t <= local + 1e-6) lo = mid; else hi = mid - 1; }
  const note = song.notes[lo];
  return { pass, verse: seq.order[pass], local, noteIdx: lo, line: note.line, frac: note.d ? (local - note.t) / note.d : 0 };
}
