// Lieder nur mit Text (ohne Noten) + "Einlernen" (Klang-Fingerabdruck statt Noten)
import { centerNorm } from './chroma.js';
import { parseChord, songProfile } from './song.js';

// grobe Silbenzahl eines deutschen Wortes (Vokalgruppen)
export function syllableCount(word) {
  const m = word.toLowerCase().match(/(au|äu|eu|ei|ie|ai|[aeiouyäöü])+/g);
  return Math.max(1, m ? m.length : 1);
}

const HEADER = /^\s*([XTCMLKVQRNSZPIOBDGHFUW]):\s*(.*)$/; // ABC-Kopfzeilen (X:, T:, K:, V: …)
const NOTE_LETTERS = /^[A-Ga-gzxyZ]+$/;

// Ist das ABC-artiger Text OHNE Noten (Akkorde in "…" vor Wörtern, z.B. aus Liederbüchern)?
export function looksLikeChordText(src) {
  src = String(src || '');
  if (/^\s*w:/m.test(src)) return false; // echte ABC-Notation mit Notenzeilen + Text
  let body = 0, wordy = 0, chords = 0;
  for (const raw of src.split(/\r?\n/)) {
    if (!raw.trim() || /^\s*%/.test(raw) || HEADER.test(raw)) continue;
    body++;
    if (/"[^"]*"/.test(raw)) chords++;
    const letters = raw.replace(/\[[A-Za-z]:[^\]]*\]/g, ' ').replace(/"[^"]*"/g, ' ').match(/[A-Za-zÄÖÜäöüß]+/g) || [];
    if (letters.length && letters.filter(w => !NOTE_LETTERS.test(w)).length >= letters.length / 2) wordy++;
  }
  return body > 0 && wordy >= body * 0.6 && chords > 0;
}

// Abschnitts-Überschriften: "% Refrain", "Refrain:", "Kehrvers", "Strophe 2", "2." …
const LABEL_RE = /^\s*(refrain|kehrvers|chorus|ref\.?|strophe\s*\d*|\d+\.?\s*strophe|\d+\.)\s*:?\s*(.*)$/i;
const isRefrainLabel = l => /^(refrain|kehrvers|chorus|ref)/i.test(l || '');
function normLabel(l) {
  l = (l || '').trim().replace(/:$/, '');
  if (isRefrainLabel(l)) return 'Refrain';
  const n = /\d+/.exec(l);
  if (/strophe/i.test(l) || /^\d+\.?$/.test(l)) return n ? `Strophe ${n[0]}` : 'Strophe';
  return l;
}

// Text in Abschnitte zerlegen (ohne Reihenfolge/Wiederholungen)
// -> { title, keyRoot, hasChords, parts: [{ label, refrain, lines: [[{w, chord}]] }], sourceOrder, hasRefs }
export function parseTextParts(text) {
  let title = null, keyRoot = 0, cur = null, hasChords = false;
  const parts = [], sourceOrder = [];
  let part = null, pendingLabel = null, hasRefs = false;
  const closePending = () => {
    // Überschrift ohne eigenen Text ("Refrain" als Verweis) -> vorhandenen Refrain wiederholen
    if (pendingLabel && isRefrainLabel(pendingLabel)) {
      const r = parts.findIndex(p => p.refrain);
      if (r >= 0) { sourceOrder.push(r); hasRefs = true; }
    }
    pendingLabel = null;
  };
  const rawLines = String(text || '').replace(/\r/g, '').split('\n');
  for (let raw of rawLines) {
    const cm = /^\s*%+\s*(.*)$/.exec(raw);
    if (cm) { if (cm[1].trim() && LABEL_RE.test(cm[1])) { closePending(); pendingLabel = normLabel(LABEL_RE.exec(cm[1])[1]); } part = null; continue; }
    const hm = HEADER.exec(raw);
    if (hm) {
      if (hm[1] === 'T' && !title) title = hm[2].trim();
      if (hm[1] === 'K') { const c = parseChord(hm[2].trim().split(/\s/)[0]); if (c) keyRoot = c.pcs.includes((c.root + 3) % 12) ? (c.root + 3) % 12 : c.root; }
      continue;
    }
    if (!raw.trim()) { part = null; continue; }
    // Überschrift am Abschnittsanfang (ggf. mit Text dahinter: "Refrain: Ein Stern …", "2. Weißt du …")
    if (!part) {
      const lm = LABEL_RE.exec(raw.replace(/\[[A-Za-z]:[^\]]*\]/g, ' ').replace(/^[\s|]+/, ''));
      if (lm && !/"/.test(lm[1])) {
        closePending();
        pendingLabel = normLabel(lm[1]);
        raw = lm[2];
        if (!raw.trim()) continue;
      }
    }
    // Wörter und Akkorde einer Zeile
    const groups = [{ chords: [], words: [] }];
    let pend = [];
    const re = /"([^"]*)"|(\S+)/g;
    const clean = raw.replace(/\[[A-Za-z]:[^\]]*\]/g, ' ');
    for (let m; (m = re.exec(clean));) {
      if (m[1] != null) { const c = parseChord(m[1]); if (c) pend.push(c); continue; }
      const w = m[2].replace(/^[|:\[\]]+|[|:\[\]]+$/g, '');
      if (!w) continue;
      const g = groups[groups.length - 1];
      if (/^[–—-]+$/.test(w)) { if (g.words.length) g.words[g.words.length - 1] += ' ' + w; continue; } // Gedankenstrich ans vorige Wort
      if (pend.length) { groups.push({ chords: pend, words: [w] }); pend = []; } else g.words.push(w);
    }
    const words = [];
    for (const g of groups) {
      g.words.forEach((w, i) => {
        if (g.chords.length) { cur = g.chords[Math.min(g.chords.length - 1, Math.floor(i * g.chords.length / g.words.length))]; hasChords = true; }
        words.push({ w, chord: cur });
      });
    }
    if (!words.length) continue;
    if (!part) {
      part = { label: pendingLabel, refrain: isRefrainLabel(pendingLabel), lines: [] };
      pendingLabel = null;
      parts.push(part);
      sourceOrder.push(parts.length - 1);
    }
    part.lines.push(words);
  }
  closePending();
  if (!parts.length) throw new Error('Kein Text gefunden');
  // fehlende Namen ergänzen
  const withRefrain = parts.some(p => p.refrain);
  let sn = 0;
  for (const p of parts) if (!p.refrain) { sn++; if (!p.label) p.label = withRefrain ? `Strophe ${sn}` : `Teil ${sn}`; }
  return { title, keyRoot, hasChords, parts, sourceOrder, hasRefs };
}

// Standard-Ablauf: wie im Text (mit Verweisen) – oder Refrain nach jeder Strophe
export function defaultOrder(base) {
  if (base.hasRefs) return base.sourceOrder.slice();
  const r = base.parts.findIndex(p => p.refrain);
  if (r < 0 || base.parts.length < 2) return base.parts.map((_, i) => i);
  const others = base.parts.map((_, i) => i).filter(i => !base.parts[i].refrain);
  const out = [];
  if (r < others[0]) out.push(r);
  for (const v of others) out.push(v, r);
  return out;
}
export const partShort = p => p.refrain ? 'R' : (/\d+/.exec(p.label) || [p.label.slice(0, 3)])[0];

// Text -> Lied-Modell (gleiche Form wie bei Noten-Liedern: notes = Wörter, lines = Zeilen)
// - Leerzeilen trennen Abschnitte; "% Refrain" / "Refrain:" / "Strophe 2" benennen sie.
// - Ein Refrain wird automatisch nach jeder Strophe wiederholt (order = eigene Reihenfolge der Abschnitte).
// - "T: Titel" und andere ABC-Kopfzeilen sind erlaubt; [V:1], | und || werden ignoriert.
// - Akkorde in Anführungszeichen ("C" "Am") gelten ab dem folgenden Wort; stehen mehrere
//   hintereinander, werden sie auf die folgenden Wörter verteilt.
export function parseTextSong(text, fallbackTitle = 'Ohne Titel', order = null) {
  const base = parseTextParts(text);
  let ord = (order || []).filter(i => Number.isInteger(i) && i >= 0 && i < base.parts.length);
  if (!ord.length) ord = defaultOrder(base);
  const notes = [], lines = [], blocks = [];
  let t = 0;
  ord.forEach((pi, k) => {
    const p = base.parts[pi];
    blocks.push({ first: lines.length, part: pi, label: p.label, refrain: p.refrain, short: partShort(p) });
    for (const words of p.lines) {
      const L = { index: lines.length, start: t, first: notes.length, block: k };
      for (const { w, chord } of words) {
        const d = syllableCount(w);
        notes.push({ t, d, midi: null, rest: false, chord, line: L.index, lyric: [{ text: w, hyphen: false }] });
        t += d;
      }
      t += 1; // kleine Atempause am Zeilenende
      L.end = t; L.last = notes.length - 1;
      lines.push(L);
    }
  });
  const song = { title: base.title || fallbackTitle, textOnly: true, hasChords: base.hasChords, bpm: 120, beatsPerBar: 4, notes, lines, verses: 1, total: t, keyRoot: base.keyRoot, blocks, order: ord, base };
  song.profile = songProfile(song);
  return song;
}

// ---------- Einlernen: Chroma-Frames + Zeitpunkte der Zeilenwechsel ----------
export const REF_DT = 0.1; // Sekunden pro gespeichertem Frame

export class RefRecorder {
  constructor() { this.frames = []; this.acc = new Float32Array(12); this.accT = 0; this.time = 0; this.marks = []; this.started = false; }
  // wird mit jedem Analyse-Frame aufgerufen
  push(chroma, rms, dt) {
    this.time += dt;
    if (!this.started) return;
    for (let i = 0; i < 12; i++) this.acc[i] += chroma[i] * (rms > 1e-4 ? 1 : 0);
    this.accT += dt;
    while (this.accT >= REF_DT) {
      this.frames.push(Array.from(this.acc));
      this.acc.fill(0); this.accT -= REF_DT;
    }
  }
  // Zeile k beginnt jetzt
  mark() {
    if (!this.started) { this.started = true; this.t0 = this.time; }
    this.marks.push(this.frames.length * REF_DT + this.accT);
  }
  finish() {
    const end = this.frames.length * REF_DT;
    return encodeRef({ frames: this.frames, lineTimes: this.marks, end });
  }
}

// kompakt speichern (Bytes statt Zahlen; keine Tonaufnahme, nur 12 Werte je Zehntelsekunde)
export function encodeRef({ frames, lineTimes, end }) {
  const bytes = new Uint8Array(frames.length * 12);
  frames.forEach((f, k) => {
    let mx = 0; for (const v of f) mx = Math.max(mx, v);
    for (let i = 0; i < 12; i++) bytes[k * 12 + i] = mx > 0 ? Math.round(255 * f[i] / mx) : 0;
  });
  let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return { v: 1, dt: REF_DT, data: btoa(bin), lineTimes: lineTimes.map(x => +x.toFixed(2)), end: +end.toFixed(2), learned: new Date().toISOString() };
}

export function decodeRef(ref) {
  const bin = atob(ref.data);
  const n = Math.floor(bin.length / 12);
  const frames = new Float32Array(n * 12);
  for (let i = 0; i < n * 12; i++) frames[i] = bin.charCodeAt(i) / 255;
  return { n, frames };
}

// Modell für den Follower (Einheit: Sekunden der eingelernten Aufführung)
export function refModel(ref) {
  const { n, frames } = decodeRef(ref);
  const tpl = new Float32Array(n * 12);
  const profile = new Float32Array(12);
  for (let k = 0; k < n; k++) {
    // leicht glätten (3 Frames)
    const v = new Float32Array(12);
    for (let j = -1; j <= 1; j++) { const kk = Math.min(n - 1, Math.max(0, k + j)); for (let i = 0; i < 12; i++) v[i] += frames[kk * 12 + i] * (j === 0 ? 2 : 1); }
    for (let i = 0; i < 12; i++) profile[i] += v[i];
    const c = centerNorm(v);
    if (c) tpl.set(c, k * 12);
  }
  const total = n * ref.dt;
  return { tpl, nCells: n, cell: ref.dt, songLen: total + 1e-6, total, lineStarts: ref.lineTimes.map(pos => ({ pos })), profile, bpm: 60 };
}

// Zeit in der eingelernten Aufführung -> Position im Text-Modell (Wort-genau geschätzt)
export function refToPos(song, ref, r) {
  const lt = ref.lineTimes;
  let k = 0; while (k < lt.length - 1 && lt[k + 1] <= r) k++;
  const a = lt[k], b = k + 1 < lt.length ? lt[k + 1] : ref.end;
  const f = Math.max(0, Math.min(1, (r - a) / Math.max(0.1, b - a)));
  const L = song.lines[Math.min(k, song.lines.length - 1)];
  return L.start + f * (L.end - L.start - 0.6);
}
export function posToRef(song, ref, pos) {
  let k = 0; while (k < song.lines.length - 1 && song.lines[k + 1].start <= pos) k++;
  return ref.lineTimes[Math.min(k, ref.lineTimes.length - 1)] || 0;
}
